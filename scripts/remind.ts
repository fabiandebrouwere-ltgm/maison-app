// Rappels : lancé par le workflow « Rappels maison » du repo privé, qui récupère ce repo public.
// Lit les données, décide quoi envoyer (src/core/reminders.ts), envoie en Web Push, met à jour l'état.
//
//   node scripts/remind.ts --data <dossier data du repo privé>
//
// Variables d'environnement :
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY   secrets du repo privé
//   VAPID_SUBJECT     facultatif (URL https ou mailto:)
//   TEST_PUSH=true    envoie seulement une notification de test ; échoue s'il n'y a aucun appareil
//   PUSH_BODY         envoie seulement ce message (titre : PUSH_TITLE, sinon « Maison ») ; mêmes règles que le test
//   DRY_RUN=true      n'envoie rien, affiche ce qui partirait
//   TODAY, NOW_HOUR   forcent la date et l'heure (tests)
//
// Si data/pool.json existe : récupère la météo (Open-Meteo), l'enregistre dans data/weather.json
// et notifie les tâches piscine qui deviennent urgentes.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { badgeCount } from '../src/core/badge.ts';
import { CONFIG } from '../src/core/config.ts';
import { localNow } from '../src/core/dates.ts';
import { evaluatePool, mergeWeather } from '../src/core/pool.ts';
import { canSendAt, planAll, planPool } from '../src/core/reminders.ts';
import type { PoolTask } from '../src/core/pool.ts';
import type { NotifyState, PushMessage, PushSubscriptionRecord, WeatherDoc } from '../src/core/types.ts';
import { parsePoolDoc, parseSubscriptions, parseTasksDoc, parseWeatherDoc } from '../src/core/validate.ts';
import { openMeteoUrl, parseOpenMeteo } from '../src/core/weather.ts';

type Sender = (sub: PushSubscriptionRecord, msg: PushMessage) => Promise<void>;

export interface RunOptions {
  dataDir: string;
  env: Record<string, string | undefined>;
  /** Injecté par les tests ; par défaut web-push. */
  send?: Sender;
  /** Injecté par les tests ; par défaut fetch vers Open-Meteo. */
  fetchJson?: (url: string) => Promise<unknown>;
  log?: (line: string) => void;
}

const readJson = async (dir: string, file: string): Promise<unknown> => {
  try {
    return JSON.parse(await readFile(path.join(dir, file), 'utf8'));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
};
const writeJson = (dir: string, file: string, v: unknown) => writeFile(path.join(dir, file), `${JSON.stringify(v, null, 2)}\n`);
const file = (p: string) => path.basename(p);

async function webPushSender(env: RunOptions['env']): Promise<Sender> {
  const pub = env.VAPID_PUBLIC_KEY;
  const priv = env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) throw new Error('Secrets VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY manquants dans le repo privé.');
  const webpush = await import('web-push');
  webpush.setVapidDetails(env.VAPID_SUBJECT || CONFIG.appUrl, pub, priv);
  return async (sub, msg) => {
    await webpush.sendNotification(sub, JSON.stringify(msg), { TTL: 86_400, urgency: 'normal' });
  };
}

/** Retourne le code de sortie : 0 = ok, 1 = échec à signaler (GitHub envoie alors un e-mail). */
async function defaultFetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  return res.json();
}

