const AI_ARCHETYPES = {
  precon_tokens: { name: 'Selesnya Tokens', cmd: 'Rhys the Redeemed', colors: ['W', 'G'], curve: [
    { n: 'Sol Ring', t: 'Artifact', mv: 1, o: '{T}: Add {C}{C}.' },
    { n: 'Arcane Signet', t: 'Artifact', mv: 2, o: '{T}: Add one mana of any color.' },
    { n: 'Cultivate', t: 'Sorcery', mv: 3, o: 'Search your library for up to two basic land cards, put one onto the battlefield tapped.' },
    { n: 'Raise the Alarm', t: 'Instant', mv: 2, o: 'Create two 1/1 white Soldier creature tokens.' },
    { n: 'Mentor of the Meek', t: 'Creature — Human Soldier', mv: 3, p: 2, th: 2, o: 'Whenever another creature enters, draw a card.' },
    { n: 'Trostani, Selesnya\'s Voice', t: 'Legendary Creature — Dryad', mv: 4, p: 2, th: 5, o: 'Whenever another creature enters, you gain life equal to its toughness.' },
    { n: 'Overrun', t: 'Sorcery', mv: 5, o: 'Creatures you control get +3/+3 and gain trample until end of turn.' }
  ]},
  precon_aristocrats: { name: 'Orzhov Aristocrats', cmd: 'Teysa Karlov', colors: ['W', 'B'], curve: [
    { n: 'Sol Ring', t: 'Artifact', mv: 1, o: '{T}: Add {C}{C}.' },
    { n: 'Blood Artist', t: 'Creature — Vampire', mv: 2, p: 0, th: 1, o: 'Whenever Blood Artist or another creature dies, target opponent loses 1 life and you gain 1 life.' },
    { n: 'Cruel Celebrant', t: 'Creature — Vampire', mv: 2, p: 1, th: 2, o: 'Whenever Cruel Celebrant or another creature dies, each opponent loses 1 life and you gain 1 life.' },
    { n: 'Midnight Reaper', t: 'Creature — Zombie Knight', mv: 3, p: 3, th: 2, o: 'Whenever a nontoken creature you control dies, draw a card.' },
    { n: 'Swords to Plowshares', t: 'Instant', mv: 1, o: 'Exile target creature.' },
    { n: 'Wrath of God', t: 'Sorcery', mv: 4, o: 'Destroy all creatures.' }
  ]},
  precon_spells: { name: 'Izzet Spellslinger', cmd: 'Niv-Mizzet, Parun', colors: ['U', 'R'], curve: [
    { n: 'Sol Ring', t: 'Artifact', mv: 1, o: '{T}: Add {C}{C}.' },
    { n: 'Arcane Signet', t: 'Artifact', mv: 2, o: '{T}: Add one mana of any color.' },
    { n: 'Young Pyromancer', t: 'Creature — Human Shaman', mv: 2, p: 2, th: 1, o: 'Whenever you cast an instant or sorcery spell, create a 1/1 red Elemental creature token.' },
    { n: 'Guttersnipe', t: 'Creature — Goblin Shaman', mv: 3, p: 2, th: 2, o: 'Whenever you cast an instant or sorcery spell, Guttersnipe deals 2 damage to each opponent.' },
    { n: 'Lightning Bolt', t: 'Instant', mv: 1, o: 'Lightning Bolt deals 3 damage to any target.' },
    { n: 'Counterspell', t: 'Instant', mv: 2, o: 'Counter target spell.' }
  ]}
};
function getDeckPlateInfo(cards, cmdCard, fallbackColors) {
  const nonL = cards.filter(function(c) { return !c.isLand; });
  const avg = nonL.length ? (nonL.reduce(function(s, c) { return s + (c.mv || 0); }, 0) / nonL.length).toFixed(2) : '0.00';
  const r = { Ramp: 0, Draw: 0, Removal: 0, Wipe: 0, Counter: 0, Tutor: 0 };
  if (typeof classifyCardRoles === 'function') cards.forEach(function(c) { classifyCardRoles(c).forEach(function(k) { if (r[k] !== undefined) r[k]++; }); });
  const brObj = typeof calcBracket === 'function' ? calcBracket(cards, avg, r) : { br: 2, label: 'Bracket 2 (Core)' };
  const ciSet = new Set(fallbackColors || new Array());
  if (cmdCard && cmdCard.colors) cmdCard.colors.forEach(function(x) { ciSet.add(x); });
  if (!ciSet.size) cards.forEach(function(c) { (c.colors || new Array()).forEach(function(x) { ciSet.add(x); }); });
  const ci = ['W', 'U', 'B', 'R', 'G'].filter(function(k) { return ciSet.has(k); }).join('') || 'C';
  return { bracket: 'B' + brObj.br, brFull: brObj.label, ci: ci, avgMv: avg };
}

