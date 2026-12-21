let viewState = { type: 'decks', idx: 0, flipped: false, arenaCard: null };
function getViewList() {
  if (viewState.type === 'shared') return (state.sharedPools || {})[state.curShared] || new Array();
  if (viewState.type === 'folders') return (state.folders || {})[state.curFolder] || new Array();
  const raw = ((state.decks || {})[state.curDeck] || new Array()).slice();
  const mode = (document.getElementById('deckGroup') || {}).value || 'type';
  if (mode === 'price') return raw.sort(function(a, b) { return b.price - a.price; });
  const keyFn = function(x) { return mode === 'cmc' ? ('MV ' + Math.floor(x.cmc || 0)) : (mode === 'color' ? ((x.colors && x.colors.length) ? x.colors.join('') : 'Colorless') : getMainType(x.type)); };
  return raw.sort(function(a, b) { return keyFn(a).localeCompare(keyFn(b)); });
}
function openViewer(type, id) {
  viewState = { type: type, idx: 0, flipped: false, arenaCard: null };
  const list = getViewList(), idx = list.findIndex(function(x) { return x.id === id; });
  if (idx === -1) return;
  viewState.idx = idx;
  const m = document.getElementById('cardModal'); if (m) m.classList.remove('hide');
  renderViewer();
}
function inspectArenaCard(c) {
  viewState = { type: 'arena', idx: 0, flipped: false, arenaCard: c };
  const m = document.getElementById('cardModal'); if (m) m.classList.remove('hide');
  renderViewer();
}
function closeViewer(e) {
  if (e && e.target && e.target.id !== 'cardModal' && e.target.id !== 'vClose') return;
  const m = document.getElementById('cardModal'); if (m) m.classList.add('hide');
}
function stepViewer(dir) {
  if (viewState.type === 'arena') return;
  const list = getViewList(); if (!list.length) return closeViewer();
  viewState.idx = (viewState.idx + dir + list.length) % list.length;
  viewState.flipped = false; renderViewer();
}
function viewAction(act) {
  const list = getViewList(), c = list.at(viewState.idx); if (!c) return closeViewer();
  if (act === 'cmd') setCommander(c.id);
  else if (act === 'todeck') { pushCardToDeck(c); saveAndRender(); }
  else if (act === 'minus') modCard(viewState.type, c.id, -1);
  else if (act === 'plus') modCard(viewState.type, c.id, 1);
  const next = getViewList(); if (!next.length) return closeViewer();
  if (Math.max(viewState.idx, next.length) === viewState.idx) viewState.idx = next.length - 1;
  renderViewer();
}
function renderViewer() {
  const box = document.getElementById('viewerBody'); if (!box) return;
  if (viewState.type === 'arena' && viewState.arenaCard) {
    const ac = viewState.arenaCard;
    box.innerHTML = '<div style="display:flex;justify-content:space-between;margin-bottom:8px;"><b style="color:#f59e0b;">Card Inspect</b><button id="vClose" type="button" style="background:#282834;padding:5px 10px;" onclick="closeViewer(event)">✕</button></div>'
      + (ac.img ? '<img src="' + ac.img + '" style="max-width:255px;border-radius:12px;margin:0 auto 8px;display:block;" />' : '')
      + '<div style="font-weight:bold;font-size:15px;">' + ac.name + ' (' + (ac.mv || 0) + ' MV)</div>'
      + '<div style="font-size:12px;color:#a78bfa;margin:4px 0;">' + (ac.type || '') + (ac.isCreature ? ' • ' + ac.pow + '/' + ac.tgh : '') + '</div>'
      + '<div style="background:#1c1c24;padding:10px;border-radius:10px;font-size:12px;text-align:left;line-height:1.45;">' + (ac.oracle || 'No rules text.') + '</div>';
    return;
  }
  const list = getViewList(), c = list.at(viewState.idx); if (!c) return closeViewer();
  const isDeck = viewState.type === 'decks', isCmd = isDeck && state.commanders[state.curDeck] === c.id;
  const srcImg = (viewState.flipped && c.backImg) ? c.backImg : (c.img || c.art || '');
  const flipBtn = c.backImg ? '<button type="button" style="background:#3b82f6;padding:5px 9px;font-size:11px;" onclick="viewState.flipped=!viewState.flipped;renderViewer()">↻ Flip</button>' : '';
  const actLbl = isDeck ? (isCmd ? 'Unset Cmd' : '👑 Commander') : '+ To Active Deck';
  const actFn = isDeck ? 'cmd' : 'todeck';
  box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><span style="font-size:12px;color:#a78bfa;font-weight:bold;">' + (viewState.idx + 1) + ' / ' + list.length + '</span>' + flipBtn + '<button id="vClose" type="button" style="background:#282834;padding:5px 10px;" onclick="closeViewer(event)">Close ✕</button></div>'
    + '<div style="display:flex;align-items:center;gap:8px;"><button type="button" style="background:#282834;padding:16px 10px;font-size:18px;" onclick="stepViewer(-1)">‹</button><img src="' + srcImg + '" style="flex:1;max-width:255px;border-radius:12px;border:1px solid #2e2e3a;" /><button type="button" style="background:#282834;padding:16px 10px;font-size:18px;" onclick="stepViewer(1)">›</button></div>'
    + '<div style="font-weight:bold;font-size:15px;margin-top:8px;">' + (isCmd ? '👑 ' : '') + c.name + '</div>'
    + '<div style="font-size:12px;color:#9ca3af;margin:4px 0 8px;">' + (c.type || '') + ' • $' + c.price.toFixed(2) + ' ea • Qty: ' + c.count + '</div>'
    + '<div class="bar" style="margin-bottom:0;"><button type="button" style="background:#282834;" onclick="viewAction(\'minus\')">-1</button><button type="button" style="flex:2;background:#10b981;color:#121216;" onclick="viewAction(\'' + actFn + '\')">' + actLbl + '</button><button type="button" style="background:#282834;" onclick="viewAction(\'plus\')">+1</button></div>';
}
document.addEventListener('DOMContentLoaded', function() {
  let sx = 0; const box = document.getElementById('cardModal'); if (!box) return;
  box.addEventListener('touchstart', function(e) { sx = e.changedTouches.at(0).screenX; }, { passive: true });
  box.addEventListener('touchend', function(e) { const dx = e.changedTouches.at(0).screenX - sx; if (Math.max(Math.abs(dx), 45) === Math.abs(dx)) stepViewer(dx === Math.abs(dx) ? -1 : 1); }, { passive: true });
});
