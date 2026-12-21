function toggleStatsBox() {
  const b = document.getElementById('deckStatsBox');
  if (!b) return;
  b.classList.toggle('hide');
  if (!b.classList.contains('hide')) renderDeckStats();
}
function renderDeckStats() {
  const box = document.getElementById('deckStatsBox');
  if (!box || box.classList.contains('hide')) return;
  const list = state.decks[state.curDeck] || new Array();
  let total = 0, lands = 0, nonLands = 0, mvSum = 0;
  const curve = new Array(8).fill(0);
  const cols = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  const types = { Creature: 0, Instant: 0, Sorcery: 0, Artifact: 0, Enchantment: 0, Planeswalker: 0, Land: 0, Other: 0 };
  list.forEach(function(c) {
    const n = c.count || 1, t = c.type || '', isLand = t.includes('Land');
    total += n;
    if (isLand) lands += n;
    else {
      nonLands += n;
      const mv = Math.max(0, Math.floor(c.cmc || 0));
      mvSum += mv * n;
      curve[Math.min(7, mv)] += n;
    }
    const mt = getMainType(t);
    types[mt] = (types[mt] || 0) + n;
    const ci = c.colors && c.colors.length ? c.colors : new Array('C');
    ci.forEach(function(k) { if (cols[k] !== undefined) cols[k] += n; });
  });
  const maxB = Math.max.apply(null, curve.concat(new Array(1)));
  const avgNoLand = nonLands ? (mvSum / nonLands).toFixed(2) : '0.00';
  const avgAll = total ? (mvSum / total).toFixed(2) : '0.00';
  const cColors = { W: '#f8fafc', U: '#3b82f6', B: '#a855f7', R: '#ef4444', G: '#10b981', C: '#71717a' };
  const bars = curve.map(function(v, i) {
    const h = Math.round((v / maxB) * 54);
    const lbl = i === 7 ? '7+' : String(i);
    return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;"><div style="font-size:10px;color:#d4d4d8;">' + v + '</div><div style="width:100%;height:56px;display:flex;align-items:flex-end;background:#121216;border-radius:4px;padding:2px;"><div style="width:100%;height:' + h + 'px;background:#8b5cf6;border-radius:3px;"></div></div><div style="font-size:10px;color:#9ca3af;">' + lbl + '</div></div>';
  }).join('');
  const colChips = Object.keys(cols).filter(function(k) { return cols[k] !== 0; }).map(function(k) {
    return '<span style="background:#121216;border:1px solid ' + cColors[k] + ';color:' + cColors[k] + ';padding:2px 7px;border-radius:6px;font-size:11px;font-weight:bold;">' + k + ': ' + cols[k] + '</span>';
  }).join('');
  const typeTags = Object.keys(types).filter(function(k) { return types[k] !== 0; }).map(function(k) {
    return '<span style="background:#121216;padding:3px 7px;border-radius:6px;font-size:11px;color:#d4d4d8;">' + k + ': <b>' + types[k] + '</b></span>';
  }).join('');
  const top3 = list.slice().sort(function(a, b) { return b.price - a.price; }).slice(0, 3).map(function(c) {
    return '<div style="display:flex;justify-content:space-between;font-size:11px;padding:2px 0;"><span>' + c.name + '</span><span style="color:#10b981;font-weight:bold;">$' + c.price.toFixed(2) + '</span></div>';
  }).join('');
  box.innerHTML = '<div style="display:flex;justify-content:space-between;font-size:11px;color:#9ca3af;margin-bottom:8px;"><span>Avg MV: <b style="color:#fff;">' + avgNoLand + '</b> (' + avgAll + ' w/ lands)</span><span>Lands: <b style="color:#10b981;">' + lands + '</b> / ' + total + '</span></div>'
    + '<div style="display:flex;gap:4px;margin-bottom:10px;">' + bars + '</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px;">' + (colChips || '<span style="font-size:11px;color:#71717a;">No cards</span>') + '</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px;">' + typeTags + '</div>'
    + (top3 ? '<div style="border-top:1px solid #2e2e3a;padding-top:6px;"><div style="font-size:10px;color:#a78bfa;font-weight:bold;margin-bottom:2px;">TOP VALUE CARDS</div>' + top3 + '</div>' : '');
}
