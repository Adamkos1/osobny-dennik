// Osobný denník – klient (PWA). Jednoduchá aplikácia bez frameworku.
const CLIENT_ID = (crypto.randomUUID && crypto.randomUUID()) || String(Math.random()).slice(2);
const WA = window.SimpleWebAuthnBrowser;

// ---------------------------------------------------------------- pomocné
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICONS = {
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  archive: '<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>',
  restore: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  fingerprint: '<path d="M12 11v3a8 8 0 0 1-1.5 4.5"/><path d="M8 11a4 4 0 0 1 8 0v2a12 12 0 0 1-1 4.5"/><path d="M5 9a7 7 0 0 1 14 0v3"/><path d="M5 13v-1"/><path d="M19 15.5c-.3 1.6-.8 3-1.5 4.5"/><path d="M8.5 15a10 10 0 0 1-2 4.5"/>',
  settings: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  back: '<polyline points="15 18 9 12 15 6"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const MONTHS = ['januára', 'februára', 'marca', 'apríla', 'mája', 'júna', 'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'];
const DAYS = ['nedeľa', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota'];
const shortDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d}. ${m}. ${y}`; };
const longDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); const dt = new Date(y, m - 1, d); return `${DAYS[dt.getDay()]} ${d}. ${MONTHS[m - 1]} ${y}`; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const snippetHtml = (s) => esc(s).replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
const fmtCount = (n) => n.toLocaleString('sk-SK');
const PAGE = 100;
const plural = (n, one, few, many) => `${fmtCount(n)} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;

async function api(method, url, body) {
  const res = await fetch(url, {
    method, headers: { 'Content-Type': 'application/json', 'X-Client-Id': CLIENT_ID },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(data.error || 'Chyba spojenia.'); err.status = res.status; err.data = data; throw err; }
  return data;
}
function toast(msg, isErr = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (isErr ? ' err' : '');
  el.textContent = msg;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 3200);
}
function download(url) {
  const a = document.createElement('a'); a.href = url; a.download = ''; document.body.append(a); a.click(); a.remove();
}

// ---------------------------------------------------------------- stav
const S = {
  me: null, diaries: [], view: null, items: [], sort: 'date_desc',
  q: '', search: null, entry: null, mode: 'view', panel: 'list', online: false, stale: false,
};
const currentDiary = () => (S.view?.type === 'diary' ? S.diaries.find((d) => d.id === S.view.id) : null);

// ---------------------------------------------------------------- prihlásenie
function renderAuth(tab = 'login', error = '') {
  $('#root').innerHTML = `
  <div class="auth"><div class="auth-card">
    <div class="brand"><img src="/icon.svg" alt="">Osobný denník</div>
    <div class="tabs">
      <button data-action="auth-tab" data-tab="login" class="${tab === 'login' ? 'active' : ''}">Prihlásenie</button>
      <button data-action="auth-tab" data-tab="register" class="${tab === 'register' ? 'active' : ''}">Registrácia</button>
    </div>
    <form id="auth-form">
      ${tab === 'register' ? `<div class="field"><label for="a-name">Meno</label><input class="input" id="a-name" name="name" autocomplete="name" required></div>` : ''}
      <div class="field"><label for="a-email">E-mail</label><input class="input" id="a-email" name="email" type="email" autocomplete="username" required></div>
      <div class="field"><label for="a-pass">Heslo</label><input class="input" id="a-pass" name="password" type="password" autocomplete="${tab === 'login' ? 'current-password' : 'new-password'}" required minlength="${tab === 'login' ? 1 : 8}"></div>
      <div class="error-text">${esc(error)}</div>
      <button class="btn primary" style="width:100%;justify-content:center">${tab === 'login' ? 'Prihlásiť sa' : 'Vytvoriť účet'}</button>
    </form>
    ${tab === 'login' ? `<div class="divider">alebo</div>
    <button class="btn" style="width:100%;justify-content:center" data-action="passkey-login">${icon('fingerprint')} Prihlásiť sa biometricky</button>` : ''}
  </div></div>`;
  $('#auth-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      S.me = await api('POST', tab === 'login' ? '/api/login' : '/api/register', f);
      boot();
    } catch (err) { renderAuth(tab, err.message); }
  };
}

// ---------------------------------------------------------------- vykreslenie
function renderShell() {
  $('#root').innerHTML = `<div class="app" data-panel="${S.panel}">
    <section class="sidebar" id="sb"></section><section class="list" id="ls"></section><section class="detail" id="dt"></section></div>`;
  renderSidebar(); renderList(); renderDetail();
}
function setPanel(p) { S.panel = p; const app = $('.app'); if (app) app.dataset.panel = p; }

