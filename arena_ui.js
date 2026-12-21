let activeCounterType = 'activate', tapTimer = null, dragStartY = 0;
function openArena() {
  const m = document.getElementById('arenaModal'); if (!m) return;
  m.classList.remove('hide');
  if (!arena.active) renderArenaLobby(); else renderArenaBoard();
}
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
  box.innerHTML = '\x3cdiv style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"\x3e\x3cb style="color:#f59e0b;"\x3e⚔️ MTG Arena Pod Lobby\x3c/b\x3e\x3cbutton type="button" style="background:#ef4444;padding:5px 9px;" onclick="closeArena()"\x3e✕\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv class="bar"\x3e\x3cselect id="fmtPreset"\x3e\x3coption value="cmd"\x3eCommander (40 Life • 100 Cards • 21 Cmd Dmg)\x3c/option\x3e\x3coption value="brawl"\x3eBrawl (25 Life • 60 Cards • No Cmd Dmg)\x3c/option\x3e\x3coption value="ffa"\x3e60-Card FFA (20 Life • No Commander)\x3c/option\x3e\x3coption value="thg"\x3e2HG 2v2 Teams (30 Shared Life • 15 Poison)\x3c/option\x3e\x3c/select\x3e\x3c/div\x3e'
    + '\x3cdiv style="background:#1c1c24;padding:8px;border-radius:10px;margin-bottom:8px;font-size:11px;display:grid;grid-template-columns:1fr 1fr;gap:4px;"\x3e\x3clabel\x3e\x3cinput type="checkbox" id="optAudio" checked /\x3e 🔊 Audio\x3c/label\x3e\x3clabel\x3e\x3cinput type="checkbox" id="optXp" checked /\x3e 🏆 XP &amp; W/L\x3c/label\x3e\x3clabel\x3e\x3cinput type="checkbox" id="optTelem" checked /\x3e 📊 MVP Stats\x3c/label\x3e\x3clabel\x3e\x3cinput type="checkbox" id="optMull" checked /\x3e 🃏 Free Mulligan\x3c/label\x3e\x3c/div\x3e' + rows
    + '\x3cdiv class="bar"\x3e\x3cbutton type="button" style="flex:2;background:#10b981;color:#121216;" onclick="startArenaMatch()"\x3eStart Match\x3c/button\x3e\x3cbutton type="button" style="flex:1;background:#3b82f6;" onclick="runSpeedSim(100)"\x3eSim 100\x3c/button\x3e\x3c/div\x3e';
}
function startArenaMatch() {
  const fmt = (document.getElementById('fmtPreset') || {}).value || 'cmd';
  const startLife = fmt === 'cmd' ? 40 : (fmt === 'brawl' ? 25 : (fmt === 'thg' ? 30 : 20));
  const opts = { fmt: fmt, audio: Boolean((document.getElementById('optAudio') || {}).checked), xp: Boolean((document.getElementById('optXp') || {}).checked), telem: Boolean((document.getElementById('optTelem') || {}).checked), mull: Boolean((document.getElementById('optMull') || {}).checked), thg: fmt === 'thg' };
  arena = { active: true, turn: 1, seat: 0, phase: 'Main 1', curtain: false, xpAwarded: false, winReason: 'life', opts: opts, players: new Array(), log: new Array(), targetSeat: fmt === 'thg' ? 2 : 1, pendingStack: null, scryCards: new Array(), holdPriority: false, aiPaused: false, viewSeat: -1, combat: null, selAtkUid: '' };
  for (let i = 0; i !== 4; i++) {
    const nm = (document.getElementById('sName' + i) || {}).value.trim() || ('Seat ' + (i + 1));
    const role = (document.getElementById('sRole' + i) || {}).value || 'tuned';
    const dKey = (document.getElementById('sDeck' + i) || {}).value || 'random';
    const built = buildPodDeck(dKey, fmt);
    arena.players.push({ name: nm, isHuman: role === 'human', aiLevel: role === 'human' ? '' : role, deckName: built.name, plate: built.plate, cmd: built.cmd, cmdTax: 0, cmdOnBf: false, life: startLife, poison: 0, dead: false, cmdDmg: {}, lib: built.lib, hand: new Array(), bf: new Array(), gy: new Array(), floatMana: 0, mullUsed: false });
    drawArenaCards(i, 7);
  }
  arenaLog('⚔️ ' + fmt.toUpperCase() + ' Match started (' + startLife + ' life)!'); advanceToPlayableSeat(false);
}
function getHumanSeatIdx() {
  const cur = arena.players.at(arena.seat);
  if (cur && cur.isHuman && !cur.dead) return arena.seat;
  return arena.players.findIndex(function(p) { return p.isHuman && !p.dead; });
}
function advancePhaseOrEnd() {
  const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx); if (!p || arena.seat !== meIdx) return;
  if (arena.phase === 'Main 1') { arena.phase = 'Combat'; renderArenaBoard(); return; }
  if (arena.phase === 'Combat') { arena.phase = 'Main 2'; renderArenaBoard(); return; }
  while (Math.max(p.hand.length, 7) === p.hand.length && p.hand.length !== 7) { const disc = p.hand.pop(); p.gy.push(disc); arenaLog('🗑️ Discarded ' + disc.name + ' (7-card max).'); }
  p.playedLand = false; arena.phase = 'Main 1'; advanceToPlayableSeat(true);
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
    cur.bf.forEach(function(c) { c.tapped = false; c.sick = false; c.pwUsed = false; c.tempPow = 0; c.tempTgh = 0; });
    if (arena.turn !== 1 || arena.seat !== 0) drawArenaCards(arena.seat, 1);
    arena.targetSeat = arena.players.findIndex(function(p, i) { return i !== arena.seat && !p.dead && !isTeammate(arena.seat, i); });
    arena.curtain = arena.players.filter(function(p) { return p.isHuman && !p.dead; }).length !== 1;
    break;
  }
  renderArenaBoard();
}
function onArenaCardTap(zone, idx, seatIdx) {
  const p = arena.players.at(seatIdx), c = p && (zone === 'hand' ? p.hand.at(idx) : p.bf.at(idx)); if (!c) return;
  if (arena.combat && zone === 'bf') {
    if (seatIdx === arena.combat.aIdx && arena.combat.atks.some(function(a) { return a.uid === c.uid; })) { arena.selAtkUid = c.uid; renderArenaBoard(); return; }
    if (seatIdx === arena.combat.dIdx && c.isCreature && !c.tapped && arena.selAtkUid) { arena.combat.bMap[arena.selAtkUid] = c; arenaLog('🛡️ ' + c.name + ' blocks!'); renderArenaBoard(); return; }
  }
  if (tapTimer) {
    clearTimeout(tapTimer); tapTimer = null;
    if (zone === 'hand') playHandCard(idx);
    else if (zone === 'bf' && seatIdx === getHumanSeatIdx()) activateBfCard(idx);
    return;
  }
  tapTimer = setTimeout(function() { tapTimer = null; inspectArenaCard(c); }, 240);
}
function onHandTouchStart(e) { dragStartY = e.touches && e.touches.at(0) ? e.touches.at(0).clientY : 0; }
function onHandTouchEnd(e, idx) {
  const endY = e.changedTouches && e.changedTouches.at(0) ? e.changedTouches.at(0).clientY : 0;
  if (dragStartY && Math.max(dragStartY - endY, 45) === (dragStartY - endY)) { clearTimeout(tapTimer); tapTimer = null; playHandCard(idx); }
}
function playHandCard(hIdx) {
  const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx), c = p && p.hand.at(hIdx); if (!c) return;
  const myTurn = arena.seat === meIdx, isInstant = /instant|flash/i.test(c.type + ' ' + c.oracle);
  if (!myTurn && !isInstant) return alert('Only Instants or Flash spells can be played on an opponent turn!');
  if (c.isLand) {
    if (p.playedLand) return alert('Already played a land this turn!');
    p.playedLand = true; p.hand.splice(hIdx, 1); p.bf.push(c);
    arenaLog('🏔️ ' + p.name + ' plays ' + c.name + '.'); fireTriggers(meIdx, 'landfall', c);
  } else {
    if (c.mv !== Math.min(c.mv, countAvailMana(meIdx))) return alert('Need ' + c.mv + ' mana.');
    tapManaForCost(meIdx, c.mv); p.hand.splice(hIdx, 1); resolveArenaSpell(meIdx, c);
  }
  renderArenaBoard();
}
function activateBfCard(idx) {
  const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx), c = p && p.bf.at(idx); if (!c) return;
  if (activeCounterType === 'activate') { const err = activateBattlefieldCard(meIdx, idx); if (err) return alert(err); }
  else { c[activeCounterType] = (c[activeCounterType] || 0) + 1; }
  if (typeof playArenaFx === 'function') playArenaFx('cast');
  renderArenaBoard();
}
function doFreeMulligan() { const p = arena.players.at(getHumanSeatIdx()); if (!p || p.mullUsed || !getFmtRules().freeFirstMull) return; p.mullUsed = true; p.lib = shuffleArr(p.lib.concat(p.hand)); p.hand = new Array(); drawArenaCards(getHumanSeatIdx(), 7); arenaLog('🃏 ' + p.name + ' takes free mulligan.'); renderArenaBoard(); }
function castCommanderHuman() {
  const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx); if (!p || !p.cmd || p.cmdOnBf || arena.seat !== meIdx || !getFmtRules().hasCmd) return;
  const cost = p.cmd.mv + p.cmdTax; if (cost !== Math.min(cost, countAvailMana(meIdx))) return alert('Need ' + cost + ' mana.');
  tapManaForCost(meIdx, cost); p.cmdTax += 2; p.cmdOnBf = true; const copy = makeArenaCard(p.cmd, true); p.bf.push(copy);
  arenaLog('👑 ' + p.name + ' casts ' + copy.name + '.'); fireTriggers(meIdx, 'etb', copy); renderArenaBoard();
}
function humanAttackTarget() {
  const meIdx = getHumanSeatIdx(), p = arena.players.at(meIdx); if (!p || arena.seat !== meIdx) return;
  const atks = p.bf.filter(function(c) { return c.isCreature && !c.tapped && !c.sick; });
  if (!atks.length) return alert('No ready creatures!');
  arena.phase = 'Combat'; if (arena.targetSeat !== -1) resolveCombat(meIdx, arena.targetSeat, atks, {});
  arena.phase = 'Main 2'; renderArenaBoard();
}
function cardTileHtml(c, zone, idx, seatIdx, st, isHand) {
  const net = c.counters - (c.minusCnt || 0), stat = c.isPw ? ('L:' + c.loyalty) : (c.isCreature ? ((c.pow + net + c.tempPow) + '/' + (c.tgh + net + c.tempTgh)) : (isHand ? (c.mv + ' MV') : ''));
  const isAtk = arena.combat && arena.combat.atks.some(function(a) { return a.uid === c.uid; });
  const isBlk = arena.combat && Object.values(arena.combat.bMap).some(function(b) { return b.uid === c.uid; });
  const tags = (isAtk ? ' ⚔️' : '') + (isBlk ? ' 🛡️' : '') + (c.sick && !isHand ? ' 💤' : '') + (net ? ' +' + net : '');
  const bdr = isAtk ? '#ef4444' : (isBlk ? '#3b82f6' : (c.tapped ? '#52525b' : (st.color || '#8b5cf6')));
  const slvBg = st.sleeve ? ('background:url(' + st.sleeve + ') center/cover;') : ('background:#1c1c24;');
  const tapCss = c.tapped ? 'opacity:.62;transform:rotate(12deg);' : '';
  const touchEv = isHand ? (' ontouchstart="onHandTouchStart(event)" ontouchend="onHandTouchEnd(event,' + idx + ')"') : '';
  const art = (c.img || c.art) ? ('\x3cimg src="' + (c.img || c.art) + '" style="width:100%;height:64px;object-fit:cover;border-radius:4px;display:block;" /\x3e') : ('\x3cdiv style="height:64px;display:flex;align-items:center;justify-content:center;font-size:9px;padding:2px;color:#e4e4e7;"\x3e' + c.name + '\x3c/div\x3e');
  return '\x3cdiv onclick="onArenaCardTap(\'' + zone + '\',' + idx + ',' + seatIdx + ')"' + touchEv + ' style="flex:0 0 68px;width:68px;' + tapCss + slvBg + 'border:2px solid ' + bdr + ';border-radius:7px;padding:2px;cursor:pointer;text-align:center;"\x3e'
    + art + '\x3cdiv style="font-size:8px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:rgba(18,18,22,.88);margin-top:2px;padding:1px 2px;border-radius:3px;"\x3e' + c.name + '\x3c/div\x3e'
    + (stat || tags ? '\x3cdiv style="font-size:8px;color:#f59e0b;font-weight:bold;background:rgba(18,18,22,.92);border-radius:3px;margin-top:1px;"\x3e' + stat + tags + '\x3c/div\x3e' : '') + '\x3c/div\x3e';
}
function renderArenaBoard() {
  const box = document.getElementById('arenaBody'), alive = arena.players.filter(function(p) { return !p.dead; });
  const teamDone = getFmtRules().isTeam && alive.length === 2 && isTeammate(arena.players.indexOf(alive.at(0)), arena.players.indexOf(alive.at(1)));
  if (alive.length === 1 || teamDone) {
    const wIdx = arena.players.indexOf(alive.at(0)), xpTxt = awardPodXp(wIdx);
    const title = teamDone ? ('Team ' + (Math.floor(wIdx / 2) + 1) + ' Wins!') : (alive.at(0).name + ' Wins!');
    box.innerHTML = '\x3cdiv style="text-align:center;padding:20px;background:#1c1c24;border-radius:12px;"\x3e\x3cdiv style="font-size:26px;"\x3e🏆\x3c/div\x3e\x3ch3\x3e' + title + '\x3c/h3\x3e\x3cdiv style="color:#10b981;font-weight:bold;font-size:12px;margin:6px 0 12px;"\x3e' + xpTxt + '\x3c/div\x3e\x3cbutton onclick="arena.active=false;renderArenaLobby()"\x3eNew Pod\x3c/button\x3e \x3cbutton style="background:#282834;" onclick="closeArena()"\x3eExit\x3c/button\x3e\x3c/div\x3e'; return;
  }
  const cur = arena.players.at(arena.seat);
  if (arena.curtain) { box.innerHTML = '\x3cdiv style="text-align:center;padding:30px 12px;background:#1c1c24;border-radius:12px;"\x3e\x3cdiv style="font-size:12px;color:#a78bfa;"\x3ePASS DEVICE TO\x3c/div\x3e\x3ch3 style="margin:6px 0;"\x3e' + cur.name + '\x3c/h3\x3e\x3cbutton style="background:#10b981;color:#121216;" onclick="arena.curtain=false;renderArenaBoard()"\x3eReveal Hand\x3c/button\x3e\x3c/div\x3e'; return; }
  renderArenaActive(box, cur);
}
function renderArenaActive(box, cur) {
  const meIdx = getHumanSeatIdx(), me = arena.players.at(meIdx !== -1 ? meIdx : arena.seat), rules = getFmtRules();
  const plates = arena.players.map(function(p, i) {
    const mate = isTeammate(meIdx, i), isTgt = i === arena.targetSeat && i !== meIdx && !mate && !p.dead;
    const act = i === arena.seat ? 'border-color:#10b981;' : (isTgt ? 'border-color:#ef4444;' : (mate ? 'border-color:#3b82f6;' : ''));
    const tmTag = rules.isTeam ? (i < 2 ? '[Team A] ' : '[Team B] ') : '';
    const cmdTxt = rules.cmdLethal21 && Object.keys(p.cmdDmg).length ? (' • Cmd:' + Object.values(p.cmdDmg).join('/')) : '';
    return '\x3cdiv onclick="if(' + i + '!==' + meIdx + '&&!arena.players.at(' + i + ').dead){arena.viewSeat=' + i + ';if(!isTeammate(' + meIdx + ',' + i + '))arena.targetSeat=' + i + ';renderArenaBoard();}" style="background:#1c1c24;border:1px solid #2e2e3a;' + act + 'border-radius:8px;padding:5px;cursor:pointer;opacity:' + (p.dead ? '.4' : '1') + ';"\x3e'
      + '\x3cdiv style="display:flex;justify-content:space-between;font-size:11px;font-weight:bold;"\x3e\x3cspan\x3e' + (isTgt ? '🎯' : (mate ? '🤝' : '')) + tmTag + p.name + '\x3c/span\x3e\x3cspan style="color:#10b981;"\x3e❤️' + p.life + (p.poison ? ' ☠️' + p.poison + '/' + rules.poisonMax : '') + '\x3c/span\x3e\x3c/div\x3e'
      + '\x3cdiv style="font-size:9px;color:#a78bfa;"\x3e' + (i === arena.seat ? '▶ ' + arena.phase.toUpperCase() : (p.isHuman ? '👤 HUMAN' : '🤖 ' + p.aiLevel.toUpperCase())) + ' • 🃏' + p.hand.length + cmdTxt + '\x3c/div\x3e\x3c/div\x3e';
  }).join('');
  const oppSeats = arena.players.map(function(p, i) { return { p: p, i: i }; }).filter(function(x) { return x.i !== meIdx; });
  if (arena.viewSeat === -1 || arena.viewSeat === meIdx) arena.viewSeat = oppSeats.length ? oppSeats.at(0).i : -1;
  const vOpp = arena.players.at(arena.viewSeat), oppTabs = oppSeats.map(function(x) { return '\x3cbutton type="button" style="flex:1;padding:3px 5px;font-size:10px;background:' + (x.i === arena.viewSeat ? '#3b82f6' : '#282834') + ';" onclick="arena.viewSeat=' + x.i + ';if(!isTeammate(' + meIdx + ',' + x.i + '))arena.targetSeat=' + x.i + ';renderArenaBoard()"\x3e' + x.p.name + ' (' + x.p.bf.length + ')\x3c/button\x3e'; }).join('');
  const oppCards = vOpp && vOpp.bf.length ? vOpp.bf.map(function(c, idx) { return cardTileHtml(c, 'bf', idx, arena.viewSeat, (state.deckStyles || {})[vOpp.deckName] || {}, false); }).join('') : '\x3cspan style="font-size:10px;color:#71717a;"\x3eBoard empty\x3c/span\x3e';
  const blkBtn = arena.combat ? '\x3cbutton type="button" style="background:#3b82f6;color:#fff;padding:3px 7px;font-size:10px;" onclick="arena.aiPaused=false"\x3eConfirm Blocks 🛡️\x3c/button\x3e' : '\x3cbutton type="button" style="background:#f59e0b;color:#121216;padding:3px 7px;font-size:10px;" onclick="arena.aiPaused=true;renderArenaBoard()"\x3e✋ Hold\x3c/button\x3e\x3cbutton type="button" style="background:#10b981;color:#121216;padding:3px 7px;font-size:10px;" onclick="arena.pendingStack=null;arena.aiPaused=false"\x3ePass ⏭\x3c/button\x3e';
  const stackBar = arena.pendingStack ? '\x3cdiv style="background:#7c2d12;border:1px solid #f59e0b;border-radius:8px;padding:6px;margin-bottom:5px;display:flex;justify-content:space-between;align-items:center;font-size:11px;"\x3e\x3cb\x3e' + arena.pendingStack + '\x3c/b\x3e\x3cdiv style="display:flex;gap:4px;"\x3e' + blkBtn + '\x3c/div\x3e\x3c/div\x3e' : '';
  const st = (state.deckStyles || {})[me.deckName] || {}, frontRow = new Array(), backRow = new Array();
  me.bf.forEach(function(c, idx) { const h = cardTileHtml(c, 'bf', idx, meIdx, st, false); if (c.isCreature || c.isPw) frontRow.push(h); else backRow.push(h); });
  const handHtml = me.hand.map(function(c, idx) { return cardTileHtml(c, 'hand', idx, meIdx, st, true); }).join('');
  const cmdBtn = rules.hasCmd ? ('\x3cbutton type="button" style="background:#f59e0b;color:#121216;font-size:10px;" onclick="castCommanderHuman()"\x3e👑 Cmd (' + ((me.cmd ? me.cmd.mv : 0) + me.cmdTax) + ')\x3c/button\x3e') : '';
  const nextLbl = arena.phase === 'Main 1' ? 'Combat ⚔️' : (arena.phase === 'Combat' ? 'Main 2 ⏭' : 'End Turn ⏭');
  box.innerHTML = '\x3cdiv style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;"\x3e\x3cb style="color:#f59e0b;font-size:11px;"\x3e' + rules.fmt.toUpperCase() + ' • T' + arena.turn + ' • ' + arena.phase + ' • Mana: ' + countAvailMana(meIdx) + '\x3c/b\x3e\x3cdiv style="display:flex;gap:4px;"\x3e\x3cbutton type="button" style="background:' + (arena.holdPriority ? '#f59e0b' : '#282834') + ';color:' + (arena.holdPriority ? '#121216' : '#fff') + ';font-size:10px;padding:4px 6px;" onclick="arena.holdPriority=!arena.holdPriority;renderArenaBoard()"\x3e⏸ Hold\x3c/button\x3e\x3cbutton type="button" style="background:#ef4444;font-size:10px;padding:4px 7px;" onclick="closeArena()"\x3e✕\x3c/button\x3e\x3c/div\x3e\x3c/div\x3e'
    + '\x3cdiv style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:5px;"\x3e' + plates + '\x3c/div\x3e'
    + '\x3cdiv style="background:#181820;border:1px solid #2e2e3a;border-radius:8px;padding:4px;margin-bottom:5px;"\x3e\x3cdiv style="display:flex;gap:4px;margin-bottom:4px;"\x3e' + oppTabs + '\x3c/div\x3e\x3cdiv style="display:flex;gap:5px;overflow-x:auto;min-height:76px;align-items:center;"\x3e' + oppCards + '\x3c/div\x3e\x3c/div\x3e'
    + stackBar + '\x3cdiv style="background:#121216;border:1px solid ' + (st.color || '#2e2e3a') + ';border-radius:8px;padding:5px;margin-bottom:5px;"\x3e'
    + '\x3cdiv style="font-size:9px;color:#9ca3af;margin-bottom:3px;"\x3eCREATURES &amp; PW (1-Tap View • 2-Tap Activate)\x3c/div\x3e\x3cdiv style="display:flex;gap:5px;overflow-x:auto;min-height:76px;margin-bottom:5px;"\x3e' + (frontRow.join('') || '\x3cspan style="font-size:10px;color:#52525b;"\x3eNo creatures\x3c/span\x3e') + '\x3c/div\x3e'
    + '\x3cdiv style="font-size:9px;color:#9ca3af;margin-bottom:3px;"\x3eLANDS &amp; ARTIFACTS\x3c/div\x3e\x3cdiv style="display:flex;gap:5px;overflow-x:auto;min-height:76px;"\x3e' + (backRow.join('') || '\x3cspan style="font-size:10px;color:#52525b;"\x3eNo lands/artifacts\x3c/span\x3e') + '\x3c/div\x3e\x3c/div\x3e'
    + '\x3cdiv style="font-size:9px;color:#9ca3af;margin-bottom:2px;"\x3eHAND (' + me.hand.length + '/7 • 1-Tap View • Drag Up / 2-Tap Play)\x3c/div\x3e\x3cdiv style="display:flex;gap:5px;overflow-x:auto;padding:3px 2px 6px;margin-bottom:5px;"\x3e' + (handHtml || '\x3cspan style="font-size:11px;color:#71717a;"\x3eEmpty hand\x3c/span\x3e') + '\x3c/div\x3e'
    + '\x3cdiv class="bar"\x3e\x3cselect onchange="activeCounterType=this.value" style="padding:4px;font-size:10px;"\x3e\x3coption value="activate"\x3e2-Tap: Activate\x3c/option\x3e\x3coption value="counters"\x3e2-Tap: +1/+1\x3c/option\x3e\x3coption value="minusCnt"\x3e2-Tap: -1/-1\x3c/option\x3e\x3coption value="shieldCnt"\x3e2-Tap: Shield\x3c/option\x3e\x3c/select\x3e'
    + cmdBtn + '\x3cbutton type="button" style="background:#ef4444;font-size:10px;" onclick="humanAttackTarget()"\x3e⚔️ Attack\x3c/button\x3e'
    + '\x3cbutton type="button" style="background:#10b981;color:#121216;font-size:10px;" onclick="advancePhaseOrEnd()"\x3e' + nextLbl + '\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv style="background:#121216;padding:5px;border-radius:8px;max-height:68px;overflow-y:auto;font-size:10px;color:#d4d4d8;"\x3e' + arena.log.join('\x3cbr/\x3e') + '\x3c/div\x3e';
}



