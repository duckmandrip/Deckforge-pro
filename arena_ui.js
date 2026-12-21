let activeCounterType = 'counters', activeEmote = '';
function openArena() {
  const m = document.getElementById('arenaModal'); if (!m) return;
  m.classList.remove('hide');
  if (!arena.active) renderArenaLobby(); else renderArenaBoard();
}
function closeArena() { const m = document.getElementById('arenaModal'); if (m) m.classList.add('hide'); }
function renderArenaLobby() {
  const box = document.getElementById('arenaBody'), pName = (state.profile && state.profile.name) || 'Player 1';
  const myDecks = Object.keys(state.decks || {}).map(function(k) { return '\x3coption value="deck:' + k + '"\x3eMy Deck: ' + k + ' (' + formatDeckXpBadge(k) + ')\x3c/option\x3e'; }).join('');
  const shDecks = Object.keys(state.sharedPools || {}).map(function(k) { return '\x3coption value="shared:' + k + '"\x3eShared: ' + k + '\x3c/option\x3e'; }).join('');
  const deckOpts = '\x3coption value="random"\x3eRandom Commander Deck\x3c/option\x3e' + myDecks + shDecks
    + '\x3coption value="precon_tokens"\x3ePrecon: Selesnya Tokens (WG)\x3c/option\x3e'
    + '\x3coption value="precon_aristocrats"\x3ePrecon: Orzhov Aristocrats (WB)\x3c/option\x3e'
    + '\x3coption value="precon_spells"\x3ePrecon: Izzet Spellslinger (UR)\x3c/option\x3e';
  const presets = [{ n: pName, r: 'human', d: 'deck:' + state.curDeck }, { n: 'Seat 2', r: 'tuned', d: 'precon_aristocrats' }, { n: 'Seat 3', r: 'ruthless', d: 'precon_spells' }, { n: 'Seat 4', r: 'casual', d: 'precon_tokens' }];
  const rows = presets.map(function(s, i) {
    return '\x3cdiv style="background:#1c1c24;border:1px solid #2e2e3a;border-radius:10px;padding:7px;margin-bottom:6px;"\x3e'
      + '\x3cdiv class="bar" style="margin-bottom:5px;"\x3e\x3cinput id="sName' + i + '" value="' + s.n + '" /\x3e'
      + '\x3cselect id="sRole' + i + '" style="flex:0 0 120px;"\x3e\x3coption value="human"' + (s.r === 'human' ? ' selected' : '') + '\x3e👤 Human\x3c/option\x3e\x3coption value="casual"' + (s.r === 'casual' ? ' selected' : '') + '\x3e🤖 Casual\x3c/option\x3e\x3coption value="tuned"' + (s.r === 'tuned' ? ' selected' : '') + '\x3e🤖 Tuned\x3c/option\x3e\x3coption value="ruthless"' + (s.r === 'ruthless' ? ' selected' : '') + '\x3e🤖 Ruthless\x3c/option\x3e\x3c/select\x3e\x3c/div\x3e'
      + '\x3cselect id="sDeck' + i + '" style="width:100%;"\x3e' + deckOpts.replace('value="' + s.d + '"', 'value="' + s.d + '" selected') + '\x3c/select\x3e\x3c/div\x3e';
  }).join('');
  box.innerHTML = '\x3cdiv style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"\x3e\x3cb style="color:#f59e0b;"\x3e⚔️ 4-Player Arena Lobby\x3c/b\x3e\x3cbutton type="button" style="background:#ef4444;padding:5px 9px;" onclick="closeArena()"\x3e✕\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv class="bar"\x3e\x3cselect id="fmtPreset"\x3e\x3coption value="40"\x3eCommander (40 Life)\x3c/option\x3e\x3coption value="25"\x3eBrawl (25 Life)\x3c/option\x3e\x3coption value="20"\x3e60-Card FFA (20 Life)\x3c/option\x3e\x3coption value="30"\x3e2HG 2v2 Teams (30 Life)\x3c/option\x3e\x3c/select\x3e\x3c/div\x3e'
    + '\x3cdiv style="background:#1c1c24;padding:8px;border-radius:10px;margin-bottom:8px;font-size:11px;display:grid;grid-template-columns:1fr 1fr;gap:4px;"\x3e'
    + '\x3clabel\x3e\x3cinput type="checkbox" id="optAudio" checked /\x3e 🔊 Audio &amp; Haptics\x3c/label\x3e'
    + '\x3clabel\x3e\x3cinput type="checkbox" id="optXp" checked /\x3e 🏆 XP, Trophies &amp; W/L\x3c/label\x3e'
    + '\x3clabel\x3e\x3cinput type="checkbox" id="optTelem" checked /\x3e 📊 Card MVP Telemetry\x3c/label\x3e'
    + '\x3clabel\x3e\x3cinput type="checkbox" id="optMull" checked /\x3e 🃏 Free 1st Mulligan\x3c/label\x3e\x3c/div\x3e' + rows
    + '\x3cdiv class="bar"\x3e\x3cbutton type="button" style="flex:2;background:#10b981;color:#121216;" onclick="startArenaMatch()"\x3eStart Match\x3c/button\x3e\x3cbutton type="button" style="flex:1;background:#3b82f6;" onclick="runSpeedSim(100)"\x3eSim 100\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv class="bar" style="margin-bottom:0;"\x3e\x3cinput id="roomCodeIn" placeholder="Paste Room Code to join..." /\x3e\x3cbutton type="button" style="background:#282834;" onclick="importRoomCode()"\x3eJoin\x3c/button\x3e\x3c/div\x3e';
}
function startArenaMatch() {
  const fmt = document.getElementById('fmtPreset'), startLife = parseInt((fmt && fmt.value) || '40', 10);
  const opts = { audio: Boolean((document.getElementById('optAudio') || {}).checked), xp: Boolean((document.getElementById('optXp') || {}).checked), telem: Boolean((document.getElementById('optTelem') || {}).checked), mull: Boolean((document.getElementById('optMull') || {}).checked), thg: startLife === 30 };
  arena = { active: true, turn: 1, seat: 0, phase: 'Main 1', curtain: false, xpAwarded: false, winReason: 'life', inspectMode: false, opts: opts, players: new Array(), log: new Array(), targetSeat: 1, scryCards: new Array() };
  if (typeof playArenaFx === 'function') playArenaFx('cast');
  for (let i = 0; i !== 4; i++) {
    const nm = (document.getElementById('sName' + i) || {}).value.trim() || ('Seat ' + (i + 1));
    const role = (document.getElementById('sRole' + i) || {}).value || 'tuned';
    const dKey = (document.getElementById('sDeck' + i) || {}).value || 'random';
    const built = buildPodDeck(dKey);
    arena.players.push({ name: nm, isHuman: role === 'human', aiLevel: role === 'human' ? '' : role, deckName: built.name, plate: built.plate, cmd: built.cmd, cmdTax: 0, cmdOnBf: false, life: startLife, poison: 0, dead: false, cmdDmg: {}, lib: built.lib, hand: new Array(), bf: new Array(), gy: new Array(), floatMana: 0, mullUsed: false });
    drawArenaCards(i, 7);
  }
  arenaLog('⚔️ Match started (' + startLife + ' life)!');
  advanceToPlayableSeat(false);
}
function endHumanTurn() {
  const p = arena.players.at(arena.seat); if (p) p.playedLand = false;
  if (typeof playArenaFx === 'function') playArenaFx('draw');
  advanceToPlayableSeat(true);
}
function advanceToPlayableSeat(stepNext) {
  let guard = 0;
  while (guard !== 16) {
    guard++;
    if (arena.players.filter(function(p) { return !p.dead; }).length === 1) { renderArenaBoard(); return; }
    if (stepNext) { arena.seat = (arena.seat + 1) % 4; if (arena.seat === 0) arena.turn++; }
    stepNext = true;
    const cur = arena.players.at(arena.seat); if (cur.dead) continue;
    if (!cur.isHuman) { runAiTurn(arena.seat); continue; }
    cur.bf.forEach(function(c) { c.tapped = false; c.sick = false; c.tempPow = 0; c.tempTgh = 0; });
    if (arena.turn !== 1 || arena.seat !== 0) drawArenaCards(arena.seat, 1);
    arena.targetSeat = arena.players.findIndex(function(p, i) { return i !== arena.seat && !p.dead && (!arena.opts.thg || (i % 2) !== (arena.seat % 2)); });
    arena.curtain = arena.players.filter(function(p) { return p.isHuman && !p.dead; }).length !== 1;
    break;
  }
  renderArenaBoard();
}
function handleHandTap(hIdx) {
  const p = arena.players.at(arena.seat), c = p.hand.at(hIdx); if (!c) return;
  if (arena.inspectMode) return inspectArenaCard(c);
  if (c.isLand) {
    if (p.playedLand) return alert('Already played a land this turn!');
    p.playedLand = true; p.hand.splice(hIdx, 1); p.bf.push(c);
    arenaLog('🏔️ ' + p.name + ' plays ' + c.name + '.'); fireTriggers(arena.seat, 'landfall', c);
  } else {
    if (c.mv !== Math.min(c.mv, countAvailMana(arena.seat))) return alert('Need ' + c.mv + ' mana.');
    tapManaForCost(arena.seat, c.mv); p.hand.splice(hIdx, 1); resolveArenaSpell(arena.seat, c);
  }
  renderArenaBoard();
}
function handleBfTap(idx) {
  const p = arena.players.at(arena.seat), c = p.bf.at(idx); if (!c) return;
  if (arena.inspectMode) return inspectArenaCard(c);
  if (c.isPw) { c.loyalty++; drawArenaCards(arena.seat, 1); arenaLog('✨ ' + c.name + ' +1 Loyalty -> draw 1'); }
  else { c[activeCounterType] = (c[activeCounterType] || 0) + 1; c.popAnim = true; }
  if (typeof playArenaFx === 'function') playArenaFx('cast');
  renderArenaBoard();
}
function doFreeMulligan() {
  const p = arena.players.at(arena.seat); if (!p || p.mullUsed) return;
  p.mullUsed = true; p.lib = shuffleArr(p.lib.concat(p.hand)); p.hand = new Array();
  drawArenaCards(arena.seat, 7); arenaLog('🃏 ' + p.name + ' takes free mulligan.'); renderArenaBoard();
}
function castCommanderHuman() {
  const p = arena.players.at(arena.seat); if (!p.cmd || p.cmdOnBf) return;
  const cost = p.cmd.mv + p.cmdTax;
  if (cost !== Math.min(cost, countAvailMana(arena.seat))) return alert('Need ' + cost + ' mana.');
  tapManaForCost(arena.seat, cost); p.cmdTax += 2; p.cmdOnBf = true;
  const copy = makeArenaCard(p.cmd, true); p.bf.push(copy);
  arenaLog('👑 ' + p.name + ' casts ' + copy.name + '.'); fireTriggers(arena.seat, 'etb', copy); renderArenaBoard();
}
function humanAttackTarget() {
  const p = arena.players.at(arena.seat), atks = p.bf.filter(function(c) { return c.isCreature && !c.tapped && !c.sick; });
  if (!atks.length) return alert('No ready creatures!');
  if (arena.targetSeat !== -1) resolveCombat(arena.seat, arena.targetSeat, atks, {});
  renderArenaBoard();
}
function shareRoomCode() {
  const code = btoa(unescape(encodeURIComponent(JSON.stringify(arena))));
  if (navigator.clipboard) navigator.clipboard.writeText(code).catch(function() {});
  const box = document.getElementById('roomCodeOut'), inp = document.getElementById('roomCodeVal');
  if (box && inp) { box.classList.remove('hide'); inp.value = code; inp.select(); }
}
function importRoomCode() {
  try { arena = JSON.parse(decodeURIComponent(escape(atob((document.getElementById('roomCodeIn') || {}).value.trim())))); arena.curtain = false; renderArenaBoard(); } catch (e) { alert('Invalid Room Code.'); }
}
function hideRoomBox() { const b = document.getElementById('roomCodeOut'); if (b) b.classList.add('hide'); }
function cardTileHtml(c, fnCall, st, isHand) {
  const net = c.counters - (c.minusCnt || 0), stat = c.isPw ? ('L:' + c.loyalty) : (c.isCreature ? ((c.pow + net + c.tempPow) + '/' + (c.tgh + net + c.tempTgh)) : (isHand ? (c.mv + ' MV') : ''));
  const tags = (net ? ' +' + net : '') + (c.chargeCnt ? ' ⚡' + c.chargeCnt : '') + (c.shieldCnt ? ' 🛡️' + c.shieldCnt : '');
  const cls = (c.tapped ? ' tapped-card' : '') + (c.popAnim ? ' anim-pop' : ''); c.popAnim = false;
  const bdr = st.color || '#8b5cf6', slvBg = st.sleeve ? ('background:url(' + st.sleeve + ') center/cover;') : ('background:#1c1c24;');
  const art = (c.img || c.art) ? ('\x3cimg src="' + (c.img || c.art) + '" style="width:100%;height:78px;object-fit:cover;border-radius:4px;display:block;" /\x3e') : ('\x3cdiv style="height:78px;display:flex;align-items:center;justify-content:center;font-size:10px;padding:3px;color:#e4e4e7;"\x3e' + c.name + '\x3c/div\x3e');
  return '\x3cdiv class="' + cls + '" onclick="' + fnCall + '" style="flex:0 0 74px;width:74px;' + slvBg + 'border:2px solid ' + bdr + ';border-radius:7px;padding:3px;cursor:pointer;position:relative;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.6);"\x3e'
    + art + '\x3cdiv style="font-size:8px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:rgba(18,18,22,.85);margin-top:2px;padding:1px 2px;border-radius:3px;"\x3e' + c.name + '\x3c/div\x3e'
    + (stat || tags ? '\x3cdiv style="font-size:8px;color:#f59e0b;font-weight:bold;background:rgba(18,18,22,.9);border-radius:3px;margin-top:1px;"\x3e' + stat + tags + '\x3c/div\x3e' : '') + '\x3c/div\x3e';
}
function renderArenaBoard() {
  const box = document.getElementById('arenaBody'), cur = arena.players.at(arena.seat);
  const alive = arena.players.filter(function(p) { return !p.dead; });
  if (alive.length === 1) {
    const wIdx = arena.players.indexOf(alive.at(0)), xpTxt = awardPodXp(wIdx);
    box.innerHTML = '\x3cdiv style="text-align:center;padding:20px;background:#1c1c24;border-radius:12px;"\x3e\x3cdiv style="font-size:26px;"\x3e🏆\x3c/div\x3e\x3ch3\x3e' + alive.at(0).name + ' Wins!\x3c/h3\x3e'
      + '\x3cdiv style="color:#a78bfa;font-size:12px;"\x3e' + alive.at(0).deckName + ' • ' + alive.at(0).plate.bracket + ' [' + alive.at(0).plate.ci + ']\x3c/div\x3e'
      + '\x3cdiv style="color:#10b981;font-weight:bold;font-size:12px;margin:6px 0 12px;"\x3e' + xpTxt + '\x3c/div\x3e'
      + '\x3cbutton onclick="arena.active=false;renderArenaLobby()"\x3eNew Pod\x3c/button\x3e \x3cbutton style="background:#282834;" onclick="closeArena()"\x3eExit\x3c/button\x3e\x3c/div\x3e';
    return;
  }
  if (arena.curtain) {
    box.innerHTML = '\x3cdiv style="text-align:center;padding:30px 12px;background:#1c1c24;border-radius:12px;"\x3e\x3cdiv style="font-size:12px;color:#a78bfa;"\x3ePASS DEVICE TO\x3c/div\x3e\x3ch3 style="margin:6px 0;"\x3e' + cur.name + '\x3c/h3\x3e\x3cbutton style="background:#10b981;color:#121216;" onclick="arena.curtain=false;renderArenaBoard()"\x3eReveal Hand\x3c/button\x3e\x3c/div\x3e';
    return;
  }
  renderArenaActive(box, cur);
}
function renderArenaActive(box, cur) {
  let topThreat = 0, threatSeat = -1;
  arena.players.forEach(function(p, i) { const th = calcSeatThreat(p); if (Math.max(th, topThreat) === th && th !== topThreat) { topThreat = th; threatSeat = i; } });
  const plates = arena.players.map(function(p, i) {
    const isTgt = i === arena.targetSeat && i !== arena.seat && !p.dead, shk = p.hitFlash ? ' anim-shake' : ''; p.hitFlash = false;
    const act = i === arena.seat ? 'border-color:#10b981;' : (isTgt ? 'border-color:#ef4444;' : '');
    const cMatrix = Object.keys(p.cmdDmg).map(function(s) { return 'P' + (parseInt(s, 10) + 1) + ':' + p.cmdDmg[s]; }).join(' ');
    return '\x3cdiv class="' + shk + '" onclick="if(' + i + '!==arena.seat&&!arena.players[' + i + '].dead){arena.targetSeat=' + i + ';renderArenaBoard();}" style="background:#1c1c24;border:1px solid #2e2e3a;' + act + 'border-radius:8px;padding:6px;cursor:pointer;opacity:' + (p.dead ? '.4' : '1') + ';"\x3e'
      + '\x3cdiv style="display:flex;justify-content:space-between;font-size:11px;font-weight:bold;"\x3e\x3cspan\x3e' + (i === threatSeat ? '🔥' : '') + (isTgt ? '🎯' : '') + p.name + '\x3c/span\x3e\x3cspan style="color:#10b981;"\x3e❤️' + p.life + (p.poison ? ' ☠️' + p.poison : '') + '\x3c/span\x3e\x3c/div\x3e'
      + '\x3cdiv style="font-size:9px;color:#a78bfa;"\x3e' + (p.isHuman ? '👤 HUMAN' : '🤖 ' + p.aiLevel.toUpperCase()) + ' • ' + p.plate.bracket + ' [' + p.plate.ci + '] • 🃏' + p.hand.length + '\x3c/div\x3e'
      + '\x3cdiv style="font-size:9px;color:#f59e0b;"\x3e' + formatDeckXpBadge(p.deckName) + (cMatrix ? ' • Cmd[' + cMatrix + ']' : '') + '\x3c/div\x3e\x3c/div\x3e';
  }).join('');
  const st = (state.deckStyles || {})[cur.deckName] || {}, matImg = st.playmat || (cur.cmd && cur.cmd.art) || '';
  const bfBg = matImg ? ('background:linear-gradient(rgba(18,18,22,.72),rgba(18,18,22,.82)),url(' + matImg + ') center/cover;') : 'background:#121216;';
  const bfHtml = cur.bf.map(function(c, idx) { return cardTileHtml(c, 'handleBfTap(' + idx + ')', st, false); }).join('');
  const handHtml = cur.hand.map(function(c, idx) { return cardTileHtml(c, 'handleHandTap(' + idx + ')', st, true); }).join('');
  const scryBar = arena.scryCards.length ? ('\x3cdiv style="background:#282834;padding:6px;border-radius:8px;margin-bottom:6px;font-size:11px;"\x3e🔮 Scry: \x3cb\x3e' + arena.scryCards.at(0).name + '\x3c/b\x3e \x3cbutton style="padding:2px 6px;font-size:10px;background:#10b981;color:#121216;" onclick="cur.lib.push(arena.scryCards.shift());renderArenaBoard()"\x3eTop\x3c/button\x3e \x3cbutton style="padding:2px 6px;font-size:10px;background:#ef4444;" onclick="cur.lib.unshift(arena.scryCards.shift());renderArenaBoard()"\x3eBottom\x3c/button\x3e\x3c/div\x3e') : '';
  const mullBtn = arena.opts.mull && arena.turn === 1 && !cur.mullUsed ? '\x3cbutton type="button" style="background:#282834;font-size:10px;padding:4px 7px;" onclick="doFreeMulligan()"\x3e🃏 Mulligan\x3c/button\x3e' : '';
  box.innerHTML = '\x3cdiv style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"\x3e\x3cb style="color:#f59e0b;"\x3eTurn ' + arena.turn + ' • Mana: ' + countAvailMana(arena.seat) + '\x3c/b\x3e\x3cdiv\x3e' + mullBtn + ' \x3cbutton type="button" style="background:' + (arena.inspectMode ? '#3b82f6' : '#282834') + ';font-size:10px;padding:4px 7px;" onclick="arena.inspectMode=!arena.inspectMode;renderArenaBoard()"\x3e🔍 ' + (arena.inspectMode ? 'Inspect ON' : 'Inspect') + '\x3c/button\x3e \x3cbutton type="button" style="background:#ef4444;font-size:10px;padding:4px 8px;" onclick="closeArena()"\x3e✕\x3c/button\x3e\x3c/div\x3e\x3c/div\x3e'
    + '\x3cdiv style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:6px;"\x3e' + plates + '\x3c/div\x3e' + scryBar
    + '\x3cdiv class="bar" style="margin-bottom:4px;"\x3e\x3cselect onchange="activeCounterType=this.value" style="padding:4px;font-size:11px;"\x3e\x3coption value="counters"\x3eTap Perm: +1/+1\x3c/option\x3e\x3coption value="minusCnt"\x3eTap Perm: -1/-1\x3c/option\x3e\x3coption value="chargeCnt"\x3eTap Perm: Charge\x3c/option\x3e\x3coption value="shieldCnt"\x3eTap Perm: Shield\x3c/option\x3e\x3c/select\x3e'
    + '\x3cbutton type="button" style="background:#282834;font-size:10px;padding:4px 7px;" onclick="createArenaToken(arena.seat,\'Custom\',2,2,\'\');renderArenaBoard()"\x3e+Token\x3c/button\x3e'
    + '\x3cbutton type="button" style="background:#282834;font-size:10px;padding:4px 7px;" onclick="activeEmote=\'💬 In Response!\';arenaLog(cur.name+\': In Response!\');renderArenaBoard()"\x3e💬 Emote\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv style="' + bfBg + 'display:flex;flex-wrap:wrap;gap:6px;padding:8px;border-radius:10px;margin-bottom:6px;min-height:92px;border:2px solid ' + (st.color || '#2e2e3a') + ';"\x3e' + (bfHtml || '\x3cspan style="font-size:11px;color:#9ca3af;"\x3eBattlefield (Playmat Active)\x3c/span\x3e') + '\x3c/div\x3e'
    + '\x3cdiv style="display:flex;gap:6px;overflow-x:auto;padding:4px 2px 8px;margin-bottom:6px;"\x3e' + (handHtml || '\x3cspan style="font-size:11px;color:#71717a;"\x3eEmpty hand\x3c/span\x3e') + '\x3c/div\x3e'
    + '\x3cdiv class="bar"\x3e\x3cbutton type="button" style="background:#f59e0b;color:#121216;font-size:11px;" onclick="castCommanderHuman()"\x3e👑 Cmd (' + ((cur.cmd ? cur.cmd.mv : 0) + cur.cmdTax) + ')\x3c/button\x3e'
    + '\x3cbutton type="button" style="background:#ef4444;font-size:11px;" onclick="humanAttackTarget()"\x3e⚔️ Attack\x3c/button\x3e'
    + '\x3cbutton type="button" style="background:#3b82f6;font-size:11px;" onclick="shareRoomCode()"\x3eShare\x3c/button\x3e'
    + '\x3cbutton type="button" style="background:#10b981;color:#121216;font-size:11px;" onclick="endHumanTurn()"\x3eEnd ⏭\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv id="roomCodeOut" class="bar hide" style="margin-bottom:6px;"\x3e\x3cinput id="roomCodeVal" readonly onclick="this.select()" /\x3e\x3cbutton type="button" style="background:#282834;font-size:10px;" onclick="hideRoomBox()"\x3eHide\x3c/button\x3e\x3c/div\x3e'
    + '\x3cdiv style="background:#121216;padding:6px;border-radius:8px;max-height:85px;overflow-y:auto;font-size:10px;color:#d4d4d8;"\x3e'
    + (activeEmote ? '\x3cdiv style="color:#f59e0b;font-weight:bold;margin-bottom:3px;"\x3e' + activeEmote + '\x3c/div\x3e' : '')
    + arena.log.join('\x3cbr/\x3e') + '\x3c/div\x3e';
}
