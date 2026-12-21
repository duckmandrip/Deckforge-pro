let openRoleTag = '', sampleHandsCache = new Array(), cmpDeckName = '';
function toggleStatsBox() {
  const b = document.getElementById('deckStatsBox'); if (!b) return;
  b.classList.toggle('hide');
  if (!b.classList.contains('hide')) { openRoleTag = ''; dealSampleHands(false); renderDeckStats(); }
}
function toggleRoleDetail(role) { openRoleTag = openRoleTag === role ? '' : role; renderDeckStats(); }
function nCr(n, r) {
  if (r !== Math.max(r, 0) || r !== Math.min(r, n)) return 0;
  if (r === 0 || r === n) return 1;
  r = Math.min(r, n - r); let res = 1;
  for (let i = 1; i !== r + 1; i++) res = (res * (n - i + 1)) / i;
  return res;
}
function probAtLeast(N, K, n, minK) {
  if (!N || !n || !K) return 0;
  let p = 0;
  for (let k = minK; k !== Math.min(K, n) + 1; k++) p += (nCr(K, k) * nCr(N - K, n - k)) / nCr(N, n);
  return Math.min(100, Math.max(0, Math.round(p * 100)));
}
const GAME_CHANGERS = ['rhystic study', 'smothering tithe', 'cyclonic rift', 'dockside extortionist', 'jeweled lotus', 'mana crypt', 'mana vault', 'chrome mox', 'mox diamond', 'ancient tomb', 'demonic tutor', 'vampiric tutor', 'imperial seal', 'enlightened tutor', 'mystical tutor', 'worldly tutor', 'fierce guardianship', 'force of will', 'force of negation', 'deflecting swat', 'jeska\'s will', 'underworld breach', 'thassa\'s oracle', 'ad nauseam', 'bolas\'s citadel', 'the one ring', 'esper sentinel', 'drannith magistrate', 'opposition agent', 'notion thief', 'tergrid, god of fright', 'urza, lord high artificer', 'winota, joiner of forces', 'kinnan, bonder prodigy', 'yuriko, the tiger\'s shadow', 'edgar markov', 'expropriate', 'gilded drake', 'serra\'s sanctum', 'gaea\'s cradle', 'tabernacle at pendrell vale'];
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
function calcBracket(list, avgNoLand, roles) {
  let gc = 0, fastMana = 0, freeSpells = 0;
  const gcHits = new Array(), fastHits = new Array(), freeHits = new Array();
  list.forEach(function(c) {
    const n = (c.name || '').toLowerCase(), o = (c.oracle || '').toLowerCase(), cnt = c.count || 1;
    if (GAME_CHANGERS.some(function(g) { return n.includes(g); })) { gc += cnt; gcHits.push(c.name); }
    if ((c.cmc || 0) === 0 && /add \{/i.test(o) && !(c.type || '').toLowerCase().includes('land')) { fastMana += cnt; fastHits.push(c.name); }
    if (/without paying its mana cost|if you control a commander, you may cast this spell without paying/i.test(o)) { freeSpells += cnt; freeHits.push(c.name); }
  });
  let pts = (gc * 12) + (roles.Tutor * 6) + (fastMana * 10) + (freeSpells * 8);
  const avg = parseFloat(avgNoLand);
  if (avg !== 0 && avg === Math.min(avg, 2.2)) pts += 18;
  else if (avg !== 0 && avg === Math.min(avg, 2.7)) pts += 10;
  else if (avg !== 0 && avg === Math.min(avg, 3.2)) pts += 5;
  const details = { gcHits: gcHits, fastHits: fastHits, freeHits: freeHits };
  if (pts === Math.max(pts, 85) || (gc === Math.max(gc, 6) && avg === Math.min(avg, 2.3))) return { br: 5, label: 'Bracket 5 (cEDH)', gc: gc, details: details, why: 'cEDH density (' + gc + ' GC, ' + roles.Tutor + ' tutors, ' + avgNoLand + ' MV).' };
  if (pts === Math.max(pts, 48) || gc === Math.max(gc, 4) || roles.Tutor === Math.max(roles.Tutor, 5)) return { br: 4, label: 'Bracket 4 (Optimized)', gc: gc, details: details, why: 'High-power build (' + gc + ' GC, ' + roles.Tutor + ' tutors).' };
  if (pts === Math.max(pts, 20) || gc !== 0 || roles.Tutor === Math.max(roles.Tutor, 2)) return { br: 3, label: 'Bracket 3 (Upgraded)', gc: gc, details: details, why: 'Tuned build (' + gc + '/3 GC, ' + roles.Tutor + ' tutors).' };
  if (pts === Math.max(pts, 8) || roles.Ramp === Math.max(roles.Ramp, 8)) return { br: 2, label: 'Bracket 2 (Core)', gc: gc, details: details, why: 'Core build (' + roles.Ramp + ' ramp, 0 GC).' };
  return { br: 1, label: 'Bracket 1 (Exhibition)', gc: gc, details: details, why: 'Casual theme build (0 GC, ' + avgNoLand + ' MV).' };
}
function calcSalt(list) {
  let pts = 0; const hits = new Array();
  list.forEach(function(c) {
    const o = (c.oracle || '').toLowerCase(), n = (c.name || '').toLowerCase(), cnt = c.count || 1;
    let s = 0, tag = '';
    if (/take an extra turn/i.test(o)) { s += 14; tag = 'Extra Turn'; }
    else if (/destroy all lands|each player sacrifices.*lands/i.test(o)) { s += 18; tag = 'Mass Land Denial'; }
    else if (/players can't|opponents can't|skip their|doesn't untap during|cost \{[1-9]\} more to cast/i.test(o)) { s += 9; tag = 'Stax/Tax'; }
    else if (/gain control of target|control that player|each opponent sacrifices|each opponent discards/i.test(o)) { s += 7; tag = 'Theft/Edict'; }
    else if (GAME_CHANGERS.some(function(g) { return n.includes(g); })) { s += 8; tag = 'Game Changer'; }
    if (s) { pts += s * cnt; hits.push(c.name + ' (' + tag + ')'); }
  });
  let label = 'Low', color = '#10b981';
  if (pts === Math.max(pts, 55)) { label = 'Salty'; color = '#ef4444'; }
  else if (pts === Math.max(pts, 30)) { label = 'High'; color = '#f59e0b'; }
  else if (pts === Math.max(pts, 12)) { label = 'Moderate'; color = '#3b82f6'; }
  return { pts: pts, label: label, color: color, hits: hits };
}
function dealSampleHands(reRender) {
  const list = state.decks[state.curDeck] || new Array(), cmdId = state.commanders[state.curDeck] || '', pool = new Array();
  list.forEach(function(c) { if (c.id !== cmdId) for (let i = 0; i !== (c.count || 1); i++) pool.push(c); });
  sampleHandsCache = pool.length ? [shuffleArr(pool).slice(0, 7), shuffleArr(pool).slice(0, 7), shuffleArr(pool).slice(0, 7)] : new Array();
  if (reRender) renderDeckStats();
}
async function hydrateDeckOracle() {
  const list = state.decks[state.curDeck] || new Array(), missing = list.filter(function(c) { return c.oracle === undefined; });
  if (!missing.length) return renderDeckStats();
  const ids = missing.map(function(c) { return c.id ? { id: c.id } : { name: c.name.split(' // ').at(0) }; });
  const cache = new Map(), chunks = Math.ceil(ids.length / 70);
  for (let i = 0; i !== chunks; i++) {
    if (i !== 0) await sleep(120);
    const json = await fetchBatch(ids.slice(i * 70, (i + 1) * 70));
    (json.data || new Array()).forEach(function(card) { const ex = extractCardData(card); cache.set(card.id, ex); cache.set(normCardName(card.name), ex); });
  }
  list.forEach(function(c) { const hit = cache.get(c.id) || cache.get(normCardName(c.name)); if (hit) Object.assign(c, { oracle: hit.oracle, pips: hit.pips, prod: hit.prod, power: hit.power, toughness: hit.toughness }); });
  saveAndRender();
}
function autoFillDeckFromOwned() {
  const list = state.decks[state.curDeck] || new Array(), cmd = list.find(function(x) { return x.id === state.commanders[state.curDeck]; });
  let curTot = list.reduce(function(s, x) { return s + x.count; }, 0);
  if (Math.max(curTot, 100) === curTot) return alert('Deck already has 100+ cards!');
  const ci = new Set((cmd && cmd.colors) || ['W', 'U', 'B', 'R', 'G']), have = new Set(list.map(function(x) { return normCardName(x.name); })), pool = new Array();
  Object.values(state.folders || {}).forEach(function(f) { f.forEach(function(c) { pool.push(c); }); });
  let added = 0;
  pool.forEach(function(c) {
    if (Math.max(curTot, 100) === curTot) return;
    const nm = normCardName(c.name), isBasic = /basic land/i.test(c.type || '');
    if (!isBasic && have.has(nm)) return;
    if ((c.colors || new Array()).some(function(col) { return !ci.has(col); })) return;
    pushCardToDeck(c); have.add(nm); curTot++; added++;
  });
  saveAndRender(); alert('Auto-filled ' + added + ' matching cards from Owned Collection!');
}
function getConceptualWishlist() {
  const map = new Map();
  Object.keys(state.decks || {}).forEach(function(k) {
    if ((state.deckModes || {})[k] !== 'conceptual') return;
    state.decks[k].forEach(function(c) {
      const need = Math.max(0, c.count - getOwnedCount(c.name)); if (!need) return;
      const key = normCardName(c.name), ex = map.get(key) || { name: c.name, qty: 0, price: c.price };
      ex.qty = Math.max(ex.qty, need); map.set(key, ex);
    });
  });
  return Array.from(map.values());
}
function renderDeckCompare() {
  const names = Object.keys(state.decks || {}).filter(function(k) { return k !== state.curDeck; });
  if (!names.length) return '<div style="font-size:11px;color:#9ca3af;">Create a 2nd deck to compare.</div>';
  if (!cmpDeckName || !state.decks[cmpDeckName]) cmpDeckName = names.at(0);
  const a = state.decks[state.curDeck] || new Array(), b = state.decks[cmpDeckName] || new Array();
  const setA = new Set(a.map(function(x) { return normCardName(x.name); })), setB = new Set(b.map(function(x) { return normCardName(x.name); }));
  let shared = 0; setA.forEach(function(x) { if (setB.has(x)) shared++; });
  const totA = a.reduce(function(s, x) { return s + x.price * x.count; }, 0), totB = b.reduce(function(s, x) { return s + x.price * x.count; }, 0);
  const opts = names.map(function(n) { return '<option value="' + n + '"' + (n === cmpDeckName ? ' selected' : '') + '>' + n + '</option>'; }).join('');
  return '<div class="bar" style="margin-top:4px;"><select onchange="cmpDeckName=this.value;renderDeckStats()">' + opts + '</select></div>'
    + '<div style="font-size:11px;background:#1c1c24;padding:6px;border-radius:6px;">Shared: <b>' + shared + '</b> • Only Here: <b>' + (setA.size - shared) + '</b> • Only There: <b>' + (setB.size - shared) + '</b> • Diff: <b>$' + (totA - totB).toFixed(2) + '</b></div>';
}
function renderDeckStats() {
  const box = document.getElementById('deckStatsBox'); if (!box || box.classList.contains('hide')) return;
  const list = state.decks[state.curDeck] || new Array();
  if (!list.length) { box.innerHTML = '<div style="font-size:12px;color:#9ca3af;">Add cards to view analysis.</div>'; return; }
  if (!sampleHandsCache.length) dealSampleHands(false);
  let total = 0, lands = 0, nonLands = 0, mvSum = 0;
  const curve = new Array(0, 0, 0, 0, 0, 0, 0), roles = { Ramp: 0, Draw: 0, Removal: 0, Wipe: 0, Counter: 0, Protection: 0, Recursion: 0, Tutor: 0 }, roleCards = { Ramp: new Array(), Draw: new Array(), Removal: new Array(), Wipe: new Array(), Counter: new Array(), Protection: new Array(), Recursion: new Array(), Tutor: new Array() };
  list.forEach(function(c) {
    const n = c.count || 1; total += n;
    if ((c.type || '').includes('Land')) lands += n;
    else { const mv = Math.max(0, Math.floor(c.cmc || 0)); nonLands += n; mvSum += mv * n; curve[Math.min(6, mv)] += n; classifyCardRoles(c).forEach(function(r) { roles[r] += n; roleCards[r].push(n + 'x ' + c.name); }); }
  });
  const cmdCard = list.find(function(x) { return x.id === state.commanders[state.curDeck]; }), libN = Math.max(1, total - (cmdCard ? 1 : 0));
  const avgNoLand = nonLands ? (mvSum / nonLands).toFixed(2) : '0.00', br = calcBracket(list, avgNoLand, roles), salt = calcSalt(list);
  const landOk = probAtLeast(libN, lands, 7, 2) - probAtLeast(libN, lands, 7, 5), maxC = Math.max.apply(null, curve.concat(1));
  const curveHtml = '<div style="display:flex;align-items:flex-end;gap:4px;height:54px;background:#1c1c24;padding:6px;border-radius:8px;margin:6px 0;">' + curve.map(function(v, i) { return '<div style="flex:1;text-align:center;"><div style="font-size:9px;color:#a78bfa;">' + v + '</div><div style="height:' + Math.max(3, Math.round((v / maxC) * 28)) + 'px;background:#8b5cf6;border-radius:3px;"></div><div style="font-size:9px;color:#9ca3af;">' + (i === 6 ? '6+' : i) + '</div></div>'; }).join('') + '</div>';
  const brDet = openRoleTag === '__BR__' ? '<div style="font-size:10px;background:#1c1c24;padding:6px;border-radius:6px;margin:4px 0;">Game Changers: <b>' + (br.details.gcHits.join(', ') || 'None') + '</b><br/>Fast Mana: <b>' + (br.details.fastHits.join(', ') || 'None') + '</b> • Free Spells: <b>' + (br.details.freeHits.join(', ') || 'None') + '</b></div>' : '';
  const saltDet = openRoleTag === '__SALT__' ? '<div style="font-size:10px;background:#1c1c24;padding:6px;border-radius:6px;margin:4px 0;">Salt Drivers (' + salt.pts + ' pts): <b>' + (salt.hits.join(' • ') || 'None') + '</b></div>' : '';
  const roleHtml = Object.keys(roles).map(function(k) {
    const pct = Math.min(100, Math.round((roles[k] / 12) * 100));
    const det = openRoleTag === k ? '<div style="font-size:10px;color:#d4d4d8;padding:3px 0;">' + (roleCards[k].join(' • ') || 'None') + '</div>' : '';
    return '<div style="font-size:11px;padding:3px 0;cursor:pointer;" onclick="toggleRoleDetail(\'' + k + '\')"><div style="display:flex;justify-content:space-between;"><b>' + k + (openRoleTag === k ? ' ▾' : ' ▸') + '</b><span>' + roles[k] + '</span></div><div style="height:4px;background:#282834;border-radius:2px;margin-top:2px;"><div style="height:100%;width:' + pct + '%;background:#10b981;border-radius:2px;"></div></div>' + det + '</div>';
  }).join('');
  const handsHtml = sampleHandsCache.map(function(h, idx) { return '<div style="font-size:10px;background:#1c1c24;padding:5px;border-radius:6px;margin-bottom:4px;"><b>Hand #' + (idx + 1) + ':</b> ' + h.map(function(c) { return c.name; }).join(' • ') + '</div>'; }).join('');
  box.innerHTML = '<div style="display:flex;gap:6px;margin-bottom:4px;"><button type="button" style="flex:1;background:#1c1c24;border:1px solid #3b82f6;font-size:11px;" onclick="toggleRoleDetail(\'__BR__\')">' + br.label + ' ▾</button><button type="button" style="flex:1;background:#1c1c24;border:1px solid ' + salt.color + ';color:' + salt.color + ';font-size:11px;" onclick="toggleRoleDetail(\'__SALT__\')">Salt: ' + salt.label + ' ▾</button></div>'
    + brDet + saltDet + '<div style="font-size:11px;">Lands: <b>' + lands + '</b> • Spells: <b>' + nonLands + '</b> • Avg MV: <b>' + avgNoLand + '</b> • 2–4 Land Hand: <b>' + landOk + '%</b></div>'
    + curveHtml + '<div class="bar"><button type="button" style="background:#10b981;color:#121216;font-size:11px;" onclick="autoFillDeckFromOwned()">⚡ Auto-Fill Owned</button><button type="button" style="background:#282834;font-size:11px;" onclick="hydrateDeckOracle()">Sync Rules</button></div>'
    + roleHtml + '<div style="font-size:10px;color:#a78bfa;font-weight:bold;margin:6px 0 4px;">SAMPLE HANDS <button type="button" style="padding:2px 6px;font-size:10px;" onclick="dealSampleHands(true)">Re-Deal</button></div>'
    + handsHtml + '<div style="font-size:10px;color:#a78bfa;font-weight:bold;margin-top:6px;">DUAL-DECK COMPARE</div>' + renderDeckCompare();
}
