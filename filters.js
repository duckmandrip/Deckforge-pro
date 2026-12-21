let selColors = new Array();

function toggleFilterBox() {
  const box = document.getElementById('filterBox');
  box.className = box.className === 'fbox' ? 'fbox hide' : 'fbox';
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
  document.querySelectorAll('.cchip').forEach(b => b.className = 'cchip');
  ['fType', 'fCmc', 'fRarity', 'fOwned'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('q').value = '';
}

function buildFilteredQuery(rawText) {
  let parts = new Array();
  if (rawText) parts.push(rawText);
  if (selColors.length) {
    if (selColors.includes('c') && selColors.length === 1) parts.push('c=c');
    else parts.push('c>=' + selColors.filter(x => x !== 'c').join(''));
  }
  const type = document.getElementById('fType')?.value;
  const cmc = document.getElementById('fCmc')?.value;
  const rar = document.getElementById('fRarity')?.value;
  if (type) parts.push('t:' + type);
  if (cmc) parts.push(cmc === '6+' ? 'mv>=6' : 'mv=' + cmc);
  if (rar) parts.push('r:' + rar);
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
