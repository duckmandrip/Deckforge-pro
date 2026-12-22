let activeCounterType = 'activate', tapTimer = null, dragStartY = 0;
function openArena() { const m = document.getElementById('arenaModal'); if (!m) return; m.classList.remove('hide'); if (!arena.active) renderArenaLobby(); else renderArenaBoard(); }
function closeArena() { arena.active = false; const m = document.getElementById('arenaModal'); if (m) m.classList.add('hide'); }
function renderArenaLobby() {
  const box = document.getElementById('arenaBody'), pName = (state.profile && state.profile.name) || 'Player 1';
  const myDecks = Object.keys(state.decks || {}).map(function(k) { return '\x3coption value="deck:' + k + '"\x3eMy Deck: ' + k + ' (' + formatDeckXpBadge(k) + ')\x3c/option\x3e'; }).join('');
  const shDecks = Object.keys(state.sharedPools || {}).map(function(k) { return '\x3coption value="shared:' + k + '"\x3eShared: ' + k + '\x3c/option\x3e'; }).join('');
  const deckOpts = '\x3coption value="random"\x3eRandom Deck\x3c/option\x3e' + myDecks + shDecks + '\x3coption value="precon_tokens"\x3ePrecon: Selesnya Tokens\x3c/option\x3e\x3coption value="precon_aristocrats"\x3ePrecon: Orzhov Aristocrats\x3c/option\x3e\x3coption value="precon_spells"\x3ePrecon: Izzet Spellslinger\x3c/option\x3e';
  const presets = [{ n: pName, r: 'human', d: 'deck:' + state.curDeck }, { n: 'Seat 2', r: 'tuned', d: 'precon_aristocrats' }, { n: 'Seat 3', r: 'ruthless', d: 'precon_spells' }, { n: 'Seat 4', r: 'casual', d: 'precon_tokens' }];
  const rows = presets.map(function(s, i) {
    return '\x3cdiv style="background:#1c1c24;border:1px solid #2e2e3a;border-radius:10px;padding:7px;margin-bottom:6px;"\x3e\x3cdiv class="bar" style="margin-bottom:5px;"\x3e\x3cinput id="sName' + i + '" value="' + s.n + '" /\x3e\x3cselect id="sRole' + i + '" style="flex:0 0 120px;"\x3e\x3coption value="human"' + (s.r === 'human' ? ' selected' : '') + '\x3e👤 Human\x3c/option\x3e\x3coption value="casual"' + (s.r === 'casual' ? ' selected' : '') + '\x3e🤖 Casual\x3c/option\x3e\x3coption value="tuned"' + (s.r === 'tuned' ? ' selected' : '') + '\x3e🤖 Tuned\x3c/option\x3e\x3coption value="ruthless"' + (s.r === 'ruthless' ? ' selected' : '') + '\x3e🤖 Ruthless\x3c/option\x3e\x3c/select\x3e\x3c/div\x3e\x3cselect id="sDeck' + i + '" style="width:100%;"\x3e' + deckOpts.replace('value="' + s.d + '"', 'value="' + s.d + '" selected') + '\x3c/select\x3e\x3c/div\x3e';
  }).join('');
  const slotsHtml = '\x3cdiv style="background:#1c1c24;border:1px solid #2e2e3a;border-radius:10px;padding:7px;margin-top:8px;"\x3e\x3cdiv style="font-size:11px;color:#f59e0b;font-weight:bold;margin-bottom:5px;"\x3e💾 SAVED GAMES (3 SLOTS)\x3c/div\x3e'
    + getArenaSaveSlots().map(function(sl, idx) {
      if (!sl) return '\x3cdiv style="font-size:11px;color:#71717a;padding:4px 0;"\x3eSlot ' + (idx + 1) + ': Empty\x3c/div\x3e';
      return '\x3cdiv style="display:flex;justify-content:space-between;align-items:center;gap:4px;margin-bottom:4px;font-size:11px;"\x3e\x3cspan style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"\x3e\x3cb\x3eS' + (idx + 1) + ':\x3c/b\x3e ' + sl.summary + ' \x3cspan style="color:#9ca3af;font-size:9px;"\x3e(' + sl.savedAt + ')\x3c/span\x3e\x3c/span\x3e\x3cbutton type="button" style="background:#10b981;color:#121216;padding:4px 7px;font-size:10px;" onclick="loadArenaFromSlot(' + idx + ')"\x3e▶ Resume\x3c/button\x3e\x3cbutton type="button" style="background:#ef4444;padding:4px 6px;font-size:10px;" onclick="deleteArenaSlot(' + idx + ')"\x3e✕\x3c/button\x3e\x3c/div\x3e';
    }).join('') + '\x3c/div\x3e';
  box.innerHTML = '\x3cdiv style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"\x3e\x3cb style="color:#f59e0b;"\x3e⚔️ MTG Arena Pod Lobby\x3c/b\x3e\x3cbutton type="button" style="background:#ef4444;padding:5px 9px;" onclick="closeArena()"\x3e✕\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv class="bar"\x3e\x3cselect id="fmtPreset"\x3e\x3coption value="cmd"\x3eCommander (40 Life • 100 Cards • 21 Cmd Dmg)\x3c/option\x3e\x3coption value="brawl"\x3eBrawl (25 Life • 60 Cards • No Cmd Dmg)\x3c/option\x3e\x3coption value="ffa"\x3e60-Card FFA (20 Life • No Commander)\x3c/option\x3e\x3coption value="thg"\x3e2HG 2v2 Teams (30 Shared Life • 15 Poison)\x3c/option\x3e\x3c/select\x3e\x3c/div\x3e'
    + '\x3cdiv style="background:#1c1c24;padding:8px;border-radius:10px;margin-bottom:8px;font-size:11px;display:grid;grid-template-columns:1fr 1fr;gap:4px;"\x3e\x3clabel\x3e\x3cinput type="checkbox" id="optAudio" checked /\x3e 🔊 Audio\x3c/label\x3e\x3clabel\x3e\x3cinput type="checkbox" id="optXp" checked /\x3e 🏆 XP &amp; W/L\x3c/label\x3e\x3clabel\x3e\x3cinput type="checkbox" id="optTelem" checked /\x3e 📊 MVP Stats\x3c/label\x3e\x3clabel\x3e\x3cinput type="checkbox" id="optMull" checked /\x3e 🃏 Free Mulligan\x3c/label\x3e\x3c/div\x3e' + rows
    + '\x3cdiv class="bar"\x3e\x3cbutton type="button" style="flex:2;background:#10b981;color:#121216;" onclick="startArenaMatch()"\x3eStart Match\x3c/button\x3e\x3cbutton type="button" style="flex:1;background:#3b82f6;" onclick="runSpeedSim(100)"\x3eSim 100\x3c/button\x3e\x3c/div\x3e' + slotsHtml;
}
function startArenaMatch() {
  const fmt = (document.getElementById('fmtPreset') || {}).value || 'cmd';
  const startLife = fmt === 'cmd' ? 40 : (fmt === 'brawl' ? 25 : (fmt === 'thg' ? 30 : 20));
  const opts = { fmt: fmt, audio: Boolean((document.getElementById('optAudio') || {}).checked), xp: Boolean((document.getElementById('optXp') || {}).checked), telem: Boolean((document.getElementById('optTelem') || {}).checked), mull: Boolean((document.getElementById('optMull') || {}).checked), thg: fmt === 'thg' };
  arena = { active: true, turn: 1, seat: 0, phase: 'Main 1', curtain: false, xpAwarded: false, winReason: 'life', opts: opts, players: new Array(), log: new Array(), targetSeat: fmt === 'thg' ? 2 : 1, stack: new Array(), scryCards: new Array(), holdPriority: false, aiPaused: false, viewSeat: -1, combat: null, selAtkUid: '', pendingTarget: null, pwMenu: null, choicePrompt: null, tutorPrompt: null, gyViewSeat: -1, discardMode: false, allBoards: false, showSaves: false, coachOn: true, atkUids: new Array() };
  for (let i = 0; i !== 4; i++) {
    const nm = (document.getElementById('sName' + i) || {}).value.trim() || ('Seat ' + (i + 1));
    const role = (document.getElementById('sRole' + i) || {}).value || 'tuned';
    const dKey = (document.getElementById('sDeck' + i) || {}).value || 'random';
    const built = buildPodDeck(dKey, fmt);
    arena.players.push({ name: nm, isHuman: role === 'human', aiLevel: role === 'human' ? '' : role, deckName: built.name, plate: built.plate, cmd: built.cmd, cmdTax: 0, cmdOnBf: false, life: startLife, poison: 0, dead: false, cmdDmg: {}, lib: built.lib, hand: new Array(), bf: new Array(), gy: new Array(), manaPool: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 } });
    drawArenaCards(i, 7);
  }
  arenaLog('⚔️ ' + fmt.toUpperCase() + ' Match started (' + startLife + ' life)!');
  if (typeof hydrateAiArt === 'function') hydrateAiArt();
  advanceToPlayableSeat(false);
}
function getHumanSeatIdx() { const cur = arena.players.at(arena.seat); return (cur && cur.isHuman && !cur.dead) ? arena.seat : arena.players.findIndex(function(p) { return p.isHuman && !p.dead; }); }
function advancePhaseOrEnd() {
  const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx); if (!p || arena.seat !== meIdx) return;
  if (arena.phase === 'Main 1') { arena.phase = 'Combat'; renderArenaBoard(); return; }
  if (arena.phase === 'Combat') { arena.phase = 'Main 2'; renderArenaBoard(); return; }
  if (Math.max(p.hand.length, 7) === p.hand.length && p.hand.length !== 7) { arena.discardMode = true; renderArenaBoard(); return; }
  arena.discardMode = false; firePhaseTriggers(meIdx, 'end'); p.playedLand = false; arena.phase = 'Main 1'; advanceToPlayableSeat(true);
}
async function advanceToPlayableSeat(stepNext) {
  let guard = 0;
  while (guard !== 16 && arena.active) {
    guard++;
    if (arena.players.filter(function(p) { return !p.dead; }).length === 1) { renderArenaBoard(); return; }
    if (stepNext) { arena.seat = (arena.seat + 1) % 4; if (arena.seat === 0) arena.turn++; }
    stepNext = true;
    const cur = arena.players.at(arena.seat); if (!cur || cur.dead) continue;
    if (!cur.isHuman) { renderArenaBoard(); await runAiTurn(arena.seat); continue; }
    cur.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
    cur.bf.forEach(function(c) { c.tapped = false; c.sick = false; c.pwUsed = false; c.damage = 0; c.tempPow = 0; c.tempTgh = 0; });
    firePhaseTriggers(arena.seat, 'upkeep');
    if (arena.turn !== 1 || arena.seat !== 0) drawArenaCards(arena.seat, 1);
    arena.targetSeat = arena.players.findIndex(function(p, i) { return i !== arena.seat && !p.dead && !isTeammate(arena.seat, i); });
    arena.curtain = arena.players.filter(function(p) { return p.isHuman && !p.dead; }).length !== 1;
    break;
  }
  renderArenaBoard();
}
function needsTargetSelection(c) { const o = (c.oracle || '').toLowerCase(); if (c.isAura) return 'creature'; if (/deals 3 damage to any target/.test(o)) return 'any'; if (/(destroy|exile|return) target creature/.test(o)) return 'creature'; return ''; }
function startLondonMulligan() { const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx); if (!p || arena.turn !== 1 || arena.seat !== meIdx) return; p.mullCount = (p.mullCount || 0) + 1; const free = getFmtRules().freeFirstMull && p.mullCount === 1; p.lib = shuffleArr(p.lib.concat(p.hand)); p.hand = new Array(); drawArenaCards(meIdx, 7); p.mullBottomNeed = free ? 0 : Math.max(0, p.mullCount - (getFmtRules().freeFirstMull ? 1 : 0)); arenaLog('🃏 ' + p.name + ' mulligans to ' + (7 - p.mullBottomNeed) + '.'); renderArenaBoard(); }
function viewGraveyard(seatIdx) { arena.gyViewSeat = arena.gyViewSeat === seatIdx ? -1 : seatIdx; renderArenaBoard(); }
function onGyCardTap(seatIdx, gyIdx) {
  const p = arena.players.at(seatIdx), c = p && p.gy.at(gyIdx); if (!c) return;
  if (tapTimer) {
    clearTimeout(tapTimer); tapTimer = null;
    if (seatIdx === getHumanSeatIdx() && /flashback|escape|disturb/i.test(c.oracle)) {
      if (!canPayMana(seatIdx, c.pips, c.mv)) return alert('Need ' + (c.pips || c.mv) + ' mana.');
      payManaCost(seatIdx, c.pips, c.mv); p.gy.splice(gyIdx, 1); pushToStack(seatIdx, c, null);
      if (!arena.holdPriority && !arena.aiPaused) resolveTopOfStack();
      arena.gyViewSeat = -1; renderArenaBoard();
    } else inspectArenaCard(c);
    return;
  }
  tapTimer = setTimeout(function() { tapTimer = null; inspectArenaCard(c); }, 240);
}
function toggleAttackerUid(uid) { if (!arena.atkUids) arena.atkUids = new Array(); const i = arena.atkUids.indexOf(uid); if (i === -1) arena.atkUids.push(uid); else arena.atkUids.splice(i, 1); renderArenaBoard(); }
function onHandTouchStart(e) { dragStartY = e.touches && e.touches.at(0) ? e.touches.at(0).clientY : 0; }
function onHandTouchEnd(e, idx) { const endY = e.changedTouches && e.changedTouches.at(0) ? e.changedTouches.at(0).clientY : 0; if (dragStartY && Math.max(dragStartY - endY, 45) === (dragStartY - endY)) { clearTimeout(tapTimer); tapTimer = null; playHandCard(idx); } }
function activateBfCard(idx) { const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx), c = p && p.bf.at(idx); if (!c) return; if (activeCounterType === 'activate') { const err = activateBattlefieldCard(meIdx, idx); if (err) return alert(err); } else c[activeCounterType] = (c[activeCounterType] || 0) + 1; renderArenaBoard(); }
function completeTargetSelection(seatIdx, uid) {
  const pt = arena.pendingTarget; if (!pt) return; const p = arena.players.at(pt.srcPIdx);
  if (pt.kind === 'equip') { const tgt = p.bf.find(function(c) { return c.uid === uid && c.isCreature; }); if (!tgt) return; payManaCost(pt.srcPIdx, '{' + pt.eqCost + '}', pt.eqCost); pt.card.attachedTo = tgt.uid; arenaLog('🗡️ Equipped ' + pt.card.name + ' to ' + tgt.name + '.'); }
  else { if (uid) { const tp = arena.players.at(seatIdx), tc = tp && tp.bf.find(function(c) { return c.uid === uid; }); if (tc && !canTargetCard(pt.srcPIdx, seatIdx, tc)) return alert('Illegal target (Hexproof/Shroud)!'); } payManaCost(pt.srcPIdx, pt.card.pips, pt.card.mv); p.hand.splice(p.hand.indexOf(pt.card), 1); pushToStack(pt.srcPIdx, pt.card, { seatIdx: seatIdx, uid: uid || '' }); if (!arena.holdPriority && !arena.aiPaused) resolveTopOfStack(); }
  arena.pendingTarget = null; renderArenaBoard();
}
function playHandCard(hIdx) {
  const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx), c = p && p.hand.at(hIdx); if (!c) return;
  if (arena.seat !== meIdx && !/instant|flash/i.test(c.type + ' ' + c.oracle)) return alert('Only Instants or Flash spells on opponent turns!');
  if (c.isLand) { if (p.playedLand) return alert('Already played a land this turn!'); p.playedLand = true; p.hand.splice(hIdx, 1); p.bf.push(c); arenaLog('🏔️ ' + p.name + ' plays ' + c.name + '.'); fireTriggers(meIdx, 'landfall', c); renderArenaBoard(); return; }
  if (!canPayMana(meIdx, c.pips, c.mv)) return alert('Need ' + (c.pips || c.mv) + ' mana.');
  const tgtKind = needsTargetSelection(c); if (tgtKind) { arena.pendingTarget = { srcPIdx: meIdx, card: c, kind: tgtKind }; renderArenaBoard(); return; }
  payManaCost(meIdx, c.pips, c.mv); p.hand.splice(hIdx, 1); pushToStack(meIdx, c, null);
  if (!arena.holdPriority && !arena.aiPaused) resolveTopOfStack();
  renderArenaBoard();
}
function castCommanderHuman() { const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx); if (!p || !p.cmd || p.cmdOnBf || arena.seat !== meIdx || !getFmtRules().hasCmd) return; const cost = p.cmd.mv + p.cmdTax; if (!canPayMana(meIdx, p.cmd.pips, cost)) return alert('Need ' + cost + ' mana.'); payManaCost(meIdx, p.cmd.pips, cost); p.cmdTax += 2; p.cmdOnBf = true; const copy = makeArenaCard(p.cmd, true); p.bf.push(copy); arenaLog('👑 ' + p.name + ' casts ' + copy.name + '.'); fireTriggers(meIdx, 'etb', copy); renderArenaBoard(); }
function humanAttackTarget() {
  const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx); if (!p || arena.seat !== meIdx) return;
  const ready = p.bf.filter(function(c) { return c.isCreature && !c.tapped && !c.sick && !/defender/i.test(getEffectiveKeywords(meIdx, c)); });
  if (!ready.length) return alert('No ready attackers!');
  if (arena.phase !== 'Combat') { arena.phase = 'Combat'; arena.atkUids = ready.map(function(c) { return c.uid; }); renderArenaBoard(); return; }
  const atks = ready.filter(function(c) { return (arena.atkUids || new Array()).includes(c.uid); });
  if (atks.length && arena.targetSeat !== -1) resolveCombat(meIdx, arena.targetSeat, atks, {}, '');
  arena.atkUids = new Array(); arena.phase = 'Main 2'; renderArenaBoard();
}
function onArenaCardTap(zone, idx, seatIdx) {
  const p = arena.players.at(seatIdx), c = p && (zone === 'hand' ? p.hand.at(idx) : p.bf.at(idx)); if (!c) return;
  if (zone === 'hand' && seatIdx === getHumanSeatIdx() && arena.discardMode) { const disc = p.hand.splice(idx, 1).at(0); p.gy.push(disc); arenaLog('🗑️ Discarded ' + disc.name + '.'); if (Math.min(p.hand.length, 7) === p.hand.length) { arena.discardMode = false; advancePhaseOrEnd(); return; } renderArenaBoard(); return; }
  if (zone === 'hand' && p.mullBottomNeed) { p.lib.unshift(p.hand.splice(idx, 1).at(0)); p.mullBottomNeed--; renderArenaBoard(); return; }
  if (arena.pendingTarget && zone === 'bf') { completeTargetSelection(seatIdx, c.uid); return; }
  if (arena.combat && zone === 'bf') {
    if (seatIdx === arena.combat.aIdx && arena.combat.atks.some(function(a) { return a.uid === c.uid; })) { arena.selAtkUid = c.uid; renderArenaBoard(); return; }
    if (seatIdx === arena.combat.dIdx && c.isCreature && !c.tapped && arena.selAtkUid) { if (!Array.isArray(arena.combat.bMap[arena.selAtkUid])) arena.combat.bMap[arena.selAtkUid] = new Array(); const arr = arena.combat.bMap[arena.selAtkUid], pos = arr.indexOf(c); if (pos === -1) arr.push(c); else arr.splice(pos, 1); renderArenaBoard(); return; }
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
  const tags = (isAtk ? ' ⚔️' : '') + (isBlk ? ' 🛡️' : '') + (c.attachedTo ? ' 🔗' : '') + (c.chosenVal ? ' [' + c.chosenVal.slice(0, 6) + ']' : '') + (c.sick && !isHand ? ' 💤' : '') + (net ? ' +' + net : '');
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
function renderChoiceModal() {
  const m = document.getElementById('choiceModal'), box = document.getElementById('choiceBody'), cp = arena.choicePrompt;
  if (!m || !box || !cp) { if (m) m.classList.add('hide'); return; }
  m.classList.remove('hide');
  const btns = cp.opts.map(function(opt, i) { return '\x3cbutton type="button" style="width:100%;text-align:left;background:#282834;border:1px solid #8b5cf6;padding:9px 10px;margin-bottom:6px;font-size:12px;" onclick="selectArenaChoice(' + i + ')"\x3e' + opt + '\x3c/button\x3e'; }).join('');
  box.innerHTML = '\x3cdiv style="margin-bottom:8px;"\x3e\x3cb style="color:#f59e0b;font-size:13px;"\x3e' + cp.title + '\x3c/b\x3e\x3c/div\x3e' + (cp.card.img ? '\x3cimg src="' + cp.card.img + '" style="width:110px;border-radius:8px;margin:0 auto 8px;display:block;" /\x3e' : '') + btns;
}
function selectArenaChoice(optIdx) {
  const cp = arena.choicePrompt; if (!cp) return;
  const val = cp.opts.at(optIdx); cp.card.chosenVal = val;
  arenaLog('🎯 ' + arena.players.at(cp.pIdx).name + ' chose "' + val + '" for ' + cp.card.name + '.');
  if (cp.kind === 'color' && cp.card.prod) { const colM = val.match(/\(([WUBRG])\)/); if (colM) cp.card.prod = [colM.at(1)]; }
  arena.choicePrompt = null; const m = document.getElementById('choiceModal'); if (m) m.classList.add('hide'); renderArenaBoard();
}
function renderTutorModal() {
  const m = document.getElementById('tutorModal'), box = document.getElementById('tutorBody'), tp = arena.tutorPrompt;
  if (!m || !box || !tp) { if (m) m.classList.add('hide'); return; }
  m.classList.remove('hide');
  const p = arena.players.at(tp.pIdx), q = (tp.q || '').toLowerCase();
  const hits = p.lib.map(function(c, i) { return { c: c, i: i }; }).filter(function(x) { return matchesTutorFilter(x.c, tp.spec.filter) && (!q || x.c.name.toLowerCase().includes(q) || (x.c.type || '').toLowerCase().includes(q)); });
  const grid = hits.length ? hits.map(function(x) {
    const img = (x.c.img || x.c.art) ? ('\x3cimg src="' + (x.c.img || x.c.art) + '" style="width:100%;border-radius:6px;display:block;" /\x3e') : ('\x3cdiv style="height:105px;background:#282834;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:10px;padding:4px;"\x3e' + x.c.name + '\x3c/div\x3e');
    return '\x3cdiv onclick="pickTutorCard(' + x.i + ')" style="background:#1c1c24;border:1px solid #8b5cf6;border-radius:8px;padding:4px;cursor:pointer;text-align:center;"\x3e' + img + '\x3cdiv style="font-size:10px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:3px;"\x3e' + x.c.name + '\x3c/div\x3e\x3c/div\x3e';
  }).join('') : '\x3cdiv style="font-size:12px;color:#9ca3af;"\x3eNo matching cards in library.\x3c/div\x3e';
  box.innerHTML = '\x3cdiv style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"\x3e\x3cb style="color:#f59e0b;font-size:13px;"\x3e🔍 Search Library (' + hits.length + ')\x3c/b\x3e\x3cbutton type="button" style="background:#ef4444;padding:4px 8px;font-size:11px;" onclick="pickTutorCard(-1)"\x3eFail to Find\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv class="bar"\x3e\x3cinput value="' + (tp.q || '') + '" placeholder="Filter by card name or type..." oninput="arena.tutorPrompt.q=this.value;renderTutorModal()" /\x3e\x3c/div\x3e'
    + '\x3cdiv style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-height:60vh;overflow-y:auto;"\x3e' + grid + '\x3c/div\x3e';
}
function pickTutorCard(libIdx) {
  const tp = arena.tutorPrompt; if (!tp) return;
  const p = arena.players.at(tp.pIdx);
  if (libIdx !== -1 && p.lib.at(libIdx)) {
    const found = p.lib.splice(libIdx, 1).at(0); found.tapped = tp.spec.tapped; p.lib = shuffleArr(p.lib);
    if (tp.spec.dest === 'bf') { p.bf.push(found); if (found.isLand) fireTriggers(tp.pIdx, 'landfall', found); else fireTriggers(tp.pIdx, 'etb', found); }
    else if (tp.spec.dest === 'top') p.lib.push(found); else p.hand.push(found);
    arenaLog('🔍 ' + p.name + ' found ' + found.name + ' and shuffled.');
  } else { p.lib = shuffleArr(p.lib); arenaLog('🔍 ' + p.name + ' shuffled library.'); }
  arena.tutorPrompt = null; const m = document.getElementById('tutorModal'); if (m) m.classList.add('hide'); runStateBasedActions(); renderArenaBoard();
}
function getCoachHint(me, meIdx) {
  if (arena.discardMode) return '🗑️ Hand size limit (7): Tap ' + (me.hand.length - 7) + ' card(s) in your hand to discard!';
  if (arena.coachOn === false) return '';
  if (arena.combat) return '🛡️ Tap red attacker, then tap your creature(s) to block!';
  if (arena.seat !== meIdx) return humanCanRespond() ? '⚡ Opponent acting! Drag/2-Tap an Instant in hand or Resolve.' : '⏳ Opponents taking turns...';
  if (arena.phase === 'Combat') return '⚔️ Tap creatures to toggle attackers (' + (arena.atkUids || new Array()).length + ' selected), then press Confirm Attack!';
  if (!me.playedLand && me.hand.some(function(c) { return c.isLand; })) return '💡 Drag up (or 2-Tap) a green-glowing Land in hand!';
  if (me.hand.some(function(c) { return !c.isLand && canPayMana(meIdx, c.pips, c.mv); })) return '💡 Green-glowing cards in hand are castable now.';
  if (me.bf.some(function(c) { return c.isCreature && !c.tapped && !c.sick; })) return '💡 Tap Combat ⚔️ to choose attackers.';
  return '💡 Tap ' + (arena.phase === 'Main 1' ? 'Main 2 ⏭' : 'End Turn ⏭') + ' to advance.';
}
function renderArenaBoard() {
  const box = document.getElementById('arenaBody'), alive = arena.players.filter(function(p) { return !p.dead; });
  const teamDone = getFmtRules().isTeam && alive.length === 2 && isTeammate(arena.players.indexOf(alive.at(0)), arena.players.indexOf(alive.at(1)));
  if (alive.length === 1 || teamDone) { const wIdx = arena.players.indexOf(alive.at(0)), xpTxt = awardPodXp(wIdx); box.innerHTML = '\x3cdiv style="text-align:center;padding:20px;background:#1c1c24;border-radius:12px;"\x3e\x3cdiv style="font-size:26px;"\x3e🏆\x3c/div\x3e\x3ch3\x3e' + (teamDone ? ('Team ' + (Math.floor(wIdx / 2) + 1) + ' Wins!') : (alive.at(0).name + ' Wins!')) + '\x3c/h3\x3e\x3cdiv style="color:#10b981;font-weight:bold;font-size:12px;margin:6px 0 12px;"\x3e' + xpTxt + '\x3c/div\x3e\x3cbutton onclick="arena.active=false;renderArenaLobby()"\x3eNew Pod\x3c/button\x3e \x3cbutton style="background:#282834;" onclick="closeArena()"\x3eExit\x3c/button\x3e\x3c/div\x3e'; return; }
  const cur = arena.players.at(arena.seat);
  if (arena.curtain) { box.innerHTML = '\x3cdiv style="text-align:center;padding:30px 12px;background:#1c1c24;border-radius:12px;"\x3e\x3cdiv style="font-size:12px;color:#a78bfa;"\x3ePASS DEVICE TO\x3c/div\x3e\x3ch3 style="margin:6px 0;"\x3e' + cur.name + '\x3c/h3\x3e\x3cbutton style="background:#10b981;color:#121216;" onclick="arena.curtain=false;renderArenaBoard()"\x3eReveal Hand\x3c/button\x3e\x3c/div\x3e'; return; }
  renderArenaActive(box, cur);
}
function renderArenaActive(box, cur) {
  const meIdx = getHumanSeatIdx(), me = arena.players.at(meIdx !== -1 ? meIdx : arena.seat), rules = getFmtRules();
  const plates = arena.players.map(function(p, i) {
    const mate = isTeammate(meIdx, i), isTgt = i === arena.targetSeat && i !== meIdx && !mate && !p.dead;
    const act = i === arena.seat ? 'border-color:#10b981;' : (isTgt ? 'border-color:#ef4444;' : (mate ? 'border-color:#3b82f6;' : ''));
    const pSt = (state.deckStyles || {})[p.deckName] || {}, slvCol = pSt.color || '#8b5cf6';
    const cardBacks = new Array(Math.min(7, p.hand.length)).fill('\x3cspan style="display:inline-block;width:7px;height:10px;background:' + slvCol + ';border:1px solid #e4e4e7;border-radius:2px;margin-right:1px;"\x3e\x3c/span\x3e').join('');
    const cmdTxt = rules.cmdLethal21 && Object.keys(p.cmdDmg).length ? (' Cmd:' + Object.values(p.cmdDmg).join('/')) : '';
    return '\x3cdiv onclick="if(arena.pendingTarget&&arena.pendingTarget.kind===\'any\'){completeTargetSelection(' + i + ',\'\');return;}if(' + i + '!==' + meIdx + '&&!arena.players.at(' + i + ').dead){arena.viewSeat=' + i + ';if(!isTeammate(' + meIdx + ',' + i + '))arena.targetSeat=' + i + ';renderArenaBoard();}" style="background:#1c1c24;border:1px solid #2e2e3a;' + act + 'border-radius:8px;padding:5px;cursor:pointer;opacity:' + (p.dead ? '.4' : '1') + ';"\x3e'
      + '\x3cdiv style="display:flex;justify-content:space-between;font-size:11px;font-weight:bold;"\x3e\x3cspan\x3e' + (isTgt ? '🎯' : (mate ? '🤝' : '')) + p.name + '\x3c/span\x3e\x3cspan\x3e\x3cspan onclick="event.stopPropagation();viewGraveyard(' + i + ')" style="font-size:9px;background:#282834;padding:1px 4px;border-radius:4px;margin-right:4px;"\x3e🪦' + p.gy.length + '\x3c/span\x3e\x3cspan style="color:#10b981;"\x3e❤️' + p.life + '\x3c/span\x3e\x3c/span\x3e\x3c/div\x3e'
      + '\x3cdiv style="font-size:9px;color:#a78bfa;display:flex;justify-content:space-between;align-items:center;"\x3e\x3cspan\x3e' + (i === arena.seat ? '▶ ' + arena.phase.toUpperCase() : p.aiLevel.toUpperCase()) + cmdTxt + '\x3c/span\x3e\x3cspan\x3e' + cardBacks + '\x3c/span\x3e\x3c/div\x3e\x3c/div\x3e';
  }).join('');
  const oppSeats = arena.players.map(function(p, i) { return { p: p, i: i }; }).filter(function(x) { return x.i !== meIdx; });
  if (arena.viewSeat === -1 || arena.viewSeat === meIdx) arena.viewSeat = oppSeats.length ? oppSeats.at(0).i : -1;
  const vOpp = arena.players.at(arena.viewSeat), oppTabs = oppSeats.map(function(x) { return '\x3cbutton type="button" style="flex:1;padding:3px 5px;font-size:10px;background:' + (x.i === arena.viewSeat ? '#3b82f6' : '#282834') + ';" onclick="arena.viewSeat=' + x.i + ';if(!isTeammate(' + meIdx + ',' + x.i + '))arena.targetSeat=' + x.i + ';renderArenaBoard()"\x3e' + x.p.name + ' (' + x.p.bf.length + ')\x3c/button\x3e'; }).join('');
  const oppCards = vOpp && vOpp.bf.length ? vOpp.bf.map(function(c, idx) { return cardTileHtml(c, 'bf', idx, arena.viewSeat, (state.deckStyles || {})[vOpp.deckName] || {}, false); }).join('') : '\x3cspan style="font-size:10px;color:#71717a;"\x3eBoard empty\x3c/span\x3e';
  const allOppHtml = oppSeats.map(function(x) { const cards = x.p.bf.length ? x.p.bf.map(function(c, idx) { return cardTileHtml(c, 'bf', idx, x.i, (state.deckStyles || {})[x.p.deckName] || {}, false); }).join('') : '\x3cspan style="font-size:9px;color:#71717a;"\x3eEmpty\x3c/span\x3e'; return '\x3cdiv style="margin-bottom:4px;"\x3e\x3cdiv style="font-size:9px;color:#93c5fd;font-weight:bold;margin-bottom:2px;"\x3e' + x.p.name + ' (' + x.p.bf.length + ')\x3c/div\x3e\x3cdiv style="display:flex;gap:5px;overflow-x:auto;min-height:72px;align-items:center;"\x3e' + cards + '\x3c/div\x3e\x3c/div\x3e'; }).join('');
  const oppZone = arena.allBoards ? ('\x3cdiv style="background:#181820;border:1px solid #2e2e3a;border-radius:8px;padding:4px;margin-bottom:5px;"\x3e' + allOppHtml + '\x3c/div\x3e') : ('\x3cdiv style="background:#181820;border:1px solid #2e2e3a;border-radius:8px;padding:4px;margin-bottom:5px;"\x3e\x3cdiv style="display:flex;gap:4px;margin-bottom:4px;"\x3e' + oppTabs + '\x3c/div\x3e\x3cdiv style="display:flex;gap:5px;overflow-x:auto;min-height:76px;align-items:center;"\x3e' + oppCards + '\x3c/div\x3e\x3c/div\x3e');
  const gyP = arena.gyViewSeat !== undefined && arena.gyViewSeat !== -1 ? arena.players.at(arena.gyViewSeat) : null;
  const gyCards = gyP && gyP.gy.length ? gyP.gy.map(function(c, idx) { return '\x3cdiv onclick="onGyCardTap(' + arena.gyViewSeat + ',' + idx + ')" style="flex:0 0 64px;background:#1c1c24;border:1px solid #52525b;border-radius:6px;padding:2px;text-align:center;cursor:pointer;"\x3e' + (c.img ? '\x3cimg src="' + c.img + '" style="width:100%;height:54px;object-fit:cover;border-radius:4px;" /\x3e' : '') + '\x3cdiv style="font-size:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"\x3e' + c.name + '\x3c/div\x3e\x3c/div\x3e'; }).join('') : '\x3cspan style="font-size:10px;color:#71717a;"\x3eGraveyard empty\x3c/span\x3e';
  const gyBar = gyP ? ('\x3cdiv style="background:#181820;border:1px solid #71717a;border-radius:8px;padding:5px;margin-bottom:5px;"\x3e\x3cdiv style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:4px;"\x3e\x3cb\x3e🪦 ' + gyP.name + '\'s Graveyard (1-Tap View • 2-Tap Flashback)\x3c/b\x3e\x3cbutton type="button" style="background:#ef4444;padding:2px 6px;font-size:9px;" onclick="arena.gyViewSeat=-1;renderArenaBoard()"\x3e✕\x3c/button\x3e\x3c/div\x3e\x3cdiv style="display:flex;gap:5px;overflow-x:auto;"\x3e' + gyCards + '\x3c/div\x3e\x3c/div\x3e') : '';
  const saveBar = arena.showSaves ? ('\x3cdiv style="background:#181820;border:1px solid #f59e0b;border-radius:8px;padding:6px;margin-bottom:5px;"\x3e\x3cdiv style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:5px;"\x3e\x3cb style="color:#f59e0b;"\x3e💾 Pause & Save Match to Slot:\x3c/b\x3e\x3cbutton type="button" style="background:#ef4444;padding:2px 6px;font-size:9px;" onclick="arena.showSaves=false;renderArenaBoard()"\x3e✕\x3c/button\x3e\x3c/div\x3e\x3cdiv class="bar" style="margin-bottom:0;"\x3e' + getArenaSaveSlots().map(function(sl, idx) { return '\x3cbutton type="button" style="flex:1;background:#282834;border:1px solid #8b5cf6;font-size:10px;padding:6px 4px;" onclick="arena.showSaves=false;saveArenaToSlot(' + idx + ')"\x3eSlot ' + (idx + 1) + (sl ? ' (' + sl.summary.split('•').at(1).trim() + ')' : ' (Empty)') + '\x3c/button\x3e'; }).join('') + '\x3c/div\x3e\x3c/div\x3e') : '';
  const pwBar = arena.pwMenu ? '\x3cdiv style="background:#312e81;border:1px solid #8b5cf6;border-radius:8px;padding:6px;margin-bottom:5px;font-size:11px;"\x3e\x3cb\x3e✨ ' + arena.pwMenu.card.name + ':\x3c/b\x3e ' + arena.pwMenu.abs.map(function(ab, i) { return '\x3cbutton type="button" style="margin:2px;padding:3px 6px;font-size:10px;" onclick="runPwAbility(' + arena.pwMenu.pIdx + ',' + arena.pwMenu.bfIdx + ',' + i + ')"\x3e' + (ab.delta > 0 ? '+' + ab.delta : ab.delta) + ': ' + ab.text.slice(0, 24) + '\x3c/button\x3e'; }).join('') + ' \x3cbutton type="button" style="background:#ef4444;padding:3px 6px;font-size:10px;" onclick="arena.pwMenu=null;renderArenaBoard()"\x3e✕\x3c/button\x3e\x3c/div\x3e' : '';
  const tgtBar = arena.pendingTarget ? '\x3cdiv style="background:#78350f;border:1px solid #f59e0b;border-radius:8px;padding:6px;margin-bottom:5px;display:flex;justify-content:space-between;align-items:center;font-size:11px;"\x3e\x3cb\x3e🎯 Tap ' + arena.pendingTarget.kind + ' target for ' + arena.pendingTarget.card.name + '\x3c/b\x3e\x3cbutton type="button" style="background:#ef4444;padding:3px 7px;font-size:10px;" onclick="arena.pendingTarget=null;renderArenaBoard()"\x3eCancel\x3c/button\x3e\x3c/div\x3e' : '';
  const stackItems = arena.stack.map(function(s) { return s.spell.name; }).join(' → '), stackTxt = stackItems ? ('📚 Stack (' + arena.stack.length + '): ' + stackItems) : (arena.pendingStack || '');
  const blkBtn = arena.combat ? '\x3cbutton type="button" style="background:#3b82f6;color:#fff;padding:3px 7px;font-size:10px;" onclick="arena.aiPaused=false"\x3eConfirm Blocks 🛡️\x3c/button\x3e' : '\x3cbutton type="button" style="background:#f59e0b;color:#121216;padding:3px 7px;font-size:10px;" onclick="arena.aiPaused=true;renderArenaBoard()"\x3e✋ Hold\x3c/button\x3e\x3cbutton type="button" style="background:#10b981;color:#121216;padding:3px 7px;font-size:10px;" onclick="if(arena.stack.length)resolveTopOfStack();arena.pendingStack=null;arena.aiPaused=false;renderArenaBoard()"\x3eResolve ⏭\x3c/button\x3e';
  const stackBar = stackTxt ? '\x3cdiv style="background:#7c2d12;border:1px solid #f59e0b;border-radius:8px;padding:6px;margin-bottom:5px;display:flex;justify-content:space-between;align-items:center;font-size:11px;"\x3e\x3cb\x3e' + stackTxt + '\x3c/b\x3e\x3cdiv style="display:flex;gap:4px;"\x3e' + blkBtn + '\x3c/div\x3e\x3c/div\x3e' : '';
  const hint = me.mullBottomNeed ? ('🃏 Tap ' + me.mullBottomNeed + ' card(s) to bottom.') : getCoachHint(me, meIdx);
  const coachBar = hint ? '\x3cdiv style="background:#1e293b;border:1px solid #10b981;border-radius:7px;padding:4px 7px;margin-bottom:5px;font-size:10px;color:#a7f3d0;"\x3e' + hint + '\x3c/div\x3e' : '';
  const st = (state.deckStyles || {})[me.deckName] || {}, frontRow = new Array(), backRow = new Array();
  me.bf.forEach(function(c, idx) { const h = cardTileHtml(c, 'bf', idx, meIdx, st, false); if (c.isCreature || c.isPw) frontRow.push(h); else backRow.push(h); });
  const handHtml = me.hand.map(function(c, idx) { return cardTileHtml(c, 'hand', idx, meIdx, st, true); }).join('');
  const mullBtn = arena.opts.mull && arena.turn === 1 && arena.seat === meIdx ? '\x3cbutton type="button" style="background:#282834;font-size:10px;padding:4px 6px;" onclick="startLondonMulligan()"\x3e🃏 Mull\x3c/button\x3e' : '';
  const viewBtn = '\x3cbutton type="button" style="background:#282834;font-size:10px;padding:4px 6px;" onclick="arena.allBoards=!arena.allBoards;renderArenaBoard()"\x3e' + (arena.allBoards ? '🗂 Tabs' : '🗺 All') + '\x3c/button\x3e';
  const cmdBtn = rules.hasCmd ? ('\x3cbutton type="button" style="background:#f59e0b;color:#121216;font-size:10px;" onclick="castCommanderHuman()"\x3e👑 Cmd (' + ((me.cmd ? me.cmd.mv : 0) + me.cmdTax) + ')\x3c/button\x3e') : '';
  const atkLbl = arena.phase === 'Combat' ? 'Confirm Attack ⚔️' : 'Combat ⚔️', nextLbl = arena.phase === 'Main 1' ? 'Main 2 ⏭' : 'End Turn ⏭';
  box.innerHTML = '\x3cdiv style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;"\x3e\x3cb style="color:#f59e0b;font-size:11px;"\x3e' + rules.fmt.toUpperCase() + ' • T' + arena.turn + ' • Mana: ' + countAvailMana(meIdx) + '\x3c/b\x3e\x3cdiv style="display:flex;gap:4px;"\x3e' + viewBtn + mullBtn + '\x3cbutton type="button" style="background:' + (arena.coachOn !== false ? '#10b981' : '#282834') + ';color:' + (arena.coachOn !== false ? '#121216' : '#fff') + ';font-size:10px;padding:4px 6px;" onclick="arena.coachOn=(arena.coachOn===false);renderArenaBoard()"\x3e💡\x3c/button\x3e\x3cbutton type="button" style="background:#282834;font-size:10px;padding:4px 6px;" onclick="viewGraveyard(' + meIdx + ')"\x3e🪦' + me.gy.length + '\x3c/button\x3e\x3cbutton type="button" style="background:#282834;font-size:10px;padding:4px 6px;" onclick="arena.showSaves=!arena.showSaves;renderArenaBoard()"\x3e💾\x3c/button\x3e\x3cbutton type="button" style="background:' + (arena.holdPriority ? '#f59e0b' : '#282834') + ';color:' + (arena.holdPriority ? '#121216' : '#fff') + ';font-size:10px;padding:4px 6px;" onclick="arena.holdPriority=!arena.holdPriority;renderArenaBoard()"\x3e⏸\x3c/button\x3e\x3cbutton type="button" style="background:#ef4444;font-size:10px;padding:4px 7px;" onclick="closeArena()"\x3e✕\x3c/button\x3e\x3c/div\x3e\x3c/div\x3e'
    + '\x3cdiv style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:5px;"\x3e' + plates + '\x3c/div\x3e'
    + oppZone + gyBar + saveBar + pwBar + tgtBar + stackBar + coachBar + '\x3cdiv style="background:#121216;border:1px solid ' + (st.color || '#2e2e3a') + ';border-radius:8px;padding:5px;margin-bottom:5px;"\x3e'
    + '\x3cdiv style="font-size:9px;color:#9ca3af;margin-bottom:3px;"\x3eCREATURES & PW\x3c/div\x3e\x3cdiv style="display:flex;gap:5px;overflow-x:auto;min-height:76px;margin-bottom:5px;"\x3e' + (frontRow.join('') || '\x3cspan style="font-size:10px;color:#52525b;"\x3eNo creatures\x3c/span\x3e') + '\x3c/div\x3e'
    + '\x3cdiv style="font-size:9px;color:#9ca3af;margin-bottom:3px;"\x3eLANDS & ARTIFACTS\x3c/div\x3e\x3cdiv style="display:flex;gap:5px;overflow-x:auto;min-height:76px;"\x3e' + (backRow.join('') || '\x3cspan style="font-size:10px;color:#52525b;"\x3eNo lands/artifacts\x3c/span\x3e') + '\x3c/div\x3e\x3c/div\x3e'
    + '\x3cdiv style="display:flex;gap:5px;overflow-x:auto;padding:3px 2px 6px;margin-bottom:5px;"\x3e' + (handHtml || '\x3cspan style="font-size:11px;color:#71717a;"\x3eEmpty hand\x3c/span\x3e') + '\x3c/div\x3e'
    + '\x3cdiv class="bar"\x3e\x3cselect onchange="activeCounterType=this.value" style="padding:4px;font-size:10px;"\x3e\x3coption value="activate"\x3e2-Tap: Activate\x3c/option\x3e\x3coption value="counters"\x3e2-Tap: +1/+1\x3c/option\x3e\x3coption value="minusCnt"\x3e2-Tap: -1/-1\x3c/option\x3e\x3coption value="shieldCnt"\x3e2-Tap: Shield\x3c/option\x3e\x3c/select\x3e'
    + cmdBtn + '\x3cbutton type="button" style="background:#ef4444;font-size:10px;" onclick="humanAttackTarget()"\x3e' + atkLbl + '\x3c/button\x3e'
    + '\x3cbutton type="button" style="background:#10b981;color:#121216;font-size:10px;" onclick="advancePhaseOrEnd()"\x3e' + nextLbl + '\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv style="background:#121216;padding:5px;border-radius:8px;max-height:68px;overflow-y:auto;font-size:10px;color:#d4d4d8;"\x3e' + arena.log.join('\x3cbr/\x3e') + '\x3c/div\x3e';
}
