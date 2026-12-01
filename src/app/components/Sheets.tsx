// Feuilles : « Marquer comme fait » et Réglages.
import { useEffect, useState } from 'preact/hooks';
import { longDate, shiftDays } from '../../core/dates.ts';
import { QUICK_DURATIONS } from '../../core/poolTime.ts';
import { frequencyLabel, isPoolTask, leadDaysOf, statusOf } from '../../core/tasks.ts';
import { enableNotifications, load, markTaskDone, refreshNotif, sendTestNotification, signOut } from '../actions.ts';
import { loadStatus, notif, openTaskId, settingsOpen, subscriptions, tasks, today } from '../state.ts';
import { setThemePref, THEME_OPTIONS, themePref } from '../theme.ts';
import { DurationPicker, Segmented, Sheet, TaskTile } from './primitives.tsx';

type When = 'today' | 'yesterday' | 'other';
const WHEN: ReadonlyArray<{ value: When; label: string }> = [
  { value: 'today', label: "Aujourd'hui" },
  { value: 'yesterday', label: 'Hier' },
  { value: 'other', label: 'Autre date' },
];

export function TaskSheet() {
  const id = openTaskId.value;
  const task = tasks.value?.tasks.find((t) => t.id === id) ?? null;
  // On garde la dernière tâche affichée pendant l'animation de fermeture.
  const [shown, setShown] = useState(task);
  const [when, setWhen] = useState<When>('today');
  const [other, setOther] = useState(today.value);
  const [minutes, setMinutes] = useState<number | null>(null);

  useEffect(() => {
    if (task) { setShown(task); setWhen('today'); setOther(today.value); setMinutes(null); }
  }, [id]);

  const onClosed = (value: string) => {
    const t = shown;
    openTaskId.value = null;
    if (value !== 'done' || !t) return;
    const date = when === 'today' ? today.value : when === 'yesterday' ? shiftDays(today.value, -1) : (other || today.value);
    void markTaskDone(t.id, date, isPoolTask(t) ? (minutes ?? undefined) : undefined);
  };

  return (
    <Sheet id="task-sheet" open={!!id} onClosed={onClosed} labelledBy="sheet-title">
      {(close, drag) => shown && (
        <form id="task-form" class="sheet-form" onSubmit={(e) => { e.preventDefault(); close(((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value || 'cancel'); }}>
          <div class="sheet-head" {...drag}>
            <TaskTile task={shown} />
            <div>
              <h2 id="sheet-title" class="sheet-title">{shown.name}</h2>
              <p id="sheet-sub" class="sheet-sub">{statusOf(shown, today.value, leadDaysOf(tasks.value)).text}</p>
            </div>
          </div>
          <dl class="group facts" id="sheet-facts">
            <div><dt>Échéance</dt><dd>{longDate(shown.due)}</dd></div>
            <div><dt>Dernière fois</dt><dd>{shown.lastDone ? longDate(shown.lastDone) : 'Jamais'}</dd></div>
            <div><dt>Fréquence</dt><dd>{frequencyLabel(shown)}</dd></div>
          </dl>
          <fieldset class="when">
            <legend class="when-label">Fait quand ?</legend>
            <Segmented name="when" label="Date de réalisation" value={when} options={WHEN} onChange={setWhen} />
            {when === 'other' && (
              <input type="date" id="other-date" class="date-input" max={today.value} value={other} aria-label="Date de réalisation"
                onInput={(e) => setOther(e.currentTarget.value)} />
            )}
          </fieldset>
          {isPoolTask(shown) && <DurationPicker value={minutes} onChange={setMinutes} quick={QUICK_DURATIONS} />}
          <button type="submit" value="done" class="btn btn-primary btn-block" id="sheet-done">Marquer comme fait</button>
          <button type="submit" value="cancel" class="btn btn-plain btn-block" formNoValidate>Fermer</button>
        </form>
      )}
    </Sheet>
  );
}

const NOTIF_LABEL = { on: 'Activées', unsynced: 'À réenregistrer', off: 'Désactivées', denied: 'Refusées', install: 'Indisponibles', unsupported: 'Indisponibles' } as const;
const NOTIF_HELP = {
  on: 'Rappel 14 jours avant chaque échéance, le jour même, puis tous les 3 jours en cas de retard. Foodbag : lundi 19 h et mardi 18 h.',
  unsynced: "Cet iPhone est abonné mais le repo ne le connaît pas : touche « Réenregistrer cet appareil ».",
  off: 'Active-les pour recevoir les rappels sur cet appareil.',
  denied: 'Réactive-les dans Réglages iOS → Notifications → Maison.',
  install: "Ajoute d'abord l'app à l'écran d'accueil : Partager → Sur l'écran d'accueil.",
  unsupported: 'Ce navigateur ne gère pas les notifications push.',
} as const;

/** Choix du thème : quatre vignettes, appliqué tout de suite et gardé sur l'appareil. */
function ThemePicker() {
  const current = themePref.value;
  return (
    <div class="theme-picker" id="theme-picker" role="radiogroup" aria-label="Thème">
      {THEME_OPTIONS.map((o) => (
        <label key={o.value}>
          <input type="radio" name="theme" id={`theme-${o.value}`} value={o.value} checked={current === o.value} onChange={() => setThemePref(o.value)} />
          <span class={`theme-swatch ts-${o.value}`} aria-hidden="true" />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}

export function SettingsSheet() {
  const st = notif.value ?? 'off';
  const count = subscriptions.value.length;
  const at = loadStatus.value.at;
  useEffect(() => { if (settingsOpen.value) void refreshNotif(); }, [settingsOpen.value]);

  return (
    <Sheet id="settings-sheet" open={settingsOpen.value} onClosed={() => { settingsOpen.value = false; }} labelledBy="settings-title">
      {(close, drag) => (
        <form class="sheet-form" onSubmit={(e) => { e.preventDefault(); close(); }}>
          <h2 id="settings-title" class="sheet-title center" {...drag}>Réglages</h2>
          <h3 class="section-header">Notifications</h3>
          <ul class="group">
            <li class="row static">
              <span class="row-main"><span class="row-title">Cet appareil</span></span>
              <span class="row-value" id="notif-state">{NOTIF_LABEL[st]}</span>
            </li>
            <li class="row static">
              <span class="row-main"><span class="row-title">Appareils enregistrés</span></span>
              <span class="row-value" id="subs-count">{count}</span>
            </li>
            <li class="row">
              <button type="button" class="row-btn" id="enable-notif" disabled={st === 'denied' || st === 'install' || st === 'unsupported'} onClick={() => void enableNotifications()}>
                {st === 'on' ? 'Réenregistrer cet appareil' : st === 'unsynced' ? 'Réenregistrer cet appareil' : 'Activer les notifications'}
              </button>
            </li>
            <li class="row"><button type="button" class="row-btn" id="test-notif" onClick={() => void sendTestNotification()}>Envoyer une notification de test</button></li>
          </ul>
          <p class="footnote pad" id="notif-help">{NOTIF_HELP[st]}</p>
          <h3 class="section-header">Apparence</h3>
          <ThemePicker />
          <h3 class="section-header">Données</h3>
          <ul class="group">
            <li class="row"><button type="button" class="row-btn" id="refresh" onClick={() => { close(); void load(); }}>Actualiser</button></li>
            <li class="row"><button type="button" class="row-btn destructive" id="change-token" onClick={() => { close(); signOut(); }}>Se déconnecter</button></li>
          </ul>
          <p class="footnote pad" id="updated">
            {at ? `Données lues à ${new Intl.DateTimeFormat('fr-BE', { hour: '2-digit', minute: '2-digit' }).format(at)}. ` : ''}
            Version {__APP_VERSION__}.
          </p>
          <button type="submit" class="btn btn-plain btn-block">Fermer</button>
        </form>
      )}
    </Sheet>
  );
}
