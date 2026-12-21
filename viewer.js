let viewState = { type: 'decks', idx: 0 };
function getViewList() {
  return (viewState.type === 'decks' ? state.decks[state.curDeck] : state.folders[state.curFolder]) || new Array();
}
function openViewer(type, id) {
  const list = (type === 'decks' ? state.decks[state.curDeck] : state.folders[state.curFolder]) || new Array();
  const idx = list.findIndex(function(x) { return x.id === id; });
  if (idx === -1) return;
  viewState = { type: type, idx: idx };
  const m = document.getElementById('cardModal');
  if (m) m.classList.remove('hide');
  renderViewer();
}
function closeViewer(e) {
  if (e && e.target && e.target.id !== 'cardModal' && e.target.id !== 'vClose') return;
  const m = document.getElementById('cardModal');
  if (m) m.classList.add('hide');
}
function stepViewer(dir) {
  const list = getViewList();
  if (!list.length) return closeViewer();
  viewState.idx = (viewState.idx + dir + list.length) % list.length;
  renderViewer();
}
function viewAction(act) {
  const list = getViewList(), c = list.at(viewState.idx);
  if (!c) return closeViewer();
  if (act === 'cmd') setCommander(c.id);
  else if (act === 'todeck') folderToDeck(c.id);
  else if (act === 'minus') modCard(viewState.type, c.id, -1);
  else if (act === 'plus') modCard(viewState.type, c.id, 1);
  const next = getViewList();
  if (!next.length) return closeViewer();
  if (viewState.idx >= next.length) viewState.idx = next.length - 1;
  renderViewer();
}
function renderViewer() {
  const list = getViewList(), c = list.at(viewState.idx);
  if (!c) return closeViewer();
  const isDeck = viewState.type === 'decks', isCmd = isDeck && state.commanders[state.curDeck] === c.id;
  document.getElementById('vPos').textContent = (viewState.idx + 1) + ' / ' + list.length;
  document.getElementById('vImg').src = c.img || c.art || '';
  document.getElementById('vTitle').textContent = (isCmd ? '👑 ' : '') + c.name;
  document.getElementById('vMeta').textContent = (c.type || '') + ' • $' + c.price.toFixed(2) + ' ea • Owned: ' + c.count;
  const actBtn = document.getElementById('vActBtn');
  actBtn.textContent = isDeck ? (isCmd ? 'Unset Cmd' : '👑 Commander') : '+ To Active Deck';
  actBtn.onclick = function() { viewAction(isDeck ? 'cmd' : 'todeck'); };
}
document.addEventListener('DOMContentLoaded', function() {
  let startX = 0;
  const box = document.getElementById('cardModal');
  if (!box) return;
  box.addEventListener('touchstart', function(e) { startX = e.changedTouches.at(0).screenX; }, { passive: true });
  box.addEventListener('touchend', function(e) {
    const dx = e.changedTouches.at(0).screenX - startX;
    if (Math.abs(dx) !== 0 && Math.max(Math.abs(dx), 45) === Math.abs(dx)) stepViewer(dx === Math.abs(dx) ? -1 : 1);
  }, { passive: true });
});