function renderSidebar() {
  const el = $('#sb'); if (!el) return;
  const active = (t, id) => (S.view?.type === t && (id === undefined || S.view.id === id) && !S.q ? 'active' : '');
  const importantCount = S.diaries.reduce((n, d) => n + (d.importantCount || 0), 0);
  el.innerHTML = `
    <div class="brand"><img src="/icon.svg" alt="">Osobný denník</div>
    <div class="nav-title">Denníky <button class="btn ghost icon-only" title="Nový denník" data-action="new-diary">${icon('plus')}</button></div>
    ${S.diaries.map((d) => `
      <button class="nav-item ${active('diary', d.id)}" data-action="open-view" data-type="diary" data-id="${d.id}">
        ${icon('book')}<span>${esc(d.name)}</span>
        ${d.security !== 'none' ? `<span class="lock" title="${d.locked ? 'Zamknutý' : 'Odomknutý'}">${icon(d.locked ? 'lock' : 'unlock')}</span>` : `<span class="count">${d.entryCount ?? ''}</span>`}
      </button>`).join('')}
    <div class="nav-title">Prehľady</div>
    <button class="nav-item ${active('important')}" data-action="open-view" data-type="important">${icon('star')}<span>Dôležité</span><span class="count">${importantCount || ''}</span></button>
    <button class="nav-item ${active('shared')}" data-action="open-view" data-type="shared">${icon('users')}<span>Zdieľané so mnou</span></button>
    <button class="nav-item ${active('archive')}" data-action="open-view" data-type="archive">${icon('archive')}<span>Archív</span></button>
    <div class="sidebar-footer">
      <div class="user-row"><div class="avatar">${esc(S.me.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase())}</div>
        <div style="min-width:0"><div style="font-weight:600">${esc(S.me.name)}</div><div class="hint" style="overflow:hidden;text-overflow:ellipsis">${esc(S.me.email)}</div></div></div>
      <div style="display:flex;gap:6px">
        <button class="btn" style="flex:1" data-action="account">${icon('fingerprint')} Zabezpečenie</button>
        <button class="btn icon-only" title="Odhlásiť sa" data-action="logout">${icon('logout')}</button>
      </div>
      <div class="sync ${S.online ? 'on' : ''}"><span class="dot"></span>${S.online ? 'Synchronizované v reálnom čase' : 'Pripájam sa…'}</div>
    </div>`;
}

function viewTitle() {
  if (S.q) return 'Výsledky vyhľadávania';
  switch (S.view?.type) {
    case 'diary': return currentDiary()?.name || 'Denník';
    case 'important': return 'Dôležité zápisy';
    case 'shared': return 'Zdieľané so mnou';
    case 'archive': return 'Archív';
    default: return '';
  }
}

