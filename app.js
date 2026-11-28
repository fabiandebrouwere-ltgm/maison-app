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
  const weekdayOf = (iso) => new Date(toUtc(iso)).getUTCDay(); // 0 = dimanche
  // Tâche hebdomadaire : une échéance passée sans être cochée glisse à la semaine suivante.
  const weeklyDue = (due, ref) => { let d = due; while (d < ref) d = shiftDays(d, 7); return d; };
  const isWeekly = (t) => t.recurrence === 'weekly';
  const nextDue = (t, date) => (isWeekly(t) ? shiftDays(weeklyDue(t.due, date), 7) : addMonths(date, t.intervalMonths));
  const fmt = (iso, opts) => new Intl.DateTimeFormat('fr-BE', { ...opts, timeZone: 'UTC' }).format(new Date(toUtc(iso)));
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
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
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M8.2 7V6.3a3.8 3.8 0 0 1 7.6 0V7h2.1c.8 0 1.4.6 1.5 1.4l.9 11.1c.1.9-.6 1.6-1.5 1.6H5.2c-.9 0-1.6-.7-1.5-1.6l.9-11.1C4.7 7.6 5.3 7 6.1 7h2.1Zm1.8 0h4V6.3a2 2 0 1 0-4 0V7Zm-.9 3.3a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Zm5.8 0a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z"/></svg>',
  };
  // Teintes accordées à la maison (ardoise, vert d'eau, brique, lavande grisée) ;
  // toutes ≥ 3,8:1 avec le glyphe blanc.
  const CATEGORIES = {
    'eau de pluie': { icon: 'drop', tint: '#3b78b8' },
    piscine: { icon: 'waves', tint: '#3f8f84' },
    sport: { icon: 'shoe', tint: '#c2622d' },
    app: { icon: 'key', tint: '#6d6488' },
    repas: { icon: 'bag', tint: '#14804a' },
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
    const items = (doc.tasks || []).filter((x) => !isWeekly(x)).sort((a, b) => a.due.localeCompare(b.due)).map((t) => ({ t, s: statusOf(t, now) }));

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

    const fbUrgent = foodbagState()?.urgent ? 1 : 0;
    const late = items.filter((x) => x.s.d <= 0).length + fbUrgent;
    if ('setAppBadge' in navigator) (late ? navigator.setAppBadge(late) : navigator.clearAppBadge()).catch(() => {});
    renderFoodbag();
  }

  function setStatus(text, isError = false) {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('error', isError);
  }

  async function load() {
    try {
      const [{ data }, m] = await Promise.all([readJson(C.tasksPath), readJson(C.mealsPath)]);
      if (!data) throw Object.assign(new Error('tasks.json introuvable'), { status: 404 });
      doc = data;
      store.set('maison.cache', JSON.stringify(doc));
      mergeMeals(m.data);
      const time = new Intl.DateTimeFormat('fr-BE', { hour: '2-digit', minute: '2-digit' }).format(new Date());
      setStatus(`Mis à jour à ${time}`);
      $('updated').textContent = `Données lues à ${time}.`;
    } catch (e) {
      setStatus(explain(e), true);
      if (e.status === 401) { signOut(); $('setup-error').textContent = explain(e); }
    }
    render();
    renderMeals();
    renderStats();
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
    const next = nextDue(task, date);
    task.lastDone = date;
    task.due = next;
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
      toast(isWeekly(task) ? `${task.name} : fait. Prochaine commande avant le ${shortDate(next)}.` : `${task.name} : fait. Prochaine fois le ${shortDate(next)}.`, { action: 'Annuler', onAction: () => undo(id, task.name, before), duration: 6000 });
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

  // ---------- Foodbag ----------
  function foodbagState() {
    const t = doc?.tasks?.find((x) => isWeekly(x));
    if (!t) return null;
    const now = today();
    const due = weeklyDue(t.due, now);
    const d = daysBetween(now, due);
    const done = d >= 7; // déjà cochée pour l'échéance en cours
    return { t, due, d, done, urgent: !done && d <= 1 };
  }

  function renderFoodbag() {
    const card = $('foodbag-card');
    const st = foodbagState();
    $('repas-dot').hidden = !(st && st.urgent);
    if (!st) { card.hidden = true; return; }
    card.hidden = false;
    const { t, due, d, done } = st;
    const dayFr = (iso) => fmt(iso, { weekday: 'long', day: 'numeric', month: 'short' }).replace(/(^|\s)1 /, '$11er ');
    let sub; let cls = '';
    if (done) sub = `Prochaine commande avant le ${dayFr(due)} soir`;
    else if (d === 0) { sub = 'À commander avant ce soir'; cls = 'late'; }
    else if (d === 1) { sub = 'À commander avant demain soir'; cls = 'soon'; }
    else sub = `Avant le ${dayFr(due)} soir`;
    card.innerHTML = `
      <span class="tile">${ICONS.bag}</span>
      <div class="fb-main">
        <p class="fb-title">${esc(t.name)}</p>
        <p class="fb-sub ${cls}">${esc(sub)}</p>
      </div>
      ${done
        ? '<span class="fb-done"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>Commandé</span>'
        : `<button class="btn btn-fb" data-foodbag ${saving.has(t.id) ? 'disabled' : ''}>Commandé</button>`}`;
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-foodbag]')) return;
    const st = foodbagState();
    if (st && !st.done && !saving.has(st.t.id)) markDone(st.t, today());
  });

  // ---------- Repas ----------
  const MEALS = [['breakfast', 'Petit-déj'], ['lunch', 'Midi'], ['dinner', 'Soir']];
  const BY = { me: 'Moi', other: 'Autre', na: 'N.A.' };
  let meals = { version: 1, days: {} };
  try { const c = JSON.parse(store.get('maison.meals') || 'null'); if (c && c.days) meals = c; } catch { /* cache illisible */ }
  let selDate = today();
  const pendingDays = new Set();
  let saveTimer = null;

  function mergeMeals(remote) {
    const days = { ...((remote && remote.days) || {}) };
    for (const d of pendingDays) { if (meals.days[d]) days[d] = meals.days[d]; else delete days[d]; } // les saisies non envoyées gardent la main
    meals = { version: 1, ...(remote || {}), days };
    store.set('maison.meals', JSON.stringify(meals));
  }

  const mondayOf = (iso) => shiftDays(iso, -((weekdayOf(iso) + 6) % 7));

  function dayLabel(iso) {
    const now = today();
    if (iso === now) return "Aujourd'hui";
    if (iso === shiftDays(now, -1)) return 'Hier';
    return cap(firstOf(fmt(iso, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^(\S+) 1 /, '$1 1er ')));
  }

  function renderWeek() {
    const now = today();
    const mon = mondayOf(selDate);
    const sun = shiftDays(mon, 6);
    const sameMonth = mon.slice(5, 7) === sun.slice(5, 7);
    $('week-label').textContent = sameMonth
      ? `${fmt(mon, { day: 'numeric' })} – ${fmt(sun, { day: 'numeric', month: 'long' })}`
      : `${fmt(mon, { day: 'numeric', month: 'short' })} – ${fmt(sun, { day: 'numeric', month: 'short' })}`;
    $('week-next').disabled = shiftDays(mon, 7) > now;
    const letters = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
    $('week-days').innerHTML = letters.map((l, i) => {
      const d = shiftDays(mon, i);
      const day = meals.days[d] || {};
      const dots = MEALS.map(([k]) => { const m = day[k]; return `<span class="dot${m ? ` ${m.by}` : ''}${m && m.foodbag ? ' fb' : ''}"></span>`; }).join('');
      const full = fmt(d, { weekday: 'long', day: 'numeric', month: 'long' });
      return `<button class="day${d === now ? ' today' : ''}" role="tab" data-day="${d}" aria-selected="${d === selDate}" aria-label="${esc(full)}" ${d > now ? 'disabled' : ''}>
        <span class="day-letter" aria-hidden="true">${l}</span><span class="day-num">${Number(d.slice(8))}</span><span class="day-dots" aria-hidden="true">${dots}</span></button>`;
    }).join('');
  }

  function renderMeals() {
    if (!$('meals')) return;
    renderWeek();
    $('day-title').innerHTML = `${esc(dayLabel(selDate))}<span class="save-state" id="save-state"></span>`;
    const day = meals.days[selDate] || {};
    $('meals').innerHTML = MEALS.map(([k, label]) => {
      const m = day[k];
      const fb = !!(m && m.foodbag);
      return `<li class="meal${fb ? ' is-fb' : ''}" data-meal="${k}">
        <div class="meal-head">
          <span class="meal-name">${label}</span>
          <button class="chip" data-fb aria-pressed="${fb}" ${m && m.by === 'na' ? 'disabled' : ''} aria-label="${label} : repas Foodbag">${ICONS.bag}Foodbag</button>
        </div>
        <div class="choice" role="group" aria-label="Qui a préparé : ${label}">
          ${Object.entries(BY).map(([by, txt]) => `<button data-by="${by}" aria-pressed="${!!m && m.by === by}" aria-label="${by === 'other' ? "Quelqu'un d'autre" : by === 'na' ? 'N.A., resto ou invité' : 'Moi'}">${txt}</button>`).join('')}
        </div>
      </li>`;
    }).join('');
  }

  function setMeal(meal, change) {
    const day = { ...(meals.days[selDate] || {}) };
    const cur = day[meal];
    const next = change(cur);
    if (next) day[meal] = next; else delete day[meal];
    if (Object.keys(day).length) meals.days[selDate] = day; else delete meals.days[selDate];
    store.set('maison.meals', JSON.stringify(meals));
    pendingDays.add(selDate);
    renderMeals();
    renderStats();
    scheduleSave();
  }

  $('meals').addEventListener('click', (e) => {
    const row = e.target.closest('[data-meal]');
    if (!row) return;
    const meal = row.dataset.meal;
    const byBtn = e.target.closest('[data-by]');
    if (byBtn) {
      const by = byBtn.dataset.by;
      // Toucher le choix déjà sélectionné l'efface.
      setMeal(meal, (cur) => (cur && cur.by === by ? null : { by, ...(by !== 'na' && cur && cur.foodbag ? { foodbag: true } : {}) }));
      return;
    }
    if (e.target.closest('[data-fb]')) {
      // Foodbag sans choix préalable : on suppose « Moi », le cas le plus courant.
      setMeal(meal, (cur) => {
        if (cur && cur.by === 'na') return cur;
        const by = cur ? cur.by : 'me';
        return cur && cur.foodbag ? { by } : { by, foodbag: true };
      });
    }
  });

  $('week-days').addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b || b.disabled) return;
    selDate = b.dataset.day;
    renderMeals();
  });
  $('week-prev').addEventListener('click', () => { selDate = shiftDays(selDate, -7); renderMeals(); });
  $('week-next').addEventListener('click', () => {
    const n = shiftDays(selDate, 7);
    selDate = n > today() ? today() : n;
    renderMeals();
  });

  function setSaveState(text) {
    const el = $('save-state');
    if (el) el.textContent = text;
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    setSaveState('');
    saveTimer = setTimeout(flushMeals, 1200);
  }
  async function flushMeals() {
    clearTimeout(saveTimer);
    if (!pendingDays.size || !token) return;
    const dates = [...pendingDays].sort();
    pendingDays.clear();
    const snapshot = dates.map((d) => [d, meals.days[d]]);
    setSaveState('Enregistrement…');
    try {
      await updateJson(C.mealsPath, (data) => {
        const out = data && data.days ? data : { version: 1, days: {} };
        for (const [d, v] of snapshot) { if (v && Object.keys(v).length) out.days[d] = v; else delete out.days[d]; }
        return out;
      }, `App : repas du ${dates.join(', ')}`);
      if (!pendingDays.size) setSaveState('Enregistré');
    } catch (e) {
      dates.forEach((d) => pendingDays.add(d));
      setSaveState('');
      toast(`Repas non enregistrés. ${explain(e)}`, { error: true, action: 'Réessayer', onAction: flushMeals, duration: 8000 });
    }
  }
  window.addEventListener('pagehide', flushMeals);

  // ---------- Statistiques ----------
  let period = '7';
  const pct = (n, d) => (d ? new Intl.NumberFormat('fr-BE', { style: 'percent', maximumFractionDigits: 0 }).format(n / d) : '—');

  function computeStats() {
    const end = today();
    const logged = Object.keys(meals.days).filter((d) => d <= end).sort();
    const start = period === 'all' ? (logged[0] || end) : shiftDays(end, -(Number(period) - 1));
    const zero = () => ({ me: 0, other: 0, na: 0, fbMe: 0, fbOther: 0 });
    const by = { breakfast: zero(), lunch: zero(), dinner: zero() };
    for (const d of logged) {
      if (d < start) continue;
      for (const [k] of MEALS) {
        const m = meals.days[d][k];
        if (!m) continue;
        by[k][m.by]++;
        if (m.foodbag && m.by === 'me') by[k].fbMe++;
        if (m.foodbag && m.by === 'other') by[k].fbOther++;
      }
    }
    const all = zero();
    for (const v of Object.values(by)) for (const f of Object.keys(all)) all[f] += v[f];
    const possible = (daysBetween(start, end) + 1) * MEALS.length;
    return { by, all, possible };
  }

  function miniRing(frac, color) {
    const r = 18; const c = 2 * Math.PI * r;
    const off = c * (1 - (Number.isFinite(frac) ? frac : 0));
    return `<svg class="mini-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="track" cx="22" cy="22" r="${r}"/><circle class="bar" cx="22" cy="22" r="${r}" style="stroke:${color}" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg>`;
  }

  function renderStats() {
    if (!$('metrics')) return;
    const { by, all, possible } = computeStats();
    const fbTot = all.fbMe + all.fbOther;
    const cookTot = all.me + all.other;
    $('metrics').innerHTML = `
      <div class="metric">
        <div class="metric-top">${miniRing(all.fbMe / fbTot, 'var(--fb)')}<span class="metric-pct">${pct(all.fbMe, fbTot)}</span></div>
        <div><p class="metric-label">Foodbag préparés par moi</p>
        <p class="metric-sub">${fbTot ? `${all.fbMe} sur ${plural(fbTot, 'repas Foodbag', 'repas Foodbag')}` : 'Aucun repas Foodbag sur la période'}</p></div>
      </div>
      <div class="metric">
        <div class="metric-top">${miniRing(all.me / cookTot, 'var(--c-me)')}<span class="metric-pct">${pct(all.me, cookTot)}</span></div>
        <div><p class="metric-label">Repas préparés par moi</p>
        <p class="metric-sub">${cookTot ? `${all.me} sur ${plural(cookTot, 'repas', 'repas')}, hors N.A.` : 'Aucun repas saisi sur la période'}</p></div>
      </div>`;

    const rows = [...MEALS.map(([k, label]) => [label, by[k]]), ['Tous les repas', all]];
    const legend = `<div class="legend"><span><i class="swatch" style="background:var(--c-me)"></i>Moi</span><span><i class="swatch" style="background:var(--c-other)"></i>Quelqu'un d'autre</span><span><i class="swatch" style="background:var(--c-na)"></i>N.A.</span></div>`;
    $('by-meal').innerHTML = (all.me + all.other + all.na === 0)
      ? '<p class="empty-chart">Saisis tes repas dans l\'onglet Repas pour voir la répartition.</p>'
      : legend + rows.map(([label, v], i) => {
        const tot = v.me + v.other + v.na;
        const seg = (n, c) => (n ? `<i style="flex-grow:${n};background:var(${c})"></i>` : '');
        return `<button class="bar-row" data-row="${i}" aria-expanded="false" title="Moi ${v.me}, quelqu'un d'autre ${v.other}, N.A. ${v.na}">
          <span class="bar-row-head"><span>${label}</span><strong>${pct(v.me, v.me + v.other)} moi</strong></span>
          <span class="stack" role="img" aria-label="${label} : moi ${v.me}, quelqu'un d'autre ${v.other}, N.A. ${v.na}">${tot ? seg(v.me, '--c-me') + seg(v.other, '--c-other') + seg(v.na, '--c-na') : ''}</span>
          <span class="bar-detail" hidden>Moi ${v.me}, quelqu'un d'autre ${v.other}, N.A. ${v.na}${v.fbMe + v.fbOther ? ` ; Foodbag : ${v.fbMe} par moi, ${v.fbOther} par quelqu'un d'autre` : ''}.</span>
        </button>`;
      }).join('');

    $('totals').innerHTML = `
      <div><dt>Préparés par moi</dt><dd>${all.me}</dd></div>
      <div><dt>Par quelqu'un d'autre</dt><dd>${all.other}</dd></div>
      <div><dt>N.A. (resto, invité…)</dt><dd>${all.na}</dd></div>
      <div><dt>Foodbag préparés par moi</dt><dd>${all.fbMe}</dd></div>
      <div><dt>Foodbag par quelqu'un d'autre</dt><dd>${all.fbOther}</dd></div>`;
    const logged = all.me + all.other + all.na;
    $('coverage').textContent = `${plural(logged, 'repas saisi', 'repas saisis')} sur ${possible} possibles pour la période.`;
  }

  $('by-meal').addEventListener('click', (e) => {
    const b = e.target.closest('.bar-row');
    if (!b) return;
    const open = b.getAttribute('aria-expanded') === 'true';
    b.setAttribute('aria-expanded', String(!open));
    b.querySelector('.bar-detail').hidden = open;
  });
  const periodSeg = $('period');
  periodSeg.addEventListener('change', (e) => {
    period = e.target.value;
    const radios = [...periodSeg.querySelectorAll('input')];
    periodSeg.style.setProperty('--i', String(radios.findIndex((r) => r.checked)));
    renderStats();
  });

  // ---------- onglets ----------
  const TABS = ['maison', 'repas', 'stats'];
  let currentTab = null;
  function showTab(name) {
    if (!TABS.includes(name)) name = 'maison';
    if (name === currentTab) return;
    const first = currentTab === null;
    currentTab = name;
    for (const t of TABS) {
      const v = $(`view-${t}`);
      v.hidden = t !== name;
      if (t === name && !first && !reducedMotion()) { v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); }
    }
    document.querySelectorAll('.tab').forEach((a) => {
      if (a.dataset.tab === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const title = $(`view-${name}`).dataset.title;
    $('large-title').textContent = title;
    $('navbar-title').textContent = title;
    document.title = name === 'maison' ? 'Maison' : `${title} – Maison`;
    window.scrollTo(0, 0);
    if (name === 'repas') { if (selDate > today()) selDate = today(); renderMeals(); }
    if (name === 'stats') renderStats();
    if (name !== 'repas') flushMeals();
  }
  window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));
  document.querySelectorAll('.tab').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    history.replaceState(null, '', `#${a.dataset.tab}`);
    showTab(a.dataset.tab);
  }));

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
    $('tabbar').hidden = true;
    $('setup').hidden = false;
  }
  function showApp() {
    $('setup').hidden = true;
    $('app').hidden = false;
    $('tabbar').hidden = false;
    showTab(location.hash.slice(1) || 'maison');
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
      await flushMeals();
      await load();
      ptr.classList.remove('loading');
      set(0);
      busy = false;
    });
  })();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { flushMeals(); return; }
    if (token) { load(); refreshNotifUi(); }
  });

  // ---------- démarrage ----------
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  if (!token) {
    signOut();
  } else {
    showApp();
    const cached = store.get('maison.cache');
    if (cached) { try { doc = JSON.parse(cached); render(); renderMeals(); renderStats(); } catch { /* cache illisible */ } }
    load();
    fetchVapid();
    refreshNotifUi();
  }
})();
