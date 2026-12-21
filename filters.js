let selColors = new Array(), exactIdMode = true, selSubs = new Array(), selTrigs = new Array();
const SUB_LIST = ['Elf', 'Goblin', 'Zombie', 'Vampire', 'Wizard', 'Dragon', 'Angel', 'Merfolk', 'Human', 'Spirit', 'Equipment', 'Aura'];
const TRIG_LIST = [
  ['ETB', 'o:"enters"'], ['Dies / LTB', '(o:"dies" or o:"leaves the battlefield")'],
  ['On Cast', 'o:"whenever you cast"'], ['Combat Hit', 'o:"deals combat damage"'],
  ['Upkeep / End', '(o:"beginning of your upkeep" or o:"beginning of your end step")'],
  ['Sacrifice', 'o:"sacrifice"'], ['Graveyard', 'o:"from your graveyard"'],
  ['+1/+1 Counter', 'o:"+1/+1 counter"'], ['Card Draw', 'o:"whenever you draw"'],
  ['Lifegain', 'o:"whenever you gain life"'], ['Tokens', '(o:"create" o:"token")'], ['Untap', 'o:"untap"']
];
function toggleFilterBox() { const b = document.getElementById('filterBox'); if (b) b.classList.toggle('hide'); initAdvChips(); }
function toggleAdvFilter() { const b = document.getElementById('advFilterBox'); if (b) b.classList.toggle('hide'); initAdvChips(); }
function toggleIdMode() {
  exactIdMode = !exactIdMode;
  const btn = document.getElementById('idModeBtn');
  if (btn) btn.textContent = exactIdMode ? 'Exact Color (=)' : 'Commander ID (<' + '=)';
}
function toggleChipArr(arr, val, btn) {
  const idx = arr.indexOf(val);
  if (idx === -1) { arr.push(val); btn.classList.add('on'); } else { arr.splice(idx, 1); btn.classList.remove('on'); }
}
function toggleColor(c, btn) { toggleChipArr(selColors, c, btn); }
function initAdvChips() {
  const sBox = document.getElementById('subChips'), tBox = document.getElementById('trigChips');
  if (sBox && !sBox.innerHTML) sBox.innerHTML = SUB_LIST.map(function(s) {
    return '<button type="button" class="mchip" onclick="toggleChipArr(selSubs,\'' + s + '\',this)">' + s + '</button>';
  }).join('');
  if (tBox && !tBox.innerHTML) tBox.innerHTML = TRIG_LIST.map(function(t, i) {
    return '<button type="button" class="mchip" onclick="toggleChipArr(selTrigs,' + i + ',this)">' + t.at(0) + '</button>';
  }).join('');
}
function resetFilters() {
  selColors = new Array(); selSubs = new Array(); selTrigs = new Array();
  document.querySelectorAll('.cchip,.mchip').forEach(function(b) { b.classList.remove('on'); });
  ['fType', 'fCmc', 'fFormat', 'fRarity', 'fPrice', 'fOwned', 'fSort', 'fCombo', 'fKw'].forEach(function(id) { const el = document.getElementById(id); if (el) el.value = ''; });
}
function buildFilteredQuery(rawText) {
  const p = new Array(), val = function(id) { return (document.getElementById(id) || {}).value || ''; };
  if (rawText) p.push(rawText);
  if (selColors.length) p.push((exactIdMode ? 'id=' : 'id<' + '=') + selColors.join(''));
  if (val('fType')) p.push('t:' + val('fType'));
  if (val('fCmc')) p.push(val('fCmc') === '6+' ? 'mv>' + '=6' : 'mv=' + val('fCmc'));
  if (val('fFormat')) p.push('f:' + val('fFormat'));
  if (val('fRarity')) p.push('r:' + val('fRarity'));
  if (val('fPrice')) p.push('usd<' + '=' + val('fPrice'));
  if (val('fCombo')) p.push(val('fCombo'));
  if (val('fKw')) p.push('kw:' + val('fKw'));
  if (selSubs.length) p.push('(' + selSubs.map(function(s) { return 't:' + s.toLowerCase(); }).join(' or ') + ')');
  selTrigs.forEach(function(idx) { if (TRIG_LIST.at(idx)) p.push(TRIG_LIST.at(idx).at(1)); });
  if (val('fSort')) p.push(val('fSort'));
  return p.join(' ').trim();
}
function getOwnedCount(name) {
  const t = normCardName(name); let n = 0;
  Object.values(state.folders || {}).forEach(function(l) { l.forEach(function(c) { if (normCardName(c.name) === t) n += c.count; }); });
  Object.keys(state.decks || {}).forEach(function(k) {
    if ((state.deckModes || {})[k] === 'conceptual') return;
    state.decks[k].forEach(function(c) { if (normCardName(c.name) === t) n += c.count; });
  });
  return n;
}
function getSharedCount(name) {
  const t = normCardName(name); let n = 0;
  Object.values(state.sharedPools || {}).forEach(function(l) { l.forEach(function(c) { if (normCardName(c.name) === t) n += c.count; }); });
  return n;
}
function applyOwnershipFilter(cards) {
  const m = (document.getElementById('fOwned') || {}).value || '';
  if (!m) return cards;
  return cards.filter(function(c) {
    const own = getOwnedCount(c.name), shr = getSharedCount(c.name);
    if (m === 'owned') return Boolean(own);
    if (m === 'shared') return Boolean(shr);
    return !own && !shr;
  });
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
    const own = getOwnedCount(c.name), shr = getSharedCount(c.name);
    const oTag = own ? '<span class="own-tag">Own: ' + own + '</span>' : '';
    const sTag = shr ? '<span class="shr-tag">Shr: ' + shr + '</span>' : '';
    return '<div class="card">' + oTag + sTag + '<img src="' + c.img + '" loading="lazy" /><div class="name">' + c.name + '</div><div class="price">$' + c.price.toFixed(2) + '</div><div class="btns"><button onclick="addCard(\'decks\',' + idx + ')">+Deck</button><button style="background:#10b981;" onclick="addCard(\'folders\',' + idx + ')">+Col</button></div></div>';
  }).join('');
}