function renderList() {
  const el = $('#ls'); if (!el) return;
  const d = currentDiary();
  const searching = !!S.q;
  let tools = '';
  if (!searching && d && !d.locked) {
    tools = `<div class="list-tools">
      <select class="input" data-action="sort" aria-label="Triedenie">
        <option value="date_desc" ${S.sort === 'date_desc' ? 'selected' : ''}>Najnovšie</option>
        <option value="date_asc" ${S.sort === 'date_asc' ? 'selected' : ''}>Najstaršie</option>
        <option value="important" ${S.sort === 'important' ? 'selected' : ''}>Dôležité najprv</option>
      </select>
      <span class="hint" style="flex:1">${plural(S.items.length, 'zápis', 'zápisy', 'zápisov')}</span>
      <button class="btn ghost icon-only" title="Exportovať denník" data-action="export-diary">${icon('download')}</button>
      ${d.security !== 'none' ? `<button class="btn ghost icon-only" title="Zamknúť teraz" data-action="lock-diary">${icon('lock')}</button>` : ''}
      <button class="btn ghost icon-only" title="Nastavenia denníka" data-action="diary-settings">${icon('settings')}</button>
    </div>`;
  } else if (searching && S.search) {
    const q = S.search.query;
    tools = `<div class="list-tools" style="flex-wrap:wrap">
      ${q.dateLabel ? `<span class="chip">${icon('calendar')} ${esc(q.dateLabel)}</span>` : ''}
      ${q.terms.map((t) => `<span class="chip gray">${esc(t)}</span>`).join('')}
      <span class="hint">${plural(S.search.results.length, 'výsledok', 'výsledky', 'výsledkov')}</span>
      ${S.search.lockedSkipped ? `<span class="hint">· ${S.search.lockedSkipped === 1 ? 'zamknutý denník sa neprehľadával' : plural(S.search.lockedSkipped, '', 'zamknuté denníky sa neprehľadávali', 'zamknutých denníkov sa neprehľadávalo')}</span>` : ''}
    </div>`;
  } else if (!searching && S.view?.type === 'archive') {
    tools = `<div class="hint">Zmazané a automaticky archivované zápisy. Zápis možno obnoviť alebo zmazať natrvalo.</div>`;
  }

  let body;
  if (!searching && d?.locked) {
    body = `<div class="lockscreen">
      <div class="lock-badge">${icon('lock')}</div>
      <strong style="font-size:16px">Denník „${esc(d.name)}“ je zamknutý</strong>
      <div class="hint">${d.security === 'password' ? 'Na zobrazenie zápisov zadajte heslo denníka.' : 'Odomknite ho odtlačkom prsta alebo tvárou.'}</div>
      ${d.security === 'password'
        ? `<form id="unlock-form"><input class="input" type="password" name="password" placeholder="Heslo denníka" autocomplete="off" required><div class="error-text" id="unlock-err"></div><button class="btn primary" style="justify-content:center">${icon('unlock')} Odomknúť</button></form>`
        : `<form><button type="button" class="btn primary" style="justify-content:center" data-action="unlock-bio">${icon('fingerprint')} Odomknúť biometricky</button><div class="error-text" id="unlock-err"></div></form>`}
    </div>`;
  } else {
    const items = searching ? (S.search?.results || []) : S.items;
    body = items.length ? items.slice(0, PAGE).map(itemHtml).join('') + (items.length > PAGE ? '<div class="more" id="more"></div>' : '') : `<div class="empty">${icon(searching ? 'search' : S.view?.type === 'archive' ? 'archive' : 'inbox')}<div>${
      searching ? 'Nič sa nenašlo.' : S.view?.type === 'diary' ? 'Denník je zatiaľ prázdny.<br>Napíšte prvý zápis.' : S.view?.type === 'important' ? 'Žiadne zápisy nie sú označené ako dôležité.' : S.view?.type === 'shared' ? 'Nikto s vami zatiaľ nezdieľa zápis.' : 'Archív je prázdny.'}</div></div>`;
  }

  el.innerHTML = `
    <div class="list-head">
      <div class="search">${icon('search')}<input class="input" id="q" type="search" placeholder="Hľadať slovo alebo dátum (10.2026)" value="${esc(S.q)}" autocomplete="off"></div>
      <div class="list-title">
        <button class="btn ghost icon-only mobile-only" data-action="panel" data-panel="nav" aria-label="Menu">${icon('menu')}</button>
        <h2>${esc(viewTitle())}</h2>
        ${!searching && d && !d.locked ? `<button class="btn primary" data-action="new-entry">${icon('plus')} Nový zápis</button>` : ''}
      </div>
      ${tools}
    </div>
    <div class="items">${body}</div>`;

  // Pri veľkých denníkoch sa zoznam vykresľuje postupne po 100 položkách pri posúvaní (S.17).
  const more = $('#more');
  if (more) {
    const items = searching ? S.search.results : S.items;
    let shown = PAGE;
    const io = new IntersectionObserver((ents) => {
      if (!ents[0].isIntersecting) return;
      more.insertAdjacentHTML('beforebegin', items.slice(shown, shown + PAGE).map(itemHtml).join(''));
      shown += PAGE;
      if (shown >= items.length) { io.disconnect(); more.remove(); }
    }, { root: el.querySelector('.items'), rootMargin: '600px' });
    io.observe(more);
  }

  const qInput = $('#q');
  qInput.oninput = () => { S.q = qInput.value.trim(); clearTimeout(S.searchTimer); S.searchTimer = setTimeout(runSearch, 200); };
  const uf = $('#unlock-form');
  if (uf) uf.onsubmit = async (e) => {
    e.preventDefault();
    try { await api('POST', `/api/diaries/${d.id}/unlock`, { password: e.target.password.value }); await afterUnlock(); }
    catch (err) { $('#unlock-err').textContent = err.message; }
  };
}

function itemHtml(it) {
  const showDiary = S.q || ['important', 'archive'].includes(S.view?.type);
  return `<div class="item ${S.entry?.id === it.id ? 'active' : ''}" data-action="open-entry" data-id="${it.id}">
    <div class="item-top">${it.important ? `<span class="star" title="Dôležitý">${icon('star', 'fill')}</span>` : ''}
      <span class="item-title">${esc(it.title)}</span><span class="item-date">${shortDate(it.entryDate)}</span></div>
    <div class="item-preview">${it.snippet ? snippetHtml(it.snippet) : esc(it.preview)}</div>
    ${showDiary || it.ownerName || it.archivedAt ? `<div class="item-meta">
      ${showDiary ? `<span class="chip gray">${icon('book')} ${esc(it.diaryName)}</span>` : ''}
      ${it.ownerName ? `<span class="chip">${esc(it.ownerName)} · ${it.permission === 'edit' ? 'môžete upravovať' : 'len čítanie'}</span>` : ''}
      ${it.archivedAt ? `<span class="chip gray">${it.archiveReason === 'auto' ? 'automaticky archivovaný' : 'zmazaný'}</span>` : ''}
    </div>` : ''}
  </div>`;
}

