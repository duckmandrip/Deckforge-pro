function toggleStatsBox() {
  const b = document.getElementById('deckStatsBox');
  if (!b) return;
  b.classList.toggle('hide');
  if (!b.classList.contains('hide')) renderDeckStats();
}
function statBarRow(label, count, pct, color) {
  return '<div style="margin-bottom:5px;"><div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px;"><span>' + label + '</span><span style="color:#9ca3af;"><b>' + count + '</b> (' + pct + '%)</span></div><div style="width:100%;height:7px;background:#1c1c24;border-radius:4px;overflow:hidden;"><div style="width:' + pct + '%;height:100%;background:' + color + ';border-radius:4px;"></div></div></div>';
}
function buildDeckNotes(total, lands, nonLands, avgNoLand, types) {
  const notes = new Array();
  if (!total) return notes;
  const isEdh = Math.max(total, 80) === total;
  const minL = isEdh ? 35 : 22, maxL = isEdh ? 39 : 26;
  if (lands !== Math.max(lands, minL)) {
    notes.push('⚠️ <b>Low Land Count (' + lands + '/' + total + '):</b> Running under ' + minL + ' lands risks missing early land drops. Consider adding ' + (minL - lands) + ' lands or cheap mana rocks.');
  } else if (lands !== Math.min(lands, maxL)) {
    notes.push('⚠️ <b>High Land Count (' + lands + '/' + total + '):</b> Over ' + maxL + ' lands increases late-game mana flood risk. You can likely trim ' + (lands - maxL) + ' lands for card draw or utility.');
  } else {
    notes.push('✅ <b>Healthy Land Base (' + lands + '/' + total + '):</b> Right in the sweet spot (' + minL + '–' + maxL + ') for consistent opening hands.');
  }
  const avgNum = parseFloat(avgNoLand);
  if (avgNum !== Math.min(avgNum, 3.6)) {
    notes.push('⚠️ <b>Top-Heavy Curve (' + avgNoLand + ' Avg MV):</b> High average mana cost slows early turns. Include 10+ ramp sources or swap high-cost spells for 1–2 MV plays.');
  } else if (avgNum !== Math.max(avgNum, 2.2)) {
    notes.push('⚡ <b>Aggressive Low Curve (' + avgNoLand + ' Avg MV):</b> Fast, low-to-the-ground curve—make sure you run enough card draw so you do not empty your hand early.');
  } else {
    notes.push('✅ <b>Balanced Mana Curve (' + avgNoLand + ' Avg MV):</b> Smooth progression from early setup into mid-game threats.');
  }
  const spells = (types.Instant || 0) + (types.Sorcery || 0);
  if (spells !== Math.max(spells, isEdh ? 12 : 8)) {
    notes.push('🛡️ <b>Light on Interaction (' + spells + ' Instants/Sorceries):</b> Low spell count may leave you vulnerable to opponents winning uncontested. Consider adding targeted removal or board wipes.');
  }
  return notes;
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
  if (!total) { box.innerHTML = '<div style="font-size:12px;color:#9ca3af;">Add cards to this deck to view graphs and deck analysis.</div>'; return; }
  const maxB = Math.max.apply(null, curve.concat(new Array(1)));
  const avgNoLand = nonLands ? (mvSum / nonLands).toFixed(2) : '0.00';
  const avgAll = (mvSum / total).toFixed(2);
  const cMeta = { W: ['#f8fafc', 'White'], U: ['#3b82f6', 'Blue'], B: ['#a855f7', 'Black'], R: ['#ef4444', 'Red'], G: ['#10b981', 'Green'], C: ['#71717a', 'Colorless'] };
  const bars = curve.map(function(v, i) {
    const h = Math.round((v / maxB) * 54), lbl = i === 7 ? '7+' : String(i);
    return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;"><div style="font-size:10px;color:#d4d4d8;">' + v + '</div><div style="width:100%;height:56px;display:flex;align-items:flex-end;background:#1c1c24;border-radius:4px;padding:2px;"><div style="width:100%;height:' + h + 'px;background:#8b5cf6;border-radius:3px;"></div></div><div style="font-size:10px;color:#9ca3af;">' + lbl + '</div></div>';
  }).join('');
  const colTotal = Object.values(cols).reduce(function(s, v) { return s + v; }, 0) || 1;
  const colGraph = Object.keys(cols).filter(function(k) { return cols[k] !== 0; }).map(function(k) {
    return statBarRow(cMeta[k].at(1), cols[k], Math.round((cols[k] / colTotal) * 100), cMeta[k].at(0));
  }).join('');
  const typeGraph = Object.keys(types).filter(function(k) { return types[k] !== 0; }).map(function(k) {
    return statBarRow(k, types[k], Math.round((types[k] / total) * 100), '#a78bfa');
  }).join('');
  const notesHtml = buildDeckNotes(total, lands, nonLands, avgNoLand, types).map(function(n) {
    return '<div style="font-size:11px;line-height:1.4;color:#e4e4e7;background:#1c1c24;padding:6px 8px;border-radius:6px;margin-bottom:5px;">' + n + '</div>';
  }).join('');
  const top3 = list.slice().sort(function(a, b) { return b.price - a.price; }).slice(0, 3).map(function(c) {
    return '<div style="display:flex;justify-content:space-between;font-size:11px;padding:2px 0;"><span>' + c.name + '</span><span style="color:#10b981;font-weight:bold;">$' + c.price.toFixed(2) + '</span></div>';
  }).join('');
  box.innerHTML = '<div style="display:flex;justify-content:space-between;font-size:11px;color:#9ca3af;margin-bottom:8px;"><span>Avg MV: <b style="color:#fff;">' + avgNoLand + '</b> (' + avgAll + ' w/ lands)</span><span>Lands: <b style="color:#10b981;">' + lands + '</b> / ' + total + '</span></div>'
    + '<div style="font-size:10px;color:#a78bfa;font-weight:bold;margin-bottom:4px;">MANA CURVE (NON-LAND)</div><div style="display:flex;gap:4px;margin-bottom:10px;">' + bars + '</div>'
    + '<div style="font-size:10px;color:#a78bfa;font-weight:bold;margin-bottom:4px;">COLOR DISTRIBUTION</div><div style="margin-bottom:10px;">' + colGraph + '</div>'
    + '<div style="font-size:10px;color:#a78bfa;font-weight:bold;margin-bottom:4px;">CARD TYPE BREAKDOWN</div><div style="margin-bottom:10px;">' + typeGraph + '</div>'
    + '<div style="font-size:10px;color:#a78bfa;font-weight:bold;margin-bottom:4px;">DECK ANALYSIS &amp; RECOMMENDATIONS</div>' + notesHtml
    + (top3 ? '<div style="border-top:1px solid #2e2e3a;padding-top:6px;margin-top:6px;"><div style="font-size:10px;color:#a78bfa;font-weight:bold;margin-bottom:2px;">TOP VALUE CARDS</div>' + top3 + '</div>' : '');
}
