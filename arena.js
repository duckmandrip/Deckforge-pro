let arena = {
  active: false, turn: 1, seat: 0, phase: 'Main 1', curtain: false,
  xpAwarded: false, winReason: 'life', opts: {}, players: new Array(),
  log: new Array(), targetSeat: 1, stack: new Array(), scryCards: new Array(),
  holdPriority: false, aiPaused: false, viewSeat: -1, combat: null, selAtkUid: '',
  pendingTarget: null, pwMenu: null, choicePrompt: null, tutorPrompt: null,
  gyViewSeat: -1, discardMode: false, allBoards: false, showSaves: false,
  coachOn: true, atkUids: new Array()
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
function runPwAbility(pIdx, bfIdx, abIdx) {
  const p = arena.players.at(pIdx), c = p && p.bf.at(bfIdx); if (!c || !c.isPw || c.pwUsed) return;
  const ab = parsePwAbilities(c.oracle).at(abIdx); if (!ab || (c.loyalty + ab.delta) !== Math.abs(c.loyalty + ab.delta)) return alert('Not enough loyalty!');
  c.loyalty += ab.delta; c.pwUsed = true; arena.pwMenu = null; const eff = ab.text.toLowerCase();
  if (/draw three/.test(eff)) drawArenaCards(pIdx, 3);
  else if (/draw a card|draw two/.test(eff)) drawArenaCards(pIdx, /two/.test(eff) ? 2 : 1);
  else if (/token/.test(eff)) createArenaToken(pIdx, 'Illusion', 2, 2, '');
  else if (/damage/.test(eff)) { const opp = arena.players.findIndex(function(pl, i) { return i !== pIdx && !pl.dead && !isTeammate(pIdx, i); }); if (opp !== -1) dealPlayerDamage(opp, 3, c.name); }
  arenaLog('✨ ' + c.name + ' (' + (ab.delta > 0 ? '+' + ab.delta : ab.delta) + ') resolves.'); runStateBasedActions(); if (typeof renderArenaBoard === 'function') renderArenaBoard();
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
  const manaM = costStr.match(/\{(\d+)\}/), manaCost = manaM ? parseInt(manaM.at(1), 10) : 0;
  if (!canPayMana(pIdx, '{' + manaCost + '}', manaCost)) return 'Need ' + manaCost + ' mana.';
  if (costStr.includes('sacrifice')) { p.bf.splice(bfIdx, 1); sendToGy(pIdx, c); } else if (needsTap) c.tapped = true;
  if (manaCost) payManaCost(pIdx, '{' + manaCost + '}', manaCost);
  if (!p.manaPool) p.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  if (/add \{c\}\{c\}|two mana/.test(effStr)) p.manaPool.C += 2;
  else if (/add \{([wubrgc])\}/i.test(effStr)) { const col = effStr.match(/add \{([wubrgc])\}/i).at(1).toUpperCase(); p.manaPool[col] = (p.manaPool[col] || 0) + 1; }
  else if (/add one mana of any color/.test(effStr)) p.manaPool.U += 1;
  else if (/draw a card/.test(effStr)) drawArenaCards(pIdx, 1);
  else if (/create a 1\/1/.test(effStr)) createArenaToken(pIdx, 'Soldier', 1, 1, '');
  else if (/gain \d+ life/.test(effStr)) p.life += 3;
  arenaLog('⚡ ' + p.name + ' activates ' + c.name + '.'); runStateBasedActions(); return '';
}
function detectCardChoices(pIdx, c) {
  const o = (c.oracle || '').toLowerCase();
  if (/choose a color/.test(o)) return { title: 'Choose a Color for ' + c.name, kind: 'color', opts: ['White (W)', 'Blue (U)', 'Black (B)', 'Red (R)', 'Green (G)'] };
  if (/choose a creature type/.test(o)) {
    const p = arena.players.at(pIdx), tribes = new Set(['Soldier', 'Elf', 'Goblin', 'Zombie', 'Vampire', 'Wizard', 'Dragon', 'Angel', 'Spirit']);
    if (p) p.lib.concat(p.hand, p.bf).forEach(function(x) { const m = (x.type || '').split('—').at(1); if (m) m.trim().split(/\s+/).forEach(function(t) { if (t) tribes.add(t); }); });
    return { title: 'Choose a Creature Type for ' + c.name, kind: 'tribe', opts: Array.from(tribes).slice(0, 12) };
  }
  if (/choose odd or even/.test(o)) return { title: 'Choose Odd or Even for ' + c.name, kind: 'parity', opts: ['Odd', 'Even'] };
  const modM = String(c.oracle || '').match(/choose (one|two)\s*[—-]\s*([\s\S]+)/i);
  if (modM) { const list = modM.at(2).split(/\n|•/).map(function(s) { return s.replace(/^[•\-\s]+/, '').trim(); }).filter(Boolean); if (list.length > 1) return { title: c.name + ' — Choose ' + modM.at(1), kind: 'mode', opts: list }; }
  return null;
}
function promptEtbChoice(pIdx, c) {
  const info = detectCardChoices(pIdx, c); if (!info) return;
  const p = arena.players.at(pIdx);
  if (!p || !p.isHuman) { c.chosenVal = info.opts.at(0); arenaLog('🎯 ' + p.name + ' chooses "' + c.chosenVal + '" for ' + c.name + '.'); return; }
  arena.choicePrompt = { pIdx: pIdx, card: c, title: info.title, kind: info.kind, opts: info.opts };
  if (typeof renderChoiceModal === 'function') renderChoiceModal();
}
function detectTutorSearch(c) {
  const o = (c.oracle || '').toLowerCase(); if (!/search your library/.test(o)) return null;
  let filter = 'any', dest = 'hand', tapped = /onto the battlefield tapped/.test(o);
  if (/basic land/.test(o)) filter = 'basic';
  else if (/land card/.test(o)) filter = 'land';
  else if (/creature card/.test(o)) filter = 'creature';
  else if (/artifact or enchantment/.test(o)) filter = 'art_ench';
  else if (/artifact card/.test(o)) filter = 'artifact';
  else if (/enchantment card/.test(o)) filter = 'enchantment';
  else if (/instant or sorcery/.test(o)) filter = 'inst_sorc';
  if (/onto the battlefield/.test(o)) dest = 'bf'; else if (/on top of your library/.test(o)) dest = 'top';
  return { card: c, filter: filter, dest: dest, tapped: tapped };
}
function matchesTutorFilter(c, filter) {
  const t = (c.type || '').toLowerCase();
  if (filter === 'basic') return t.includes('basic') && t.includes('land');
  if (filter === 'land') return t.includes('land');
  if (filter === 'creature') return t.includes('creature');
  if (filter === 'artifact') return t.includes('artifact');
  if (filter === 'enchantment') return t.includes('enchantment');
  if (filter === 'art_ench') return t.includes('artifact') || t.includes('enchantment');
  if (filter === 'inst_sorc') return t.includes('instant') || t.includes('sorcery');
  return true;
}
function triggerLibrarySearch(pIdx, c) {
  const spec = detectTutorSearch(c); if (!spec) return false;
  const p = arena.players.at(pIdx); if (!p || !p.lib.length) return true;
  if (!p.isHuman) {
    const idx = p.lib.findIndex(function(x) { return matchesTutorFilter(x, spec.filter); });
    if (idx !== -1) {
      const found = p.lib.splice(idx, 1).at(0); found.tapped = spec.tapped;
      if (spec.dest === 'bf') { p.bf.push(found); if (found.isLand) fireTriggers(pIdx, 'landfall', found); }
      else if (spec.dest === 'top') { p.lib = shuffleArr(p.lib); p.lib.push(found); return true; }
      else p.hand.push(found);
      arenaLog('🔍 ' + p.name + ' tutors ' + found.name + ' (' + spec.dest + ').');
    }
    p.lib = shuffleArr(p.lib); return true;
  }
  arena.tutorPrompt = { pIdx: pIdx, spec: spec, q: '' };
  if (typeof renderTutorModal === 'function') renderTutorModal();
  return true;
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
  triggerLibrarySearch(pIdx, spell);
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
  if (spell.isPerm) { p.bf.push(spell); promptEtbChoice(pIdx, spell); fireTriggers(pIdx, 'etb', spell); } else { promptEtbChoice(pIdx, spell); p.gy.push(spell); }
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
const ARENA_SAVES_KEY = 'df_arena_slots_v1';
function getArenaSaveSlots() { try { return JSON.parse(localStorage.getItem(ARENA_SAVES_KEY) || '[null,null,null]'); } catch (e) { return [null, null, null]; } }
function saveArenaToSlot(slotIdx) {
  if (!arena || !arena.active) return;
  const slots = getArenaSaveSlots(), snap = JSON.parse(JSON.stringify(arena));
  snap.aiPaused = false; snap.combat = null; snap.pendingTarget = null; snap.pwMenu = null; snap.choicePrompt = null; snap.tutorPrompt = null;
  const me = snap.players.find(function(p) { return p.isHuman; }) || snap.players.at(0);
  slots[slotIdx] = { savedAt: new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), summary: (snap.opts.fmt || 'cmd').toUpperCase() + ' • T' + snap.turn + ' • ' + (me ? me.name + ' (' + me.life + '❤️)' : ''), data: snap };
  try { localStorage.setItem(ARENA_SAVES_KEY, JSON.stringify(slots)); alert('💾 Saved to Slot ' + (slotIdx + 1) + '!'); } catch (e) { alert('Save failed.'); }
  if (typeof renderArenaBoard === 'function') renderArenaBoard();
}
function loadArenaFromSlot(slotIdx) {
  const entry = getArenaSaveSlots().at(slotIdx); if (!entry || !entry.data) return;
  arena = entry.data; arena.active = true; arenaLog('▶️ Resumed Slot ' + (slotIdx + 1) + ' (' + entry.savedAt + ').');
  if (typeof hydrateAiArt === 'function') hydrateAiArt();
  if (typeof renderArenaBoard === 'function') renderArenaBoard();
}
function deleteArenaSlot(slotIdx) { const slots = getArenaSaveSlots(); slots[slotIdx] = null; localStorage.setItem(ARENA_SAVES_KEY, JSON.stringify(slots)); if (typeof renderArenaLobby === 'function') renderArenaLobby(); }