export async function run({ dataDir, env, send, fetchJson = defaultFetchJson, log = console.log }: RunOptions): Promise<number> {
  const dry = env.DRY_RUN === 'true';
  // Message libre (ex. la revue mensuelle de l'app) : envoyé seul, comme le test, sans toucher aux rappels.
  const custom = env.PUSH_BODY?.trim() ?? '';
  const test = env.TEST_PUSH === 'true' || custom !== '';
  const doc = parseTasksDoc(await readJson(dataDir, file(CONFIG.paths.tasks)));
  const real = localNow(doc.timezone ?? CONFIG.timeZone);
  const now = { date: env.TODAY || real.date, hour: env.NOW_HOUR ? Number(env.NOW_HOUR) : real.hour };

  // Clé publique publiée pour que l'app puisse s'abonner.
  if (env.VAPID_PUBLIC_KEY) {
    const cur = (await readJson(dataDir, file(CONFIG.paths.vapid))) as { publicKey?: string } | null;
    if (cur?.publicKey !== env.VAPID_PUBLIC_KEY) await writeJson(dataDir, file(CONFIG.paths.vapid), { publicKey: env.VAPID_PUBLIC_KEY });
  }

  const state = ((await readJson(dataDir, file(CONFIG.paths.notifyState))) ?? {}) as NotifyState;
  let plan: { notifications: PushMessage[]; state: NotifyState };
  if (test) {
    plan = {
      notifications: [custom
        ? { title: (env.PUSH_TITLE?.trim() || 'Maison').slice(0, 120), body: custom.slice(0, 300), tag: 'message', url: CONFIG.appUrl }
        : { title: 'Maison', body: 'Notification de test : tout fonctionne.', tag: 'test', url: CONFIG.appUrl }],
      state,
    };
  } else {
    let poolTasks: PoolTask[] = [];
    const base = planAll(doc, state, now, CONFIG.appUrl);
    plan = { notifications: base.notifications, state: base.state };
    // --- Piscine et météo ---
    const pool = parsePoolDoc(await readJson(dataDir, file(CONFIG.paths.pool)));
    if (pool) {
      let weather: WeatherDoc | null = parseWeatherDoc(await readJson(dataDir, file(CONFIG.paths.weather)));
      try {
        const fresh = parseOpenMeteo(await fetchJson(openMeteoUrl(pool.location, doc.timezone ?? CONFIG.timeZone)));
        weather = mergeWeather(weather, fresh, new Date().toISOString(), now.date);
        await writeJson(dataDir, file(CONFIG.paths.weather), weather);
        log(`Météo : ${fresh.length} jours reçus.`);
      } catch (e) {
        log(`Météo indisponible (${(e as Error).message}) : dernières prévisions connues utilisées.`);
      }
      const status = evaluatePool(pool, weather, now.date);
      if (status.water.today !== null) log(`Eau estimée : ${status.water.today} °C (${status.water.confidence}).`);
      // La nuit, la météo est enregistrée mais l'état des rappels ne bouge pas : ils partiront au passage de jour suivant.
      if (canSendAt(now.hour)) {
        const poolPlan = planPool(status.tasks, state, now.date, CONFIG.appUrl);
        plan.notifications.push(...poolPlan.notifications);
        plan.state = { ...Object.fromEntries(Object.entries(plan.state).filter(([k]) => !k.startsWith('pool|'))), ...poolPlan.state };
      }
      poolTasks = status.tasks;
    }
    // Chaque notification met aussi à jour la pastille de l'icône.
    const badge = badgeCount(doc, poolTasks, now.date);
    plan.notifications = plan.notifications.map((n) => ({ ...n, appBadge: badge }));
    if (plan.notifications.length) log(`Pastille : ${badge}.`);
  }

  log(`${now.date} ${now.hour} h : ${plan.notifications.length} notification(s)${test ? ' (test)' : ''}`);
  for (const n of plan.notifications) log(`  - ${n.title} : ${n.body}`);

  const subs = parseSubscriptions(await readJson(dataDir, file(CONFIG.paths.subscriptions)));
  if (dry) {
    if (!test) await writeJson(dataDir, file(CONFIG.paths.notifyState), plan.state);
    return 0;
  }
  if (!plan.notifications.length) {
    await writeJson(dataDir, file(CONFIG.paths.notifyState), plan.state);
    return 0;
  }
  if (!subs.length) {
    // On n'enregistre pas l'état : les rappels partiront dès qu'un appareil sera abonné.
    log("Aucun appareil abonné : ouvre l'app sur l'iPhone, Réglages → Activer les notifications.");
    return test ? 1 : 0;
  }

  const sender = send ?? (await webPushSender(env));
  const alive: PushSubscriptionRecord[] = [];
  let delivered = 0;
  for (const sub of subs) {
    let expired = false;
    for (const n of plan.notifications) {
      try {
        await sender(sub, n);
        delivered++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) { expired = true; log(`Abonnement expiré retiré (${sub.device ?? 'appareil'})`); break; }
        log(`Échec d'envoi (${status ?? (e as Error).message})`);
      }
    }
    if (!expired) alive.push(sub);
  }
  if (alive.length !== subs.length) await writeJson(dataDir, file(CONFIG.paths.subscriptions), alive);
  if (delivered > 0 && !test) await writeJson(dataDir, file(CONFIG.paths.notifyState), plan.state);
  log(`${delivered} envoi(s) réussi(s) sur ${subs.length} appareil(s).`);
  return delivered > 0 ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ options: { data: { type: 'string', default: 'data' } } });
  run({ dataDir: path.resolve(values.data ?? 'data'), env: process.env })
    .then((code) => { process.exitCode = code; })
    .catch((e: Error) => { console.error(e.message); process.exitCode = 1; });
}
