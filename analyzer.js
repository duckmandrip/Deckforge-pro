let openRoleTag = '', sampleHandsCache = new Array();
function toggleStatsBox() {
  const b = document.getElementById('deckStatsBox');
  if (!b) return;
  b.classList.toggle('hide');
  if (!b.classList.contains('hide')) { openRoleTag = ''; dealSampleHands(false); renderDeckStats(); }
}
function toggleRoleDetail(role) {
  openRoleTag = openRoleTag === role ? '' : role;
  renderDeckStats();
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
  for (let k = minK; k !== Math.min(K, n) + 1; k++) p += (nCr(K, k) * nCr(N - K, n - k)) / nCr(N, n);
  return Math.min(100, Math.max(0, Math.round(p * 100)));
}
const GAME_CHANGERS = ['rhystic study', 'smothering tithe', 'cyclonic rift', 'dockside extortionist', 'jeweled lotus', 'mana crypt', 'mana vault', 'chrome mox', 'mox diamond', 'ancient tomb', 'demonic tutor', 'vampiric tutor', 'imperial seal', 'enlightened tutor', 'mystical tutor', 'worldly tutor', 'fierce guardianship', 'force of will', 'force of negation', 'deflecting swat', 'jeska\'s will', 'underworld breach', 'thassa\'s oracle', 'ad nauseam', 'bolas\'s citadel', 'the one ring', 'esper sentinel', 'drannith magistrate', 'opposition agent', 'notion thief', 'tergrid, god of fright', 'urza, lord high artificer', 'winota, joiner of forces', 'kinnan, bonder prodigy', 'yuriko, the tiger\'s shadow', 'edgar markov', 'expropriate', 'gilded drake', 'serra\'s sanctum', 'gaea\'s cradle', 'tabernacle at pendrell vale'];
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
  const hitTxt = gcHits.length ? ' (' + gcHits.slice(0, 3).join(', ') + ')' : '';
  const details = { gcHits: gcHits, fastHits: fastHits, freeHits: freeHits, tutors: roles.Tutor };
  if (pts === Math.max(pts, 85) || (gc === Math.max(gc, 6) && avg === Math.min(avg, 2.3))) return { br: 5, label: 'Bracket 5 (cEDH)', gc: gc, details: details, why: 'cEDH density: ' + gc + ' Game Changer(s)' + hitTxt + ', ' + roles.Tutor + ' tutor(s), ' + fastMana + ' fast mana, and ' + avgNoLand + ' avg MV.' };
  if (pts === Math.max(pts, 48) || gc === Math.max(gc, 4) || roles.Tutor === Math.max(roles.Tutor, 5)) return { br: 4, label: 'Bracket 4 (Optimized)', gc: gc, details: details, why: 'High-power unrestricted build: ' + gc + ' Game Changer(s)' + hitTxt + ', ' + roles.Tutor + ' tutor(s), and ' + avgNoLand + ' avg MV.' };
  if (pts === Math.max(pts, 20) || gc !== 0 || roles.Tutor === Math.max(roles.Tutor, 2)) return { br: 3, label: 'Bracket 3 (Upgraded)', gc: gc, details: details, why: 'Tuned build with ' + gc + '/3 Game Changer(s)' + hitTxt + ', ' + roles.Tutor + ' tutor(s), and ' + (roles.Removal + roles.Wipe + roles.Counter) + ' interaction spells.' };
  if (pts === Math.max(pts, 8) || roles.Ramp === Math.max(roles.Ramp, 8)) return { br: 2, label: 'Bracket 2 (Core)', gc: gc, details: details, why: 'Precon-to-core build with 0 Game Changers, ' + roles.Tutor + ' tutor(s), and ' + roles.Ramp + ' ramp sources.' };
  return { br: 1, label: 'Bracket 1 (Exhibition)', gc: gc, details: details, why: 'Theme-first casual build with 0 Game Changers, ' + roles.Tutor + ' tutor(s), and ' + avgNoLand + ' avg MV.' };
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
function calcCommanderSynergy(list, cmdCard) {
  if (!cmdCard) return { pct: 0, theme: 'No Commander Set', hits: 0, total: 0, cuts: new Array(), note: 'Tap 👑 next to your commander in the deck list to unlock synergy scoring.' };
  const co = (cmdCard.oracle || '').toLowerCase(), themes = new Array();
  if (/artifact/i.test(co)) themes.push({ name: 'Artifacts', rx: /artifact/i });
  if (/token/i.test(co)) themes.push({ name: 'Tokens', rx: /token|populate/i });
  if (/sacrifice/i.test(co)) themes.push({ name: 'Sacrifice', rx: /sacrifice|dies/i });
  if (/\+1\/\+1 counter|proliferate/i.test(co)) themes.push({ name: '+1/+1 Counters', rx: /\+1\/\+1 counter|proliferate/i });
  if (/instant or sorcery|noncreature spell/i.test(co)) themes.push({ name: 'Spellslinger', rx: /instant|sorcery|prowess|magecraft/i });
  if (/graveyard|mill/i.test(co)) themes.push({ name: 'Graveyard/Mill', rx: /graveyard|mill|unearth|flashback/i });
  if (/enchantment/i.test(co)) themes.push({ name: 'Enchantments', rx: /enchantment|constellation/i });
  if (/exile.*return/i.test(co)) themes.push({ name: 'Blink/Flicker', rx: /exile.*return|enters the battlefield/i });
  if (/gain life|lifelink/i.test(co)) themes.push({ name: 'Lifegain', rx: /gain.*life|lifelink/i });
  if (/landfall|land enters/i.test(co)) themes.push({ name: 'Landfall', rx: /landfall|search your library for a.*land|additional land/i });
  if (!themes.length) themes.push({ name: 'Goodstuff/Value', rx: /draw|create|destroy|counter|add \{/i });
  let hits = 0, nonLand = 0;
  const cuts = new Array();
  list.forEach(function(c) {
    if (c.id === cmdCard.id || (c.type || '').includes('Land')) return;
    const cnt = c.count || 1, blob = ((c.type || '') + ' ' + (c.oracle || '')).toLowerCase();
    nonLand += cnt;
    const isSyn = themes.some(function(th) { return th.rx.test(blob); });
    if (isSyn) hits += cnt;
    else if (!classifyCardRoles(c).length) cuts.push(c.name);
  });
  const pct = nonLand ? Math.min(100, Math.round((hits / nonLand) * 100)) : 0;
  const tNames = themes.map(function(th) { return th.name; }).join(' + ');
  const note = pct === Math.max(pct, 45) ? ('High synergy (' + pct + '%): ' + hits + '/' + nonLand + ' non-land cards directly fuel ' + cmdCard.name + '\'s ' + tNames + ' plan.') : ('Moderate synergy (' + pct + '%): ' + hits + '/' + nonLand + ' non-land cards support ' + tNames + '. Tap Synergy above to see low-synergy cut candidates.');
  return { pct: pct, theme: tNames, hits: hits, total: nonLand, cuts: cuts, note: note };
}
function dealSampleHands(reRender) {
  const list = state.decks[state.curDeck] || new Array(), cmdId = state.commanders[state.curDeck] || '', pool = new Array();
  list.forEach(function(c) { if (c.id !== cmdId) for (let i = 0; i !== (c.count || 1); i++) pool.push(c); });
  sampleHandsCache = new Array();
  if (!pool.length) return;
  for (let h = 0; h !== 3; h++) {
    const deck = pool.slice();
    for (let i = deck.length - 1; i !== 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = deck.at(i); deck[i] = deck.at(j); deck[j] = t; }
    sampleHandsCache.push(deck.slice(0, 7));
  }
  if (reRender) renderDeckStats();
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
function calcCommanderSynergy(list, cmdCard) {
  if (!cmdCard) return { pct: 0, theme: 'No Commander Set', hits: 0, total: 0, cuts: new Array(), note: 'Tap 👑 next to your commander in the deck list to unlock synergy scoring.' };
  const co = (cmdCard.oracle || '').toLowerCase(), themes = new Array();
  if (/artifact/i.test(co)) themes.push({ name: 'Artifacts', rx: /artifact/i });
  if (/token/i.test(co)) themes.push({ name: 'Tokens', rx: /token|populate/i });
  if (/sacrifice/i.test(co)) themes.push({ name: 'Sacrifice', rx: /sacrifice|dies/i });
  if (/\+1\/\+1 counter|proliferate/i.test(co)) themes.push({ name: '+1/+1 Counters', rx: /\+1\/\+1 counter|proliferate/i });
  if (/instant or sorcery|noncreature spell/i.test(co)) themes.push({ name: 'Spellslinger', rx: /instant|sorcery|prowess|magecraft/i });
  if (/graveyard|mill/i.test(co)) themes.push({ name: 'Graveyard/Mill', rx: /graveyard|mill|unearth|flashback/i });
  if (/enchantment/i.test(co)) themes.push({ name: 'Enchantments', rx: /enchantment|constellation/i });
  if (/exile.*return/i.test(co)) themes.push({ name: 'Blink/Flicker', rx: /exile.*return|enters the battlefield/i });
  if (/gain life|lifelink/i.test(co)) themes.push({ name: 'Lifegain', rx: /gain.*life|lifelink/i });
  if (/landfall|land enters/i.test(co)) themes.push({ name: 'Landfall', rx: /landfall|search your library for a.*land|additional land/i });
  if (!themes.length) themes.push({ name: 'Goodstuff/Value', rx: /draw|create|destroy|counter|add \{/i });
  let hits = 0, nonLand = 0;
  const cuts = new Array();
  list.forEach(function(c) {
    if (c.id === cmdCard.id || (c.type || '').includes('Land')) return;
    const cnt = c.count || 1, blob = ((c.type || '') + ' ' + (c.oracle || '')).toLowerCase();
    nonLand += cnt;
    const isSyn = themes.some(function(th) { return th.rx.test(blob); });
    if (isSyn) hits += cnt;
    else if (!classifyCardRoles(c).length) cuts.push(c.name);
  });
  const pct = nonLand ? Math.min(100, Math.round((hits / nonLand) * 100)) : 0;
  const tNames = themes.map(function(th) { return th.name; }).join(' + ');
  const note = pct === Math.max(pct, 45) ? ('High synergy (' + pct + '%): ' + hits + '/' + nonLand + ' non-land cards directly fuel ' + cmdCard.name + '\'s ' + tNames + ' plan.') : ('Moderate synergy (' + pct + '%): ' + hits + '/' + nonLand + ' non-land cards support ' + tNames + '. Tap Synergy above to see low-synergy cut candidates.');
  return { pct: pct, theme: tNames, hits: hits, total: nonLand, cuts: cuts, note: note };
}
function dealSampleHands(reRender) {
  const list = state.decks[state.curDeck] || new Array(), cmdId = state.commanders[state.curDeck] || '', pool = new Array();
  list.forEach(function(c) { if (c.id !== cmdId) for (let i = 0; i !== (c.count || 1); i++) pool.push(c); });
  sampleHandsCache = new Array();
  if (!pool.length) return;
  for (let h = 0; h !== 3; h++) {
    const deck = pool.slice();
    for (let i = deck.length - 1; i !== 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = deck.at(i); deck[i] = deck.at(j); deck[j] = t; }
    sampleHandsCache.push(deck.slice(0, 7));
  }
  if (reRender) renderDeckStats();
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
    (json.data || new Array()).forEach(function(card) { const ex = extractCardData(card); cache.set(card.id, ex); cache.set(card.name.toLowerCase(), ex); });
  }
  list.forEach(function(c) { const hit = cache.get(c.id) || cache.get(c.name.toLowerCase()); c.oracle = hit ? hit.oracle : ''; c.pips = hit ? hit.pips : ''; });
  saveAndRender();
}
function statBarRow(label, count, sub, pct, color, roleKey) {
  const clickAttr = roleKey ? ' style="margin-bottom:6px;cursor:pointer;" onclick="toggleRoleDetail(\'' + roleKey + '\')"' : ' style="margin-bottom:6px;"';
  const arrow = roleKey ? (openRoleTag === roleKey ? ' ▾' : ' ▸') : '';
  return '<div' + clickAttr + '><div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px;"><span>' + label + arrow + '</span><span style="color:#9ca3af;"><b>' + count + '</b> ' + sub + '</span></div><div style="width:100%;height:7px;background:#1c1c24;border-radius:4px;overflow:hidden;"><div style="width:' + Math.min(100, pct) + '%;height:100%;background:' + color + ';border-radius:4px;"></div></div></div>';
}
function buildDeepAdvice(total, lands, avgNoLand, roles, pipCounts, srcCounts, brInfo, synInfo) {
  const out = new Array(), isEdh = Math.max(total, 80) === total;
  out.push('🏆 <b>' + brInfo.label + ':</b> ' + brInfo.why);
  out.push('👑 <b>Commander Synergy (' + synInfo.theme + '):</b> ' + synInfo.note);
  const minL = isEdh ? 35 : 22, maxL = isEdh ? 39 : 26, landOk = probAtLeast(total, lands, 7, 2) - probAtLeast(total, lands, 7, 5);
  if (lands !== Math.max(lands, minL)) out.push('⚠️ <b>Land Count Low (' + lands + '/' + total + '):</b> Only a <b>' + landOk + '%</b> chance of 2–4 lands in your opening 7. Adding ' + (minL - lands) + ' lands cuts mulligans.');
  else if (lands !== Math.min(lands, maxL)) out.push('⚠️ <b>Land Count High (' + lands + '/' + total + '):</b> Over ' + maxL + ' lands increases flood risk. Swap ' + (lands - maxL) + ' lands for card draw.');
  else out.push('✅ <b>Optimal Land Ratio (' + lands + '/' + total + '):</b> <b>' + landOk + '%</b> chance of a keepable 2–4 land opening hand.');
  const avgNum = parseFloat(avgNoLand);
  if (avgNum !== Math.min(avgNum, 3.6)) out.push('⚠️ <b>Top-Heavy Curve (' + avgNoLand + ' Avg MV):</b> High average cost slows early turns. Pair with 11+ ramp sources or trim 5+ MV spells.');
  else if (avgNum !== Math.max(avgNum, 2.3)) out.push('⚡ <b>Fast Low Curve (' + avgNoLand + ' Avg MV):</b> Low curve lets you double-spell early; ensure strong card draw.');
  else out.push('✅ <b>Balanced Mana Curve (' + avgNoLand + ' Avg MV):</b> Smooth progression from early setup into mid-game threats.');
  const tRamp = isEdh ? 10 : 4, tDraw = isEdh ? 10 : 6, tInt = isEdh ? 10 : 6, intCount = roles.Removal + roles.Wipe + roles.Counter;
  const pRamp = probAtLeast(total, roles.Ramp, 9, 1), pDraw = probAtLeast(total, roles.Draw, 10, 1);
  out.push((roles.Ramp !== Math.max(roles.Ramp, tRamp) ? '⚠️ <b>Needs Ramp (' + roles.Ramp + '/' + tRamp + '):</b> ' : '✅ <b>Strong Ramp (' + roles.Ramp + '):</b> ') + '<b>' + pRamp + '%</b> chance to see ramp by Turn 2.');
  out.push((roles.Draw !== Math.max(roles.Draw, tDraw) ? '⚠️ <b>Light on Draw (' + roles.Draw + '/' + tDraw + '):</b> ' : '✅ <b>Consistent Draw (' + roles.Draw + '):</b> ') + '<b>' + pDraw + '%</b> chance to find card draw by Turn 3.');
  out.push(intCount !== Math.max(intCount, tInt) ? '🛡️ <b>Low Interaction (' + intCount + '/' + tInt + '):</b> Add spot removal, counters, or wipes to answer threats.' : '✅ <b>Healthy Interaction (' + intCount + '):</b> ' + roles.Removal + ' removal, ' + roles.Counter + ' counters, ' + roles.Wipe + ' wipes.');
  const cNames = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' }, totPips = Object.values(pipCounts).reduce(function(s, v) { return s + v; }, 0), totSrc = Object.values(srcCounts).reduce(function(s, v) { return s + v; }, 0);
  if (totPips && totSrc) Object.keys(cNames).forEach(function(k) { const pPct = Math.round((pipCounts[k] / totPips) * 100), sPct = Math.round((srcCounts[k] / totSrc) * 100); if (pPct - sPct !== Math.min(pPct - sPct, 14)) out.push('🎨 <b>' + cNames[k] + ' Bottleneck:</b> ' + pPct + '% of pips are ' + cNames[k] + ', vs. ' + sPct + '% of mana sources.'); });
  return out;
}
function renderDeckStats() {
  const box = document.getElementById('deckStatsBox');
  if (!box || box.classList.contains('hide')) return;
  const list = state.decks[state.curDeck] || new Array();
  if (!list.length) {
    box.innerHTML = '<div style="font-size:12px;color:#9ca3af;">Add cards to view graphs and analysis.</div>';
    return;
  }
  if (!sampleHandsCache.length) dealSampleHands(false);
  const needsSync = list.some(function(c) { return c.oracle === undefined; });
  let total = 0, lands = 0, nonLands = 0, mvSum = 0;
  const curve = new Array(8).fill(0);
  const pipCounts = { W: 0, U: 0, B: 0, R: 0, G: 0 }, srcCounts = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const roles = { Ramp: 0, Draw: 0, Removal: 0, Wipe: 0, Counter: 0, Protection: 0, Recursion: 0, Tutor: 0 };
  const roleCards = {
    Ramp: new Array(), Draw: new Array(), Removal: new Array(), Wipe: new Array(),
    Counter: new Array(), Protection: new Array(), Recursion: new Array(), Tutor: new Array()
  };
  const types = { Creature: 0, Instant: 0, Sorcery: 0, Artifact: 0, Enchantment: 0, Planeswalker: 0, Land: 0, Other: 0 };
  list.forEach(function(c) {
    const n = c.count || 1, t = c.type || '', o = c.oracle || '', p = c.pips || '', isLand = t.includes('Land');
    total += n;
    if (isLand) {
      lands += n;
      const ci = c.colors && c.colors.length ? c.colors : new Array('W', 'U', 'B', 'R', 'G');
      ci.forEach(function(k) { if (srcCounts[k] !== undefined) srcCounts[k] += n; });
    } else {
      nonLands += n;
      const mv = Math.max(0, Math.floor(c.cmc || 0));
      mvSum += mv * n;
      curve[Math.min(7, mv)] += n;
      ['W', 'U', 'B', 'R', 'G'].forEach(function(k) {
        const m = p.match(new RegExp('\\{' + k + '\\}', 'g'));
        if (m) pipCounts[k] += m.length * n;
      });
      classifyCardRoles(c).forEach(function(r) {
        roles[r] += n;
        roleCards[r].push(n + 'x ' + c.name);
      });
      if (/add \{/i.test(o)) {
        const sc = c.colors && c.colors.length ? c.colors : new Array('W', 'U', 'B', 'R', 'G');
        sc.forEach(function(k) { if (srcCounts[k] !== undefined) srcCounts[k] += n; });
      }
    }
    const mt = getMainType(t);
    types[mt] = (types[mt] || 0) + n;
  });
  const maxB = Math.max.apply(null, curve.concat(new Array(1)));
  const avgNoLand = nonLands ? (mvSum / nonLands).toFixed(2) : '0.00';
  const isEdh = Math.max(total, 80) === total, brInfo = calcBracket(list, avgNoLand, roles);
  const cmdCard = list.find(function(x) { return x.id === state.commanders[state.curDeck]; });
  const synInfo = calcCommanderSynergy(list, cmdCard);
  let score = 50 + Math.round(synInfo.pct * 0.15);
  if (lands === Math.max(lands, isEdh ? 35 : 22) && lands === Math.min(lands, isEdh ? 39 : 26)) score += 10;
  if (roles.Ramp === Math.max(roles.Ramp, isEdh ? 10 : 4)) score += 9;
  if (roles.Draw === Math.max(roles.Draw, isEdh ? 10 : 6)) score += 9;
  if ((roles.Removal + roles.Wipe + roles.Counter) === Math.max(roles.Removal + roles.Wipe + roles.Counter, isEdh ? 10 : 6)) score += 7;
  score = Math.min(100, score);
  const syncBanner = needsSync ? '<div style="background:#282834;padding:8px;border-radius:8px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:6px;"><span style="font-size:11px;color:#fca5a5;">Sync rules text once for Ramp/Draw/Synergy scan:</span><button type="button" style="padding:5px 9px;font-size:11px;background:#8b5cf6;" onclick="hydrateDeckOracle()">Sync Rules</button></div>' : '';
  const bars = curve.map(function(v, i) {
    const h = Math.round((v / maxB) * 54), lbl = i === 7 ? '7+' : String(i);
    return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;"><div style="font-size:10px;color:#d4d4d8;">' + v + '</div><div style="width:100%;height:56px;display:flex;align-items:flex-end;background:#1c1c24;border-radius:4px;padding:2px;"><div style="width:100%;height:' + h + 'px;background:#8b5cf6;border-radius:3px;"></div></div><div style="font-size:10px;color:#9ca3af;">' + lbl + '</div></div>';
  }).join('');
  const rTargets = { Ramp: isEdh ? 10 : 4, Draw: isEdh ? 10 : 6, Removal: isEdh ? 7 : 4, Wipe: isEdh ? 3 : 2, Counter: isEdh ? 4 : 4, Protection: 4, Recursion: 3, Tutor: 2 };
  const roleGraph = Object.keys(roles).map(function(k) {
    const tgt = rTargets[k] || 5;
    const listBox = openRoleTag === k ? '<div style="font-size:11px;color:#d4d4d8;background:#1c1c24;padding:6px 8px;border-radius:6px;margin:-2px 0 6px;">' + (roleCards[k].length ? roleCards[k].join(' • ') : 'None detected') + '</div>' : '';
    return statBarRow(k, roles[k], '/ ' + tgt + ' target', Math.round((roles[k] / tgt) * 100), roles[k] === Math.max(roles[k], tgt) ? '#10b981' : '#8b5cf6', k) + listBox;
  }).join('');
  const cMeta = { W: ['#f8fafc', 'White'], U: ['#3b82f6', 'Blue'], B: ['#a855f7', 'Black'], R: ['#ef4444', 'Red'], G: ['#10b981', 'Green'] };
  const totPips = Object.values(pipCounts).reduce(function(s, v) { return s + v; }, 0) || 1;
  const totSrc = Object.values(srcCounts).reduce(function(s, v) { return s + v; }, 0) || 1;
  const pipGraph = Object.keys(cMeta).filter(function(k) { return pipCounts[k] !== 0 || srcCounts[k] !== 0; }).map(function(k) {
    const pPct = Math.round((pipCounts[k] / totPips) * 100), sPct = Math.round((srcCounts[k] / totSrc) * 100);
    return statBarRow(cMeta[k].at(1), pipCounts[k] + ' pips (' + pPct + '%)', '• ' + sPct + '% mana sources', pPct, cMeta[k].at(0), '');
  }).join('');
  const typeGraph = Object.keys(types).filter(function(k) { return types[k] !== 0; }).map(function(k) {
    return statBarRow(k, types[k], '(' + Math.round((types[k] / total) * 100) + '%)', Math.round((types[k] / total) * 100), '#a78bfa', '');
  }).join('');
  const handsHtml = sampleHandsCache.map(function(hand, idx) {
    const hLands = hand.filter(function(c) { return (c.type || '').includes('Land'); }).length;
    const hRamp = hand.filter(function(c) { return classifyCardRoles(c).includes('Ramp'); }).length;
    const ok = hLands === Math.max(hLands, 2) && hLands === Math.min(hLands, 4);
    const tag = ok ? '<span style="color:#10b981;font-weight:bold;">KEEP (' + hLands + ' Lands' + (hRamp ? ', +' + hRamp + ' Ramp' : '') + ')</span>' : '<span style="color:#ef4444;font-weight:bold;">MULLIGAN (' + hLands + ' Lands)</span>';
    return '<div style="background:#1c1c24;padding:6px 8px;border-radius:6px;margin-bottom:5px;font-size:11px;"><div style="display:flex;justify-content:space-between;margin-bottom:3px;"><span style="color:#a78bfa;font-weight:bold;">Hand #' + (idx + 1) + '</span>' + tag + '</div><div style="color:#d4d4d8;">' + hand.map(function(c) { return c.name; }).join(' • ') + '</div></div>';
  }).join('');
  const adviceHtml = buildDeepAdvice(total, lands, avgNoLand, roles, pipCounts, srcCounts, brInfo, synInfo).map(function(n) {
    return '<div style="font-size:11px;line-height:1.45;color:#e4e4e7;background:#1c1c24;padding:7px 9px;border-radius:6px;margin-bottom:5px;">' + n + '</div>';
  }).join('');
  const brColors = { 1: '#9ca3af', 2: '#10b981', 3: '#3b82f6', 4: '#f59e0b', 5: '#ec4899' };
  const hdr = '<div style="display:flex;justify-content:space-between;align-items:center;background:#1c1c24;padding:8px 10px;border-radius:8px;margin-bottom:6px;gap:6px;"><div style="cursor:pointer;" onclick="toggleRoleDetail(\'__BR__\')"><div style="font-size:10px;color:#a78bfa;font-weight:bold;">BRACKET ' + (openRoleTag === '__BR__' ? '▾' : '▸') + '</div><div style="font-size:14px;font-weight:bold;color:' + brColors[brInfo.br] + ';">' + brInfo.label + '</div></div><div style="text-align:center;cursor:pointer;" onclick="toggleRoleDetail(\'__CUT__\')"><div style="font-size:10px;color:#a78bfa;font-weight:bold;">SYNERGY ' + (openRoleTag === '__CUT__' ? '▾' : '▸') + '</div><div style="font-size:14px;font-weight:bold;color:#10b981;">' + synInfo.pct + '% • ' + score + '/100</div></div><div style="text-align:right;font-size:11px;color:#9ca3af;"><div>Avg MV: <b style="color:#fff;">' + avgNoLand + '</b></div><div>Lands: <b style="color:#10b981;">' + lands + '</b>/' + total + '</div></div></div>';
  let topDetail = '';
  if (openRoleTag === '__BR__') topDetail = '<div style="font-size:11px;color:#d4d4d8;background:#1c1c24;padding:7px 9px;border-radius:6px;margin-bottom:8px;"><b>Game Changers:</b> ' + (brInfo.details.gcHits.length ? brInfo.details.gcHits.join(' • ') : 'None') + '<br/><b>Fast Mana / Free Spells:</b> ' + (brInfo.details.fastHits.concat(brInfo.details.freeHits).join(' • ') || 'None') + '</div>';
  else if (openRoleTag === '__CUT__') topDetail = '<div style="font-size:11px;color:#d4d4d8;background:#1c1c24;padding:7px 9px;border-radius:6px;margin-bottom:8px;"><b>Low-Synergy Cut Candidates (' + synInfo.cuts.length + '):</b> ' + (synInfo.cuts.length ? synInfo.cuts.join(' • ') : 'None — every card supports your theme or a core role!') + '</div>';
  const sec = function(title, body) { return '<div style="font-size:10px;color:#a78bfa;font-weight:bold;margin-bottom:4px;">' + title + '</div>' + body; };
  box.innerHTML = syncBanner + hdr + topDetail
    + sec('MANA CURVE (NON-LAND)', '<div style="display:flex;gap:4px;margin-bottom:10px;">' + bars + '</div>')
    + sec('DECK ROLES (TAP BAR TO INSPECT CARDS)', '<div style="margin-bottom:10px;">' + roleGraph + '</div>')
    + (pipGraph ? sec('COLORED PIPS VS. MANA SOURCES', '<div style="margin-bottom:10px;">' + pipGraph + '</div>') : '')
    + sec('CARD TYPE BREAKDOWN', '<div style="margin-bottom:10px;">' + typeGraph + '</div>')
    + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span style="font-size:10px;color:#a78bfa;font-weight:bold;">SAMPLE OPENING HANDS</span><button type="button" style="padding:3px 8px;font-size:10px;background:#282834;" onclick="dealSampleHands(true)">Re-Deal 3</button></div><div style="margin-bottom:10px;">' + handsHtml + '</div>'
    + sec('WHY THESE RECOMMENDATIONS', adviceHtml);
}
