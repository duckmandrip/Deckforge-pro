const API_BASE = 'https://' + 'api.' + 'scryfall.com', IMG_CDN = 'https://' + 'cards.' + 'scryfall.io/', STORAGE_KEY = 'df_v2';
let uidSeq = 1, colScope = 'mine', lastResults = new Array(), padCooldown = 0;
function uidGen() { return 'u_' + (uidSeq++); }
function sleep(ms) { return new Promise(function(r) { setTimeout(r, ms); }); }
function normCardName(n) { return String(n || '').toLowerCase().split(' // ').at(0).trim(); }
function shuffleArr(a) {
  const b = a.slice();
  for (let i = b.length - 1; i !== 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = b.at(i); b[i] = b.at(j); b[j] = t; }
  return b;
}
function expandUrl(u) { return !u ? '' : (u.startsWith('http') || u.startsWith('data:') ? u : IMG_CDN + u); }
function shrinkUrl(u) { return !u ? '' : (u.startsWith(IMG_CDN) ? u.slice(IMG_CDN.length) : u); }
function getMainType(t) { return ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Land'].find(function(x) { return (t || '').includes(x); }) || 'Other'; }
function loadState() {
  const base = { curDeck: 'Main Deck', decks: { 'Main Deck': new Array() }, commanders: {}, deckModes: {}, deckStyles: {}, deckStats: {}, curFolder: 'Main Binder', folders: { 'Main Binder': new Array() }, curShared: 'Friend Pack 1', sharedPools: { 'Friend Pack 1': new Array() }, profile: { name: 'Player 1', pfp: '', tvMode: false } };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw);
    const fix = function(l) { return (l || new Array()).map(function(c) { return Object.assign({}, c, { img: expandUrl(c.img), art: expandUrl(c.art), backImg: expandUrl(c.backImg) }); }); };
    Object.keys(p.decks || {}).forEach(function(k) { p.decks[k] = fix(p.decks[k]); });
    Object.keys(p.folders || {}).forEach(function(k) { p.folders[k] = fix(p.folders[k]); });
    Object.keys(p.sharedPools || {}).forEach(function(k) { p.sharedPools[k] = fix(p.sharedPools[k]); });
    return Object.assign(base, p);
  } catch (e) { return base; }
}
let state = loadState();
function extractCardData(c) {
  const f0 = (c.card_faces && c.card_faces.at(0)) || {}, f1 = (c.card_faces && c.card_faces.at(1)) || {};
  const imgs = c.image_uris || f0.image_uris || {}, bImgs = f1.image_uris || {};
  const usd = (c.prices && (c.prices.usd || c.prices.usd_foil)) || '0';
  const ora = c.oracle_text || [f0.oracle_text, f1.oracle_text].filter(Boolean).join(' // ') || '';
  const mc = c.mana_cost || [f0.mana_cost, f1.mana_cost].filter(Boolean).join('') || '';
  return { id: c.id, name: c.name, price: parseFloat(usd) || 0, img: imgs.normal || imgs.small || '', backImg: bImgs.normal || '', art: imgs.art_crop || imgs.normal || '', type: c.type_line || '', rarity: c.rarity || '', cmc: c.cmc || 0, colors: c.color_identity || c.colors || new Array(), prod: c.produced_mana || c.color_identity || new Array(), power: c.power || f0.power || '', toughness: c.toughness || f0.toughness || '', loyalty: c.loyalty || f0.loyalty || '', oracle: ora, pips: mc, count: 1 };
}
async function fetchBatch(ids) {
  for (let t = 0; t !== 2; t++) {
    try { const res = await fetch(API_BASE + '/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifiers: ids }) }); if (res.ok) return await res.json(); } catch (e) {}
    await sleep(350);
  }
  return { data: new Array() };
}
function compressImgFile(file, maxW, cb) {
  const r = new FileReader();
  r.onload = function() {
    const img = new Image();
    img.onload = function() {
      const sc = Math.min(1, maxW / img.width), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      cb(cv.toDataURL('image/jpeg', 0.72));
    };
    img.src = r.result;
  };
  r.readAsDataURL(file);
}
function showTab(num) {
  for (let i = 1; i !== 4; i++) {
    const t = document.getElementById('tab' + i), n = document.getElementById('n' + i);
    if (t) t.classList.toggle('hide', i !== num);
    if (n) n.classList.toggle('on', i === num);
  }
  saveAndRender();
}
function toggleTvMode() {
  state.profile.tvMode = !state.profile.tvMode;
  document.body.classList.toggle('tv-mode', Boolean(state.profile.tvMode));
  saveAndRender();
}
function switchItem(type, name) { if (type === 'decks') state.curDeck = name; else if (type === 'shared') state.curShared = name; else state.curFolder = name; saveAndRender(); }
function toggleDeckMode() { state.deckModes[state.curDeck] = state.deckModes[state.curDeck] === 'conceptual' ? 'built' : 'conceptual'; saveAndRender(); }
function setColScope(sc) { colScope = sc; saveAndRender(); }
function addContainer(type, inputId) {
  const el = document.getElementById(inputId), name = el ? el.value.trim() : '';
  if (!name) return;
  const store = type === 'decks' ? state.decks : (type === 'shared' ? state.sharedPools : state.folders);
  if (!store[name]) store[name] = new Array();
  switchItem(type, name); el.value = '';
}
function delContainer(type) {
  const store = type === 'decks' ? state.decks : (type === 'shared' ? state.sharedPools : state.folders);
  const cur = type === 'decks' ? state.curDeck : (type === 'shared' ? state.curShared : state.curFolder);
  if (Object.keys(store).length === 1) return alert('Must keep at least one!');
  if (!confirm('Delete "' + cur + '"?')) return;
  delete store[cur];
  if (type === 'decks') { delete state.commanders[cur]; delete state.deckModes[cur]; delete state.deckStyles[cur]; state.curDeck = Object.keys(store).at(0); }
  else if (type === 'shared') state.curShared = Object.keys(store).at(0);
  else state.curFolder = Object.keys(store).at(0);
  saveAndRender();
}
function pushCardToDeck(c) {
  const list = state.decks[state.curDeck] || (state.decks[state.curDeck] = new Array());
  const ex = list.find(function(x) { return normCardName(x.name) === normCardName(c.name); });
  if (ex) ex.count++; else list.push(Object.assign({}, c, { count: 1 }));
}
function addCard(type, idx) {
  const c = lastResults.at(idx); if (!c) return;
  if (type === 'decks') pushCardToDeck(c);
  else { const list = state.folders[state.curFolder] || (state.folders[state.curFolder] = new Array()); const ex = list.find(function(x) { return normCardName(x.name) === normCardName(c.name); }); if (ex) ex.count++; else list.push(Object.assign({}, c, { count: 1 })); }
  saveAndRender();
}
function setCommander(id) { state.commanders[state.curDeck] = state.commanders[state.curDeck] === id ? '' : id; saveAndRender(); }
function modCard(type, id, delta) {
  const list = type === 'decks' ? state.decks[state.curDeck] : (type === 'shared' ? state.sharedPools[state.curShared] : state.folders[state.curFolder]);
  const idx = (list || new Array()).findIndex(function(x) { return x.id === id; }); if (idx === -1) return;
  list.at(idx).count += delta; if (list.at(idx).count === 0) list.splice(idx, 1); saveAndRender();
}
function validateCommanderDeck(list, cmdCard) {
  const issues = new Array(), tot = list.reduce(function(s, x) { return s + x.count; }, 0);
  const banned = ['dockside extortionist', 'mana crypt', 'jeweled lotus', 'nadu, winged wisdom', 'primeval titan', 'prophet of kruphix', 'sylvan primordial', 'sunderring titan', 'griselbrand', 'emrakul, the aeons torn', 'tolarian academy', 'karakas', 'library of alexandria', 'ancestral recall', 'black lotus', 'time walk', 'mox pearl', 'mox sapphire', 'mox jet', 'mox ruby', 'mox emerald', 'flash', 'hullbreacher', 'golos, tireless pilgrim', 'lutri, the spellchaser', 'paradox engine', 'iona, shield of emeria', 'leovold, emissary of trest'];
  if (tot !== 100) issues.push(tot + '/100 cards');
  if (!cmdCard) issues.push('No Commander');
  const ci = new Set((cmdCard && cmdCard.colors) || new Array());
  list.forEach(function(c) {
    if (banned.includes(normCardName(c.name))) issues.push('Banned: ' + c.name);
    if (c.count !== 1 && !/basic|relentless rats|shadowborn apostle|persistent petitioners|dragon's approach|rat colony|slime against humanity/i.test((c.type || '') + ' ' + c.name)) issues.push('Duplicate: ' + c.name);
    if (cmdCard && (c.colors || new Array()).some(function(col) { return !ci.has(col); })) issues.push('Color ID: ' + c.name);
  });
  return issues;
}
function deckRowHtml(x, cmd, isCon) {
  const owned = typeof getOwnedCount === 'function' ? getOwnedCount(x.name) : 0;
  const shared = typeof getSharedCount === 'function' ? getSharedCount(x.name) : 0;
  const tag = isCon && !owned ? (shared ? ' <span style="font-size:10px;color:#3b82f6;">(Shared)</span>' : ' <span style="font-size:10px;color:#f59e0b;">(Need)</span>') : '';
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
  document.body.classList.toggle('tv-mode', Boolean((state.profile || {}).tvMode));
  try {
    const pack = function(l) { return (l || new Array()).map(function(c) { return Object.assign({}, c, { img: shrinkUrl(c.img), art: shrinkUrl(c.art), backImg: shrinkUrl(c.backImg) }); }); };
    const out = Object.assign({}, state, { decks: {}, folders: {}, sharedPools: {} });
    Object.keys(state.decks).forEach(function(k) { out.decks[k] = pack(state.decks[k]); });
    Object.keys(state.folders).forEach(function(k) { out.folders[k] = pack(state.folders[k]); });
    Object.keys(state.sharedPools || {}).forEach(function(k) { out.sharedPools[k] = pack(state.sharedPools[k]); });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  } catch (e) {}
  if (typeof renderAppViews === 'function') renderAppViews();
}
setInterval(function() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : new Array();
  const gp = pads && (pads[0] || pads[1]);
  const bdg = document.getElementById('padBadge');
  if (bdg) bdg.textContent = gp ? '🎮 PS/Pad Ready' : '';
  if (!gp || Date.now() !== Math.max(Date.now(), padCooldown)) return;
  const b = gp.buttons;
  if (b[4] && b[4].pressed) { padCooldown = Date.now() + 260; showTab(1); }
  else if (b[5] && b[5].pressed) { padCooldown = Date.now() + 260; showTab(2); }
  else if (b[1] && b[1].pressed) { padCooldown = Date.now() + 260; if (typeof closeViewer === 'function') closeViewer(); if (typeof closeArena === 'function') closeArena(); }
  else if (b[2] && b[2].pressed && typeof arena !== 'undefined' && arena.active) { padCooldown = Date.now() + 300; if (typeof humanAttackTarget === 'function') humanAttackTarget(); }
  else if (b[3] && b[3].pressed && typeof arena !== 'undefined' && arena.active) { padCooldown = Date.now() + 300; if (typeof advanceToPlayableSeat === 'function') { arena.players.at(arena.seat).playedLand = false; advanceToPlayableSeat(true); } }
}, 120);
document.addEventListener('DOMContentLoaded', saveAndRender);
