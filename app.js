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
  let doc = null; // contenu de tasks.json
  let vapidKey = store.get('maison.vapid');
  let current = null; // tâche ouverte dans la feuille

  // ---------- dates 'YYYY-MM-DD' ----------
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: C.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const toUtc = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / 86400000);
  const shiftDays = (iso, n) => new Date(toUtc(iso) + n * 86400000).toISOString().slice(0, 10);
  const addMonths = (iso, months) => {
    const [y, m, d] = iso.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1 + months, 1));
    const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(d, last));
    return t.toISOString().slice(0, 10);
  };
  const firstOf = (txt) => txt.replace(/^1 /, '1er ');
  const longDate = (iso) => firstOf(new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(toUtc(iso))));
  const shortDate = (iso) => firstOf(new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(toUtc(iso))));
  const plural = (n, w, p) => `${n} ${n > 1 ? (p || w + 's') : w}`;
  const every = (m) => (m % 12 === 0 ? (m === 12 ? 'Tous les ans' : `Tous les ${m / 12} ans`) : `Tous les ${m} mois`);

  // ---------- catégories : icône et teinte ----------
  const ICONS = {
    drop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.8c-.3 0-.6.1-.8.4C8.5 6.6 5.5 10.6 5.5 14a6.5 6.5 0 0 0 13 0c0-3.4-3-7.4-5.7-10.8-.2-.3-.5-.4-.8-.4Z"/></svg>',
    waves: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M3 8.5c1.5 0 1.5-1.4 3-1.4s1.5 1.4 3 1.4 1.5-1.4 3-1.4 1.5 1.4 3 1.4 1.5-1.4 3-1.4 1.5 1.4 3 1.4M3 13c1.5 0 1.5-1.4 3-1.4S7.5 13 9 13s1.5-1.4 3-1.4 1.5 1.4 3 1.4 1.5-1.4 3-1.4S19.5 13 21 13M3 17.5c1.5 0 1.5-1.4 3-1.4s1.5 1.4 3 1.4 1.5-1.4 3-1.4 1.5 1.4 3 1.4 1.5-1.4 3-1.4 1.5 1.4 3 1.4"/></svg>',
    shoe: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3.6 7.2c.4-.2.9-.1 1.2.2l1.9 1.8 2.2-1.4c.7-.4 1.6-.2 2 .5l2.1 3.2 4.6 1c1.5.3 2.4 1.6 2.4 3V17H2.5v-8c0-.8.4-1.5 1.1-1.8ZM2.5 18.2h19v.6c0 .6-.5 1.2-1.2 1.2H3.7c-.7 0-1.2-.6-1.2-1.2v-.6Z"/></svg>',
    key: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="8.5" cy="8.5" r="4.6"/><path d="M11.8 11.8 20.2 20.2M16.3 16.3l2.1-2.1M18.6 18.6l1.6-1.6"/></g></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="m5.5 12.5 4.2 4.2 8.8-9.4"/></svg>',
  };
  const CATEGORIES = {
    'eau de pluie': { icon: 'drop', tint: '#1f7ae0' },
    piscine: { icon: 'waves', tint: '#14998f' },
    sport: { icon: 'shoe', tint: '#f0651f' },
    app: { icon: 'key', tint: '#8a63d2' },
  };
  const catOf = (t) => CATEGORIES[(t.category || '').toLowerCase()] || { icon: 'check', tint: '#8e8e93' };
  const tileHtml = (t) => { const c = catOf(t); return `<span class="tile" style="--tile:${c.tint}">${ICONS[c.icon]}</span>`; };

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
    throw new Error('Le fichier a changé pendant l\'enregistrement. Réessaie.');
  }
  function explain(e) {
    if (e.status === 401) return 'Jeton refusé ou expiré. Reconnecte-toi depuis les réglages.';
    if (e.status === 403) return "Le jeton n'a pas les droits nécessaires.";
    if (e.status === 404) return "Repo introuvable avec ce jeton : vérifie qu'il donne accès à maison-app-private.";
    if (!navigator.onLine || e instanceof TypeError) return 'Hors ligne. Les données affichées sont les dernières connues.';
    return e.message;
  }

  // ---------- toast ----------
  let toastTimer = null;
  function toast(text, { action, onAction, error = false, duration = 5000 } = {}) {
    const el = $('toast');
    const btn = $('toast-action');
    $('toast-text').textContent = text;
    el.classList.toggle('error', error);
    btn.hidden = !action;
    btn.textContent = action || '';
    btn.onclick = action ? () => { hideToast(); onAction(); } : null;
    el.hidden = false;
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, duration);
  }
  function hideToast() { $('toast').hidden = true; }

  // ---------- rendu ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const leadDays = () => doc?.reminders?.leadDays ?? 14;

  function statusOf(t, now) {
    const d = daysBetween(now, t.due);
    if (d < 0) return { cls: 'late', text: `En retard de ${plural(-d, 'jour')}`, d };
    if (d === 0) return { cls: 'late', text: "À faire aujourd'hui", d };
    if (d <= leadDays()) return { cls: 'soon', text: `Dans ${plural(d, 'jour')}`, d };
    return { cls: '', text: `Avant le ${shortDate(t.due)}`, d };
  }
  const relative = (d) => (d < 45 ? plural(d, 'jour') : d < 365 * 1.5 ? `${Math.round(d / 30.44)} mois` : plural(Math.round(d / 365.25), 'an'));

  function ring(t, s, now) {
    const start = t.lastDone || addMonths(t.due, -t.intervalMonths);
    const span = Math.max(1, daysBetween(start, t.due));
    // Comme un minuteur : l'arc se vide à l'approche de l'échéance ; en retard, cercle plein en rouge.
    const remaining = s.d <= 0 ? 1 : Math.min(1, Math.max(0.02, s.d / span));
    const r = 46; const circ = 2 * Math.PI * r;
    const num = String(Math.abs(s.d));
    const n = Math.abs(s.d);
    const unit = s.d < 0 ? `${n > 1 ? 'jours' : 'jour'}<br>de retard` : s.d === 0 ? "aujourd'hui" : `${n > 1 ? 'jours' : 'jour'}<br>${n > 1 ? 'restants' : 'restant'}`;
    return `
      <div class="ring ${s.cls}" role="img" aria-label="${esc(s.text)}">
        <svg viewBox="0 0 112 112"><circle class="track" cx="56" cy="56" r="${r}"/>
          <circle class="bar" cx="56" cy="56" r="${r}" stroke-dasharray="${circ}" stroke-dashoffset="${circ}" data-offset="${circ * (1 - remaining)}"/></svg>
        <div class="ring-label"><span class="ring-num">${num}</span><span class="ring-unit">${unit}</span></div>
      </div>`;
  }

  function render() {
    const hero = $('hero');
    const list = $('list');
    if (!doc) { hero.innerHTML = ''; list.innerHTML = ''; return; }
    const now = today();
    const items = [...(doc.tasks || [])].sort((a, b) => a.due.localeCompare(b.due)).map((t) => ({ t, s: statusOf(t, now) }));

    if (!items.length) {
      hero.innerHTML = '<p class="empty">Aucune tâche pour l\'instant. Demande à Claude d\'en ajouter une.</p>';
      list.innerHTML = '';
      $('upcoming-header').hidden = true;
      return;
    }

    const [first, ...rest] = items;
    const { t, s } = first;
    hero.innerHTML = `
      <div class="hero-top">
        ${ring(t, s, now)}
        <div>
          <p class="hero-kicker">${tileHtml(t)}<span>${esc(t.category || 'Prochaine échéance')}</span></p>
          <h2 class="hero-name">${esc(t.name)}</h2>
          <p class="hero-when ${s.cls}">${s.cls ? esc(s.text) : `Avant le ${esc(longDate(t.due))}`}</p>
        </div>
      </div>
      <button class="btn btn-primary btn-block" data-open="${esc(t.id)}">Marquer comme fait</button>`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const bar = hero.querySelector('.bar');
      if (bar) bar.style.strokeDashoffset = bar.dataset.offset;
    }));

    $('upcoming-header').hidden = rest.length === 0;
    list.innerHTML = rest.map(({ t: x, s: st }) => `
      <li class="row">
        <button class="row-link" data-open="${esc(x.id)}">
          ${tileHtml(x)}
          <span class="row-main">
            <span class="row-title">${esc(x.name)}</span>
            <span class="row-sub ${st.cls}">${esc(st.text)}</span>
          </span>
          ${st.cls ? '' : `<span class="row-value">${relative(st.d)}</span>`}
          <svg class="chevron" width="8" height="14" viewBox="0 0 8 14" aria-hidden="true"><path d="m1 1 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </li>`).join('');

    const late = items.filter((x) => x.s.d <= 0).length;
    if ('setAppBadge' in navigator) (late ? navigator.setAppBadge(late) : navigator.clearAppBadge()).catch(() => {});
  }

  function setStatus(text, isError = false) {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('error', isError);
  }

  async function load() {
    try {
      const { data } = await readJson(C.tasksPath);
      if (!data) throw Object.assign(new Error('tasks.json introuvable'), { status: 404 });
      doc = data;
      store.set('maison.cache', JSON.stringify(doc));
      const time = new Intl.DateTimeFormat('fr-BE', { hour: '2-digit', minute: '2-digit' }).format(new Date());
      setStatus(`Mis à jour à ${time}`);
      $('updated').textContent = `Données lues à ${time}.`;
    } catch (e) {
      setStatus(explain(e), true);
      if (e.status === 401) { signOut(); $('setup-error').textContent = explain(e); }
    }
    render();
  }

  // ---------- feuille « marquer comme fait » ----------
  const sheet = $('task-sheet');
  const otherDate = $('other-date');

  function openTask(id) {
    const t = doc.tasks.find((x) => x.id === id);
    if (!t) return;
    current = t;
    const c = catOf(t);
    const tile = $('sheet-tile');
    tile.style.setProperty('--tile', c.tint);
    tile.innerHTML = ICONS[c.icon];
    $('sheet-title').textContent = t.name;
    $('sheet-sub').textContent = statusOf(t, today()).text;
    $('sheet-facts').innerHTML = `
      <div><dt>Échéance</dt><dd>${esc(longDate(t.due))}</dd></div>
      <div><dt>Dernière fois</dt><dd>${t.lastDone ? esc(longDate(t.lastDone)) : 'Jamais'}</dd></div>
      <div><dt>Fréquence</dt><dd>${esc(every(t.intervalMonths))}</dd></div>`;
    sheet.querySelector('input[value=today]').checked = true;
    otherDate.hidden = true;
    otherDate.max = today();
    otherDate.value = today();
    $('sheet-done').disabled = false;
    sheet.returnValue = '';
    sheet.showModal();
  }

  sheet.addEventListener('change', (e) => {
    if (e.target.name === 'when') otherDate.hidden = e.target.value !== 'other';
  });
  // Toucher le fond ferme la feuille.
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close('cancel'); });
  $('settings-sheet').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  sheet.addEventListener('close', () => {
    if (sheet.returnValue !== 'done' || !current) return;
    const when = sheet.querySelector('input[name=when]:checked').value;
    const date = when === 'today' ? today() : when === 'yesterday' ? shiftDays(today(), -1) : (otherDate.value || today());
    if (date > today()) { toast('La date ne peut pas être dans le futur.', { error: true }); return; }
    markDone(current, date);
  });

  async function markDone(task, date) {
    const id = task.id;
    const before = { lastDone: task.lastDone, due: task.due };
    // Mise à jour immédiate à l'écran, puis enregistrement.
    task.lastDone = date;
    task.due = addMonths(date, task.intervalMonths);
    const next = task.due;
    render();
    try {
      doc = await updateJson(C.tasksPath, (data) => {
        const t = data.tasks.find((x) => x.id === id);
        if (!t) throw new Error('Tâche introuvable');
        t.lastDone = date; t.due = next;
        return data;
      }, `App : ${id} fait le ${date}`);
      store.set('maison.cache', JSON.stringify(doc));
      render();
      toast(`${task.name} : fait. Prochaine fois le ${shortDate(next)}.`, { action: 'Annuler', onAction: () => undo(id, task.name, before), duration: 6000 });
    } catch (e) {
      Object.assign(doc.tasks.find((x) => x.id === id) || {}, before);
      render();
      toast(`Pas enregistré. ${explain(e)}`, { error: true, duration: 7000 });
    }
  }

  async function undo(id, name, before) {
    try {
      doc = await updateJson(C.tasksPath, (data) => {
        const t = data.tasks.find((x) => x.id === id);
        if (t) Object.assign(t, before);
        return data;
      }, `App : annulation pour ${id}`);
      store.set('maison.cache', JSON.stringify(doc));
      render();
      toast(`${name} : annulé.`);
    } catch (e) {
      toast(`Annulation impossible. ${explain(e)}`, { error: true });
    }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (b) openTask(b.dataset.open);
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

  async function notifState() {
    if (!pushSupported) return isIOS && !standalone ? 'install' : 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return sub && Notification.permission === 'granted' ? 'on' : 'off';
  }

  async function refreshNotifUi() {
    const st = await notifState();
    const labels = { on: 'Activées', off: 'Désactivées', denied: 'Refusées', install: 'Indisponibles', unsupported: 'Indisponibles' };
    const help = {
      on: 'Tu reçois un rappel 14 jours avant chaque échéance, le jour même, puis tous les 3 jours en cas de retard.',
      off: 'Active-les pour recevoir les rappels sur cet appareil.',
      denied: 'Réactive-les dans Réglages iOS → Notifications → Maison.',
      install: "Ajoute d'abord l'app à l'écran d'accueil : Partager → Sur l'écran d'accueil.",
      unsupported: 'Ce navigateur ne gère pas les notifications push.',
    };
    $('notif-state').textContent = labels[st];
    $('notif-help').textContent = help[st];
    const enable = $('enable-notif');
    enable.disabled = st === 'denied' || st === 'install' || st === 'unsupported';
    enable.textContent = st === 'on' ? 'Réenregistrer cet appareil' : 'Activer les notifications';

    // Invitation contextuelle sur l'écran principal.
    const prompt = $('prompt');
    if (st === 'install') {
      prompt.innerHTML = "<p><strong>Installe l'app pour les rappels</strong>Partager → Sur l'écran d'accueil, puis ouvre Maison depuis son icône.</p>";
      prompt.hidden = false;
    } else if (st === 'off') {
      prompt.innerHTML = '<p><strong>Active les rappels</strong>Un rappel 14 jours avant chaque échéance.</p><button class="btn btn-tinted" data-enable>Activer</button>';
      prompt.hidden = false;
    } else {
      prompt.hidden = true;
    }
  }

  async function enableNotifications() {
    if (!pushSupported) return;
    // La demande d'autorisation doit partir pendant le geste de l'utilisateur (exigence iOS).
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Notifications refusées.', { error: true }); refreshNotifUi(); return; }
    try {
      if (!vapidKey) await fetchVapid();
      if (!vapidKey) {
        toast('Clé de notification absente : lance une fois le workflow « Rappels maison » sur GitHub.', { error: true, duration: 8000 });
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sameKey(sub, vapidKey)) { await sub.unsubscribe(); sub = null; }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(vapidKey) });
      const json = sub.toJSON();
      const device = isIOS ? 'iPhone' : (navigator.userAgentData?.platform || 'navigateur');
      await updateJson(C.subsPath, (list) => {
        const arr = Array.isArray(list) ? list.filter((s) => s.endpoint !== json.endpoint) : [];
        arr.push({ endpoint: json.endpoint, keys: json.keys, device, addedAt: today() });
        return arr;
      }, `App : abonnement aux notifications (${device})`);
      toast('Rappels activés sur cet appareil.');
    } catch (e) {
      toast(`Activation impossible. ${explain(e)}`, { error: true });
    }
    refreshNotifUi();
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-enable]')) enableNotifications(); });
  $('enable-notif').addEventListener('click', enableNotifications);

  $('test-notif').addEventListener('click', async () => {
    try {
      await gh(`/actions/workflows/${C.workflow}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: C.branch, inputs: { test: 'true' } }) });
      toast('Test envoyé. La notification arrive en général en moins de 2 minutes.');
    } catch (e) {
      toast(e.status === 403 || e.status === 404
        ? "Le jeton n'a pas le droit Actions. Lance le test depuis GitHub : Actions → Rappels maison."
        : explain(e), { error: true, duration: 8000 });
    }
  });

  // ---------- réglages ----------
  $('open-settings').addEventListener('click', () => { refreshNotifUi(); $('settings-sheet').showModal(); });
  $('refresh').addEventListener('click', async () => { $('settings-sheet').close(); await load(); toast('Données actualisées.'); });
  $('change-token').addEventListener('click', () => { $('settings-sheet').close(); signOut(); });

  // ---------- connexion ----------
  function signOut() {
    store.del('maison.token');
    token = null; doc = null;
    $('app').hidden = true;
    $('setup').hidden = false;
  }
  function showApp() {
    $('setup').hidden = true;
    $('app').hidden = false;
  }

  $('setup-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter || ev.target.querySelector('button');
    token = $('token').value.trim();
    if (!token) return;
    btn.disabled = true;
    $('setup-error').textContent = '';
    try {
      await gh(`/contents/${C.tasksPath}?ref=${C.branch}`);
      store.set('maison.token', token);
      $('token').value = '';
      showApp();
      await load();
      fetchVapid();
      refreshNotifUi();
    } catch (e) {
      token = null;
      $('setup-error').textContent = e.status === 401 ? 'Jeton refusé : vérifie-le et réessaie.' : explain(e);
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- barre compacte au défilement ----------
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      $('navbar').classList.toggle('show', !entry.isIntersecting);
    }, { rootMargin: '-44px 0px 0px 0px' }).observe($('title-row'));
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden && token) { load(); refreshNotifUi(); } });

  // ---------- démarrage ----------
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  if (!token) {
    signOut();
  } else {
    showApp();
    const cached = store.get('maison.cache');
    if (cached) { try { doc = JSON.parse(cached); render(); } catch { /* cache illisible */ } }
    load();
    fetchVapid();
    refreshNotifUi();
  }
})();
