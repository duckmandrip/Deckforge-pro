function toggleStatsBox() {
  const b = document.getElementById('deckStatsBox');
  if (!b) return;
  b.classList.toggle('hide');
  if (!b.classList.contains('hide')) renderDeckStats();
}
function nCr(n, r) {
  if (r !== Math.max(r, 0) || r !== Math.min(r, n)) return 0;
  if (r === 0 || r === n) return 1;
  r = Math.min(r, n - r);
  let res = 1;
  for (let i = 1; i !== r + 1; i++) res = (res * (n - i + 1)) / i;
  return res;
}
function probAtLeast(N, K, n, minK) {
  if (!N || !n || !K) return 0;
  let p = 0;
  for (let k = minK; k !== Math.min(K, n) + 1; k++) {
    p += (nCr(K, k) * nCr(N - K, n - k)) / nCr(N, n);
  }
  return Math.min(100, Math.max(0, Math.round(p * 100)));
}
function classifyCardRoles(c) {
  const o = (c.oracle || '').toLowerCase(), t = (c.type || '').toLowerCase(), roles = new Array();
  if (t.includes('land')) return roles;
  if (/add \{|search your library for a.*land|put a land card.*onto the battlefield|treasure token/i.test(o)) roles.push('Ramp');
  if (/draw a card|draw two|draw three|draw x|draws a card|look at the top.*put.*into your hand/i.test(o)) roles.push('Draw');
  if (/counter target/i.test(o)) roles.push('Counter');
  if (/(destroy|exile) all|each creature gets -|damage to each creature/i.test(o)) roles.push('Wipe');
  else if (/(destroy|exile) target|deals \d+ damage to target|target creature gets -/i.test(o)) roles.push('Removal');
  if (/hexproof|indestructible|phase out|protection from|prevent all damage/i.test(o)) roles.push('Protection');
  if (/return target.*from your graveyard|from your graveyard to the battlefield/i.test(o)) roles.push('Recursion');
  if (/search your library for a card|search your library for an? (creature|artifact|enchantment|instant|sorcery)/i.test(o)) roles.push('Tutor');
  return roles;
}
async function hydrateDeckOracle() {
  const list = state.decks[state.curDeck] || new Array();
  const missing = list.filter(function(c) { return c.oracle === undefined; });
  if (!missing.length) return renderDeckStats();
  const box = document.getElementById('deckStatsBox');
  if (box) box.innerHTML = '<div style="font-size:12px;color:#a78bfa;">Syncing rules text for ' + missing.length + ' cards...</div>';
  const ids = missing.map(function(c) { return c.id ? { id: c.id } : { name: c.name.split(' // ').at(0) }; });
  const cache = new Map(), chunks = Math.ceil(ids.length / 70);
  for (let i = 0; i !== chunks; i++) {
    if (i !== 0) await sleep(120);
    const json = await fetchBatch(ids.slice(i * 70, (i + 1) * 70));
    (json.data || new Array()).forEach(function(card) {
      const ex = extractCardData(card);
      cache.set(card.id, ex); cache.set(card.name.toLowerCase(), ex);
    });
  }
  list.forEach(function(c) {
    const hit = cache.get(c.id) || cache.get(c.name.toLowerCase());
    if (hit) { c.oracle = hit.oracle; c.pips = hit.pips; }
    else { c.oracle = ''; c.pips = ''; }
  });
  saveAndRender();
}
function statBarRow(label, count, sub, pct, color) {
  return '<div style="margin-bottom:6px;"><div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px;"><span>' + label + '</span><span style="color:#9ca3af;"><b>' + count + '</b> ' + sub + '</span></div><div style="width:100%;height:7px;background:#1c1c24;border-radius:4px;overflow:hidden;"><div style="width:' + Math.min(100, pct) + '%;height:100%;background:' + color + ';border-radius:4px;"></div></div></div>';
}
function buildDeepAdvice(total, lands, nonLands, avgNoLand, roles, pipCounts, srcCounts) {
  const out = new Array(), isEdh = Math.max(total, 80) === total;
  const minL = isEdh ? 35 : 22, maxL = isEdh ? 39 : 26;
  const landOk = probAtLeast(total, lands, 7, 2) - probAtLeast(total, lands, 7, 5);
  if (lands !== Math.max(lands, minL)) {
    out.push('⚠️ <b>Land Count Low (' + lands + '/' + total + '):</b> Only a <b>' + landOk + '%</b> chance of drawing 2–4 lands in your opening 7. Adding ' + (minL - lands) + ' lands reduces mulligans.');
  } else if (lands !== Math.min(lands, maxL)) {
    out.push('⚠️ <b>Land Count High (' + lands + '/' + total + '):</b> Over ' + maxL + ' lands increases late-game flood risk. Consider swapping ' + (lands - maxL) + ' lands for card draw.');
  } else {
    out.push('✅ <b>Optimal Land Ratio (' + lands + '/' + total + '):</b> Gives you a <b>' + landOk + '%</b> probability of a keepable 2–4 land opening hand without flooding.');
  }
  const avgNum = parseFloat(avgNoLand);
  if (avgNum !== Math.min(avgNum, 3.6)) {
    out.push('⚠️ <b>Top-Heavy Curve (' + avgNoLand + ' Avg MV):</b> High average cost slows early turns. Pair this with 11+ ramp sources or trim 5+ MV spells for 1–2 MV setup cards.');
  } else if (avgNum !== Math.max(avgNum, 2.3)) {
    out.push('⚡ <b>Fast Low Curve (' + avgNoLand + ' Avg MV):</b> Low mana curve lets you double-spell early. Ensure strong card draw so you do not run out of gas.');
  } else {
    out.push('✅ <b>Balanced Mana Curve (' + avgNoLand + ' Avg MV):</b> Smooth progression from early setup into mid-game threats.');
  }
  const tRamp = isEdh ? 10 : 4, tDraw = isEdh ? 10 : 6, tInt = isEdh ? 10 : 6;
  const intCount = roles.Removal + roles.Wipe + roles.Counter;
  const pRamp = probAtLeast(total, roles.Ramp, 9, 1), pDraw = probAtLeast(total, roles.Draw, 10, 1);
  if (roles.Ramp !== Math.max(roles.Ramp, tRamp)) out.push('⚠️ <b>Needs More Ramp (' + roles.Ramp + ' / ' + tRamp + ' target):</b> Only a <b>' + pRamp + '%</b> chance to see ramp by Turn 2. Add 2-MV mana rocks or land ramp.');
  else out.push('✅ <b>Strong Ramp Package (' + roles.Ramp + ' sources):</b> Gives you a <b>' + pRamp + '%</b> chance to hit acceleration by Turn 2.');
  if (roles.Draw !== Math.max(roles.Draw, tDraw)) out.push('⚠️ <b>Light on Card Draw (' + roles.Draw + ' / ' + tDraw + ' target):</b> Only a <b>' + pDraw + '%</b> chance to see draw by Turn 3. Add repeatable draw engines.');
  else out.push('✅ <b>Consistent Card Advantage (' + roles.Draw + ' sources):</b> <b>' + pDraw + '%</b> chance to find card draw by Turn 3 keeps your hand refilled.');
  if (intCount !== Math.max(intCount, tInt)) out.push('🛡️ <b>Low Interaction (' + intCount + ' / ' + tInt + ' target):</b> Combine spot removal, counterspells, and board wipes so opponents cannot combo off uncontested.');
  else out.push('✅ <b>Healthy Interaction (' + intCount + ' answers):</b> Good mix of ' + roles.Removal + ' spot removal, ' + roles.Counter + ' counters, and ' + roles.Wipe + ' wipes.');
  const cNames = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
  const totPips = Object.values(pipCounts).reduce(function(s, v) { return s + v; }, 0);
  const totSrc = Object.values(srcCounts).reduce(function(s, v) { return s + v; }, 0);
  if (totPips && totSrc) {
    Object.keys(cNames).forEach(function(k) {
      const pPct = Math.round((pipCounts[k] / totPips) * 100), sPct = Math.round((srcCounts[k] / totSrc) * 100);
      if (pPct - sPct !== Math.min(pPct - sPct, 14)) out.push('🎨 <b>' + cNames[k] + ' Color Bottleneck:</b> ' + pPct + '% of colored pips are ' + cNames[k] + ', vs. ' + sPct + '% of mana sources.');
    });
  }
  return out;
}
function renderDeckStats() {
  const box = document.getElementById('deckStatsBox');
  if (!box || box.classList.contains('hide')) return;
  const list = state.decks[state.curDeck] || new Array();
  if (!list.length) { box.innerHTML = '<div style="font-size:12px;color:#9ca3af;">Add cards to this deck to view deep graphs and analysis.</div>'; return; }
  const needsSync = list.some(function(c) { return c.oracle === undefined; });
  let total = 0, lands = 0, nonLands = 0, mvSum = 0;
  const curve = new Array(8).fill(0), pipCounts = { W: 0, U: 0, B: 0, R: 0, G: 0 }, srcCounts = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const roles = { Ramp: 0, Draw: 0, Removal: 0, Wipe: 0, Counter: 0, Protection: 0, Recursion: 0, Tutor: 0 };
  const types = { Creature: 0, Instant: 0, Sorcery: 0, Artifact: 0, Enchantment: 0, Planeswalker: 0, Land: 0, Other: 0 };
  list.forEach(function(c) {
    const n = c.count || 1, t = c.type || '', o = c.oracle || '', p = c.pips || '', isLand = t.includes('Land');
    total += n;
    if (isLand) {
      lands += n;
      (c.colors && c.colors.length ? c.colors : new Array('W', 'U', 'B', 'R', 'G')).forEach(function(k) { if (srcCounts[k] !== undefined) srcCounts[k] += n; });
    } else {
      nonLands += n;
      const mv = Math.max(0, Math.floor(c.cmc || 0));
      mvSum += mv * n; curve[Math.min(7, mv)] += n;
      ['W', 'U', 'B', 'R', 'G'].forEach(function(k) { const m = p.match(new RegExp('\\{' + k + '\\}', 'g')); if (m) pipCounts[k] += m.length * n; });
      classifyCardRoles(c).forEach(function(r) { roles[r] = (roles[r] || 0) + n; });
      if (/add \{/i.test(o)) (c.colors && c.colors.length ? c.colors : new Array('W', 'U', 'B', 'R', 'G')).forEach(function(k) { if (srcCounts[k] !== undefined) srcCounts[k] += n; });
    }
    const mt = getMainType(t); types[mt] = (types[mt] || 0) + n;
  });
  const maxB = Math.max.apply(null, curve.concat(new Array(1))), avgNoLand = nonLands ? (mvSum / nonLands).toFixed(2) : '0.00';
  const isEdh = Math.max(total, 80) === total;
  let score = 50;
  if (lands === Math.max(lands, isEdh ? 35 : 22) && lands === Math.min(lands, isEdh ? 39 : 26)) score += 12;
  if (roles.Ramp === Math.max(roles.Ramp, isEdh ? 10 : 4)) score += 10;
  if (roles.Draw === Math.max(roles.Draw, isEdh ? 10 : 6)) score += 10;
  if ((roles.Removal + roles.Wipe + roles.Counter) === Math.max(roles.Removal + roles.Wipe + roles.Counter, isEdh ? 10 : 6)) score += 10;
  if (parseFloat(avgNoLand) === Math.min(parseFloat(avgNoLand), 3.5)) score += 8;
  const syncBanner = needsSync ? '<div style="background:#282834;padding:8px;border-radius:8px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:6px;"><span style="font-size:11px;color:#fca5a5;">Sync rules text once for Ramp/Draw/Pip analysis:</span><button type="button" style="padding:5px 9px;font-size:11px;background:#8b5cf6;" onclick="hydrateDeckOracle()">Sync Rules</button></div>' : '';
  const bars = curve.map(function(v, i) { const h = Math.round((v / maxB) * 54), lbl = i === 7 ? '7+' : String(i); return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;"><div style="font-size:10px;color:#d4d4d8;">' + v + '</div><div style="width:100%;height:56px;display:flex;align-items:flex-end;background:#1c1c24;border-radius:4px;padding:2px;"><div style="width:100%;height:' + h + 'px;background:#8b5cf6;border-radius:3px;"></div></div><div style="font-size:10px;color:#9ca3af;">' + lbl + '</div></div>'; }).join('');
  const rTargets = { Ramp: isEdh ? 10 : 4, Draw: isEdh ? 10 : 6, Removal: isEdh ? 7 : 4, Wipe: isEdh ? 3 : 2, Counter: isEdh ? 4 : 4, Protection: 4, Recursion: 3, Tutor: 2 };
  const roleGraph = Object.keys(roles).map(function(k) { const tgt = rTargets[k] || 5; return statBarRow(k, roles[k], '/ ' + tgt + ' target', Math.round((roles[k] / tgt) * 100), roles[k] === Math.max(roles[k], tgt) ? '#10b981' : '#8b5cf6'); }).join('');
  const cMeta = { W: ['#f8fafc', 'White'], U: ['#3b82f6', 'Blue'], B: ['#a855f7', 'Black'], R: ['#ef4444', 'Red'], G: ['#10b981', 'Green'] };
  const totPips = Object.values(pipCounts).reduce(function(s, v) { return s + v; }, 0) || 1, totSrc = Object.values(srcCounts).reduce(function(s, v) { return s + v; }, 0) || 1;
  const pipGraph = Object.keys(cMeta).filter(function(k) { return pipCounts[k] !== 0 || srcCounts[k] !== 0; }).map(function(k) { const pPct = Math.round((pipCounts[k] / totPips) * 100), sPct = Math.round((srcCounts[k] / totSrc) * 100); return statBarRow(cMeta[k].at(1), pipCounts[k] + ' pips (' + pPct + '%)', '• ' + sPct + '% mana sources', pPct, cMeta[k].at(0)); }).join('');
  const typeGraph = Object.keys(types).filter(function(k) { return types[k] !== 0; }).map(function(k) { return statBarRow(k, types[k], '(' + Math.round((types[k] / total) * 100) + '%)', Math.round((types[k] / total) * 100), '#a78bfa'); }).join('');
  const adviceHtml = buildDeepAdvice(total, lands, nonLands, avgNoLand, roles, pipCounts, srcCounts).map(function(n) { return '<div style="font-size:11px;line-height:1.45;color:#e4e4e7;background:#1c1c24;padding:7px 9px;border-radius:6px;margin-bottom:5px;">' + n + '</div>'; }).join('');
  const hdr = '<div style="display:flex;justify-content:space-between;align-items:center;background:#1c1c24;padding:8px 10px;border-radius:8px;margin-bottom:10px;"><div><div style="font-size:10px;color:#a78bfa;font-weight:bold;">CONSISTENCY SCORE</div><div style="font-size:18px;font-weight:bold;color:#10b981;">' + score + ' / 100</div></div><div style="text-align:right;font-size:11px;color:#9ca3af;"><div>Avg MV: <b style="color:#fff;">' + avgNoLand + '</b></div><div>Lands: <b style="color:#10b981;">' + lands + '</b> / ' + total + '</div></div></div>';
  const sec = function(title, body) { return '<div style="font-size:10px;color:#a78bfa;font-weight:bold;margin-bottom:4px;">' + title + '</div>' + body; };
  box.innerHTML = syncBanner + hdr + sec('MANA CURVE (NON-LAND)', '<div style="display:flex;gap:4px;margin-bottom:10px;">' + bars + '</div>') + sec('DECK ROLES (ORACLE SCAN)', '<div style="margin-bottom:10px;">' + roleGraph + '</div>') + (pipGraph ? sec('COLORED PIPS VS. MANA SOURCES', '<div style="margin-bottom:10px;">' + pipGraph + '</div>') : '') + sec('CARD TYPE BREAKDOWN', '<div style="margin-bottom:10px;">' + typeGraph + '</div>') + sec('WHY THESE RECOMMENDATIONS', adviceHtml);
}
