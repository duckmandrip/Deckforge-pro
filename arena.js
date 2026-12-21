let arena = {
  active: false, turn: 1, seat: 0, phase: 'Main 1', curtain: false,
  xpAwarded: false, winReason: 'life', opts: {}, players: new Array(),
  log: new Array(), targetSeat: 1, stack: new Array(), scryCards: new Array(),
  holdPriority: false, aiPaused: false, viewSeat: -1, combat: null, selAtkUid: '',
  pendingTarget: null, pwMenu: null, coachOn: true, atkUids: new Array()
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
async function hydrateAiArt() {
  const names = new Set();
  arena.players.forEach(function(p) { if (p.cmd && !p.cmd.img) names.add(p.cmd.name); p.lib.concat(p.hand, p.bf).forEach(function(c) { if (!c.img && !c.art && !c.name.startsWith('Basic Land (')) names.add(c.name); }); });
  if (!names.size || typeof fetchBatch !== 'function') return;
  const ids = Array.from(names).slice(0, 65).map(function(n) { return { name: n.split(' // ').at(0) }; });
  const res = await fetchBatch(ids), map = new Map();
  (res.data || new Array()).forEach(function(raw) { const ex = extractCardData(raw); map.set(normCardName(raw.name), ex); });
  arena.players.forEach(function(p) { const patch = function(c) { const h = c && map.get(normCardName(c.name)); if (h && !c.img) { c.img = h.img; c.art = h.art; c.pips = c.pips || h.pips; } }; patch(p.cmd); p.lib.forEach(patch); p.hand.forEach(patch); p.bf.forEach(patch); });
  if (arena.active && typeof renderArenaBoard === 'function') renderArenaBoard();
}
function dealPlayerDamage(tIdx, dmg, src) {
  const t = arena.players.at(tIdx); if (!t || t.dead || !dmg) return;
  const rules = getFmtRules(); t.life -= dmg; t.hitFlash = true;
  if (rules.isTeam) { const mate = arena.players.at(tIdx ^ 1); if (mate) { mate.life = t.life; mate.hitFlash = true; } }
  arenaLog('💥 ' + t.name + ' takes ' + dmg + ' (' + src + ') -> ' + t.life + ' life.');
  if (typeof playArenaFx === 'function') playArenaFx('hit');
  const cmdLethal = rules.cmdLethal21 && Object.values(t.cmdDmg).some(function(v) { return Math.max(v, 21) === v; });
  const poisLethal = Math.max(t.poison || 0, rules.poisonMax) === (t.poison || 0) && (t.poison || 0) !== 0;
  if (t.life === Math.min(t.life, 0) || cmdLethal || poisLethal) {
    t.dead = true; arena.winReason = cmdLethal ? 'cmd' : (poisLethal ? 'poison' : 'life');
    if (rules.isTeam) arena.players.at(tIdx ^ 1).dead = true;
    arenaLog('☠️ ' + (rules.isTeam ? 'Team ' + (Math.floor(tIdx / 2) + 1) : t.name) + ' eliminated!');
  }
}
function pushToStack(pIdx, spell, targetInfo) { arena.stack.push({ pIdx: pIdx, spell: spell, target: targetInfo || null }); arenaLog('📚 Stack: ' + arena.players.at(pIdx).name + ' casts ' + spell.name + '.'); fireTriggers(pIdx, 'cast_spell', spell); }
function resolveTopOfStack() { const item = arena.stack.pop(); if (item) resolveArenaSpell(item.pIdx, item.spell, item.target); }
function createArenaToken(pIdx, name, pow, tgh, kw) { const p = arena.players.at(pIdx); p.bf.push(makeArenaCard({ name: name + ' Token', type: 'Token Creature', cmc: 0, power: pow, toughness: tgh, oracle: kw || '' }, false)); arenaLog('✨ ' + p.name + ' creates ' + pow + '/' + tgh + ' ' + name + ' token.'); }
function fireTriggers(pIdx, ev, card) {
  const p = arena.players.at(pIdx); if (!p || p.dead) return;
  p.bf.forEach(function(perm) {
    const o = perm.oracle.toLowerCase();
    if (ev === 'etb' && perm.uid !== card.uid && card.isCreature && /whenever another creature enters/.test(o)) {
      if (/draw a card/.test(o)) { drawArenaCards(pIdx, 1); arenaLog('⚡ ' + perm.name + ' draws 1.'); }
      if (/gain life/.test(o)) { p.life += card.tgh; arenaLog('⚡ ' + perm.name + ' gains ' + card.tgh + ' life.'); }
      if (/\+1\/\+1 counter/.test(o)) { perm.counters++; arenaLog('⚡ +1/+1 counter on ' + perm.name + '.'); }
    }
    if (ev === 'cast_spell' && !card.isCreature && !card.isLand && /whenever you cast an instant or sorcery/.test(o)) {
      if (/token/.test(o)) createArenaToken(pIdx, 'Elemental', 1, 1, '');
      if (/2 damage to each opponent/.test(o)) arena.players.forEach(function(op, i) { if (i !== pIdx && !op.dead && !isTeammate(pIdx, i)) dealPlayerDamage(i, 2, perm.name); });
    }
    if (ev === 'dies' && /whenever.*creature.*dies/.test(o)) {
      if (/loses 1 life/.test(o)) { p.life++; arena.players.forEach(function(op, i) { if (i !== pIdx && !op.dead && !isTeammate(pIdx, i)) dealPlayerDamage(i, 1, perm.name); }); }
      if (/draw a card/.test(o)) { drawArenaCards(pIdx, 1); arenaLog('⚡ ' + perm.name + ' draws 1.'); }
    }
    if (ev === 'landfall' && /landfall|whenever a land enters/.test(o)) {
      if (/token/.test(o)) createArenaToken(pIdx, 'Plant', 1, 1, '');
      if (/\+1\/\+1 counter/.test(o)) { perm.counters++; arenaLog('⚡ Landfall +1/+1 counter on ' + perm.name + '.'); }
    }
  });
}
function firePhaseTriggers(pIdx, step) {
  const p = arena.players.at(pIdx); if (!p || p.dead) return;
  p.bf.forEach(function(c) {
    const o = c.oracle.toLowerCase();
    if (step === 'upkeep' && /beginning of your upkeep/.test(o)) { if (/draw a card/.test(o)) { drawArenaCards(pIdx, 1); if (/lose 1 life/.test(o)) dealPlayerDamage(pIdx, 1, c.name); arenaLog('⏰ ' + c.name + ' upkeep trigger.'); } if (/token/.test(o)) createArenaToken(pIdx, 'Spirit', 1, 1, 'Flying'); }
    if (step === 'end' && /beginning of your end step/.test(o)) { if (/draw a card/.test(o)) { drawArenaCards(pIdx, 1); arenaLog('🌙 ' + c.name + ' end step draw.'); } if (/gain \d+ life/.test(o)) { p.life += 2; arenaLog('🌙 ' + c.name + ' end step life.'); } }
  });
}
function resolveArenaSpell(pIdx, spell, targetInfo) {
  const p = arena.players.at(pIdx), o = spell.oracle.toLowerCase();
  if (typeof playArenaFx === 'function') playArenaFx('cast');
  if (typeof recordTelemetryCast === 'function') recordTelemetryCast(p.deckName, spell.name);
  arenaLog('🪄 ' + p.name + ' resolves ' + spell.name + '.');
  if (/counter target/.test(o)) { if (arena.stack.length) { const cnt = arena.stack.pop(); arenaLog('🚫 ' + spell.name + ' countered ' + cnt.spell.name + '!'); arena.players.at(cnt.pIdx).gy.push(cnt.spell); } p.gy.push(spell); return; }
  if (/scry 1|scry 2/.test(o) && p.isHuman && p.lib.length) arena.scryCards = p.lib.splice(-Math.min(2, p.lib.length));
  if (/search your library for.*basic land|put a land card.*onto the battlefield/.test(o)) { const lIdx = p.lib.findIndex(function(c) { return c.isLand; }); if (lIdx !== -1) { const rLand = p.lib.splice(lIdx, 1).at(0); p.bf.push(rLand); arenaLog('🌱 Ramped ' + rLand.name + '.'); fireTriggers(pIdx, 'landfall', rLand); } }
  if (/create two 1\/1/.test(o)) { createArenaToken(pIdx, 'Soldier', 1, 1, ''); createArenaToken(pIdx, 'Soldier', 1, 1, ''); } else if (/create a 1\/1/.test(o)) createArenaToken(pIdx, 'Soldier', 1, 1, '');
  if (/(destroy|exile) target creature/.test(o)) {
    const isExile = /exile/.test(o);
    let oppIdx = targetInfo && targetInfo.seatIdx !== undefined ? targetInfo.seatIdx : -1;
    let tgt = oppIdx !== -1 && targetInfo.uid ? arena.players.at(oppIdx).bf.find(function(c) { return c.uid === targetInfo.uid; }) : null;
    if (!tgt) { oppIdx = arena.players.findIndex(function(pl, i) { return i !== pIdx && !pl.dead && !isTeammate(pIdx, i) && pl.bf.some(function(c) { return c.isCreature && canTargetCard(pIdx, i, c); }); }); if (oppIdx !== -1) tgt = arena.players.at(oppIdx).bf.find(function(c) { return c.isCreature && canTargetCard(pIdx, oppIdx, c); }); }
    if (tgt && canTargetCard(pIdx, oppIdx, tgt)) { if (!isExile && getEffectiveKeywords(oppIdx, tgt).includes('indestructible')) arenaLog('🛡️ ' + tgt.name + ' is Indestructible!'); else { arena.players.at(oppIdx).bf.splice(arena.players.at(oppIdx).bf.indexOf(tgt), 1); if (isExile && tgt.isCmd) arena.players.at(oppIdx).cmdOnBf = false; else if (!isExile) sendToGy(oppIdx, tgt); arenaLog('🎯 ' + spell.name + ' removes ' + tgt.name + '.'); } }
  }
  if (/destroy all creatures/.test(o)) { arena.players.forEach(function(pl, idx) { pl.bf = pl.bf.filter(function(c) { if (!c.isCreature || getEffectiveKeywords(idx, c).includes('indestructible')) return true; sendToGy(idx, c); return false; }); }); arenaLog('🔥 Board wipe!'); }
  if (/get \+3\/\+3/.test(o)) p.bf.forEach(function(c) { if (c.isCreature) { c.tempPow += 3; c.tempTgh += 3; } });
  if (/deals 3 damage to any target/.test(o)) {
    if (targetInfo && targetInfo.uid) { const tp = arena.players.at(targetInfo.seatIdx), tc = tp && tp.bf.find(function(c) { return c.uid === targetInfo.uid; }); if (tc && canTargetCard(pIdx, targetInfo.seatIdx, tc)) { tc.damage += 3; arenaLog('🔥 Bolt hits ' + tc.name + ' for 3!'); } }
    else { const opp = targetInfo && targetInfo.seatIdx !== undefined ? targetInfo.seatIdx : arena.players.findIndex(function(pl, i) { return i !== pIdx && !pl.dead && !isTeammate(pIdx, i); }); if (opp !== -1) dealPlayerDamage(opp, 3, spell.name); }
  }
  if (spell.isAura && targetInfo && targetInfo.uid) spell.attachedTo = targetInfo.uid;
  if (spell.isPerm) { p.bf.push(spell); fireTriggers(pIdx, 'etb', spell); } else p.gy.push(spell);
  runStateBasedActions();
}
function sendToGy(pIdx, c) {
  const p = arena.players.at(pIdx);
  p.bf.forEach(function(att) { if (att.attachedTo === c.uid) { if (att.isAura) { p.bf.splice(p.bf.indexOf(att), 1); p.gy.push(att); } else att.attachedTo = ''; } });
  if (c.shieldCnt) { c.shieldCnt--; arenaLog('🛡️ Shield saved ' + c.name + '!'); p.bf.push(c); return; }
  if (c.isCmd) { p.cmdOnBf = false; arenaLog('👑 ' + c.name + ' returns to Command Zone.'); } else if (!c.name.endsWith('Token')) p.gy.push(c);
  fireTriggers(pIdx, 'dies', c);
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
      validBlks.forEach(function(b) { const bKw = getEffectiveKeywords(dIdx, b), bSt = getEffectiveStats(dIdx, b), lethalNeed = aDt ? 1 : Math.max(0, bSt.tgh - b.damage), assign = Math.min(remPow, lethalNeed); b.damage += assign; remPow -= assign; const bLethal = !bKw.includes('indestructible') && ((aDt && assign !== 0) || Math.max(b.damage, bSt.tgh) === b.damage); if (!(aFs && bLethal)) a.damage += bSt.pow * (bKw.includes('double strike') ? 2 : 1); });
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
