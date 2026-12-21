const API_BASE = 'https://' + 'api.' + 'scryfall.com';
const IMG_CDN = 'https://' + 'cards.' + 'scryfall.io/';
const STORAGE_KEY = 'df_v2';
function expandUrl(u) { return !u ? '' : (u.startsWith('http') ? u : IMG_CDN + u); }
function shrinkUrl(u) { return !u ? '' : (u.startsWith(IMG_CDN) ? u.slice(IMG_CDN.length) : u); }

function loadState() {
  const base = { curDeck: 'Main Deck', decks: { 'Main Deck': new Array() }, commanders: {}, deckModes: {}, curFolder: 'Main Binder', folders: { 'Main Binder': new Array() } };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw);
    const fix = function(l) { return (l || new Array()).map(function(c) { return Object.assign({}, c, { img: expandUrl(c.img), art: expandUrl(c.art) }); }); };
    Object.keys(p.decks || {}).forEach(function(k) { p.decks[k] = fix(p.decks[k]); });
    Object.keys(p.folders || {}).forEach(function(k) { p.folders[k] = fix(p.folders[k]); });
    return Object.assign(base, p);
  } catch (e) { return base; }
}
let state = loadState(), lastResults = new Array();

function showTab(num) {
  for (let i = 1; i !== 4; i++) {
    const t = document.getElementById('tab' + i), n = document.getElementById('n' + i);
    if (t) t.classList.toggle('hide', i !== num);
    if (n) n.classList.toggle('on', i === num);
  }
  saveAndRender();
}
function switchItem(type, name) { if (type === 'decks') state.curDeck = name; else state.curFolder = name; saveAndRender(); }
function toggleDeckMode() {
  const cur = state.curDeck;
  state.deckModes[cur] = state.deckModes[cur] === 'conceptual' ? 'built' : 'conceptual';
  saveAndRender();
}
function addContainer(type, inputId) {
  const el = document.getElementById(inputId), name = el ? el.value.trim() : '';
  if (!name) return;
  const store = type === 'decks' ? state.decks : state.folders;
  if (!store[name]) store[name] = new Array();
  if (type === 'decks') state.curDeck = name; else state.curFolder = name;
  el.value = ''; saveAndRender();
}
function delContainer(type) {
  const store = type === 'decks' ? state.decks : state.folders, cur = type === 'decks' ? state.curDeck : state.curFolder;
  if (Object.keys(store).length === 1) return alert('Must keep at least one!');
  if (!confirm('Delete "' + cur + '"?')) return;
  delete store[cur];
  if (type === 'decks') { delete state.commanders[cur]; delete state.deckModes[cur]; state.curDeck = Object.keys(store).at(0); }
  else state.curFolder = Object.keys(store).at(0);
  saveAndRender();
}
function extractCardData(c) {
  const f0 = (c.card_faces && c.card_faces.at(0)) || {}, f1 = (c.card_faces && c.card_faces.at(1)) || {};
  const imgs = c.image_uris || f0.image_uris || {};
  const usd = (c.prices && (c.prices.usd || c.prices.usd_foil)) || '0';
  const ora = c.oracle_text || [f0.oracle_text, f1.oracle_text].filter(Boolean).join(' // ') || '';
  const mc = c.mana_cost || [f0.mana_cost, f1.mana_cost].filter(Boolean).join('') || '';
  return { id: c.id, name: c.name, price: parseFloat(usd) || 0, img: imgs.normal || imgs.small || '', art: imgs.art_crop || imgs.normal || '', type: c.type_line || '', rarity: c.rarity || '', cmc: c.cmc || 0, colors: c.color_identity || c.colors || new Array(), oracle: ora, pips: mc, count: 1 };
}
async function doSearch(e) {
  if (e) e.preventDefault();
  const qEl = document.getElementById('q'), st = document.getElementById('status'), resEl = document.getElementById('results');
  const query = buildFilteredQuery(qEl ? qEl.value.trim() : '');
  if (!query) { st.textContent = 'Enter a card name or pick a filter.'; return; }
  st.textContent = 'Searching Scryfall...'; resEl.innerHTML = '';
  try {
    const j = await (await fetch(API_BASE + '/cards/search?q=' + encodeURIComponent(query))).json();
    if (!j.data) { st.textContent = j.details || 'No cards found.'; return; }
    lastResults = applyOwnershipFilter(j.data.map(extractCardData));
    st.textContent = 'Showing ' + lastResults.length + ' cards'; renderSearch();
  } catch (err) { st.textContent = 'Search error: ' + err.message; }
}
function renderSearch() {
  const resEl = document.getElementById('results'); if (!resEl) return;
  resEl.innerHTML = lastResults.map(function(c, idx) {
    const owned = getOwnedCount(c.name), badge = owned ? '<span class="own-tag">Owned: ' + owned + '</span>' : '';
    return '<div class="card">' + badge + '<img src="' + c.img + '" loading="lazy" /><div class="name">' + c.name + '</div><div class="price">$' + c.price.toFixed(2) + '</div><div class="btns"><button onclick="addCard(\'decks\',' + idx + ')">+Deck</button><button style="background:#10b981;" onclick="addCard(\'folders\',' + idx + ')">+Col</button></div></div>';
  }).join('');
}
function pushCardToDeck(c) {
  const list = state.decks[state.curDeck] || (state.decks[state.curDeck] = new Array());
  const ex = list.find(function(x) { return x.name === c.name; });
  if (ex) ex.count++; else list.push(Object.assign({}, c, { count: 1 }));
}
function addCard(type, idx) {
  const c = lastResults.at(idx); if (!c) return;
  if (type === 'decks') pushCardToDeck(c);
  else { const list = state.folders[state.curFolder] || (state.folders[state.curFolder] = new Array()); const ex = list.find(function(x) { return x.name === c.name; }); if (ex) ex.count++; else list.push(Object.assign({}, c, { count: 1 })); }
  saveAndRender();
}
function folderToDeck(id) { const item = (state.folders[state.curFolder] || new Array()).find(function(x) { return x.id === id; }); if (item) { pushCardToDeck(item); saveAndRender(); } }
function setCommander(id) { state.commanders[state.curDeck] = state.commanders[state.curDeck] === id ? '' : id; saveAndRender(); }
function modCard(type, id, delta) {
  const list = type === 'decks' ? state.decks[state.curDeck] : state.folders[state.curFolder]; if (!list) return;
  const idx = list.findIndex(function(x) { return x.id === id; }); if (idx === -1) return;
  list.at(idx).count += delta; if (list.at(idx).count === 0) list.splice(idx, 1); saveAndRender();
}
function getMainType(t) { return ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Land'].find(function(x) { return (t || '').includes(x); }) || 'Other'; }
function deckRowHtml(x, cmd, isCon) {
  const unowned = isCon && !getOwnedCount(x.name);
  const tag = unowned ? ' <span style="font-size:10px;color:#f59e0b;">(Need)</span>' : '';
  return '<div class="row"><div style="flex:1;min-width:0;cursor:pointer;" onclick="openViewer(\'decks\',\'' + x.id + '\')"><div style="font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (x.id === cmd ? '👑 ' : '') + x.count + 'x ' + x.name + tag + '</div><div style="font-size:11px;color:#10b981;">$' + (x.price * x.count).toFixed(2) + '</div></div><button style="background:#282834;padding:4px 7px;font-size:11px;" onclick="setCommander(\'' + x.id + '\')">👑</button><button style="background:#282834;padding:4px 8px;" onclick="modCard(\'decks\',\'' + x.id + '\',-1)">-</button><button style="padding:4px 8px;" onclick="modCard(\'decks\',\'' + x.id + '\',1)">+</button></div>';
}
function renderDeckGrouped(list, isCon) {
  const mode = (document.getElementById('deckGroup') || {}).value || 'type', cmd = state.commanders[state.curDeck] || '';
  if (mode === 'price') return list.slice().sort(function(a, b) { return b.price - a.price; }).map(function(x) { return deckRowHtml(x, cmd, isCon); }).join('');
  const g = {};
  list.forEach(function(x) { const k = mode === 'cmc' ? ('MV ' + Math.floor(x.cmc || 0)) : (mode === 'color' ? ((x.colors && x.colors.length) ? x.colors.join('') : 'Colorless') : getMainType(x.type)); (g[k] || (g[k] = new Array())).push(x); });
  return Object.keys(g).sort().map(function(k) { return '<div class="grp-hdr">' + k + ' (' + g[k].reduce(function(s, x) { return s + x.count; }, 0) + ')</div>' + g[k].map(function(x) { return deckRowHtml(x, cmd, isCon); }).join(''); }).join('');
}
function fillDropdown(selId, obj, active) {
  const sel = document.getElementById(selId); if (!sel) return;
  sel.innerHTML = Object.keys(obj).map(function(k) { return '<option value="' + k.replace(/"/g, '&quot;') + '"' + (k === active ? ' selected' : '') + '>' + k + ' (' + obj[k].reduce(function(s, x) { return s + x.count; }, 0) + ')</option>'; }).join('');
}
function saveAndRender() {
  try {
    const pack = function(l) { return (l || new Array()).map(function(c) { return Object.assign({}, c, { img: shrinkUrl(c.img), art: shrinkUrl(c.art) }); }); };
    const c = { curDeck: state.curDeck, decks: {}, commanders: state.commanders, deckModes: state.deckModes, curFolder: state.curFolder, folders: {} };
    Object.keys(state.decks).forEach(function(k) { c.decks[k] = pack(state.decks[k]); });
    Object.keys(state.folders).forEach(function(k) { c.folders[k] = pack(state.folders[k]); });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
  } catch (e) { const t = document.getElementById('colToast'); if (t) t.textContent = 'Storage warning: ' + e.message; }
  fillDropdown('deckSel', state.decks, state.curDeck); fillDropdown('folderSel', state.folders, state.curFolder);
  const isCon = (state.deckModes || {})[state.curDeck] === 'conceptual';
  const mBtn = document.getElementById('deckModeBtn');
  if (mBtn) { mBtn.textContent = isCon ? 'Conceptual' : 'Built'; mBtn.style.background = isCon ? '#f59e0b' : '#10b981'; mBtn.style.color = '#121216'; }
  const dList = state.decks[state.curDeck] || new Array();
  document.getElementById('dCount').textContent = dList.reduce(function(s, x) { return s + x.count; }, 0);
  document.getElementById('dTotal').textContent = '$' + dList.reduce(function(s, x) { return s + x.price * x.count; }, 0).toFixed(2);
  document.getElementById('dList').innerHTML = renderDeckGrouped(dList, isCon);
  const cmdCard = dList.find(function(x) { return x.id === state.commanders[state.curDeck]; }), cmdBox = document.getElementById('cmdShowcase');
  if (cmdBox) {
    if (cmdCard) { cmdBox.classList.remove('hide'); cmdBox.innerHTML = '<div class="cmd-banner" style="cursor:pointer;" onclick="openViewer(\'decks\',\'' + cmdCard.id + '\')"><img src="' + cmdCard.art + '" /><div class="cmd-info"><div style="font-size:10px;color:#f59e0b;font-weight:bold;">COMMANDER</div><div style="font-weight:bold;font-size:14px;">' + cmdCard.name + '</div></div></div>'; }
    else cmdBox.classList.add('hide');
  }
  if (typeof renderDeckStats === 'function') renderDeckStats();
  let allC = 0, allT = 0;
  Object.values(state.folders).forEach(function(a) { a.forEach(function(x) { allC += x.count; allT += x.price * x.count; }); });
  Object.keys(state.decks).forEach(function(k) { if ((state.deckModes || {})[k] !== 'conceptual') state.decks[k].forEach(function(x) { allC += x.count; allT += x.price * x.count; }); });
  document.getElementById('allCount').textContent = allC; document.getElementById('allTotal').textContent = '$' + allT.toFixed(2);
  const cList = state.folders[state.curFolder] || new Array();
  document.getElementById('cCount').textContent = cList.reduce(function(s, x) { return s + x.count; }, 0);
  document.getElementById('cTotal').textContent = '$' + cList.reduce(function(s, x) { return s + x.price * x.count; }, 0).toFixed(2);
  document.getElementById('cList').innerHTML = cList.map(function(x) { return '<div class="row"><div style="flex:1;min-width:0;cursor:pointer;" onclick="openViewer(\'folders\',\'' + x.id + '\')"><div style="font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + x.count + 'x ' + x.name + '</div><div style="font-size:11px;color:#10b981;">$' + (x.price * x.count).toFixed(2) + '</div></div><button style="background:#282834;padding:4px 7px;font-size:11px;" onclick="folderToDeck(\'' + x.id + '\')">+Deck</button><button style="background:#282834;padding:4px 8px;" onclick="modCard(\'folders\',\'' + x.id + '\',-1)">-</button><button style="padding:4px 8px;" onclick="modCard(\'folders\',\'' + x.id + '\',1)">+</button></div>'; }).join('');
  if (lastResults.length) renderSearch();
}
saveAndRender();
