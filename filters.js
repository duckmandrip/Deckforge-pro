let selColors = new Array();
let advFilterOpen = false;
let idMode = false;

function toggleFilterBox() {
  const box = document.getElementById('filterBox');
  box.className = box.className === 'fbox' ? 'fbox hide' : 'fbox';
}

function toggleAdvFilter() {
  advFilterOpen = !advFilterOpen;
  document.getElementById('advFilterBox').className = advFilterOpen ? 'adv-box' : 'adv-box hide';
  document.getElementById('advToggleBtn').textContent = advFilterOpen ? '- Hide Combo & Advanced' : '+ Combo, Subtype & Keywords';
}

function toggleIdMode() {
  idMode = !idMode;
  const btn = document.getElementById('idModeBtn');
  btn.textContent = idMode ? 'Commander ID (<=)' : 'Exact Color (>=)';
  btn.style.background = idMode ? '#10b981' : '#282834';
}

function toggleColor(c, btn) {
  if (selColors.includes(c)) {
    selColors = selColors.filter(x => x !== c);
    btn.className = 'cchip';
  } else {
    selColors.push(c);
    btn.className = 'cchip on';
  }
}

function resetFilters() {
  selColors = new Array();
  idMode = false;
  const idBtn = document.getElementById('idModeBtn');
  if (idBtn) { idBtn.textContent = 'Exact Color (>=)'; idBtn.style.background = '#282834'; }
  document.querySelectorAll('.cchip').forEach(b => b.className = 'cchip');
  ['fType', 'fSub', 'fCmc', 'fRarity', 'fFormat', 'fPrice', 'fSort', 'fOwned', 'fCombo', 'fKw', 'fOracle'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  document.getElementById('q').value = '';
}

function buildFilteredQuery(rawText) {
  let parts = new Array();
  if (rawText) parts.push(rawText);

  if (selColors.length) {
    const pureColors = selColors.filter(x => x !== 'c').join('');
    if (selColors.includes('c') && !pureColors) {
      parts.push(idMode ? 'id=c' : 'c=c');
    } else if (pureColors) {
      parts.push((idMode ? 'id<=' : 'c>=') + pureColors);
    }
  }

  const type = document.getElementById('fType')?.value;
  const sub = document.getElementById('fSub')?.value.trim();
  const cmc = document.getElementById('fCmc')?.value;
  const rar = document.getElementById('fRarity')?.value;
  const fmt = document.getElementById('fFormat')?.value;
  const price = document.getElementById('fPrice')?.value;
  const sort = document.getElementById('fSort')?.value;
  const combo = document.getElementById('fCombo')?.value;
  const kw = document.getElementById('fKw')?.value;
  const oracle = document.getElementById('fOracle')?.value.trim();

  if (type) parts.push('t:' + type);
  if (sub) parts.push('t:' + sub.replace(/\s+/g, ''));
  if (cmc) parts.push(cmc === '6+' ? 'mv>=6' : 'mv=' + cmc);
  if (rar) parts.push('r:' + rar);
  if (fmt) parts.push('f:' + fmt);
  if (price) parts.push('usd<=' + price);
  if (combo) parts.push(combo);
  if (kw) parts.push('kw:' + kw);
  if (oracle) parts.push('o:"' + oracle.replace(/"/g, '') + '"');
  if (sort) parts.push(sort);

  return parts.join(' ');
}

function getOwnedCount(cardName) {
  let total = 0;
  Object.values(state.folders || {}).forEach(list => {
    list.forEach(item => {
      if (item.name.toLowerCase() === cardName.toLowerCase()) total += item.count;
    });
  });
  return total;
}

function applyOwnershipFilter(cards) {
  const mode = document.getElementById('fOwned')?.value || '';
  if (!mode) return cards;
  return cards.filter(c => {
    const owned = getOwnedCount(c.name) > 0;
    return mode === 'owned' ? owned : !owned;
  });
}