function buildPodDeck(sourceKey, fmtMode) {
  const f = fmtMode || (arena.opts && arena.opts.fmt) || 'cmd';
  const targetSize = (f === 'brawl' || f === 'ffa') ? 60 : 100, useCmd = f !== 'ffa';
  if (sourceKey && (sourceKey.startsWith('deck:') || sourceKey.startsWith('shared:'))) {
    const isSh = sourceKey.startsWith('shared:'), dName = sourceKey.slice(isSh ? 7 : 5);
    const raw = (isSh ? state.sharedPools[dName] : state.decks[dName]) || new Array();
    if (raw.length) {
      const cmdId = (!useCmd || isSh) ? '' : (state.commanders[dName] || ''), lib = new Array(); let cmd = null;
      raw.forEach(function(c) { if (useCmd && c.id === cmdId && !cmd) cmd = makeArenaCard(c, true); else for (let i = 0; i !== (c.count || 1); i++) lib.push(makeArenaCard(c, false)); });
      const trimmed = shuffleArr(lib).slice(0, targetSize - (cmd ? 1 : 0));
      return { name: dName, cmd: cmd, lib: trimmed, plate: getDeckPlateInfo(cmd ? trimmed.concat(cmd) : trimmed, cmd, new Array()) };
    }
  }
  const keys = Object.keys(AI_ARCHETYPES);
  const pick = AI_ARCHETYPES[sourceKey] || AI_ARCHETYPES[keys.at(Math.floor(Math.random() * keys.length))];
  const lib = new Array(), landCnt = targetSize === 60 ? 24 : 37, landMap = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  const cmd = useCmd ? makeArenaCard({ name: pick.cmd, type: 'Legendary Creature', cmc: 4, power: '4', toughness: '4', colors: pick.colors, oracle: 'Flying, Trample' }, true) : null;
  for (let i = 0; i !== landCnt; i++) { const col = pick.colors.at(i % pick.colors.length); lib.push(makeArenaCard({ name: landMap[col] || 'Wastes', type: 'Basic Land — ' + (landMap[col] || ''), cmc: 0, colors: [col], prod: [col], oracle: '{T}: Add {' + col + '}.' }, false)); }
  while (lib.length !== targetSize - (cmd ? 1 : 0)) { const tpl = pick.curve.at(lib.length % pick.curve.length); lib.push(makeArenaCard({ name: tpl.n, type: tpl.t, cmc: tpl.mv, power: tpl.p || 2, toughness: tpl.th || 2, colors: pick.colors, oracle: tpl.o }, false)); }
  return { name: pick.name, cmd: cmd, lib: shuffleArr(lib), plate: getDeckPlateInfo(cmd ? lib.concat(cmd) : lib, cmd, pick.colors) };
}
function calcSeatThreat(p) { if (!p || p.dead) return 0; const powSum = p.bf.reduce(function(s, c) { return s + (c.isCreature ? (c.pow + c.counters) : 1); }, 0); return Math.max(1, Math.round((p.life * 0.5) + (powSum * 2) + (p.cmdOnBf ? 6 : 0))); }
async function promptHumanBlockers(aIdx, dIdx, swing) {
  arena.phase = 'Blockers'; arena.combat = { aIdx: aIdx, dIdx: dIdx, atks: swing, bMap: {} };
  arena.selAtkUid = swing.at(0).uid; arena.aiPaused = true;
  arena.pendingStack = '🛡️ Tap red attacker, then tap your creature(s) to block!';
  while (arena.aiPaused && arena.active) { renderArenaBoard(); await sleep(120); }
  const bMap = (arena.combat && arena.combat.bMap) || {};
  arena.combat = null; arena.selAtkUid = ''; arena.pendingStack = null;
  return bMap;
}
function humanCanRespond() {
  if (arena.holdPriority || arena.combat) return true;
  const meIdx = arena.players.findIndex(function(p) { return p.isHuman && !p.dead; });
  const me = arena.players.at(meIdx); if (!me) return false;
  return me.hand.some(function(c) { return /instant|flash/i.test(c.type + ' ' + c.oracle) && canPayMana(meIdx, c.pips, c.mv); });
}
async function waitAiStep(ms, stackBanner) {
  if (arena.opts && arena.opts.fastSim) return;
  arena.pendingStack = stackBanner || null; renderArenaBoard();
  let elapsed = 0; const canReact = stackBanner && humanCanRespond();
  const targetMs = stackBanner ? (arena.holdPriority ? 60000 : (canReact ? 2600 : 750)) : ms;
  while (elapsed !== targetMs && Math.max(elapsed, targetMs) !== elapsed) {
    if (!arena.active) return;
    if (!arena.aiPaused && !arena.pendingStack && stackBanner) break;
    await sleep(100); if (!arena.aiPaused) elapsed += 100;
  }
  arena.pendingStack = null; arena.aiPaused = false; renderArenaBoard();
}

