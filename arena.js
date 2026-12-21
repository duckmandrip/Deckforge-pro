let arena = {
  active: false, turn: 1, seat: 0, phase: 'Main 1', curtain: false,
  xpAwarded: false, winReason: 'life', opts: {}, players: new Array(),
  log: new Array(), targetSeat: 1, pendingStack: null, scryCards: new Array(),
  holdPriority: false, aiPaused: false, viewSeat: -1, combat: null, selAtkUid: ''
};
function getFmtRules() {
  const f = (arena.opts && arena.opts.fmt) || 'cmd';
  return {
    fmt: f, hasCmd: f !== 'ffa', cmdLethal21: f === 'cmd',
    poisonMax: f === 'thg' ? 15 : 10, deckSize: (f === 'brawl' || f === 'ffa') ? 60 : 100,
    freeFirstMull: f !== 'ffa', isTeam: f === 'thg'
  };
}
function isTeammate(a, b) { return getFmtRules().isTeam && a !== b && (a ^ b) === 1; }
function makeArenaCard(raw, isCmd) {
  const t = raw.type || raw.type_line || '', o = raw.oracle || raw.oracle_text || '', isPw = /planeswalker/i.test(t);
  return {
    uid: uidGen(), id: raw.id || '', name: raw.name || 'Card', img: raw.img || '', art: raw.art || '',
    type: t, oracle: o, mv: Math.floor(raw.cmc || raw.mv || 0), colors: raw.colors || new Array(),
    isLand: /land/i.test(t), isCreature: /creature/i.test(t), isPw: isPw,
    isPerm: /(creature|artifact|enchantment|planeswalker|land)/i.test(t), isCmd: Boolean(isCmd),
    pow: parseInt(raw.power, 10) || 2, tgh: parseInt(raw.toughness, 10) || 2,
    loyalty: isPw ? (parseInt(raw.loyalty, 10) || 4) : 0,
    counters: 0, minusCnt: 0, chargeCnt: 0, shieldCnt: 0,
    tempPow: 0, tempTgh: 0, tapped: false, sick: /creature/i.test(t) && !/haste/i.test(o), pwUsed: false
  };
}
function arenaLog(msg) {
  arena.log.unshift('T' + arena.turn + ' [' + arena.phase + ']: ' + msg);
  if (arena.log.length === 55) arena.log.pop();
}
function drawArenaCards(pIdx, n) {
  const p = arena.players.at(pIdx); if (!p || p.dead) return;
  for (let i = 0; i !== n; i++) {
    if (!p.lib.length) {
      p.dead = true; arenaLog('💀 ' + p.name + ' decked out!');
      if (getFmtRules().isTeam) arena.players.at(pIdx ^ 1).dead = true;
      return;
    }
    p.hand.push(p.lib.pop());
  }
  if (typeof playArenaFx === 'function') playArenaFx('draw');
}
function countAvailMana(pIdx) {
  const p = arena.players.at(pIdx); let m = (p && p.floatMana) || 0;
  if (!p) return 0;
  p.bf.forEach(function(c) {
    if (c.tapped) return;
    if (c.isLand || (!c.sick && /\{t\}:\s*add/i.test(c.oracle))) m += /\{c\}\{c\}|two mana/i.test(c.oracle) ? 2 : 1;
  });
  return m;
}
function tapManaForCost(pIdx, cost) {
  const p = arena.players.at(pIdx); let rem = cost;
  if (p.floatMana) { const u = Math.min(p.floatMana, rem); p.floatMana -= u; rem -= u; }
  p.bf.forEach(function(c) {
    if (!rem || c.tapped) return;
    if (c.isLand || (!c.sick && /\{t\}:\s*add/i.test(c.oracle))) {
      c.tapped = true; rem = Math.max(0, rem - (/\{c\}\{c\}|two mana/i.test(c.oracle) ? 2 : 1));
    }
  });
}
function activateBattlefieldCard(pIdx, bfIdx) {
  const p = arena.players.at(pIdx), c = p && p.bf.at(bfIdx); if (!c) return 'Invalid card.';
  if (c.isPw) {
    if (c.pwUsed) return c.name + ' already used loyalty this turn.';
    c.pwUsed = true; c.loyalty++; drawArenaCards(pIdx, 1);
    arenaLog('✨ ' + c.name + ' (+1 Loyalty) draws 1.'); return '';
  }
  const abMatch = c.oracle.match(/^([^\n:]+):\s*([^\n]+)/m);
  if (!abMatch) return 'No activated ability (switch 2-Tap Mode to Counters to mark counters).';
  const costStr = abMatch.at(1).toLowerCase(), effStr = abMatch.at(2).toLowerCase(), needsTap = costStr.includes('{t}');
  if (needsTap && c.tapped) return c.name + ' is already tapped.';
  if (needsTap && c.isCreature && c.sick) return c.name + ' has summoning sickness.';
  const manaMatch = costStr.match(/\{(\d+)\}/), manaCost = manaMatch ? parseInt(manaMatch.at(1), 10) : 0;
  if (manaCost !== Math.min(manaCost, countAvailMana(pIdx))) return 'Need ' + manaCost + ' mana.';
  if (costStr.includes('sacrifice') && !/sacrifice a creature/.test(costStr)) { p.bf.splice(bfIdx, 1); sendToGy(pIdx, c); }
  else if (needsTap) c.tapped = true;
  if (manaCost) tapManaForCost(pIdx, manaCost);
  if (/add \{c\}\{c\}|two mana/.test(effStr)) p.floatMana = (p.floatMana || 0) + 2;
  else if (/add \{|add one mana/.test(effStr)) p.floatMana = (p.floatMana || 0) + 1;
  else if (/draw a card/.test(effStr)) drawArenaCards(pIdx, 1);
  else if (/create a 1\/1/.test(effStr)) createArenaToken(pIdx, 'Soldier', 1, 1, '');
  else if (/gain \d+ life/.test(effStr)) p.life += 2;
  else if (/deals 1 damage/.test(effStr)) {
    const t = arena.targetSeat !== pIdx && !isTeammate(pIdx, arena.targetSeat) ? arena.targetSeat : arena.players.findIndex(function(x, i) { return i !== pIdx && !x.dead && !isTeammate(pIdx, i); });
    if (t !== -1) dealPlayerDamage(t, 1, c.name);
  }
  arenaLog('⚡ ' + p.name + ' activates ' + c.name + '.'); return '';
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
function createArenaToken(pIdx, name, pow, tgh, kw) {
  const p = arena.players.at(pIdx);
  p.bf.push(makeArenaCard({ name: name + ' Token', type: 'Token Creature', cmc: 0, power: pow, toughness: tgh, oracle: kw || '' }, false));
  arenaLog('✨ ' + p.name + ' creates ' + pow + '/' + tgh + ' ' + name + ' token.');
}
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
function resolveArenaSpell(pIdx, spell) {
  const p = arena.players.at(pIdx), o = spell.oracle.toLowerCase();
  if (typeof playArenaFx === 'function') playArenaFx('cast');
  if (typeof recordTelemetryCast === 'function') recordTelemetryCast(p.deckName, spell.name);
  arenaLog('🪄 ' + p.name + ' resolves ' + spell.name + '.'); fireTriggers(pIdx, 'cast_spell', spell);
  if (/counter target/.test(o) && arena.pendingStack) { arenaLog('🚫 ' + spell.name + ' countered the stack!'); arena.pendingStack = null; p.gy.push(spell); return; }
  if (/scry 1|scry 2/.test(o) && p.isHuman && p.lib.length) arena.scryCards = p.lib.splice(-Math.min(2, p.lib.length));
  if (/search your library for.*basic land|put a land card.*onto the battlefield/.test(o)) {
    const lIdx = p.lib.findIndex(function(c) { return c.isLand; });
    if (lIdx !== -1) { const rLand = p.lib.splice(lIdx, 1).at(0); p.bf.push(rLand); arenaLog('🌱 Ramped ' + rLand.name + '.'); fireTriggers(pIdx, 'landfall', rLand); }
  }
  if (/create two 1\/1/.test(o)) { createArenaToken(pIdx, 'Soldier', 1, 1, ''); createArenaToken(pIdx, 'Soldier', 1, 1, ''); }
  else if (/create a 1\/1/.test(o)) createArenaToken(pIdx, 'Soldier', 1, 1, '');
  if (/(destroy|exile) target creature/.test(o)) {
    const oppIdx = arena.players.findIndex(function(pl, i) { return i !== pIdx && !pl.dead && !isTeammate(pIdx, i) && pl.bf.some(function(c) { return c.isCreature; }); });
    if (oppIdx !== -1) { const tgt = arena.players.at(oppIdx).bf.find(function(c) { return c.isCreature; }); arena.players.at(oppIdx).bf.splice(arena.players.at(oppIdx).bf.indexOf(tgt), 1); sendToGy(oppIdx, tgt); arenaLog('🎯 ' + spell.name + ' removes ' + tgt.name + '.'); }
  }
  if (/destroy all creatures/.test(o)) { arena.players.forEach(function(pl, idx) { pl.bf = pl.bf.filter(function(c) { if (!c.isCreature) return true; sendToGy(idx, c); return false; }); }); arenaLog('🔥 Board wipe!'); }
  if (/get \+3\/\+3/.test(o)) p.bf.forEach(function(c) { if (c.isCreature) { c.tempPow += 3; c.tempTgh += 3; } });
  if (/deals 3 damage to any target/.test(o)) { const opp = arena.players.findIndex(function(pl, i) { return i !== pIdx && !pl.dead && !isTeammate(pIdx, i); }); if (opp !== -1) dealPlayerDamage(opp, 3, spell.name); }
  if (spell.isPerm) { p.bf.push(spell); fireTriggers(pIdx, 'etb', spell); } else p.gy.push(spell);
}
function sendToGy(pIdx, c) {
  const p = arena.players.at(pIdx);
  if (c.shieldCnt) { c.shieldCnt--; arenaLog('🛡️ Shield saved ' + c.name + '!'); p.bf.push(c); return; }
  if (c.isCmd) { p.cmdOnBf = false; arenaLog('👑 ' + c.name + ' returns to Command Zone.'); }
  else if (!c.name.endsWith('Token')) p.gy.push(c);
  fireTriggers(pIdx, 'dies', c);
}
function resolveCombat(aIdx, dIdx, atks, bMap) {
  const atkP = arena.players.at(aIdx), defP = arena.players.at(dIdx); let unblocked = 0, lifeGained = 0;
  atks.forEach(function(a) {
    if (!/vigilance/i.test(a.oracle)) a.tapped = true;
    const net = a.counters - (a.minusCnt || 0), aPow = Math.max(0, a.pow + net + a.tempPow), aTgh = a.tgh + net + a.tempTgh;
    const aDt = /deathtouch/i.test(a.oracle), aFs = /first strike|double strike/i.test(a.oracle), aLl = /lifelink/i.test(a.oracle);
    if (aLl) lifeGained += aPow;
    const b = bMap[a.uid];
    if (b && !(/flying/i.test(a.oracle) && !/(flying|reach)/i.test(b.oracle))) {
      const bNet = b.counters - (b.minusCnt || 0), bPow = Math.max(0, b.pow + bNet + b.tempPow), bTgh = b.tgh + bNet + b.tempTgh;
      const bLethal = (aDt && aPow !== 0) || Math.max(aPow, bTgh) === aPow;
      const aLethal = (!(aFs && bLethal)) && ((/deathtouch/i.test(b.oracle) && bPow !== 0) || Math.max(bPow, aTgh) === bPow);
      if (bLethal) { defP.bf.splice(defP.bf.indexOf(b), 1); sendToGy(dIdx, b); }
      if (aLethal) { atkP.bf.splice(atkP.bf.indexOf(a), 1); sendToGy(aIdx, a); }
      if (/trample/i.test(a.oracle) && aPow !== Math.min(aPow, bTgh)) unblocked += (aPow - bTgh);
    } else { unblocked += aPow; if (a.isCmd && getFmtRules().cmdLethal21) defP.cmdDmg[aIdx] = (defP.cmdDmg[aIdx] || 0) + aPow; if (/infect|toxic/i.test(a.oracle)) defP.poison = (defP.poison || 0) + 1; }
  });
  if (lifeGained) { atkP.life += lifeGained; arenaLog('💖 ' + atkP.name + ' gains ' + lifeGained + ' Lifelink life.'); }
  if (unblocked) { dealPlayerDamage(dIdx, unblocked, atkP.name + ' combat'); fireTriggers(aIdx, 'combat_dmg', atks.at(0)); }
}
