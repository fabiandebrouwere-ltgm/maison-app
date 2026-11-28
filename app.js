(() => {
  'use strict';
  const C = window.MAISON_CONFIG;
  const API = `https://api.github.com/repos/${C.owner}/${C.repo}`;
  const $ = (id) => document.getElementById(id);

  // ---------- stockage local (peut être indisponible) ----------
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
    del: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  };

  let token = store.get('maison.token');
  let tasks = null;
  let lead = 14;
  let vapidKey = store.get('maison.vapid');

  // ---------- dates 'YYYY-MM-DD' ----------
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: C.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const toUtc = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / 86400000);
  const addMonths = (iso, months) => {
    const [y, m, d] = iso.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1 + months, 1));
    const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(d, last));
    return t.toISOString().slice(0, 10);
  };
  const fr = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

  // ---------- GitHub ----------
  const utf8ToB64 = (s) => { let bin = ''; new TextEncoder().encode(s).forEach((b) => { bin += String.fromCharCode(b); }); return btoa(bin); };
  const b64ToUtf8 = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  async function gh(path, opts = {}) {
    const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (opts.body) headers['Content-Type'] = 'application/json';
    const res = await fetch(API + path, { ...opts, headers, cache: 'no-store' });
    if (!res.ok) { const e = new Error(`GitHub ${res.status}`); e.status = res.status; throw e; }
    return res.status === 204 ? null : res.json();
  }
  async function readJson(path) {
    try {
      const r = await gh(`/contents/${path}?ref=${C.branch}`);
      return { data: JSON.parse(b64ToUtf8(r.content)), sha: r.sha };
    } catch (e) {
      if (e.status === 404) return { data: null, sha: undefined };
      throw e;
    }
  }
  // Lit, modifie, écrit ; recommence si le fichier a changé entre-temps.
  async function updateJson(path, mutate, message) {
    for (let i = 0; i < 3; i++) {
      const { data, sha } = await readJson(path);
      const next = mutate(data);
      try {
        await gh(`/contents/${path}`, {
          method: 'PUT',
          body: JSON.stringify({ message, content: utf8ToB64(JSON.stringify(next, null, 2) + '\n'), sha, branch: C.branch }),
        });
        return next;
      } catch (e) {
        if (e.status !== 409 && e.status !== 422) throw e;
      }
    }
    throw new Error('Le fichier change trop souvent, réessaie.');
  }

  // ---------- messages ----------
  function say(text, isError = false) {
    const m = $('msg');
    m.textContent = text || '';
    m.className = isError ? 'error' : '';
  }
  function explain(e) {
    if (e.status === 401) return 'Jeton refusé ou expiré : Réglages → Changer de jeton.';
    if (e.status === 403) return "Le jeton n'a pas les droits nécessaires.";
    if (e.status === 404) return 'Repo introuvable avec ce jeton (vérifie qu\'il donne accès à maison-app-private).';
    if (!navigator.onLine || e instanceof TypeError) return 'Hors ligne : affichage de la dernière version connue.';
    return e.message;
  }

  // ---------- affichage ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function statusOf(t, now) {
    const d = daysBetween(now, t.due);
    if (d < 0) return { cls: 'late', label: `En retard de ${plural(-d, 'jour')}`, d };
    if (d === 0) return { cls: 'late', label: "Aujourd'hui", d };
    if (d <= lead) return { cls: 'soon', label: `Dans ${plural(d, 'jour')}`, d };
    if (d < 60) return { cls: 'ok', label: `Dans ${plural(d, 'jour')}`, d };
    return { cls: 'ok', label: `Dans ${Math.round(d / 30.4)} mois`, d };
  }

  function render() {
    const list = $('list');
    if (!tasks) { list.innerHTML = ''; return; }
    const now = today();
    const items = [...tasks].sort((a, b) => a.due.localeCompare(b.due)).map((t) => ({ t, s: statusOf(t, now) }));
    const urgent = items.filter((x) => x.s.d <= lead);
    const later = items.filter((x) => x.s.d > lead);

    const card = ({ t, s }) => `
      <article class="task ${s.cls}" data-id="${esc(t.id)}">
        <div class="row">
          <div class="info">
            <h3>${esc(t.name)}</h3>
            <div class="meta">${esc(t.category || '')}${t.category ? ' · ' : ''}${fr(t.due)} · tous les ${esc(t.intervalMonths)} mois</div>
            <div class="meta">${t.lastDone ? `Dernière fois le ${fr(t.lastDone)}` : 'Jamais enregistré'}</div>
          </div>
          <div class="side">
            <span class="chip">${esc(s.label)}</span>
            <button class="done-btn" data-action="open">Fait</button>
          </div>
        </div>
        <div class="confirm" hidden>
          <label>Fait le <input type="date" value="${now}" max="${now}"></label>
          <button class="primary" data-action="confirm">Confirmer</button>
          <button data-action="cancel">Annuler</button>
        </div>
      </article>`;

    list.innerHTML =
      (urgent.length ? `<div class="group-title">À faire</div>${urgent.map(card).join('')}` : '') +
      (later.length ? `<div class="group-title">Plus tard</div>${later.map(card).join('')}` : '') +
      (items.length ? '' : '<p class="empty">Aucune tâche.</p>');

    const late = items.filter((x) => x.s.d <= 0).length;
    if ('setAppBadge' in navigator) {
      (late ? navigator.setAppBadge(late) : navigator.clearAppBadge()).catch(() => {});
    }
  }

  async function load() {
    const btn = $('refresh');
    btn.classList.add('spin');
    try {
      const { data } = await readJson(C.tasksPath);
      if (!data) throw Object.assign(new Error('tasks.json introuvable'), { status: 404 });
      tasks = data.tasks || [];
      lead = data.reminders?.leadDays ?? 14;
      store.set('maison.cache', JSON.stringify(data));
      $('updated').textContent = `Données à jour : ${new Date().toLocaleString('fr-BE')}`;
      say('');
    } catch (e) {
      const cached = store.get('maison.cache');
      if (cached) { const d = JSON.parse(cached); tasks = d.tasks; lead = d.reminders?.leadDays ?? 14; }
      say(explain(e), true);
      if (e.status === 401) showSetup();
    } finally {
      btn.classList.remove('spin');
      render();
    }
  }

  async function markDone(id, date) {
    let doneTask = null;
    const next = await updateJson(C.tasksPath, (data) => {
      const t = data.tasks.find((x) => x.id === id);
      if (!t) throw new Error('Tâche introuvable');
      t.lastDone = date;
      t.due = addMonths(date, t.intervalMonths);
      doneTask = t;
      return data;
    }, `App : ${id} fait le ${date}`);
    tasks = next.tasks;
    store.set('maison.cache', JSON.stringify(next));
    render();
    say(`« ${doneTask.name} » enregistré. Prochaine fois : ${fr(doneTask.due)}.`);
  }

  $('list').addEventListener('click', async (ev) => {
    const btn = ev.target.closest('button[data-action]');
    if (!btn) return;
    const card = btn.closest('.task');
    const confirm = card.querySelector('.confirm');
    const action = btn.dataset.action;
    if (action === 'open') { confirm.hidden = false; btn.hidden = true; return; }
    if (action === 'cancel') { confirm.hidden = true; card.querySelector('[data-action=open]').hidden = false; return; }
    if (action === 'confirm') {
      const date = confirm.querySelector('input').value || today();
      if (date > today()) { say('La date ne peut pas être dans le futur.', true); return; }
      btn.disabled = true;
      say('Enregistrement…');
      try { await markDone(card.dataset.id, date); } catch (e) { say(explain(e), true); btn.disabled = false; }
    }
  });

  // ---------- notifications ----------
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const urlB64ToUint8 = (b64) => {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  };
  const sameKey = (sub, key) => {
    const a = sub.options && sub.options.applicationServerKey;
    if (!a) return true;
    const x = new Uint8Array(a); const y = urlB64ToUint8(key);
    return x.length === y.length && x.every((v, i) => v === y[i]);
  };

  async function fetchVapid() {
    try {
      const { data } = await readJson(C.vapidPath);
      if (data && data.publicKey) { vapidKey = data.publicKey; store.set('maison.vapid', vapidKey); }
    } catch { /* hors ligne : on garde la clé connue */ }
  }

  async function refreshNotifStatus() {
    const status = $('notif-status');
    const enable = $('enable-notif');
    if (!pushSupported) {
      status.textContent = isIOS && !standalone
        ? "Notifications disponibles une fois l'app installée sur l'écran d'accueil."
        : 'Ce navigateur ne gère pas les notifications push.';
      enable.disabled = true;
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (Notification.permission === 'denied') {
      status.textContent = "Notifications refusées : réactive-les dans Réglages iOS → Notifications → Maison.";
      enable.disabled = true;
    } else if (sub && Notification.permission === 'granted') {
      status.textContent = 'Notifications activées sur cet appareil.';
      enable.textContent = 'Réenregistrer cet appareil';
      enable.disabled = false;
    } else {
      status.textContent = 'Notifications pas encore activées sur cet appareil.';
      enable.disabled = false;
    }
  }

  $('enable-notif').addEventListener('click', async () => {
    if (!pushSupported) return;
    // Demande d'autorisation en premier, pendant le geste de l'utilisateur (exigence iOS).
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { say('Autorisation refusée.', true); refreshNotifStatus(); return; }
    try {
      if (!vapidKey) await fetchVapid();
      if (!vapidKey) {
        say("Clé de notification absente : lance d'abord le workflow « Rappels maison » dans le repo privé.", true);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sameKey(sub, vapidKey)) { await sub.unsubscribe(); sub = null; }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(vapidKey) });
      const json = sub.toJSON();
      const device = isIOS ? 'iPhone' : (navigator.userAgentData?.platform || 'navigateur');
      say('Enregistrement de cet appareil…');
      await updateJson(C.subsPath, (list) => {
        const arr = Array.isArray(list) ? list.filter((s) => s.endpoint !== json.endpoint) : [];
        arr.push({ endpoint: json.endpoint, keys: json.keys, device, addedAt: today() });
        return arr;
      }, `App : abonnement aux notifications (${device})`);
      say('Notifications activées.');
    } catch (e) {
      say(explain(e), true);
    }
    refreshNotifStatus();
  });

  $('test-notif').addEventListener('click', async () => {
    say('Demande de test envoyée…');
    try {
      await gh(`/actions/workflows/${C.workflow}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: C.branch, inputs: { test: 'true' } }) });
      say('Test lancé : la notification arrive en général en moins de 2 minutes.');
    } catch (e) {
      if (e.status === 403 || e.status === 404) {
        say("Le jeton n'a pas le droit « Actions : écriture ». Lance le test depuis GitHub : Actions → Rappels maison → Run workflow (cocher test).", true);
      } else say(explain(e), true);
    }
  });

  // ---------- jeton ----------
  function showSetup() {
    $('setup').hidden = false;
    $('settings').hidden = true;
    $('list').innerHTML = '';
  }
  function showApp() {
    $('setup').hidden = true;
    $('settings').hidden = false;
  }

  $('setup-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    token = $('token').value.trim();
    if (!token) return;
    say('Vérification du jeton…');
    try {
      await gh(`/contents/${C.tasksPath}?ref=${C.branch}`);
      store.set('maison.token', token);
      $('token').value = '';
      showApp();
      await load();
      fetchVapid();
      refreshNotifStatus();
    } catch (e) {
      token = null;
      say(e.status === 401 ? 'Jeton refusé : vérifie-le et réessaie.' : explain(e), true);
    }
  });

  $('change-token').addEventListener('click', () => {
    store.del('maison.token');
    token = null;
    tasks = null;
    say('');
    showSetup();
  });

  $('refresh').addEventListener('click', () => { if (token) load(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && token) load(); });

  // ---------- démarrage ----------
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (isIOS && !standalone) $('install-hint').hidden = false;

  if (!token) {
    showSetup();
  } else {
    showApp();
    const cached = store.get('maison.cache');
    if (cached) { const d = JSON.parse(cached); tasks = d.tasks; lead = d.reminders?.leadDays ?? 14; render(); }
    load();
    fetchVapid();
    refreshNotifStatus();
  }
})();