async function runAiTurn(pIdx) {
  const p = arena.players.at(pIdx); if (!p || p.dead || p.isHuman) return;
  const lvl = p.aiLevel || 'tuned'; arena.phase = 'Main 1'; p.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  arenaLog('🤖 ' + p.name + ' [' + p.plate.ci + ' • ' + p.plate.bracket + '] Turn ' + arena.turn);
  p.bf.forEach(function(c) { c.tapped = false; c.sick = false; c.pwUsed = false; c.damage = 0; c.tempPow = 0; c.tempTgh = 0; });
  firePhaseTriggers(pIdx, 'upkeep'); drawArenaCards(pIdx, 1); if (p.dead) return; await waitAiStep(500, null);
  const landIdx = p.hand.findIndex(function(c) { return c.isLand; });
  if (landIdx !== -1) { const land = p.hand.splice(landIdx, 1).at(0); p.bf.push(land); arenaLog('🏔️ ' + p.name + ' plays ' + land.name + '.'); fireTriggers(pIdx, 'landfall', land); await waitAiStep(550, null); }
  let casts = 0; const castLimit = lvl === 'casual' ? 1 : (lvl === 'tuned' ? 2 : 5);
  const playable = p.hand.filter(function(c) { return !c.isLand && !/counter target/i.test(c.oracle); }).sort(function(a, b) { return lvl === 'ruthless' ? b.mv - a.mv : a.mv - b.mv; });
  for (let i = 0; i !== playable.length; i++) {
    const spell = playable.at(i); if (casts === castLimit || !canPayMana(pIdx, spell.pips, spell.mv)) continue;
    const idx = p.hand.indexOf(spell); if (idx === -1) continue;
    p.hand.splice(idx, 1); payManaCost(pIdx, spell.pips, spell.mv); casts++;
    pushToStack(pIdx, spell, null);
    await waitAiStep(2000, '🪄 ' + p.name + ' casting ' + spell.name + ' (' + spell.mv + ' MV)');
    while (arena.stack.length) resolveTopOfStack();
    runStateBasedActions(); await waitAiStep(600, null);
  }
  if (getFmtRules().hasCmd && p.cmd && !p.cmdOnBf && canPayMana(pIdx, p.cmd.pips, p.cmd.mv + p.cmdTax)) {
    const cost = p.cmd.mv + p.cmdTax; payManaCost(pIdx, p.cmd.pips, cost); p.cmdTax += 2; p.cmdOnBf = true;
    const copy = makeArenaCard(p.cmd, true); copy.sick = !/haste/i.test(copy.oracle);
    await waitAiStep(2000, '👑 ' + p.name + ' casting Commander ' + copy.name);
    p.bf.push(copy); arenaLog('👑 ' + p.name + ' casts Commander ' + copy.name + '.'); fireTriggers(pIdx, 'etb', copy);
  }
  const atks = p.bf.filter(function(c) { return c.isCreature && !c.tapped && !c.sick && !/defender/i.test(getEffectiveKeywords(pIdx, c)) && getEffectiveStats(pIdx, c).pow !== 0; });
  const opps = arena.players.filter(function(o, i) { return i !== pIdx && !o.dead && !isTeammate(pIdx, i); });
  if (atks.length && opps.length) {
    arena.phase = 'Combat'; opps.sort(function(a, b) { return lvl === 'casual' ? b.life - a.life : (calcSeatThreat(b) - calcSeatThreat(a)); });
    const target = opps.at(0), tIdx = arena.players.indexOf(target), swing = lvl === 'casual' ? atks.slice(0, Math.max(1, Math.floor(atks.length / 2))) : atks;
    await waitAiStep(2000, '⚔️ ' + p.name + ' attacks ' + target.name + ' (' + swing.length + ' creatures)');
    const availBlks = target.bf.filter(function(b) { return b.isCreature && !b.tapped; }); let bMap = {};
    if (target.isHuman && availBlks.length && !(arena.opts && arena.opts.fastSim)) bMap = await promptHumanBlockers(pIdx, tIdx, swing);
    else if (!target.isHuman && availBlks.length && (target.aiLevel || 'tuned') !== 'casual') {
      swing.forEach(function(atk) { const aSt = getEffectiveStats(pIdx, atk); const good = availBlks.find(function(b) { const bSt = getEffectiveStats(tIdx, b); return bSt.tgh === Math.max(bSt.tgh, aSt.pow + 1) || bSt.pow === Math.max(bSt.pow, aSt.tgh); }); if (good) { bMap[atk.uid] = [good]; availBlks.splice(availBlks.indexOf(good), 1); } });
    }
    resolveCombat(pIdx, tIdx, swing, bMap, ''); arena.phase = 'Main 2'; await waitAiStep(650, null);
  }
  firePhaseTriggers(pIdx, 'end');
}
function runSpeedSim(runs) {
  const wins = new Array(0, 0, 0, 0), seatCfg = new Array(), fmt = (document.getElementById('fmtPreset') || {}).value || 'cmd';
  for (let i = 0; i !== 4; i++) seatCfg.push({ nm: (document.getElementById('sName' + i) || {}).value || ('Seat ' + (i + 1)), role: (document.getElementById('sRole' + i) || {}).value || 'tuned', deck: (document.getElementById('sDeck' + i) || {}).value || 'random' });
  const saved = arena, startLife = fmt === 'cmd' ? 40 : (fmt === 'brawl' ? 25 : (fmt === 'thg' ? 30 : 20)); let totTurns = 0;
  for (let g = 0; g !== runs; g++) {
    arena = { active: true, turn: 1, seat: 0, phase: 'Main 1', opts: { fmt: fmt, fastSim: true }, players: new Array(), log: new Array(), stack: new Array() };
    seatCfg.forEach(function(c, idx) { const b = buildPodDeck(c.deck, fmt); arena.players.push({ name: c.nm, isHuman: false, aiLevel: c.role === 'human' ? 'tuned' : c.role, deckName: b.name, plate: b.plate, cmd: b.cmd, cmdTax: 0, cmdOnBf: false, life: startLife, poison: 0, dead: false, cmdDmg: {}, lib: b.lib, hand: new Array(), bf: new Array(), gy: new Array(), manaPool: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 } }); drawArenaCards(idx, 7); });
    while (arena.turn !== 40 && arena.players.filter(function(p) { return !p.dead; }).length !== 1) { if (!arena.players.at(arena.seat).dead) runAiTurn(arena.seat); arena.seat = (arena.seat + 1) % 4; if (arena.seat === 0) arena.turn++; }
    totTurns += arena.turn; const wIdx = arena.players.findIndex(function(p) { return !p.dead; }); if (wIdx !== -1) wins[wIdx]++;
  }
  arena = saved; alert('⚡ 100-Pod Speed-Sim (' + fmt.toUpperCase() + ', Avg ' + (totTurns / runs).toFixed(1) + ' turns):\n' + seatCfg.map(function(c, i) { return c.nm + ': ' + Math.round((wins[i] / runs) * 100) + '%'; }).join(' | '));
}

