let activeCounterType = 'counters', activeEmote = '';
function openArena() {
  const m = document.getElementById('arenaModal'); if (!m) return;
  m.classList.remove('hide');
  if (!arena.active) renderArenaLobby(); else renderArenaBoard();
}
function closeArena() { const m = document.getElementById('arenaModal'); if (m) m.classList.add('hide'); }
function renderArenaLobby() {
  const box = document.getElementById('arenaBody'), pName = (state.profile && state.profile.name) || 'Player 1';
  const myDecks = Object.keys(state.decks || {}).map(function(k) { return '<option value="deck:' + k + '">My Deck: ' + k + ' (' + formatDeckXpBadge(k) + ')</option>'; }).join('');
  const shDecks = Object.keys(state.sharedPools || {}).map(function(k) { return '<option value="shared:' + k + '">Shared: ' + k + '</option>'; }).join('');
  const deckOpts = '<option value="random">Random Commander Deck</option>' + myDecks + shDecks
    + '<option value="precon_tokens">Precon: Selesnya Tokens (WG)</option>'
    + '<option value="precon_aristocrats">Precon: Orzhov Aristocrats (WB)</option>'
    + '<option value="precon_spells">Precon: Izzet Spellslinger (UR)</option>';
  const presets = [{ n: pName, r: 'human', d: 'deck:' + state.curDeck }, { n: 'Seat 2', r: 'tuned', d: 'precon_aristocrats' }, { n: 'Seat 3', r: 'ruthless', d: 'precon_spells' }, { n: 'Seat 4', r: 'casual', d: 'precon_tokens' }];
  const rows = presets.map(function(s, i) {
    return '<div style="background:#1c1c24;border:1px solid #2e2e3a;border-radius:10px;padding:7px;margin-bottom:6px;">'
      + '<div class="bar" style="margin-bottom:5px;"><input id="sName' + i + '" value="' + s.n + '" />'
      + '<select id="sRole' + i + '" style="flex:0 0 120px;"><option value="human"' + (s.r === 'human' ? ' selected' : '') + '>👤 Human</option><option value="casual"' + (s.r === 'casual' ? ' selected' : '') + '>🤖 Casual</option><option value="tuned"' + (s.r === 'tuned' ? ' selected' : '') + '>🤖 Tuned</option><option value="ruthless"' + (s.r === 'ruthless' ? ' selected' : '') + '>🤖 Ruthless</option></select></div>'
      + '<select id="sDeck' + i + '" style="width:100%;">' + deckOpts.replace('value="' + s.d + '"', 'value="' + s.d + '" selected') + '</select></div>';
  }).join('');
  box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><b style="color:#f59e0b;">⚔️ 4-Player Arena Lobby</b><button type="button" style="background:#ef4444;padding:5px 9px;" onclick="closeArena()">✕</button></div>'
    + '<div class="bar"><select id="fmtPreset"><option value="40">Commander (40 Life)</option><option value="25">Brawl (25 Life)</option><option value="20">60-Card FFA (20 Life)</option><option value="30">2HG 2v2 Teams (30 Life)</option></select></div>'
    + '<div style="background:#1c1c24;padding:8px;border-radius:10px;margin-bottom:8px;font-size:11px;display:grid;grid-template-columns:1fr 1fr;gap:4px;">'
    + '<label><input type="checkbox" id="optAudio" checked /> 🔊 Audio &amp; Haptics</label>'
    + '<label><input type="checkbox" id="optXp" checked /> 🏆 XP, Trophies &amp; W/L</label>'
    + '<label><input type="checkbox" id="optTelem" checked /> 📊 Card MVP Telemetry</label>'
    + '<label><input type="checkbox" id="optMull" checked /> 🃏 Free 1st Mulligan</label></div>' + rows
    + '<div class="bar"><button type="button" style="flex:2;background:#10b981;color:#121216;" onclick="startArenaMatch()">Start Match</button><button type="button" style="flex:1;background:#3b82f6;" onclick="runSpeedSim(100)">Sim 100</button></div>'
    + '<div class="bar" style="margin-bottom:0;"><input id="roomCodeIn" placeholder="Paste Room Code to join..." /><button type="button" style="background:#282834;" onclick="importRoomCode()">Join</button></div>';
}
function startArenaMatch() {
  const fmt = document.getElementById('fmtPreset'), startLife = parseInt((fmt && fmt.value) || '40', 10);
  const opts = { audio: Boolean((document.getElementById('optAudio') || {}).checked), xp: Boolean((document.getElementById('optXp') || {}).checked), telem: Boolean((document.getElementById('optTelem') || {}).checked), mull: Boolean((document.getElementById('optMull') || {}).checked), thg: startLife === 30 };
  arena = { active: true, turn: 1, seat: 0, phase: 'Main 1', curtain: false, xpAwarded: false, winReason: 'life', inspectMode: false, opts: opts, players: new Array(), log: new Array(), targetSeat: 1, scryCards: new Array() };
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
  if (navigator.share) navigator.share({ title: 'DeckForge Arena', text: code }).catch(function() {});
  if (navigator.clipboard) navigator.clipboard.writeText(code).then(function() { alert('Room Code copied!'); });
}
function importRoomCode() {
  try { arena = JSON.parse(decodeURIComponent(escape(atob((document.getElementById('roomCodeIn') || {}).value.trim())))); arena.curtain = false; renderArenaBoard(); } catch (e) { alert('Invalid Room Code.'); }
}
function renderArenaBoard() {
  const box = document.getElementById('arenaBody'), cur = arena.players.at(arena.seat);
  const alive = arena.players.filter(function(p) { return !p.dead; });
  if (alive.length === 1) {
    const wIdx = arena.players.indexOf(alive.at(0)), xpTxt = awardPodXp(wIdx);
    box.innerHTML = '<div style="text-align:center;padding:20px;background:#1c1c24;border-radius:12px;"><div style="font-size:26px;">🏆</div><h3>' + alive.at(0).name + ' Wins!</h3>'
      + '<div style="color:#a78bfa;font-size:12px;">' + alive.at(0).deckName + ' • ' + alive.at(0).plate.bracket + ' [' + alive.at(0).plate.ci + ']</div>'
      + '<div style="color:#10b981;font-weight:bold;font-size:12px;margin:6px 0 12px;">' + xpTxt + '</div>'
      + '<button onclick="arena.active=false;renderArenaLobby()">New Pod</button> <button style="background:#282834;" onclick="closeArena()">Exit</button></div>';
    return;
  }
  if (arena.curtain) {
    box.innerHTML = '<div style="text-align:center;padding:30px 12px;background:#1c1c24;border-radius:12px;"><div style="font-size:12px;color:#a78bfa;">PASS DEVICE TO</div><h3 style="margin:6px 0;">' + cur.name + '</h3><button style="background:#10b981;color:#121216;" onclick="arena.curtain=false;renderArenaBoard()">Reveal Hand</button></div>';
    return;
  }
  let topThreat = 0, threatSeat = -1;
  arena.players.forEach(function(p, i) { const th = calcSeatThreat(p); if (Math.max(th, topThreat) === th && th !== topThreat) { topThreat = th; threatSeat = i; } });
  const plates = arena.players.map(function(p, i) {
    const isTgt = i === arena.targetSeat && i !== arena.seat && !p.dead, shk = p.hitFlash ? ' anim-shake' : ''; p.hitFlash = false;
    const act = i === arena.seat ? 'border-color:#10b981;' : (isTgt ? 'border-color:#ef4444;' : '');
    const cMatrix = Object.keys(p.cmdDmg).map(function(s) { return 'P' + (parseInt(s, 10) + 1) + ':' + p.cmdDmg[s]; }).join(' ');
    return '<div class="' + shk + '" onclick="if(' + i + '!==arena.seat&&!arena.players[' + i + '].dead){arena.targetSeat=' + i + ';renderArenaBoard();}" style="background:#1c1c24;border:1px solid #2e2e3a;' + act + 'border-radius:8px;padding:6px;cursor:pointer;opacity:' + (p.dead ? '.4' : '1') + ';">'
      + '<div style="display:flex;justify-content:space-between;font-size:11px;font-weight:bold;"><span>' + (i === threatSeat ? '🔥' : '') + (isTgt ? '🎯' : '') + p.name + '</span><span style="color:#10b981;">❤️' + p.life + (p.poison ? ' ☠️' + p.poison : '') + '</span></div>'
      + '<div style="font-size:9px;color:#a78bfa;">' + (p.isHuman ? '👤 HUMAN' : '🤖 ' + p.aiLevel.toUpperCase()) + ' • ' + p.plate.bracket + ' [' + p.plate.ci + ']</div>'
      + '<div style="font-size:9px;color:#f59e0b;">' + formatDeckXpBadge(p.deckName) + (cMatrix ? ' • Cmd[' + cMatrix + ']' : '') + '</div></div>';
  }).join('');
  const st = (state.deckStyles || {})[cur.deckName] || {};
  const bfBg = st.playmat ? ('background:linear-gradient(rgba(18,18,22,.82),rgba(18,18,22,.88)),url(' + st.playmat + ') center/cover;') : 'background:#121216;';
  const bfHtml = cur.bf.map(function(c, idx) {
    const net = c.counters - (c.minusCnt || 0), stat = c.isPw ? (' [L:' + c.loyalty + ']') : (c.isCreature ? (' (' + (c.pow + net + c.tempPow) + '/' + (c.tgh + net + c.tempTgh) + ')') : '');
    const tags = (net ? ' +' + net : '') + (c.chargeCnt ? ' ⚡' + c.chargeCnt : '') + (c.shieldCnt ? ' 🛡️' + c.shieldCnt : '');
    const cls = (c.tapped ? ' tapped-card' : '') + (c.popAnim ? ' anim-pop' : ''); c.popAnim = false;
    return '<button type="button" class="' + cls + '" style="background:#312e81;font-size:10px;padding:5px 7px;margin:2px;" onclick="handleBfTap(' + idx + ')">' + c.name + stat + tags + '</button>';
  }).join('');
  const handHtml = cur.hand.map(function(c, idx) { return '<button type="button" style="background:#1c1c24;border:1px solid ' + (st.color || '#8b5cf6') + ';font-size:10px;padding:5px 7px;margin:2px;" onclick="handleHandTap(' + idx + ')">' + c.name + ' (' + c.mv + ')</button>'; }).join('');
  const scryBar = arena.scryCards.length ? ('<div style="background:#282834;padding:6px;border-radius:8px;margin-bottom:6px;font-size:11px;">🔮 Scry: <b>' + arena.scryCards.at(0).name + '</b> <button style="padding:2px 6px;font-size:10px;background:#10b981;color:#121216;" onclick="cur.lib.push(arena.scryCards.shift());renderArenaBoard()">Top</button> <button style="padding:2px 6px;font-size:10px;background:#ef4444;" onclick="cur.lib.unshift(arena.scryCards.shift());renderArenaBoard()">Bottom</button></div>') : '';
  const mullBtn = arena.opts.mull && arena.turn === 1 && !cur.mullUsed ? '<button type="button" style="background:#282834;font-size:10px;padding:4px 7px;" onclick="doFreeMulligan()">🃏 Mulligan</button>' : '';
  box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><b style="color:#f59e0b;">Turn ' + arena.turn + ' • Mana: ' + countAvailMana(arena.seat) + '</b><div>' + mullBtn + ' <button type="button" style="background:' + (arena.inspectMode ? '#3b82f6' : '#282834') + ';font-size:10px;padding:4px 7px;" onclick="arena.inspectMode=!arena.inspectMode;renderArenaBoard()">🔍 ' + (arena.inspectMode ? 'Inspect ON' : 'Inspect') + '</button> <button type="button" style="background:#ef4444;font-size:10px;padding:4px 8px;" onclick="closeArena()">✕</button></div></div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:6px;">' + plates + '</div>' + scryBar
    + '<div class="bar" style="margin-bottom:4px;"><select onchange="activeCounterType=this.value" style="padding:4px;font-size:11px;"><option value="counters">Tap Perm: +1/+1</option><option value="minusCnt">Tap Perm: -1/-1</option><option value="chargeCnt">Tap Perm: Charge</option><option value="shieldCnt">Tap Perm: Shield</option></select>'
    + '<button type="button" style="background:#282834;font-size:10px;padding:4px 7px;" onclick="createArenaToken(arena.seat,\'Custom\',2,2,\'\');renderArenaBoard()">+Token</button>'
    + '<button type="button" style="background:#282834;font-size:10px;padding:4px 7px;" onclick="activeEmote=\'💬 In Response!\';arenaLog(cur.name+\': In Response!\');renderArenaBoard()">💬 Emote</button></div>'
    + '<div style="' + bfBg + 'padding:6px;border-radius:8px;margin-bottom:6px;min-height:44px;border:1px solid ' + (st.color || '#2e2e3a') + ';">' + (bfHtml || '<span style="font-size:11px;color:#71717a;">Empty battlefield</span>') + '</div>'
    + '<div style="margin-bottom:6px;">' + (handHtml || '<span style="font-size:11px;color:#71717a;">Empty hand</span>') + '</div>'
        + '<div class="bar"><button type="button" style="background:#f59e0b;color:#121216;font-size:11px;" onclick="castCommanderHuman()">👑 Cmd (' + ((cur.cmd ? cur.cmd.mv : 0) + cur.cmdTax) + ')</button>'
    + '<button type="button" style="background:#ef4444;font-size:11px;" onclick="humanAttackTarget()">⚔️ Attack</button>'
    + '<button type="button" style="background:#3b82f6;font-size:11px;" onclick="shareRoomCode()">Share</button>'
    + '<button type="button" style="background:#10b981;color:#121216;font-size:11px;" onclick="cur.playedLand=false;advanceToPlayableSeat(true)">End ⏭</button></div>'
    + '<div style="background:#121216;padding:6px;border-radius:8px;max-height:90px;overflow-y:auto;font-size:10px;color:#d4d4d8;">'
    + (activeEmote ? '<div style="color:#f59e0b;font-weight:bold;margin-bottom:3px;">' + activeEmote + '</div>' : '')
    + arena.log.join('<br/>') + '</div>';
}
