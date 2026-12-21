let audioCtx = null;
function playArenaFx(kind) {
  if (typeof arena !== 'undefined' && arena.opts && !arena.opts.audio) return;
  try {
    if (navigator.vibrate) navigator.vibrate(kind === 'hit' ? 45 : 18);
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.connect(g); g.connect(audioCtx.destination);
    const freq = { draw: 520, cast: 390, hit: 140, win: 680 }[kind] || 440;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    g.gain.setValueAtTime(0.06, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.16);
    osc.start(); osc.stop(audioCtx.currentTime + 0.16);
  } catch (e) {}
}
function getDeckRecord(deckName) {
  if (!state.deckStats) state.deckStats = {};
  if (!state.deckStats[deckName]) state.deckStats[deckName] = { wins: 0, losses: 0, xp: 0, level: 1, trophies: new Array(), mvp: '', casts: {} };
  return state.deckStats[deckName];
}
function calcDeckLevel(xp) {
  let lvl = 1, req = 100, rem = xp;
  while (rem === Math.max(rem, req)) { rem -= req; lvl++; req = Math.round(req * 1.25); }
  return { level: lvl, curXp: rem, nextXp: req };
}
function recordTelemetryCast(deckName, cardName) {
  if (!arena.opts || !arena.opts.telem || !state.decks[deckName]) return;
  const r = getDeckRecord(deckName);
  r.casts[cardName] = (r.casts[cardName] || 0) + 1;
  let best = '', top = 0;
  Object.keys(r.casts).forEach(function(k) { if (Math.max(r.casts[k], top) === r.casts[k] && r.casts[k] !== top) { top = r.casts[k]; best = k; } });
  r.mvp = best;
}
function awardPodXp(winnerIdx) {
  if (!arena.players || !arena.players.length || arena.xpAwarded) return '';
  arena.xpAwarded = true;
  playArenaFx('win');
  if (arena.opts && !arena.opts.xp) return 'Casual Pod (XP/WL Disabled)';
  const winP = arena.players.at(winnerIdx); if (!winP) return '';
  let earned = 80, upset = false;
  arena.players.forEach(function(p, i) {
    if (i === winnerIdx) return;
    earned += p.isHuman ? 90 : (p.aiLevel === 'ruthless' ? 75 : (p.aiLevel === 'tuned' ? 50 : 30));
    const brDiff = parseInt((p.plate.bracket || 'B2').slice(1), 10) - parseInt((winP.plate.bracket || 'B2').slice(1), 10);
    if (brDiff !== Math.min(brDiff, 0)) { earned += brDiff * 25; upset = true; }
    if (state.decks && state.decks[p.deckName]) { const lr = getDeckRecord(p.deckName); lr.losses++; lr.xp += p.isHuman ? 35 : 20; lr.level = calcDeckLevel(lr.xp).level; }
  });
  let badge = '+' + earned + ' XP';
  if (state.decks && state.decks[winP.deckName]) {
    const wr = getDeckRecord(winP.deckName), oldL = wr.level;
    wr.wins++; wr.xp += earned; wr.level = calcDeckLevel(wr.xp).level;
    const addT = function(t) { if (!wr.trophies.includes(t)) wr.trophies.push(t); };
    if (winP.life === Math.min(winP.life, 5)) addT('Comeback Kid');
    if (upset) addT('Giant Slayer');
    if (arena.winReason === 'cmd') addT('Commander Lethal');
    if (arena.winReason === 'poison') addT('Toxic Victory');
    badge += wr.level !== oldL ? (' • 🎉 LEVEL UP! Lv.' + wr.level) : (' • Lv.' + wr.level);
  }
  saveAndRender(); return badge;
}
function formatDeckXpBadge(deckName) {
  if (!state.decks || !state.decks[deckName]) return 'Precon / Guest';
  const r = getDeckRecord(deckName), p = calcDeckLevel(r.xp);
  return 'Lv.' + p.level + ' (' + r.wins + 'W-' + r.losses + 'L • ' + p.curXp + '/' + p.nextXp + ' XP)';
}
function toggleProfileBox() { const b = document.getElementById('profileBox'); if (b) b.classList.toggle('hide'); renderProfileBox(); }
function toggleDeckTools() { const b = document.getElementById('deckToolsBox'); if (b) b.classList.toggle('hide'); renderDeckTools(); }
function uploadCustomAsset(kind, inputEl) {
  const f = inputEl && inputEl.files && inputEl.files.at(0); if (!f) return;
  compressImgFile(f, kind === 'pfp' ? 160 : 420, function(dataUrl) {
    if (kind === 'pfp') state.profile.pfp = dataUrl;
    else { const st = state.deckStyles[state.curDeck] || (state.deckStyles[state.curDeck] = {}); st[kind] = dataUrl; }
    saveAndRender();
  });
}
function setSleeveColor(hex) { const st = state.deckStyles[state.curDeck] || (state.deckStyles[state.curDeck] = {}); st.color = hex; saveAndRender(); }
function renderProfileBox() {
  const box = document.getElementById('profileBox'); if (!box || box.classList.contains('hide')) return;
  const p = state.profile || { name: 'Player 1', pfp: '' };
  let totW = 0, totL = 0, topDeck = 'None', topLvl = 0;
  Object.keys(state.deckStats || {}).forEach(function(k) {
    const r = state.deckStats[k]; totW += r.wins || 0; totL += r.losses || 0;
    if (Math.max(r.level || 1, topLvl) === (r.level || 1)) { topLvl = r.level || 1; topDeck = k; }
  });
  const av = p.pfp ? '<img src="' + p.pfp + '" style="width:44px;height:44px;border-radius:50%;object-fit:cover;border:2px solid #8b5cf6;" />' : '<div style="width:44px;height:44px;border-radius:50%;background:#282834;display:flex;align-items:center;justify-content:center;">🧙</div>';
  box.innerHTML = '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">' + av + '<input value="' + p.name + '" onchange="state.profile.name=this.value;saveAndRender()" /><label style="background:#282834;padding:8px;border-radius:8px;font-size:11px;cursor:pointer;">PFP<input type="file" accept="image/*" class="hide" onchange="uploadCustomAsset(\'pfp\',this)" /></label></div>'
    + '<div style="font-size:11px;color:#d4d4d8;margin-bottom:8px;">Career Record: <b>' + totW + 'W-' + totL + 'L</b> • Top Deck: <b>' + topDeck + ' (Lv.' + topLvl + ')</b></div>'
    + '<div class="bar" style="margin-bottom:0;"><button type="button" style="background:#10b981;color:#121216;font-size:11px;" onclick="exportFullBackup()">💾 Backup .json</button><label style="background:#3b82f6;padding:8px 10px;border-radius:10px;font-size:11px;font-weight:bold;cursor:pointer;text-align:center;flex:1;">📂 Restore .json<input type="file" accept=".json" class="hide" onchange="importFullBackup(this)" /></label></div>';
}
function renderDeckTools() {
  const box = document.getElementById('deckToolsBox'); if (!box || box.classList.contains('hide')) return;
  const cols = ['#8b5cf6', '#ef4444', '#3b82f6', '#10b981', '#f59e0b'];
  const sw = cols.map(function(c) { return '<button type="button" style="background:' + c + ';width:26px;height:26px;padding:0;border-radius:6px;" onclick="setSleeveColor(\'' + c + '\')"></button>'; }).join('');
  box.innerHTML = '<div style="font-size:11px;color:#a78bfa;font-weight:bold;margin-bottom:6px;">SLEEVE COLOR &amp; CUSTOM ART</div>'
    + '<div class="bar">' + sw + '<label style="background:#282834;padding:6px 9px;border-radius:8px;font-size:11px;cursor:pointer;">🖼 Sleeve<input type="file" accept="image/*" class="hide" onchange="uploadCustomAsset(\'sleeve\',this)" /></label><label style="background:#282834;padding:6px 9px;border-radius:8px;font-size:11px;cursor:pointer;">🗺 Playmat<input type="file" accept="image/*" class="hide" onchange="uploadCustomAsset(\'playmat\',this)" /></label></div>';
}
function renderAppViews() {
  fillDropdown('deckSel', state.decks, state.curDeck);
  const isCon = (state.deckModes || {})[state.curDeck] === 'conceptual', mBtn = document.getElementById('deckModeBtn');
  if (mBtn) { mBtn.textContent = isCon ? 'Conceptual' : 'Built'; mBtn.style.background = isCon ? '#f59e0b' : '#10b981'; }
  const dList = state.decks[state.curDeck] || new Array(), cmdCard = dList.find(function(x) { return x.id === state.commanders[state.curDeck]; });
  document.getElementById('dCount').textContent = dList.reduce(function(s, x) { return s + x.count; }, 0);
  document.getElementById('dTotal').textContent = '$' + dList.reduce(function(s, x) { return s + x.price * x.count; }, 0).toFixed(2);
  const iss = validateCommanderDeck(dList, cmdCard), leg = document.getElementById('legalityBadge');
  if (leg) leg.innerHTML = iss.length ? ('<span style="color:#f59e0b;font-size:10px;" title="' + iss.join(', ') + '">⚠️ ' + iss.length + ' Issue</span>') : '<span style="color:#10b981;font-size:10px;">✅ Legal</span>';
  const rec = getDeckRecord(state.curDeck), prog = calcDeckLevel(rec.xp), pct = Math.min(100, Math.round((prog.curXp / prog.nextXp) * 100));
  const trp = rec.trophies.length ? (' • 🏆 ' + rec.trophies.join(', ')) : '';
  document.getElementById('deckXpBar').innerHTML = '<div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px;"><b style="color:#f59e0b;">Lv.' + prog.level + ' • ' + rec.wins + 'W-' + rec.losses + 'L</b><span>' + prog.curXp + '/' + prog.nextXp + ' XP' + trp + '</span></div><div style="height:5px;background:#282834;border-radius:3px;"><div style="height:100%;width:' + pct + '%;background:#f59e0b;border-radius:3px;"></div></div>';
  const st = (state.deckStyles || {})[state.curDeck] || {}, cmdBox = document.getElementById('cmdShowcase');
  if (cmdCard) { cmdBox.classList.remove('hide'); cmdBox.innerHTML = '<div class="cmd-banner" style="border-color:' + (st.color || '#f59e0b') + ';cursor:pointer;" onclick="openViewer(\'decks\',\'' + cmdCard.id + '\')"><img src="' + (st.playmat || cmdCard.art) + '" /><div class="cmd-info"><div style="font-size:10px;color:#f59e0b;font-weight:bold;">COMMANDER</div><div style="font-weight:bold;font-size:14px;">' + cmdCard.name + '</div></div></div>'; } else cmdBox.classList.add('hide');
  document.getElementById('dList').innerHTML = renderDeckGrouped(dList, isCon);
  if (typeof renderDeckStats === 'function') renderDeckStats();
  renderCollectionPane(); if (lastResults.length) renderSearch();
}
function renderCollectionPane() {
  const pane = document.getElementById('colMainPane'); if (!pane) return;
  document.getElementById('colTabMine').style.background = colScope === 'mine' ? '#8b5cf6' : '#282834';
  document.getElementById('colTabShared').style.background = colScope === 'shared' ? '#3b82f6' : '#282834';
  if (colScope === 'shared') {
    const sList = (state.sharedPools || {})[state.curShared] || new Array();
    const rows = sList.map(function(x) { return '<div class="row"><div style="flex:1;cursor:pointer;" onclick="openViewer(\'shared\',\'' + x.id + '\')"><b>' + x.count + 'x ' + x.name + '</b></div><button style="background:#282834;padding:4px 7px;font-size:11px;" onclick="pushCardToDeck(state.sharedPools[state.curShared].find(c=>c.id===\'' + x.id + '\'));saveAndRender()">+Deck</button></div>'; }).join('');
    pane.innerHTML = '<div class="bar"><select id="sharedSel" onchange="switchItem(\'shared\',this.value)"></select><button style="background:#ef4444;" onclick="delContainer(\'shared\')">Del</button></div>'
      + '<div class="bar"><input id="sharedPackIn" placeholder="Paste Friend Share Code..." /><button style="background:#3b82f6;" onclick="importSharedPack()">Add Pack</button></div>'
      + '<div style="font-size:11px;color:#9ca3af;margin-bottom:6px;">Shared cards never mix into your personal collection value.</div>' + (rows || '<div style="font-size:12px;color:#71717a;">No shared cards in this pack.</div>');
    fillDropdown('sharedSel', state.sharedPools, state.curShared); return;
  }
  let allC = 0, allT = 0;
  Object.values(state.folders).forEach(function(a) { a.forEach(function(x) { allC += x.count; allT += x.price * x.count; }); });
  Object.keys(state.decks).forEach(function(k) { if ((state.deckModes || {})[k] !== 'conceptual') state.decks[k].forEach(function(x) { allC += x.count; allT += x.price * x.count; }); });
  const wish = typeof getConceptualWishlist === 'function' ? getConceptualWishlist() : new Array();
  const wTot = wish.reduce(function(s, x) { return s + x.price * x.qty; }, 0);
  const cList = state.folders[state.curFolder] || new Array();
  const cRows = cList.map(function(x) { return '<div class="row"><div style="flex:1;cursor:pointer;" onclick="openViewer(\'folders\',\'' + x.id + '\')"><b>' + x.count + 'x ' + x.name + '</b> <span style="color:#10b981;font-size:11px;">$' + (x.price * x.count).toFixed(2) + '</span></div><button style="background:#282834;padding:4px 8px;" onclick="modCard(\'folders\',\'' + x.id + '\',-1)">-</button><button style="padding:4px 8px;" onclick="modCard(\'folders\',\'' + x.id + '\',1)">+</button></div>'; }).join('');
    pane.innerHTML = '<div class="bar"><select id="folderSel" onchange="switchItem(\'folders\',this.value)"></select><button style="background:#282834;font-size:11px;" onclick="toggleImportBox(\'folders\')">Import</button><button style="background:#3b82f6;font-size:11px;" onclick="exportSharedPack()">Share</button><button style="background:#ef4444;" onclick="delContainer(\'folders\')">Del</button></div>'
    + '<div class="bar"><input id="newFolderName" placeholder="New binder..." /><button style="background:#10b981;" onclick="addContainer(\'folders\',\'newFolderName\')">+ Binder</button></div>'
    + '<div id="colImportBox" class="fbox hide"><input id="colFileIn" type="file" style="width:100%;margin-bottom:6px;padding:6px;" onchange="handleCsvFile(this,\'folders\')" /><textarea id="colImpTxt" rows="3" style="width:100%;margin-bottom:6px;" placeholder="Paste ManaBox CSV..."></textarea><div class="bar" style="margin-bottom:0;"><select id="impMode" style="flex:0 0 115px;"><option value="replace">Replace Sync</option><option value="merge">Merge Add</option></select><button type="button" style="flex:1;background:#10b981;" onclick="runBulkImport(\'folders\')">Run Import</button></div><div id="colImpStatus" style="font-size:11px;color:#10b981;margin-top:4px;"></div></div>'
    + '<div class="sub-pill">My Collection: <b style="color:#fff;">' + allC + '</b> Cards • <b style="color:#10b981;">$' + allT.toFixed(2) + '</b><br/>Conceptual Wishlist: <b style="color:#f59e0b;">' + wish.length + '</b> needed ($' + wTot.toFixed(2) + ') <button type="button" style="padding:2px 6px;font-size:10px;background:#282834;" onclick="navigator.clipboard.writeText(getConceptualWishlist().map(w=>w.qty+\' \'+w.name).join(\'\\n\')).then(()=>alert(\'Wishlist copied!\'))">Copy List</button></div>' + cRows;
  fillDropdown('folderSel', state.folders, state.curFolder);
}