function renderDetail() {
  const el = $('#dt'); if (!el) return;
  const e = S.entry;
  const back = `<button class="btn ghost icon-only mobile-only" data-action="panel" data-panel="list" aria-label="Späť">${icon('back')}</button>`;
  if (S.mode === 'new' || S.mode === 'edit') return renderEditor(el, back);
  if (!e) {
    el.innerHTML = `<div class="empty" style="padding-top:120px">${icon('book')}<div>Vyberte zápis zo zoznamu<br>alebo napíšte nový.</div></div>`;
    return;
  }
  const owner = e.role === 'owner';
  const archived = !!e.archivedAt;
  let toolbar;
  if (archived) {
    toolbar = `${back}<button class="btn primary" data-action="restore">${icon('restore')} Obnoviť zápis</button><span class="spacer"></span>
      <button class="btn danger" data-action="purge">${icon('trash')} <span class="label">Zmazať natrvalo</span></button>`;
  } else {
    toolbar = `${back}
      ${owner ? `<button class="btn ${e.important ? '' : ''}" data-action="toggle-important" title="Označiť ako dôležitý">${icon('star', e.important ? 'fill star' : '')}<span class="label">${e.important ? 'Dôležitý' : 'Označiť'}</span></button>` : ''}
      ${owner || e.role === 'edit' ? `<button class="btn" data-action="edit">${icon('edit')}<span class="label">Upraviť</span></button>` : ''}
      ${owner ? `<button class="btn" data-action="share">${icon('share')}<span class="label">Zdieľať</span></button>` : ''}
      <button class="btn exp" data-action="export" data-format="txt" title="Exportovať do TXT">${icon('download')}<span>TXT</span></button>
      <button class="btn exp" data-action="export" data-format="pdf" title="Exportovať do PDF">${icon('download')}<span>PDF</span></button>
      <span class="spacer"></span>
      ${owner ? `<button class="btn danger" data-action="delete">${icon('trash')}<span class="label">Zmazať</span></button>` : ''}`;
  }
  el.innerHTML = `<div class="detail-inner">
    <div class="toolbar">${toolbar}</div>
    ${!owner ? `<div class="banner info">${icon('users')} Zápis s vami zdieľa ${esc(e.ownerName)} – ${e.role === 'edit' ? 'môžete ho čítať aj upravovať.' : 'len na čítanie.'}</div>` : ''}
    ${archived ? `<div class="banner">${icon('archive')} Zápis je v archíve (${e.archiveReason === 'auto' ? 'automaticky archivovaný ako starší zápis' : 'zmazaný'}). Po obnovení sa vráti do denníka „${esc(e.diaryName)}“.</div>` : ''}
    <h1 class="entry-title">${esc(e.title)}</h1>
    <div class="entry-meta">
      <span style="display:inline-flex;gap:5px;align-items:center">${icon('calendar')} ${longDate(e.entryDate)}</span>
      <span>·</span><span>${icon('book')} ${esc(e.diaryName)}</span>
      ${e.important ? `<span class="star" style="display:inline-flex;gap:4px;align-items:center">${icon('star', 'fill')} dôležitý</span>` : ''}
    </div>
    ${e.updatedByName ? `<div class="hint" style="margin:2px 0 12px">Naposledy upravil(a) ${esc(e.updatedByName)} · ${editedAt(e.updatedAt)}</div>` : ''}
    ${e.keywords.length ? `<div class="keywords"><span class="hint" style="display:inline-flex;gap:4px;align-items:center">${icon('tag')} Kľúčové slová:</span>${e.keywords.map((k) => `<button class="chip" style="border:0;cursor:pointer" data-action="search-keyword" data-k="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
    <div class="entry-body">${esc(e.body)}</div>
  </div>`;
}

function editedAt(ts) {
  const d = new Date(ts.replace(' ', 'T') + 'Z');
  return d.toLocaleString('sk-SK', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function renderEditor(el, back) {
  const e = S.mode === 'edit' ? S.entry : null;
  const collaborator = e && e.role === 'edit';
  const d = e ? { name: e.diaryName } : currentDiary();
  el.innerHTML = `<div class="detail-inner">
    <form id="editor">
      <div class="toolbar">${back}<strong style="font-size:15px">${e ? 'Úprava zápisu' : 'Nový zápis'}</strong><span class="spacer"></span>
        <button type="button" class="btn" data-action="cancel-edit">Zrušiť</button>
        <button class="btn primary">Uložiť</button></div>
      <div id="stale-slot">${S.stale ? staleBanner() : ''}</div>
      <div class="field"><label for="e-title">Nadpis *</label><input class="input editor-title" id="e-title" name="title" maxlength="200" required value="${esc(e?.title || '')}" placeholder="O čom je dnešný zápis?"></div>
      <div class="row">
        <div class="field"><label for="e-date">Dátum zápisu</label><input class="input" id="e-date" name="entryDate" type="date" value="${e?.entryDate || today()}" ${collaborator ? 'disabled' : ''}></div>
        <div class="field"><label>Denník</label><input class="input" value="${esc(d?.name || '')}" disabled></div>
      </div>
      <div class="field"><label for="e-body">Text *</label><textarea class="input editor-body" id="e-body" name="body" required placeholder="Píšte bez obmedzenia dĺžky…">${esc(e?.body || '')}</textarea>
        <div class="hint" style="display:flex;justify-content:space-between"><span>Kľúčové slová sa vygenerujú automaticky po uložení.</span><span id="e-count"></span></div></div>
      <div class="error-text" id="e-err"></div>
    </form></div>`;
  const ta = $('#e-body');
  const count = () => { $('#e-count').textContent = `${fmtCount(ta.value.length)} znakov`; };
  ta.oninput = count; count();
  $('#editor').onsubmit = saveEntry;
  if (S.mode === 'new') $('#e-title').focus();
}
const staleBanner = () => `<div class="banner">${icon('refresh')} Zápis bol práve zmenený na inom zariadení. <button type="button" class="btn" style="margin-left:auto" data-action="reload-entry">Načítať novú verziu</button></div>`;

// ---------------------------------------------------------------- dáta
async function loadDiaries() {
  S.diaries = await api('GET', '/api/diaries');
  renderSidebar();
}
async function loadItems() {
  const v = S.view;
  try {
    if (v.type === 'diary') {
      const d = currentDiary();
      S.items = d && !d.locked ? await api('GET', `/api/diaries/${v.id}/entries?sort=${S.sort}`) : [];
    } else if (v.type === 'important') S.items = await api('GET', '/api/important');
    else if (v.type === 'shared') S.items = await api('GET', '/api/shared-with-me');
    else if (v.type === 'archive') S.items = await api('GET', '/api/archive');
  } catch (err) {
    if (err.status === 423) { await loadDiaries(); S.items = []; } else toast(err.message, true);
  }
  renderList();
}
async function openView(view) {
  S.view = view; S.q = ''; S.search = null; S.entry = null; S.mode = 'view'; S.stale = false;
  renderSidebar(); await loadItems(); renderDetail(); setPanel('list');
}
async function openEntry(id, { keepPanel = false } = {}) {
  try {
    S.entry = await api('GET', S.view?.type === 'archive' && !S.q ? `/api/archive/${id}` : `/api/entries/${id}`);
    S.mode = 'view'; S.stale = false;
    renderDetail(); renderList();
    if (!keepPanel) setPanel('detail');
  } catch (err) { toast(err.message, true); }
}
async function runSearch() {
  if (!S.q) { S.search = null; renderSidebar(); renderList(); $('#q')?.focus(); return; }
  const q = S.q;
  const res = await api('GET', `/api/search?q=${encodeURIComponent(q)}`);
  if (q !== S.q) return;
  S.search = res;
  const pos = $('#q')?.selectionStart;
  renderSidebar(); renderList();
  const input = $('#q'); input.focus(); if (pos != null) input.setSelectionRange(pos, pos);
}
async function afterUnlock() {
  await loadDiaries(); await loadItems(); renderDetail();
  if (S.q) runSearch();
}
async function saveEntry(ev) {
  ev.preventDefault();
  const f = Object.fromEntries(new FormData(ev.target));
  try {
    let saved;
    if (S.mode === 'new') saved = await api('POST', `/api/diaries/${S.view.id}/entries`, f);
    else saved = await api('PUT', `/api/entries/${S.entry.id}`, { ...f, version: S.entry.version });
    S.entry = saved; S.mode = 'view'; S.stale = false;
    toast('Zápis bol uložený.');
    renderDetail();
    await Promise.all([S.view.type === 'diary' || S.view.type === 'shared' ? loadItems() : null, loadDiaries()]);
    if (S.q) runSearch();
  } catch (err) {
    if (err.status === 409) { S.stale = true; $('#stale-slot').innerHTML = staleBanner(); }
    $('#e-err').textContent = err.message;
  }
}

// ---------------------------------------------------------------- dialógy
function modal(html, onMount) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay"><div class="modal" role="dialog">${html}</div></div>`;
  const close = () => { root.innerHTML = ''; };
  root.querySelector('.overlay').addEventListener('mousedown', (e) => { if (e.target.classList.contains('overlay')) close(); });
  onMount?.(root.querySelector('.modal'), close);
  return close;
}
function confirmDialog(title, text, okLabel, danger = false) {
  return new Promise((resolve) => {
    modal(`<h3>${esc(title)}</h3><p style="margin:0 0 16px;color:var(--muted)">${text}</p>
      <div class="actions"><button class="btn" data-x="no">Zrušiť</button><button class="btn ${danger ? 'danger' : 'primary'}" data-x="yes">${esc(okLabel)}</button></div>`,
    (m, close) => {
      m.querySelector('[data-x=no]').onclick = () => { close(); resolve(false); };
      m.querySelector('[data-x=yes]').onclick = () => { close(); resolve(true); };
    });
  });
}
function newDiaryDialog() {
  modal(`<h3>Nový denník</h3><form><div class="field"><label>Názov denníka</label><input class="input" name="name" maxlength="60" required placeholder="napr. Cestovanie"></div>
    <div class="error-text"></div><div class="actions"><button type="button" class="btn" data-x="no">Zrušiť</button><button class="btn primary">Vytvoriť</button></div></form>`,
  (m, close) => {
    m.querySelector('input').focus();
    m.querySelector('[data-x=no]').onclick = close;
    m.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      try { const d = await api('POST', '/api/diaries', { name: e.target.name.value }); close(); await loadDiaries(); openView({ type: 'diary', id: d.id }); }
      catch (err) { m.querySelector('.error-text').textContent = err.message; }
    };
  });
}
function diarySettingsDialog() {
  const d = currentDiary();
  const bioOk = S.me.passkeys > 0;
  const opt = (v, title, desc, disabled = false) => `<label class="radio ${d.security === v ? 'checked' : ''} ${disabled ? 'disabled' : ''}">
    <input type="radio" name="security" value="${v}" ${d.security === v ? 'checked' : ''} ${disabled ? 'disabled' : ''}><div><strong>${title}</strong><span>${desc}</span></div></label>`;
  modal(`<h3>Nastavenia denníka</h3><form>
    <div class="field"><label>Názov</label><input class="input" name="name" value="${esc(d.name)}" maxlength="60" required></div>
    <div class="field"><label>Zabezpečenie denníka</label><div class="radio-list">
      ${opt('none', 'Bez zabezpečenia', 'Denník je dostupný po prihlásení do aplikácie.')}
      ${opt('password', 'Heslo denníka', 'Pred otvorením treba zadať samostatné heslo.')}
      ${opt('biometric', 'Biometria', bioOk ? 'Odomknutie odtlačkom prsta alebo tvárou.' : 'Najprv si zaregistrujte biometriu v Zabezpečení účtu.', !bioOk)}
    </div></div>
    <div class="field" id="pw-field" style="display:${d.security === 'password' ? 'flex' : 'none'}"><label>Heslo denníka</label>
      <input class="input" name="password" type="password" autocomplete="new-password" placeholder="${d.security === 'password' ? 'Nechajte prázdne, ak ho nemeníte' : 'Aspoň 4 znaky'}"></div>
    <div class="field"><label>Automatická archivácia starších zápisov</label>
      <select class="input" name="autoArchiveDays">
        ${[['', 'Vypnutá'], [183, 'Staršie ako 6 mesiacov'], [365, 'Staršie ako 1 rok'], [730, 'Staršie ako 2 roky']]
          .map(([v, l]) => `<option value="${v}" ${String(d.autoArchiveDays || '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}
      </select><span class="hint">Dôležité zápisy sa automaticky nearchivujú.</span></div>
    <div class="error-text"></div>
    <div class="actions"><button type="button" class="btn" data-x="no">Zrušiť</button><button class="btn primary">Uložiť</button></div></form>`,
  (m, close) => {
    m.querySelector('[data-x=no]').onclick = close;
    m.querySelectorAll('input[name=security]').forEach((r) => r.onchange = () => {
      m.querySelectorAll('.radio').forEach((l) => l.classList.toggle('checked', l.querySelector('input').checked));
      m.querySelector('#pw-field').style.display = r.value === 'password' && r.checked ? 'flex' : (m.querySelector('input[value=password]').checked ? 'flex' : 'none');
    });
    m.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      try {
        await api('PUT', `/api/diaries/${d.id}`, { name: f.name, security: f.security, password: f.password || undefined, autoArchiveDays: f.autoArchiveDays || null });
        close(); toast('Nastavenia denníka boli uložené.'); await loadDiaries(); renderList();
      } catch (err) { m.querySelector('.error-text').textContent = err.message; }
    };
  });
}
function accountDialog() {
  modal(`<h3>Zabezpečenie účtu</h3>
    <p class="hint" style="margin-top:-6px">Prihlásenie do aplikácie je chránené heslom. Môžete pridať aj biometriu (odtlačok prsta alebo tvár) – potom sa prihlásite a odomknete denníky bez hesla.</p>
    <div class="share-list"><div class="share-row">${icon('lock')}<div class="who">Heslo<small>nastavené pri registrácii</small></div><span class="chip">aktívne</span></div>
      <div class="share-row">${icon('fingerprint')}<div class="who">Biometria<small>${S.me.passkeys ? `${S.me.passkeys} zaregistrované zariadenie(a)` : 'zatiaľ nezaregistrovaná'}</small></div>
      ${S.me.passkeys ? '<span class="chip">aktívne</span>' : ''}</div></div>
    <div class="error-text"></div>
    <div class="actions"><button class="btn" data-x="no">Zavrieť</button><button class="btn primary" data-x="reg">${icon('fingerprint')} ${S.me.passkeys ? 'Pridať ďalšie zariadenie' : 'Zaregistrovať biometriu'}</button></div>`,
  (m, close) => {
    m.querySelector('[data-x=no]').onclick = close;
    m.querySelector('[data-x=reg]').onclick = async () => {
      try {
        const optionsJSON = await api('POST', '/api/webauthn/register/options');
        const att = await WA.startRegistration({ optionsJSON });
        const r = await api('POST', '/api/webauthn/register/verify', att);
        S.me.passkeys = r.passkeys; close(); toast('Biometria bola zaregistrovaná.');
      } catch (err) { m.querySelector('.error-text').textContent = err.name === 'NotAllowedError' ? 'Overenie bolo zrušené.' : err.message; }
    };
  });
}
async function shareDialog() {
  const e = S.entry;
  const shares = await api('GET', `/api/entries/${e.id}/shares`);
  modal(`<h3>Zdieľať zápis „${esc(e.title)}“</h3>
    ${shares.length ? `<div class="share-list">${shares.map((s) => `<div class="share-row"><div class="avatar" style="background:#8f84e6">${esc(s.name[0])}</div>
      <div class="who">${esc(s.name)}<small>${esc(s.email)} · ${s.permission === 'edit' ? 'môže upravovať' : 'len čítanie'}</small></div>
      <button class="btn ghost" data-revoke="${s.id}">Zrušiť</button></div>`).join('')}</div>` : ''}
    <form><div class="field"><label>E-mail príjemcu</label><input class="input" name="email" type="email" required placeholder="meno@example.com"></div>
    <div class="field"><label>Oprávnenie</label><div class="radio-list">
      <label class="radio checked"><input type="radio" name="permission" value="read" checked><div><strong>Len na čítanie</strong><span>Príjemca zápis uvidí, ale nemôže ho meniť.</span></div></label>
      <label class="radio"><input type="radio" name="permission" value="edit"><div><strong>Aj na úpravu</strong><span>Príjemca môže meniť nadpis a text, nie dátum ani mazať.</span></div></label>
    </div></div>
    <div class="error-text"></div>
    <div class="actions" style="margin-bottom:14px"><button class="btn primary">${icon('send')} Poslať e-mailom</button></div></form>
    <div class="divider">iné možnosti</div>
    <div class="share-other">
      <button class="btn" data-x="native">${icon('share')} Poslať cez inú aplikáciu</button>
      <button class="btn" data-x="txt">${icon('download')} TXT</button>
      <button class="btn" data-x="pdf">${icon('download')} PDF</button>
    </div>
    <div class="actions" style="margin-top:16px"><button class="btn" data-x="no">Zavrieť</button></div>`,
  (m, close) => {
    m.querySelector('[data-x=no]').onclick = close;
    m.querySelectorAll('input[name=permission]').forEach((r) => r.onchange = () => m.querySelectorAll('.radio').forEach((l) => l.classList.toggle('checked', l.querySelector('input').checked)));
    m.querySelectorAll('[data-revoke]').forEach((b) => b.onclick = async () => { await api('DELETE', `/api/shares/${b.dataset.revoke}`); close(); toast('Zdieľanie bolo zrušené.'); shareDialog(); });
    m.querySelector('[data-x=txt]').onclick = () => download(`/api/entries/${e.id}/export?format=txt`);
    m.querySelector('[data-x=pdf]').onclick = () => download(`/api/entries/${e.id}/export?format=pdf`);
    m.querySelector('[data-x=native]').onclick = async () => {
      const text = `${e.title}\n${shortDate(e.entryDate)}\n\n${e.body}`;
      try {
        if (navigator.share) await navigator.share({ title: e.title, text });
        else { await navigator.clipboard.writeText(text); toast('Zariadenie nepodporuje zdieľanie – text bol skopírovaný do schránky.'); }
      } catch (err) { if (err.name !== 'AbortError') toast(err.message, true); }
    };
    m.querySelector('form').onsubmit = async (ev) => {
      ev.preventDefault();
      const f = Object.fromEntries(new FormData(ev.target));
      try { const r = await api('POST', `/api/entries/${e.id}/shares`, f); close(); toast(`Zápis bol zdieľaný s ${r.recipient.name}.`); }
      catch (err) { m.querySelector('.error-text').textContent = err.message; }
    };
  });
}
function exportDiaryDialog() {
  const d = currentDiary();
  modal(`<h3>Exportovať denník „${esc(d.name)}“</h3><p class="hint" style="margin-top:-6px">Exportujú sa všetky zápisy denníka (bez archívu) zoradené podľa dátumu.</p>
    <div class="actions"><button class="btn" data-x="no">Zrušiť</button><button class="btn" data-x="txt">${icon('download')} TXT</button><button class="btn primary" data-x="pdf">${icon('download')} PDF</button></div>`,
  (m, close) => {
    m.querySelector('[data-x=no]').onclick = close;
    m.querySelector('[data-x=txt]').onclick = () => { download(`/api/diaries/${d.id}/export?format=txt`); close(); };
    m.querySelector('[data-x=pdf]').onclick = () => { download(`/api/diaries/${d.id}/export?format=pdf`); close(); };
  });
}

// ---------------------------------------------------------------- akcie
const actions = {
  'auth-tab': (b) => renderAuth(b.dataset.tab),
  'passkey-login': async () => {
    try {
      const optionsJSON = await api('POST', '/api/webauthn/login/options');
      const assertion = await WA.startAuthentication({ optionsJSON });
      S.me = await api('POST', '/api/webauthn/login/verify', assertion);
      boot();
    } catch (err) { renderAuth('login', err.name === 'NotAllowedError' ? 'Overenie bolo zrušené.' : err.message); }
  },
  'open-view': (b) => openView({ type: b.dataset.type, id: b.dataset.id ? Number(b.dataset.id) : undefined }),
  'open-entry': (b) => openEntry(Number(b.dataset.id)),
  'panel': (b) => setPanel(b.dataset.panel),
  'new-diary': newDiaryDialog,
  'diary-settings': diarySettingsDialog,
  'export-diary': exportDiaryDialog,
  'account': accountDialog,
  'lock-diary': async () => { await api('POST', `/api/diaries/${S.view.id}/lock`); S.entry = null; renderDetail(); await afterUnlock(); toast('Denník bol zamknutý.'); },
  'unlock-bio': async () => {
    try {
      const optionsJSON = await api('POST', `/api/diaries/${S.view.id}/unlock/options`);
      const assertion = await WA.startAuthentication({ optionsJSON });
      await api('POST', `/api/diaries/${S.view.id}/unlock`, { assertion });
      await afterUnlock();
    } catch (err) { $('#unlock-err').textContent = err.name === 'NotAllowedError' ? 'Overenie bolo zrušené.' : err.message; }
  },
  'logout': async () => { await api('POST', '/api/logout'); location.reload(); },
  'new-entry': () => { S.mode = 'new'; S.entry = null; S.stale = false; renderDetail(); renderList(); setPanel('detail'); },
  'edit': () => { S.mode = 'edit'; S.stale = false; renderDetail(); },
  'cancel-edit': () => { S.mode = 'view'; S.stale = false; renderDetail(); if (!S.entry) setPanel('list'); },
  'reload-entry': async () => { const id = S.entry.id; S.mode = 'view'; await openEntry(id, { keepPanel: true }); S.mode = 'edit'; renderDetail(); },
  'toggle-important': async () => {
    S.entry = await api('PATCH', `/api/entries/${S.entry.id}/important`, { important: !S.entry.important });
    renderDetail(); await Promise.all([loadItems(), loadDiaries()]);
  },
  'delete': async () => {
    if (!await confirmDialog('Zmazať zápis?', `Zápis „${esc(S.entry.title)}“ sa presunie do archívu. Odtiaľ ho môžete kedykoľvek obnoviť.`, 'Zmazať', true)) return;
    await api('DELETE', `/api/entries/${S.entry.id}`);
    S.entry = null; renderDetail(); setPanel('list'); toast('Zápis bol presunutý do archívu.');
    await Promise.all([loadItems(), loadDiaries()]);
  },
  'restore': async () => {
    await api('POST', `/api/archive/${S.entry.id}/restore`);
    toast(`Zápis bol obnovený do denníka „${S.entry.diaryName}“.`); S.entry = null; renderDetail(); setPanel('list');
    await Promise.all([loadItems(), loadDiaries()]);
  },
  'purge': async () => {
    if (!await confirmDialog('Zmazať natrvalo?', 'Zápis sa odstráni definitívne a už ho nebude možné obnoviť.', 'Zmazať natrvalo', true)) return;
    await api('DELETE', `/api/archive/${S.entry.id}`);
    S.entry = null; renderDetail(); setPanel('list'); await loadItems();
  },
  'share': shareDialog,
  'export': (b) => download(`/api/entries/${S.entry.id}/export?format=${b.dataset.format}`),
  'search-keyword': (b) => { S.q = b.dataset.k; renderList(); runSearch(); setPanel('list'); },
};
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-action]');
  if (!b || b.tagName === 'SELECT') return;
  const fn = actions[b.dataset.action];
  if (!fn) return;
  ev.preventDefault();
  try { await fn(b); } catch (err) { toast(err.message, true); }
});
document.addEventListener('change', async (ev) => {
  if (ev.target.dataset.action === 'sort') { S.sort = ev.target.value; await loadItems(); }
});

// ---------------------------------------------------------------- synchronizácia (WebSocket)
let ws; let retry = 1000;
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => { S.online = true; retry = 1000; renderSidebar(); };
  ws.onclose = () => { S.online = false; renderSidebar(); if (S.me) setTimeout(connect, retry = Math.min(retry * 2, 15000)); };
  ws.onmessage = (m) => onSync(JSON.parse(m.data)).catch(() => {});
}
async function onSync(msg) {
  if (msg.type === 'hello') { if (S.view) { await loadDiaries(); await loadItems(); } return; }
  if (msg.type === 'diaries.changed') { await loadDiaries(); renderList(); return; }
  const fromHere = msg.origin === CLIENT_ID;
  if (msg.type === 'entry.changed' || msg.type === 'entry.archived' || msg.type === 'archive.changed') {
    await loadDiaries();
    const v = S.view;
    if (v && (v.type !== 'diary' || v.id === msg.diaryId || msg.diaryIds?.includes(v.id)) && v.type !== 'shared') await loadItems();
    if (v?.type === 'shared') await loadItems();
    if (S.q) await runSearch();
    if (S.entry && S.entry.id === msg.entryId && !fromHere) {
      if (msg.type === 'entry.archived') { S.entry = null; S.mode = 'view'; renderDetail(); toast('Zápis bol zmazaný na inom zariadení.'); }
      else if (S.mode === 'edit') { S.stale = true; const slot = $('#stale-slot'); if (slot) slot.innerHTML = staleBanner(); }
      else await openEntry(S.entry.id, { keepPanel: true });
    }
  }
  if (msg.type === 'shared.changed' && S.view?.type === 'shared') await loadItems();
}

// ---------------------------------------------------------------- štart
async function boot() {
  try { S.me = await api('GET', '/api/me'); } catch { S.me = null; }
  if (!S.me) return renderAuth();
  await loadDiaries();
  const m = location.hash.match(/^#\/shared\/(\d+)/);
  S.view = m ? { type: 'shared' } : { type: 'diary', id: S.diaries[0]?.id };
  renderShell();
  await loadItems();
  if (m) { history.replaceState(null, '', '/'); await openEntry(Number(m[1])); }
  connect();
}
if ('serviceWorker' in navigator && location.hostname !== '127.0.0.1') navigator.serviceWorker.register('/sw.js').catch(() => {});
boot();
