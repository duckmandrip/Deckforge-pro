let arena = {
  active: false, turn: 1, seat: 0, phase: 'Main 1', curtain: false,
  xpAwarded: false, winReason: 'life', opts: {}, players: new Array(),
  log: new Array(), targetSeat: 1, stack: new Array(), scryCards: new Array(),
  holdPriority: false, aiPaused: false, viewSeat: -1, combat: null, selAtkUid: '',
  pendingTarget: null, pwMenu: null, modalMenu: null, xPrompt: null,
  gyViewSeat: -1, discardMode: false, coachOn: true, atkUids: new Array(), atkTargetUid: ''
};
function getFmtRules() {
  const f = (arena.opts && arena.opts.fmt) || 'cmd';
  return { fmt: f, hasCmd: f !== 'ffa', cmdLethal21: f === 'cmd', poisonMax: f === 'thg' ? 15 : 10, deckSize: (f === 'brawl' || f === 'ffa') ? 60 : 100, freeFirstMull: f !== 'ffa', isTeam: f === 'thg' };
}
function isTeammate(a, b) { return getFmtRules().isTeam && a !== b && (a ^ b) === 1; }
function inferProdColors(t, o, prod) {
  if (prod && prod.length) return prod.slice();
  const s = (t + ' ' + o).toLowerCase(), res = new Array();
  if (s.includes('plains') || s.includes('{w}')) res.push('W');
  if (s.includes('island') || s.includes('{u}')) res.push('U');
  if (s.includes('swamp') || s.includes('{b}')) res.push('B');
  if (s.includes('mountain') || s.includes('{r}')) res.push('R');
  if (s.includes('forest') || s.includes('{g}')) res.push('G');
  if (s.includes('any color')) return ['W', 'U', 'B', 'R', 'G'];
  return res.length ? res : ['C'];
}
function parseManaPips(pipsStr, mv, xVal) {
  const need = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0, gen: 0, hasX: false };
  const tokens = String(pipsStr || '').match(/\{[^}]+\}/g) || new Array();
  if (!tokens.length) { need.gen = Math.max(0, mv || 0); return need; }
  tokens.forEach(function(tok) {
    const k = tok.replace(/[{}]/g, '').toUpperCase();
    if (k === 'X') { need.hasX = true; need.gen += (xVal || 0); }
    else if (/^\d+$/.test(k)) need.gen += parseInt(k, 10);
    else if (need[k] !== undefined) need[k]++;
    else if (k.includes('/')) { const f = k.split('/').find(function(x) { return need[x] !== undefined; }); if (f) need[f]++; else need.gen++; }
    else need.gen++;
  });
  return need;
}
function makeArenaCard(raw, isCmd) {
  const t = raw.type || raw.type_line || '', o = raw.oracle || raw.oracle_text || '', isPw = /planeswalker/i.test(t);
  return {
    uid: uidGen(), id: raw.id || '', name: raw.name || 'Card', img: raw.img || '', art: raw.art || '',
    type: t, oracle: o, mv: Math.floor(raw.cmc || raw.mv || 0), pips: raw.pips || '',
    colors: raw.colors || new Array(), prod: inferProdColors(t, o, raw.prod),
    isLand: /land/i.test(t), isCreature: /creature/i.test(t), isPw: isPw, isEquip: /equipment/i.test(t),
    isAura: /aura/i.test(t), isLegend: /legendary/i.test(t),
    isPerm: /(creature|artifact|enchantment|planeswalker|land)/i.test(t), isCmd: Boolean(isCmd),
    pow: parseInt(raw.power, 10) || 2, tgh: parseInt(raw.toughness, 10) || 2, loyalty: isPw ? (parseInt(raw.loyalty, 10) || 4) : 0,
    attachedTo: '', counters: 0, minusCnt: 0, chargeCnt: 0, shieldCnt: 0, damage: 0,
    tempPow: 0, tempTgh: 0, tempKw: '', tapped: false, sick: /creature/i.test(t) && !/haste/i.test(o), pwUsed: false
  };
}
function arenaLog(msg) { arena.log.unshift('T' + arena.turn + ' [' + arena.phase + ']: ' + msg); if (arena.log.length === 55) arena.log.pop(); }
function runStateBasedActions() {
  arena.players.forEach(function(p, pIdx) {
    if (p.dead) return;
    const seenLegends = new Map();
    p.bf.slice().forEach(function(c) {
      const pair = Math.min(c.counters || 0, c.minusCnt || 0);
      if (pair) { c.counters -= pair; c.minusCnt -= pair; }
      if (c.isLegend) {
        if (seenLegends.has(c.name)) { const old = seenLegends.get(c.name); p.bf.splice(p.bf.indexOf(old), 1); sendToGy(pIdx, old); arenaLog('👑 Legend Rule: ' + old.name + ' put into graveyard.'); }
        seenLegends.set(c.name, c);
      }
      if (c.isPw && c.loyalty === 0) { p.bf.splice(p.bf.indexOf(c), 1); sendToGy(pIdx, c); arenaLog('💥 ' + c.name + ' hits 0 loyalty.'); }
      if (c.isCreature) {
        const st = getEffectiveStats(pIdx, c), kw = getEffectiveKeywords(pIdx, c);
        if (st.tgh === 0 || (!kw.includes('indestructible') && c.damage !== 0 && Math.max(c.damage, st.tgh) === c.damage)) {
          p.bf.splice(p.bf.indexOf(c), 1); sendToGy(pIdx, c); arenaLog('💀 ' + c.name + ' dies (SBA).');
        }
      }
    });
  });
}
function drawArenaCards(pIdx, n) {
  const p = arena.players.at(pIdx); if (!p || p.dead) return;
  for (let i = 0; i !== n; i++) {
    if (!p.lib.length) { p.dead = true; arenaLog('💀 ' + p.name + ' decked out!'); if (getFmtRules().isTeam) arena.players.at(pIdx ^ 1).dead = true; return; }
    p.hand.push(p.lib.pop());
  }
  if (typeof playArenaFx === 'function') playArenaFx('draw');
}
function getManaSources(pIdx) {
  const p = arena.players.at(pIdx); if (!p) return new Array();
  return p.bf.filter(function(c) { return !c.tapped && (c.isLand || (!c.sick && /\{t\}:\s*add/i.test(c.oracle))); })
    .map(function(c) { return { card: c, colors: c.prod || ['C'], amt: /\{c\}\{c\}|two mana|add \{[wubrgc]\}\{[wubrgc]\}/i.test(c.oracle) ? 2 : 1 }; });
}
function canPayMana(pIdx, pipsStr, mv, xVal) {
  const p = arena.players.at(pIdx); if (!p) return false;
  const need = parseManaPips(pipsStr, mv, xVal), pool = Object.assign({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, p.manaPool || {});
  const srcs = getManaSources(pIdx).slice().sort(function(a, b) { return a.colors.length - b.colors.length; });
  ['W', 'U', 'B', 'R', 'G', 'C'].forEach(function(col) {
    while (need[col] !== 0 && pool[col] !== 0) { need[col]--; pool[col]--; }
    for (let i = 0; i !== srcs.length && need[col] !== 0; i++) {
      if (!srcs.at(i).used && srcs.at(i).colors.includes(col)) { srcs.at(i).used = true; const take = Math.min(need[col], srcs.at(i).amt); need[col] -= take; pool.C += (srcs.at(i).amt - take); }
    }
  });
  if (['W', 'U', 'B', 'R', 'G', 'C'].some(function(col) { return need[col] !== 0; })) return false;
  const remFloat = Object.values(pool).reduce(function(s, v) { return s + v; }, 0);
  const remSrc = srcs.reduce(function(s, x) { return s + (x.used ? 0 : x.amt); }, 0);
  return Math.max(remFloat + remSrc, need.gen) === (remFloat + remSrc);
}
function payManaCost(pIdx, pipsStr, mv, xVal) {
  const p = arena.players.at(pIdx); if (!p) return;
  if (!p.manaPool) p.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  const need = parseManaPips(pipsStr, mv, xVal), srcs = getManaSources(pIdx).sort(function(a, b) { return a.colors.length - b.colors.length; });
  ['W', 'U', 'B', 'R', 'G', 'C'].forEach(function(col) {
    while (need[col] !== 0 && p.manaPool[col] !== 0) { need[col]--; p.manaPool[col]--; }
    for (let i = 0; i !== srcs.length && need[col] !== 0; i++) {
      const s = srcs.at(i); if (s.card.tapped || !s.colors.includes(col)) continue;
      s.card.tapped = true; const take = Math.min(need[col], s.amt); need[col] -= take; if (s.amt > take) p.manaPool.C += (s.amt - take);
    }
  });
  let gen = need.gen;
  ['C', 'G', 'R', 'B', 'U', 'W'].forEach(function(col) { while (gen !== 0 && p.manaPool[col] !== 0) { gen--; p.manaPool[col]--; } });
  for (let i = 0; i !== srcs.length && gen !== 0; i++) { const s = srcs.at(i); if (s.card.tapped) continue; s.card.tapped = true; const take = Math.min(gen, s.amt); gen -= take; if (s.amt > take) p.manaPool.C += (s.amt - take); }
}
function countAvailMana(pIdx) { const p = arena.players.at(pIdx); return !p ? 0 : Object.values(p.manaPool || {}).reduce(function(s, v) { return s + v; }, 0) + getManaSources(pIdx).reduce(function(s, x) { return s + x.amt; }, 0); }
function getEffectiveKeywords(pIdx, c) {
  const p = arena.players.at(pIdx); let kw = (c.oracle + ' ' + (c.tempKw || '')).toLowerCase();
  if (p) p.bf.forEach(function(att) { if (att.attachedTo === c.uid) { const m = att.oracle.toLowerCase().match(/(equipped|enchanted) creature (gets|has)[^\n.]+/g); if (m) kw += ' ' + m.join(' '); } });
  return kw;
}
function getEffectiveStats(pIdx, c) {
  const p = arena.players.at(pIdx), net = c.counters - (c.minusCnt || 0); let bp = 0, bt = 0;
  if (p) p.bf.forEach(function(att) { if (att.attachedTo === c.uid) { const m = att.oracle.match(/([+-]\d+)\/([+-]\d+)/); if (m) { bp += parseInt(m.at(1), 10); bt += parseInt(m.at(2), 10); } } });
  return { pow: Math.max(0, c.pow + net + c.tempPow + bp), tgh: Math.max(0, c.tgh + net + c.tempTgh + bt) };
}
function canTargetCard(srcPIdx, tgtPIdx, c) {
  const kw = getEffectiveKeywords(tgtPIdx, c);
  if (kw.includes('shroud')) return false;
  if (srcPIdx !== tgtPIdx && !isTeammate(srcPIdx, tgtPIdx) && kw.includes('hexproof')) return false;
  return true;
}
function parsePwAbilities(oracle) { return String(oracle || '').split('\n').map(function(ln) { const m = ln.match(/^([+-]?\d+|0):\s*(.+)$/); return m ? { delta: parseInt(m.at(1), 10), text: m.at(2) } : null; }).filter(Boolean); }
function parseModalChoices(oracle) {
  const m = String(oracle || '').match(/choose (one|two)\s*[—-]\s*([\s\S]+)/i);
  if (!m) return null;
  const opts = m.at(2).split(/\n|•/).map(function(s) { return s.replace(/^[•\-\s]+/, '').trim(); }).filter(Boolean);
  return opts.length > 1 ? { count: m.at(1).toLowerCase() === 'two' ? 2 : 1, opts: opts } : null;
}
async function hydrateAiArt() {
  const names = new Set();
  arena.players.forEach(function(p) {
    if (p.cmd && !p.cmd.img) names.add(p.cmd.name);
    p.lib.concat(p.hand, p.bf).forEach(function(c) { if (!c.img && !c.art && !c.name.startsWith('Basic Land (')) names.add(c.name); });
  });
  if (!names.size || typeof fetchBatch !== 'function') return;
  const ids = Array.from(names).slice(0, 65).map(function(n) { return { name: n.split(' // ').at(0) }; });
  const res = await fetchBatch(ids), map = new Map();
  (res.data || new Array()).forEach(function(raw) { const ex = extractCardData(raw); map.set(normCardName(raw.name), ex); });
  arena.players.forEach(function(p) {
    const patch = function(c) { const h = c && map.get(normCardName(c.name)); if (h && !c.img) { c.img = h.img; c.art = h.art; c.pips = c.pips || h.pips; } };
    patch(p.cmd); p.lib.forEach(patch); p.hand.forEach(patch); p.bf.forEach(patch);
  });
  if (arena.active) renderArenaBoard();
}
function activateBattlefieldCard(pIdx, bfIdx) {
  const p = arena.players.at(pIdx), c = p && p.bf.at(bfIdx); if (!c) return 'Invalid card.';
  if (c.isPw) {
    if (c.pwUsed) return c.name + ' already used loyalty this turn.';
    const abs = parsePwAbilities(c.oracle); if (abs.length) { arena.pwMenu = { pIdx: pIdx, bfIdx: bfIdx, card: c, abs: abs }; return ''; }
    c.pwUsed = true; c.loyalty++; drawArenaCards(pIdx, 1); arenaLog('✨ ' + c.name + ' (+1) draws 1.'); return '';
  }
  if (c.isEquip) {
    const eqM = c.oracle.match(/equip\s*\{(\d+)\}/i), eqCost = eqM ? parseInt(eqM.at(1), 10) : 1;
    if (!canPayMana(pIdx, '{' + eqCost + '}', eqCost)) return 'Need ' + eqCost + ' mana to Equip.';
    if (!p.bf.some(function(x) { return x.isCreature; })) return 'No creature to equip.';
    arena.pendingTarget = { srcPIdx: pIdx, card: c, kind: 'equip', eqCost: eqCost }; return '';
  }
  const abMatch = c.oracle.match(/^([^\n:]+):\s*([^\n]+)/m); if (!abMatch) return 'No activated ability.';
  const costStr = abMatch.at(1).toLowerCase(), effStr = abMatch.at(2).toLowerCase(), needsTap = costStr.includes('{t}');
  if (needsTap && c.tapped) return c.name + ' is already tapped.';
  if (needsTap && c.isCreature && c.sick) return c.name + ' has summoning sickness.';
  const lifeM = costStr.match(/pay (\d+) life/), lifeCost = lifeM ? parseInt(lifeM.at(1), 10) : 0;
  if (lifeCost && p.life <= lifeCost) return 'Not enough life.';
  const manaM = costStr.match(/\{(\d+)\}/), manaCost = manaM ? parseInt(manaM.at(1), 10) : 0;
  if (!canPayMana(pIdx, '{' + manaCost + '}', manaCost)) return 'Need ' + manaCost + ' mana.';
  if (costStr.includes('sacrifice a creature')) {
    const fodder = p.bf.findIndex(function(x) { return x.isCreature && x.uid !== c.uid; }); if (fodder === -1) return 'Need another creature to sacrifice.';
    const sac = p.bf.splice(fodder, 1).at(0); sendToGy(pIdx, sac);
  } else if (costStr.includes('sacrifice')) { p.bf.splice(bfIdx, 1); sendToGy(pIdx, c); }
  else if (needsTap) c.tapped = true;
  if (lifeCost) dealPlayerDamage(pIdx, lifeCost, c.name + ' cost');
  if (manaCost) payManaCost(pIdx, '{' + manaCost + '}', manaCost);
  if (!p.manaPool) p.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  if (/add \{c\}\{c\}|two mana/.test(effStr)) p.manaPool.C += 2;
  else if (/add \{([wubrgc])\}/i.test(effStr)) { const col = effStr.match(/add \{([wubrgc])\}/i).at(1).toUpperCase(); p.manaPool[col] = (p.manaPool[col] || 0) + 1; }
  else if (/add one mana of any color/.test(effStr)) p.manaPool.U += 1;
  else if (/draw a card/.test(effStr)) drawArenaCards(pIdx, 1);
  else if (/create a 1\/1/.test(effStr)) createArenaToken(pIdx, 'Soldier', 1, 1, '');
  else if (/gain \d+ life/.test(effStr)) p.life += 3;
  else if (/deals 1 damage/.test(effStr)) { const t = arena.targetSeat !== pIdx && !isTeammate(pIdx, arena.targetSeat) ? arena.targetSeat : arena.players.findIndex(function(x, i) { return i !== pIdx && !x.dead && !isTeammate(pIdx, i); }); if (t !== -1) dealPlayerDamage(t, 1, c.name); }
  arenaLog('⚡ ' + p.name + ' activates ' + c.name + '.'); runStateBasedActions(); return '';
}
function firePhaseTriggers(pIdx, step) {
  const p = arena.players.at(pIdx); if (!p || p.dead) return;
  p.bf.forEach(function(c) {
    const o = c.oracle.toLowerCase();
    if (step === 'upkeep' && /beginning of your upkeep/.test(o)) {
      if (/draw a card/.test(o)) { drawArenaCards(pIdx, 1); if (/lose 1 life/.test(o)) dealPlayerDamage(pIdx, 1, c.name); arenaLog('⏰ ' + c.name + ' upkeep trigger.'); }
      if (/token/.test(o)) createArenaToken(pIdx, 'Spirit', 1, 1, 'Flying');
    }
    if (step === 'end' && /beginning of your end step/.test(o)) {
      if (/draw a card/.test(o)) { drawArenaCards(pIdx, 1); arenaLog('🌙 ' + c.name + ' end step draw.'); }
      if (/gain \d+ life/.test(o)) { p.life += 2; arenaLog('🌙 ' + c.name + ' end step life.'); }
    }
  });
}
function resolveCombat(aIdx, dIdx, atks, bMap, pwTargetUid) {
  const atkP = arena.players.at(aIdx), defP = arena.players.at(dIdx); let unblocked = 0, lifeGained = 0;
  const tgtPw = pwTargetUid ? defP.bf.find(function(c) { return c.uid === pwTargetUid && c.isPw; }) : null;
  atks.forEach(function(a) {
    const aKw = getEffectiveKeywords(aIdx, a), aSt = getEffectiveStats(aIdx, a);
    if (!aKw.includes('vigilance')) a.tapped = true;
    const aDt = aKw.includes('deathtouch'), aFs = aKw.includes('first strike') || aKw.includes('double strike'), aDs = aKw.includes('double strike');
    const rawBlks = Array.isArray(bMap[a.uid]) ? bMap[a.uid] : (bMap[a.uid] ? [bMap[a.uid]] : new Array());
    const validBlks = rawBlks.filter(function(b) { return !(aKw.includes('flying') && !/(flying|reach)/.test(getEffectiveKeywords(dIdx, b))); });
    if (aKw.includes('menace') && validBlks.length === 1) validBlks.length = 0;
    if (validBlks.length) {
      let remPow = aSt.pow * (aDs ? 2 : 1);
      if (aKw.includes('lifelink')) lifeGained += remPow;
      validBlks.forEach(function(b) {
        const bKw = getEffectiveKeywords(dIdx, b), bSt = getEffectiveStats(dIdx, b);
        const lethalNeed = aDt ? 1 : Math.max(0, bSt.tgh - b.damage);
        const assign = Math.min(remPow, lethalNeed); b.damage += assign; remPow -= assign;
        const bLethal = !bKw.includes('indestructible') && ((aDt && assign !== 0) || Math.max(b.damage, bSt.tgh) === b.damage);
        if (!(aFs && bLethal)) a.damage += bSt.pow * (bKw.includes('double strike') ? 2 : 1);
      });
      if (aKw.includes('trample') && remPow !== 0) unblocked += remPow;
    } else {
      const hitDmg = aSt.pow * (aDs ? 2 : 1);
      if (aKw.includes('lifelink')) lifeGained += hitDmg;
      if (tgtPw) { tgtPw.loyalty = Math.max(0, tgtPw.loyalty - hitDmg); arenaLog('💥 ' + tgtPw.name + ' takes ' + hitDmg + ' combat dmg -> ' + tgtPw.loyalty + ' loyalty.'); }
      else { unblocked += hitDmg; if (a.isCmd && getFmtRules().cmdLethal21) defP.cmdDmg[aIdx] = (defP.cmdDmg[aIdx] || 0) + hitDmg; if (/infect|toxic/.test(aKw)) defP.poison = (defP.poison || 0) + 1; }
    }
  });
  if (lifeGained) { atkP.life += lifeGained; arenaLog('💖 ' + atkP.name + ' gains ' + lifeGained + ' Lifelink life.'); }
  if (unblocked) { dealPlayerDamage(dIdx, unblocked, atkP.name + ' combat'); fireTriggers(aIdx, 'combat_dmg', atks.at(0)); }
  runStateBasedActions();
}
// 1. Inside startArenaMatch(), right before advanceToPlayableSeat(false), call:
// hydrateAiArt();

// 2. Replace viewGraveyard, onArenaCardTap, and cardTileHtml in arena_ui.js:
function castFromGraveyard(meIdx, gyIdx) {
  const p = arena.players.at(meIdx), c = p && p.gy.at(gyIdx); if (!c) return;
  if (!/flashback|escape|disturb/i.test(c.oracle)) return alert(c.name + ' cannot be cast from the graveyard.');
  if (!canPayMana(meIdx, c.pips, c.mv)) return alert('Need ' + (c.pips || c.mv) + ' mana.');
  payManaCost(meIdx, c.pips, c.mv); p.gy.splice(gyIdx, 1); pushToStack(meIdx, c, null);
  if (!arena.holdPriority && !arena.aiPaused) resolveTopOfStack();
  arena.gyViewSeat = -1; renderArenaBoard();
}
function onArenaCardTap(zone, idx, seatIdx) {
  const p = arena.players.at(seatIdx), c = p && (zone === 'hand' ? p.hand.at(idx) : p.bf.at(idx)); if (!c) return;
  if (zone === 'hand' && p.mullBottomNeed) { p.lib.unshift(p.hand.splice(idx, 1).at(0)); p.mullBottomNeed--; renderArenaBoard(); return; }
  if (arena.pendingTarget && zone === 'bf') { completeTargetSelection(seatIdx, c.uid); return; }
  if (arena.combat && zone === 'bf') {
    if (seatIdx === arena.combat.aIdx && arena.combat.atks.some(function(a) { return a.uid === c.uid; })) { arena.selAtkUid = c.uid; renderArenaBoard(); return; }
    if (seatIdx === arena.combat.dIdx && c.isCreature && !c.tapped && arena.selAtkUid) {
      if (!Array.isArray(arena.combat.bMap[arena.selAtkUid])) arena.combat.bMap[arena.selAtkUid] = new Array();
      const arr = arena.combat.bMap[arena.selAtkUid], pos = arr.indexOf(c);
      if (pos === -1) { arr.push(c); arenaLog('🛡️ ' + c.name + ' blocks!'); } else arr.splice(pos, 1);
      renderArenaBoard(); return;
    }
  }
  if (zone === 'bf' && arena.phase === 'Combat' && seatIdx === getHumanSeatIdx() && c.isCreature && !c.tapped && !c.sick && !/defender/i.test(getEffectiveKeywords(seatIdx, c))) { toggleAttackerUid(c.uid); return; }
  if (tapTimer) { clearTimeout(tapTimer); tapTimer = null; if (zone === 'hand') playHandCard(idx); else if (zone === 'bf' && seatIdx === getHumanSeatIdx()) activateBfCard(idx); return; }
  tapTimer = setTimeout(function() { tapTimer = null; inspectArenaCard(c); }, 240);
}
function cardTileHtml(c, zone, idx, seatIdx, st, isHand) {
  const p = arena.players.at(seatIdx), net = c.counters - (c.minusCnt || 0), eSt = getEffectiveStats(seatIdx, c);
  const stat = c.isPw ? ('L:' + c.loyalty) : (c.isCreature ? (eSt.pow + '/' + eSt.tgh) : (isHand ? (c.pips || (c.mv + ' MV')) : ''));
  const allBlks = arena.combat ? Object.values(arena.combat.bMap).reduce(function(a, b) { return a.concat(b); }, new Array()) : new Array();
  const isAtk = (arena.combat && arena.combat.atks.some(function(a) { return a.uid === c.uid; })) || ((arena.atkUids || new Array()).includes(c.uid));
  const isBlk = allBlks.some(function(b) { return b.uid === c.uid; });
  const isTgt = arena.pendingTarget && !isHand && (c.isCreature || c.isPw) && (arena.pendingTarget.kind !== 'equip' || seatIdx === arena.pendingTarget.srcPIdx);
  const canPlay = arena.coachOn !== false && isHand && seatIdx === getHumanSeatIdx() && ((c.isLand && !p.playedLand && arena.seat === seatIdx) || (!c.isLand && canPayMana(seatIdx, c.pips, c.mv) && (arena.seat === seatIdx || /instant|flash/i.test(c.type + ' ' + c.oracle))));
  const tags = (isAtk ? ' ⚔️' : '') + (isBlk ? ' 🛡️' : '') + (c.attachedTo ? ' 🔗' : '') + (c.sick && !isHand ? ' 💤' : '') + (net ? ' +' + net : '');
  const bdr = isTgt ? '#f59e0b' : (isAtk ? '#ef4444' : (isBlk ? '#3b82f6' : (canPlay ? '#10b981' : (c.tapped ? '#52525b' : (st.color || '#8b5cf6')))));
  const slvBg = st.sleeve ? ('background:url(' + st.sleeve + ') center/cover;') : ('background:#1c1c24;');
  const glow = (canPlay || isTgt) ? 'box-shadow:0 0 8px rgba(16,185,129,.8);' : '', tapCss = c.tapped ? 'opacity:.62;transform:rotate(12deg);' : '';
  const touchEv = isHand ? (' ontouchstart="onHandTouchStart(event)" ontouchend="onHandTouchEnd(event,' + idx + ')"') : '';
  const srcImg = c.img || c.art || '';
  const art = srcImg ? ('\x3cimg src="' + srcImg + '" style="width:100%;height:64px;object-fit:cover;border-radius:4px;display:block;" /\x3e') : ('\x3cdiv style="height:64px;background:linear-gradient(135deg,#27273a,#181822);border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:9px;padding:3px;color:#e4e4e7;"\x3e' + c.name + '\x3c/div\x3e');
  return '\x3cdiv onclick="onArenaCardTap(\'' + zone + '\',' + idx + ',' + seatIdx + ')"' + touchEv + ' style="flex:0 0 68px;width:68px;' + tapCss + glow + slvBg + 'border:2px solid ' + bdr + ';border-radius:7px;padding:2px;cursor:pointer;text-align:center;"\x3e'
    + art + '\x3cdiv style="font-size:8px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:rgba(18,18,22,.88);margin-top:2px;padding:1px 2px;border-radius:3px;"\x3e' + c.name + '\x3c/div\x3e'
    + (stat || tags ? '\x3cdiv style="font-size:8px;color:#f59e0b;font-weight:bold;background:rgba(18,18,22,.92);border-radius:3px;margin-top:1px;"\x3e' + stat + tags + '\x3c/div\x3e' : '') + '\x3c/div\x3e';
}
