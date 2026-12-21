let selColors = new Array(), exactIdMode = true;
function toggleFilterBox() { const b = document.getElementById('filterBox'); if (b) b.classList.toggle('hide'); }
function toggleAdvFilter() { const b = document.getElementById('advFilterBox'); if (b) b.classList.toggle('hide'); }
function toggleIdMode() {
  exactIdMode = !exactIdMode;
  const btn = document.getElementById('idModeBtn');
  if (btn) btn.textContent = exactIdMode ? 'Exact Color (>=' + ')' : 'Commander ID (<' + '=)';
}
function toggleColor(c, btn) {
  const idx = selColors.indexOf(c);
  if (idx === -1) { selColors.push(c); btn.classList.add('on'); } else { selColors.splice(idx, 1); btn.classList.remove('on'); }
}
function resetFilters() {
  selColors = new Array();
  document.querySelectorAll('.cchip').forEach(function(b) { b.classList.remove('on'); });
  ['fType', 'fCmc', 'fFormat', 'fRarity', 'fPrice', 'fOwned', 'fSort', 'fCombo', 'fKw', 'fSub', 'fOracle'].forEach(function(id) { const el = document.getElementById(id); if (el) el.value = ''; });
}
function buildFilteredQuery(rawText) {
  const p = new Array(), val = function(id) { return (document.getElementById(id) || {}).value || ''; };
  if (rawText) p.push(rawText);
  if (selColors.length) p.push((exactIdMode ? 'id>' + '=' : 'id<' + '=') + selColors.join(''));
  if (val('fType')) p.push('t:' + val('fType'));
  if (val('fCmc')) p.push(val('fCmc') === '6+' ? 'mv>' + '=6' : 'mv=' + val('fCmc'));
  if (val('fFormat')) p.push('f:' + val('fFormat'));
  if (val('fRarity')) p.push('r:' + val('fRarity'));
  if (val('fPrice')) p.push('usd<' + '=' + val('fPrice'));
  if (val('fCombo')) p.push(val('fCombo'));
  if (val('fKw')) p.push('kw:' + val('fKw'));
  if (val('fSub').trim()) p.push('t:' + val('fSub').trim());
  if (val('fOracle').trim()) p.push('o:"' + val('fOracle').trim() + '"');
  if (val('fSort')) p.push(val('fSort'));
  return p.join(' ').trim();
}
function getOwnedCount(name) {
  const t = (name || '').toLowerCase(); let n = 0;
  Object.values(state.folders || {}).forEach(function(l) { l.forEach(function(c) { if ((c.name || '').toLowerCase() === t) n += c.count; }); });
  Object.keys(state.decks || {}).forEach(function(k) {
    if ((state.deckModes || {})[k] === 'conceptual') return;
    state.decks[k].forEach(function(c) { if ((c.name || '').toLowerCase() === t) n += c.count; });
  });
  return n;
}
function applyOwnershipFilter(cards) {
  const m = (document.getElementById('fOwned') || {}).value || '';
  return !m ? cards : cards.filter(function(c) { return m === 'owned' ? Boolean(getOwnedCount(c.name)) : !getOwnedCount(c.name); });
}
