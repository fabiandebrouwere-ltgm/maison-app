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
  // Glyphes pleins, même graisse optique, dessinés sur une grille de 24 avec 2 px de marge.
  const ICONS = {
    drop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.6c.35 0 .68.16.9.44 2.9 3.62 5.85 7.7 5.85 11.21a6.75 6.75 0 0 1-13.5 0c0-3.5 2.95-7.59 5.85-11.21.22-.28.55-.44.9-.44Z"/><path fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.6" stroke-linecap="round" d="M9.2 14.6a3 3 0 0 0 2.4 2.7"/></svg>',
    waves: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M3 8c1.5 0 1.5-1.5 3-1.5S7.5 8 9 8s1.5-1.5 3-1.5S13.5 8 15 8s1.5-1.5 3-1.5S19.5 8 21 8M3 12.5c1.5 0 1.5-1.5 3-1.5s1.5 1.5 3 1.5 1.5-1.5 3-1.5 1.5 1.5 3 1.5 1.5-1.5 3-1.5 1.5 1.5 3 1.5M3 17c1.5 0 1.5-1.5 3-1.5S7.5 17 9 17s1.5-1.5 3-1.5 1.5 1.5 3 1.5 1.5-1.5 3-1.5S19.5 17 21 17"/></svg>',
    shoe: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4.2 6.6h2.2c.5 0 .9.3 1.1.8l.6 1.6 1.7-.9a1 1 0 0 1 1.3.4l.4.7 1.5-.8a1 1 0 0 1 1.3.4l.9 1.7 3.2 1c1.7.5 2.8 2 2.8 3.8v.6H2.7V8.1c0-.8.7-1.5 1.5-1.5Z"/><rect x="2.7" y="17.1" width="18.6" height="2.4" rx="1.2" fill="currentColor"/></svg>',
    key: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M8.5 3.5a5.25 5.25 0 0 1 4.95 7l7.2 7.2c.22.22.35.53.35.85v1.7c0 .41-.34.75-.75.75h-2.5a.75.75 0 0 1-.75-.75v-1.25H15.5a.75.75 0 0 1-.75-.75V17h-1.5l-2.73-2.73A5.25 5.25 0 1 1 8.5 3.5Zm-1 3.25a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="m5.5 12.5 4.2 4.2 8.8-9.4"/></svg>',
  };
  // Teintes accordées à la maison (ardoise, vert d'eau, brique, lavande grisée) ;
  // toutes ≥ 3,8:1 avec le glyphe blanc.
  const CATEGORIES = {
    'eau de pluie': { icon: 'drop', tint: '#3b78b8' },
    piscine: { icon: 'waves', tint: '#3f8f84' },
    sport: { icon: 'shoe', tint: '#c2622d' },
    app: { icon: 'key', tint: '#6d6488' },
  };
  const catOf = (t) => CATEGORIES[(t.category || '').toLowerCase()] || { icon: 'check', tint: '#8a8580' };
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
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function toast(text, { action, onAction, error = false, duration = 5000 } = {}) {
    const el = $('toast');
    const btn = $('toast-action');
    $('toast-text').textContent = text;
    el.classList.remove('leaving');
    el.classList.toggle('error', error);
    const check = el.querySelector('.toast-check');
    check.style.animation = 'none'; void check.getBoundingClientRect(); check.style.animation = '';
    btn.hidden = !action;
    btn.textContent = action || '';
    btn.onclick = action ? () => { hideToast(); onAction(); } : null;
    el.hidden = false;
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, duration);
  }
  function hideToast() {
    const el = $('toast');
    if (el.hidden) return;
    clearTimeout(toastTimer);
    if (reducedMotion()) { el.hidden = true; return; }
    el.classList.add('leaving');
    setTimeout(() => { if (el.classList.contains('leaving')) { el.hidden = true; el.classList.remove('leaving'); } }, 230);
  }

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

  let heroKey = null;
  function render({ animate = false } = {}) {
    const hero = $('hero');
    const list = $('list');
    // FLIP : positions des lignes avant le nouveau rendu
    const before = {};
    if (animate && !reducedMotion()) {
      document.querySelectorAll('[data-key]').forEach((el) => { before[el.dataset.key] = el.getBoundingClientRect().top; });
    }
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
      <button class="btn btn-primary btn-block" data-open="${esc(t.id)}"${saving.has(t.id) ? ' disabled' : ''}>Marquer comme fait</button>`;
    hero.dataset.key = t.id;
    const bar = hero.querySelector('.bar');
    const key = `${t.id}|${t.due}`;
    if (key === heroKey || reducedMotion()) {
      bar.style.transition = 'none';
      bar.style.strokeDashoffset = bar.dataset.offset;
    } else {
      // L'anneau se remplit seulement quand la tâche affichée change.
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.strokeDashoffset = bar.dataset.offset; }));
      if (heroKey && animate) { hero.classList.remove('swap'); void hero.offsetWidth; hero.classList.add('swap'); }
    }
    heroKey = key;

    $('upcoming-header').hidden = rest.length === 0;
    list.innerHTML = rest.map(({ t: x, s: st }) => `
      <li class="row" data-key="${esc(x.id)}">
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

    if (animate && !reducedMotion()) {
      list.querySelectorAll('[data-key]').forEach((el) => {
        const prev = before[el.dataset.key];
        if (prev === undefined) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' }); return; }
        const dy = prev - el.getBoundingClientRect().top;
        if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.25,1)' });
      });
    }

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

  // ---------- feuilles : ouverture, fermeture animée, glisser pour fermer ----------
  function openSheet(dlg) {
    dlg.classList.remove('closing', 'snap');
    dlg.style.transform = '';
    dlg.returnValue = '';
    document.documentElement.classList.add('locked');
    dlg.showModal();
  }
  function closeSheet(dlg, value = 'cancel') {
    if (!dlg.open || dlg.classList.contains('closing')) return;
    const done = () => { dlg.classList.remove('closing'); dlg.style.transform = ''; dlg.style.removeProperty('--drag'); dlg.close(value); };
    if (reducedMotion()) { done(); return; }
    dlg.classList.add('closing');
    dlg.addEventListener('animationend', done, { once: true });
    setTimeout(() => { if (dlg.open && dlg.classList.contains('closing')) done(); }, 400); // filet de sécurité
  }
  document.querySelectorAll('dialog.sheet').forEach((dlg) => {
    dlg.addEventListener('close', () => {
      if (!document.querySelector('dialog.sheet[open]')) document.documentElement.classList.remove('locked');
    });
    // Échap : même animation qu'un toucher sur Fermer
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(dlg); });
    // Toucher le fond
    dlg.addEventListener('click', (e) => { if (e.target === dlg) closeSheet(dlg); });
    // Boutons du formulaire : on anime avant de fermer
    dlg.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      closeSheet(dlg, (e.submitter && e.submitter.value) || 'cancel');
    });
    // Glisser vers le bas depuis la poignée ou l'en-tête
    let startY = null; let lastY = 0; let lastT = 0; let v = 0;
    const handles = dlg.querySelectorAll('.grabber, .sheet-head, .sheet-title');
    handles.forEach((h) => {
      h.addEventListener('pointerdown', (e) => {
        startY = e.clientY; lastY = e.clientY; lastT = e.timeStamp; v = 0;
        dlg.classList.add('dragging'); dlg.classList.remove('snap');
        h.setPointerCapture(e.pointerId);
      });
      h.addEventListener('pointermove', (e) => {
        if (startY === null) return;
        const dy = Math.max(0, e.clientY - startY);
        v = (e.clientY - lastY) / Math.max(1, e.timeStamp - lastT); lastY = e.clientY; lastT = e.timeStamp;
        dlg.style.transform = `translateY(${dy}px)`;
      });
      const end = (e) => {
        if (startY === null) return;
        const dy = Math.max(0, e.clientY - startY);
        startY = null;
        dlg.classList.remove('dragging');
        if (dy > 110 || (dy > 30 && v > 0.6)) {
          dlg.style.setProperty('--drag', `${dy}px`);
          closeSheet(dlg);
        } else {
          dlg.classList.add('snap');
          dlg.style.transform = '';
        }
      };
      h.addEventListener('pointerup', end);
      h.addEventListener('pointercancel', end);
    });
  });

  // ---------- feuille « marquer comme fait » ----------
  const sheet = $('task-sheet');
  const otherDate = $('other-date');
  const saving = new Set();
  const segmented = sheet.querySelector('.segmented');
  const setSeg = () => {
    const radios = [...sheet.querySelectorAll('input[name=when]')];
    segmented.style.setProperty('--i', String(radios.findIndex((r) => r.checked)));
  };

  function openTask(id) {
    const t = doc.tasks.find((x) => x.id === id);
    if (!t || saving.has(id)) return;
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
    setSeg();
    otherDate.hidden = true;
    otherDate.max = today();
    otherDate.value = today();
    $('sheet-done').disabled = false;
    openSheet(sheet);
  }

  sheet.addEventListener('change', (e) => {
    if (e.target.name !== 'when') return;
    setSeg();
    otherDate.hidden = e.target.value !== 'other';
    if (!otherDate.hidden) otherDate.focus({ preventScroll: true });
  });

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
    saving.add(id);
    render({ animate: true });
    try {
      doc = await updateJson(C.tasksPath, (data) => {
        const t = data.tasks.find((x) => x.id === id);
        if (!t) throw new Error('Tâche introuvable');
        t.lastDone = date; t.due = next;
        return data;
      }, `App : ${id} fait le ${date}`);
      saving.delete(id);
      store.set('maison.cache', JSON.stringify(doc));
      render();
      toast(`${task.name} : fait. Prochaine fois le ${shortDate(next)}.`, { action: 'Annuler', onAction: () => undo(id, task.name, before), duration: 6000 });
    } catch (e) {
      saving.delete(id);
      Object.assign(doc.tasks.find((x) => x.id === id) || {}, before);
      render({ animate: true });
      toast(`Pas enregistré. ${explain(e)}`, { error: true, duration: 7000 });
    }
  }

  async function undo(id, name, before) {
    saving.add(id);
    try {
      doc = await updateJson(C.tasksPath, (data) => {
        const t = data.tasks.find((x) => x.id === id);
        if (t) Object.assign(t, before);
        return data;
      }, `App : annulation pour ${id}`);
      saving.delete(id);
      store.set('maison.cache', JSON.stringify(doc));
      render({ animate: true });
      toast(`${name} : annulé.`);
    } catch (e) {
      saving.delete(id);
      render();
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
    } else if (!prompt.hidden) {
      if (reducedMotion()) { prompt.hidden = true; return; }
      prompt.classList.add('leaving');
      setTimeout(() => { prompt.hidden = true; prompt.classList.remove('leaving'); }, 210);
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
  document.querySelectorAll('[data-settings]').forEach((b) => b.addEventListener('click', () => { refreshNotifUi(); openSheet($('settings-sheet')); }));
  $('refresh').addEventListener('click', async () => { closeSheet($('settings-sheet')); await load(); toast('Données actualisées.'); });
  $('change-token').addEventListener('click', () => { closeSheet($('settings-sheet')); signOut(); });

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
      const show = !entry.isIntersecting;
      $('navbar').classList.toggle('show', show);
      $('navbar').querySelector('button').tabIndex = show ? 0 : -1;
    }, { rootMargin: '-44px 0px 0px 0px' }).observe($('title-row'));
  }

  // iOS n'applique :active qu'avec un écouteur tactile.
  document.addEventListener('touchstart', () => {}, { passive: true });

  // ---------- tirer pour actualiser ----------
  (() => {
    const ptr = $('ptr');
    const TRIGGER = 72;
    let y0 = null; let pull = 0; let busy = false;
    const set = (p) => {
      ptr.style.setProperty('--pull', `${Math.min(p, 110) * 0.6 - 40}px`);
      ptr.style.setProperty('--pull-o', String(Math.min(1, p / TRIGGER)));
      ptr.style.setProperty('--pull-r', `${p * 3}deg`);
    };
    window.addEventListener('touchstart', (e) => {
      if (busy || window.scrollY > 0 || $('app').hidden || document.querySelector('dialog[open]')) return;
      y0 = e.touches[0].clientY; pull = 0; ptr.classList.remove('back');
    }, { passive: true });
    window.addEventListener('touchmove', (e) => {
      if (y0 === null) return;
      pull = Math.max(0, (e.touches[0].clientY - y0) * 0.55);
      set(pull);
    }, { passive: true });
    window.addEventListener('touchend', async () => {
      if (y0 === null) return;
      y0 = null;
      ptr.classList.add('back');
      if (pull < TRIGGER) { set(0); return; }
      busy = true;
      ptr.classList.add('loading');
      ptr.style.setProperty('--pull', '20px');
      ptr.style.setProperty('--pull-o', '1');
      await load();
      ptr.classList.remove('loading');
      set(0);
      busy = false;
    });
  })();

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
