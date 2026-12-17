/* LibraryLookup – Library Book Lookup PWA
   Vanilla JS, no build step. Data: data/books.json (cached offline by sw.js). */
(() => {
  'use strict';

  /* ---------- helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const debounce = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
    },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } }
  };

  const RESERVE_DAYS = 3;
  const state = {
    books: [],
    q: '', category: 'All', sort: 'relevance', availOnly: false, view: 'catalog',
    saved: new Set(store.get('ll.saved', [])),
    reserved: store.get('ll.reserved', {}) // id -> ISO expiry date
  };

  /* ---------- reservations ---------- */
  function pruneReservations() {
    const now = Date.now();
    let changed = false;
    for (const [id, exp] of Object.entries(state.reserved)) {
      if (new Date(exp).getTime() < now) { delete state.reserved[id]; changed = true; }
    }
    if (changed) store.set('ll.reserved', state.reserved);
  }
  const isReserved = (id) => id in state.reserved;
  const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  /* ---------- derived data ---------- */
  const CAT_HUE = { 'Computer Science': 212, Engineering: 28, Mathematics: 268, Science: 172, History: 12, Literature: 335, Business: 150, 'Self Development': 45 };
  const hue = (cat) => CAT_HUE[cat] ?? ([...String(cat)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0));
  // a reservation holds one copy, so show it as taken from the available count
  const freeCopies = (b) => Math.max(0, b.available - (isReserved(b.id) ? 1 : 0));

  function statusOf(b) {
    if (isReserved(b.id)) return { cls: 'mine', text: 'Reserved for you' };
    if (b.available === 0) return { cls: 'out', text: 'All copies out' };
    if (b.available === 1) return { cls: 'low', text: '1 copy left' };
    return { cls: 'ok', text: `${b.available} available` };
  }

  function search() {
    const tokens = state.q.toLowerCase().replace(/[-\s]+/g, ' ').trim().split(' ').filter(Boolean);
    let list = state.books.filter((b) => {
      if (state.category !== 'All' && b.category !== state.category) return false;
      if (state.availOnly && b.available === 0) return false;
      if (!tokens.length) return true;
      const hay = `${b.title} ${b.author} ${b.isbn} ${b.category} ${b.publisher} ${b.year}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });

    // simple relevance: title match first, then author
    if (state.sort === 'relevance' && tokens.length) {
      const score = (b) => {
        const t = b.title.toLowerCase(), a = b.author.toLowerCase();
        return tokens.reduce((s, k) => s + (t.startsWith(k) ? 4 : t.includes(k) ? 3 : 0) + (a.includes(k) ? 1 : 0), 0);
      };
      list = list.map((b) => [score(b), b]).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
    }
    const by = {
      title: (a, b) => a.title.localeCompare(b.title),
      author: (a, b) => a.author.localeCompare(b.author),
      year: (a, b) => b.year - a.year,
      availability: (a, b) => b.available - a.available
    }[state.sort];
    if (by) list = [...list].sort(by);
    return list;
  }

  /* ---------- rendering ---------- */
  function coverHTML(b, large = false) {
    return `<div class="cover${large ? ' cover--lg' : ''}" style="--h:${hue(b.category)}" aria-hidden="true">
      <span>${esc(b.title)}</span><b>${esc(b.title.replace(/^(the|a|an)\s+/i, '')[0])}</b></div>`;
  }

  function cardHTML(b) {
    const st = statusOf(b);
    const saved = state.saved.has(b.id);
    return `<article class="card" data-id="${esc(b.id)}" tabindex="0" role="button" aria-label="${esc(b.title)} by ${esc(b.author)}. ${esc(st.text)}. Open details">
      ${coverHTML(b)}
      <div>
        <h3>${esc(b.title)}</h3>
        <p class="author">${esc(b.author)}</p>
        <p class="meta"><span class="tag">${esc(b.category)}</span><span>${esc(b.year)}</span></p>
        <p class="meta"><span class="status status--${st.cls}">${esc(st.text)}</span><span>Shelf ${esc(b.shelf)}</span></p>
      </div>
      <button class="save" data-save="${esc(b.id)}" aria-pressed="${saved}" aria-label="${saved ? 'Remove bookmark' : 'Bookmark'} ${esc(b.title)}">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>
      </button>
    </article>`;
  }

  function renderCatalog() {
    const list = search();
    $('#results').innerHTML = list.map(cardHTML).join('');
    $('#results').hidden = !list.length;
    $('#empty').hidden = !!list.length;
    $('#onlineSection').hidden = true;
    $('#clearQ').hidden = !state.q;

    const total = state.books.length;
    $('#resultCount').textContent = list.length
      ? `Showing ${list.length} of ${total} books`
      : 'No matching books';
    const avail = state.books.reduce((n, b) => n + freeCopies(b), 0);
    const copies = state.books.reduce((n, b) => n + b.copies, 0);
    $('#stats').textContent = `${avail} of ${copies} copies on the shelf`;

    if (!list.length) {
      const canOnline = state.q.trim().length >= 3 && navigator.onLine;
      $('#onlineBtn').hidden = !canOnline;
      $('#emptyMsg').textContent = canOnline
        ? 'Not in our catalogue. You can look it up on Open Library.'
        : 'Try a different keyword or clear the filters.';
    }
  }

  function renderShelf() {
    const byId = Object.fromEntries(state.books.map((b) => [b.id, b]));
    const res = Object.keys(state.reserved).map((id) => byId[id]).filter(Boolean);
    const sav = [...state.saved].map((id) => byId[id]).filter(Boolean);
    $('#reservedList').innerHTML = res.map(cardHTML).join('');
    $('#savedList').innerHTML = sav.map(cardHTML).join('');
    $('#reservedEmpty').hidden = res.length > 0;
    $('#savedEmpty').hidden = sav.length > 0;
    const n = res.length + sav.length;
    $('#shelfCount').textContent = n;
    $('#shelfCount').hidden = n === 0;
  }

  function render() {
    pruneReservations();
    renderCatalog();
    renderShelf();
  }

  function setView(view) {
    state.view = view;
    $('#catalogView').hidden = view !== 'catalog';
    $('#shelfView').hidden = view !== 'shelf';
    document.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.view === view;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on);
    });
  }

  /* ---------- detail dialog ---------- */
  const dlg = $('#detail');
  function openDetail(id) {
    const b = state.books.find((x) => x.id === id);
    if (!b) return;
    const st = statusOf(b);
    const reserved = isReserved(b.id);
    const saved = state.saved.has(b.id);
    let notice = '';
    if (reserved) notice = `<p class="notice notice--ok">Reserved for you – collect from the issue desk by <b>${esc(fmtDate(state.reserved[b.id]))}</b>.</p>`;
    else if (b.available === 0) notice = `<p class="notice">All copies are on loan. Expected back in about <b>${esc(b.dueInDays)} days</b>.</p>`;

    $('#detailBody').innerHTML = `
      <button class="icon-btn d-close" data-close aria-label="Close details">✕</button>
      <div class="d-head">
        ${coverHTML(b, true)}
        <div>
          <h2 id="dTitle">${esc(b.title)}</h2>
          <p class="author">${esc(b.author)}</p>
          <span class="status status--${st.cls}">${esc(st.text)}</span>
        </div>
      </div>
      <div class="d-body">
        <p>${esc(b.description)}</p>
        ${notice}
        <dl class="facts">
          <div><dt>Shelf location</dt><dd>${esc(b.shelf)}</dd></div>
          <div><dt>Copies</dt><dd>${esc(freeCopies(b))} of ${esc(b.copies)} available</dd></div>
          <div><dt>ISBN</dt><dd>${esc(b.isbn)}</dd></div>
          <div><dt>Category</dt><dd>${esc(b.category)}</dd></div>
          <div><dt>Publisher</dt><dd>${esc(b.publisher)}</dd></div>
          <div><dt>Year · Pages</dt><dd>${esc(b.year)} · ${esc(b.pages)}</dd></div>
        </dl>
        <div class="d-actions">
          ${reserved
            ? `<button class="btn btn--danger" data-cancel="${esc(b.id)}">Cancel reservation</button>`
            : `<button class="btn" data-reserve="${esc(b.id)}" ${b.available === 0 ? 'disabled' : ''}>Reserve for pickup</button>`}
          <button class="btn btn--outline" data-save="${esc(b.id)}" aria-pressed="${saved}">${saved ? 'Remove bookmark' : 'Save to My Shelf'}</button>
        </div>
      </div>`;
    if (!dlg.open) dlg.showModal();
  }

  function reserve(id) {
    const b = state.books.find((x) => x.id === id);
    if (!b || b.available === 0 || isReserved(id)) return;
    const exp = new Date(Date.now() + RESERVE_DAYS * 864e5).toISOString();
    state.reserved[id] = exp;
    store.set('ll.reserved', state.reserved);
    toast(`Reserved! Collect by ${fmtDate(exp)}.`);
    render(); openDetail(id);
  }
  function cancelReservation(id) {
    delete state.reserved[id];
    store.set('ll.reserved', state.reserved);
    toast('Reservation cancelled.');
    render(); openDetail(id);
  }
  function toggleSave(id) {
    const wasSaved = state.saved.delete(id);
    if (!wasSaved) state.saved.add(id);
    store.set('ll.saved', [...state.saved]);
    toast(wasSaved ? 'Removed from My Shelf.' : 'Saved to My Shelf.');
    render();
    if (dlg.open) openDetail(id);
  }

  /* ---------- toast ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  /* ---------- Open Library fallback (online only) ---------- */
  async function searchOnline() {
    const q = state.q.trim();
    const box = $('#onlineResults');
    $('#onlineSection').hidden = false;
    box.innerHTML = '<p class="muted">Searching Open Library…</p>';
    try {
      const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=12&fields=key,title,author_name,first_publish_year,subject`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status);
      const { docs = [] } = await res.json();
      if (!docs.length) { box.innerHTML = '<p class="muted">No online results either.</p>'; return; }
      box.innerHTML = docs.map((d) => {
        const b = { title: d.title || 'Untitled', category: (d.subject && d.subject[0]) || 'Book' };
        return `<article class="card is-static">
          ${coverHTML(b)}
          <div>
            <h3>${esc(d.title)}</h3>
            <p class="author">${esc((d.author_name || ['Unknown author']).join(', '))}</p>
            <p class="meta"><span class="tag">${esc(String(b.category).slice(0, 28))}</span><span>${esc(d.first_publish_year || '')}</span></p>
            <p class="meta"><span class="status status--out">Not in catalogue</span>
            <a href="https://openlibrary.org${esc(d.key)}" target="_blank" rel="noopener">View ↗</a></p>
          </div></article>`;
      }).join('');
    } catch {
      box.innerHTML = '<p class="muted">Could not reach Open Library. Check your connection and try again.</p>';
    }
  }

  /* ---------- events ---------- */
  const onSearch = debounce(() => { state.q = $('#q').value; renderCatalog(); }, 120);
  $('#q').addEventListener('input', onSearch);
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); state.q = $('#q').value; renderCatalog(); $('#q').blur(); });
  $('#clearQ').addEventListener('click', () => { $('#q').value = ''; state.q = ''; renderCatalog(); $('#q').focus(); });
  $('#category').addEventListener('change', (e) => { state.category = e.target.value; renderCatalog(); });
  $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; renderCatalog(); });
  $('#availOnly').addEventListener('change', (e) => { state.availOnly = e.target.checked; renderCatalog(); });
  $('#onlineBtn').addEventListener('click', searchOnline);
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { setView(t.dataset.view); renderShelf(); }));

  // delegated clicks for cards, save buttons and dialog actions
  document.addEventListener('click', (e) => {
    const saveBtn = e.target.closest('[data-save]');
    if (saveBtn) { e.stopPropagation(); toggleSave(saveBtn.dataset.save); return; }
    const res = e.target.closest('[data-reserve]');
    if (res) { reserve(res.dataset.reserve); return; }
    const can = e.target.closest('[data-cancel]');
    if (can) { cancelReservation(can.dataset.cancel); return; }
    if (e.target.closest('[data-close]') || e.target === dlg) { dlg.close(); return; }
    const card = e.target.closest('.card[data-id]');
    if (card) openDetail(card.dataset.id);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card[data-id]')) {
      e.preventDefault(); openDetail(e.target.dataset.id);
    }
    if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault(); $('#q').focus();
    }
  });

  /* ---------- theme ---------- */
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#0e141e' : '#0f3460';
  }
  applyTheme(store.get('ll.theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next); store.set('ll.theme', next);
  });

  /* ---------- network status ---------- */
  function updateNet() {
    const on = navigator.onLine;
    const el = $('#netStatus');
    el.textContent = on ? 'Online' : 'Offline';
    el.className = `pill ${on ? 'pill--online' : 'pill--offline'}`;
  }
  window.addEventListener('online', () => { updateNet(); toast('Back online.'); renderCatalog(); });
  window.addEventListener('offline', () => { updateNet(); toast('You are offline – catalogue still works.'); renderCatalog(); });
  updateNet();

  /* ---------- install prompt ---------- */
  let deferredPrompt;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferredPrompt = e; $('#installBtn').hidden = false;
  });
  $('#installBtn').addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null; $('#installBtn').hidden = true;
  });
  window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; toast('App installed.'); });

  /* ---------- service worker ---------- */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW registration failed', err));
    });
  }

  /* ---------- boot ---------- */
  async function init() {
    try {
      const res = await fetch('data/books.json');
      state.books = await res.json();
    } catch {
      $('#results').innerHTML = '<p class="muted">Could not load the catalogue. Connect to the internet once to cache it.</p>';
      return;
    }
    const cats = ['All', ...new Set(state.books.map((b) => b.category))].sort((a, b) => (a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b)));
    $('#category').innerHTML = cats.map((c) => `<option value="${esc(c)}">${c === 'All' ? 'All categories' : esc(c)}</option>`).join('');

    const params = new URLSearchParams(location.search);
    if (params.get('view') === 'shelf') setView('shelf');
    render();
    if (params.get('focus') === 'search') $('#q').focus();
  }
  init();
})();
