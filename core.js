const API_BASE = 'https://' + 'api.' + 'scryfall.com';
let state = JSON.parse(localStorage.getItem('df_v2') || 'null');
if (!state) {
  state = { curDeck: 'Main Deck', decks: { 'Main Deck': [] }, curFolder: 'Main Binder', folders: { 'Main Binder': [] } };
}
let found = [];

function showTab(num) {
  [1, 2, 3].forEach(i => {
    document.getElementById('tab' + i).className = (i === num) ? '' : 'hide';
    document.getElementById('n' + i).className = (i === num) ? 'on' : '';
  });
}

function switchItem(type, name) {
  if (type === 'decks') state.curDeck = name;
  else state.curFolder = name;
  saveAndRender();
}

function addContainer(type, inputId) {
  const inp = document.getElementById(inputId), name = inp.value.trim();
  if (!name) return;
  if (!state[type][name]) state[type][name] = [];
  if (type === 'decks') state.curDeck = name;
  else state.curFolder = name;
  inp.value = '';
  saveAndRender();
}

function delContainer(type) {
  const keys = Object.keys(state[type]);
  if (keys.length <= 1) return alert('You must keep at least one list.');
  const cur = (type === 'decks') ? state.curDeck : state.curFolder;
  if (!confirm('Delete "' + cur + '"?')) return;
  delete state[type][cur];
  const next = Object.keys(state[type])[0];
  if (type === 'decks') state.curDeck = next;
  else state.curFolder = next;
  saveAndRender();
}

async function doSearch(e) {
  e.preventDefault();
  const query = document.getElementById('q').value.trim();
  const st = document.getElementById('status'), btn = document.getElementById('sbtn');
  if (!query) return;
  st.textContent = ''; btn.textContent = '...';
  try {
    const res = await fetch(API_BASE + '/cards/search?q=' + encodeURIComponent(query));
    const data = await res.json();
    if (!res.ok) { st.textContent = data.details || 'No cards found.'; found = []; }
    else found = (data.data || []).slice(0, 12);
  } catch (err) { st.textContent = 'Connection error: ' + err.message; found = []; }
  btn.textContent = 'Search';
  renderSearch();
}

function renderSearch() {
  document.getElementById('results').innerHTML = found.map((c, idx) => {
    const img = (c.image_uris && c.image_uris.small) || (c.card_faces && c.card_faces[0].image_uris.small) || '';
    const price = (c.prices && c.prices.usd) || '0.00';
    return `<div class="card"><img src="${img}"/><div class="name">${c.name}</div><div class="price">$${price}</div><div class="btns"><button style="background:#10b981" onclick="addCard('decks',${idx})">+Deck</button><button onclick="addCard('folders',${idx})">+Folder</button></div></div>`;
  }).join('');
}

function pushCardToDeck(cardObj) {
  const dList = state.decks[state.curDeck];
  const existing = dList.find(x => x.id === cardObj.id);
  if (existing) existing.count += 1;
  else dList.push({ id: cardObj.id, name: cardObj.name, price: cardObj.price, count: 1 });
}

function addCard(type, idx) {
  const card = found[idx];
  const cardObj = { id: card.id, name: card.name, price: parseFloat((card.prices && card.prices.usd) || 0) };
  if (type === 'decks') {
    pushCardToDeck(cardObj);
  } else {
    const fList = state.folders[state.curFolder];
    const existing = fList.find(x => x.id === card.id);
    if (existing) existing.count += 1;
    else fList.push({ ...cardObj, count: 1 });
  }
  saveAndRender();
}

function folderToDeck(cardId) {
  const fList = state.folders[state.curFolder] || [];
  const cardObj = fList.find(x => x.id === cardId);
  if (!cardObj) return;
  pushCardToDeck(cardObj);
  saveAndRender();
  const banner = document.getElementById('colToast');
  banner.textContent = `Added 1x ${cardObj.name} to "${state.curDeck}"!`;
  setTimeout(() => { banner.textContent = ''; }, 2000);
}

function modCard(type, id, delta) {
  const key = (type === 'decks') ? state.curDeck : state.curFolder;
  state[type][key] = state[type][key].map(x => x.id === id ? { ...x, count: x.count + delta } : x).filter(x => x.count > 0);
  saveAndRender();
}

function fillDropdown(selId, obj, active) {
  const sel = document.getElementById(selId); sel.length = 0;
  Object.keys(obj).forEach(k => {
    const opt = new Option(k, k);
    if (k === active) opt.selected = true;
    sel.add(opt);
  });
}

function saveAndRender() {
  localStorage.setItem('df_v2', JSON.stringify(state));
  fillDropdown('deckSel', state.decks, state.curDeck);
  fillDropdown('folderSel', state.folders, state.curFolder);

  const dList = state.decks[state.curDeck] || [];
  document.getElementById('dCount').textContent = dList.reduce((s, x) => s + x.count, 0);
  document.getElementById('dTotal').textContent = '$' + dList.reduce((s, x) => s + (x.price * x.count), 0).toFixed(2);
  document.getElementById('dList').innerHTML = dList.length ? dList.map(x => `<div class="row"><span>${x.count}x ${x.name} ($${(x.price * x.count).toFixed(2)})</span><div><button style="background:#282834;padding:4px 9px;margin-right:4px" onclick="modCard('decks','${x.id}',-1)">-</button><button style="background:#282834;padding:4px 9px" onclick="modCard('decks','${x.id}',1)">+</button></div></div>`).join('') : '<div style="color:#71717a">Empty deck.</div>';

  const fList = state.folders[state.curFolder] || [];
  document.getElementById('cCount').textContent = fList.reduce((s, x) => s + x.count, 0);
  document.getElementById('cTotal').textContent = '$' + fList.reduce((s, x) => s + (x.price * x.count), 0).toFixed(2);
  document.getElementById('cList').innerHTML = fList.length ? fList.map(x => `<div class="row"><span>${x.count}x ${x.name} ($${(x.price * x.count).toFixed(2)})</span><div style="display:flex;gap:4px;"><button style="background:#10b981;padding:4px 8px;font-size:11px;" onclick="folderToDeck('${x.id}')">+Deck</button><button style="background:#282834;padding:4px 9px" onclick="modCard('folders','${x.id}',-1)">-</button><button style="background:#282834;padding:4px 9px" onclick="modCard('folders','${x.id}',1)">+</button></div></div>`).join('') : '<div style="color:#71717a">Empty folder.</div>';

  let grandCnt = 0, grandVal = 0;
  Object.values(state.folders).forEach(arr => arr.forEach(x => { grandCnt += x.count; grandVal += x.price * x.count; }));
  document.getElementById('allCount').textContent = grandCnt;
  document.getElementById('allTotal').textContent = '$' + grandVal.toFixed(2);
}

saveAndRender();
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>DeckForge V3</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, sans-serif; background: #121216; color: #f4f4f6; margin: 0; padding: 12px 12px 72px; }
    .bar { display: flex; gap: 6px; margin-bottom: 10px; }
    input, select { flex: 1; background: #1c1c24; color: #fff; border: 1px solid #2e2e3a; border-radius: 10px; padding: 10px; font-size: 14px; min-width: 0; }
    button { background: #8b5cf6; color: #fff; border: none; border-radius: 10px; padding: 10px 14px; font-weight: bold; cursor: pointer; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .card { background: #1c1c24; border-radius: 10px; padding: 6px; border: 1px solid #282834; text-align: center; }
    .card img { width: 100%; border-radius: 6px; display: block; }
    .name { font-size: 11px; font-weight: bold; margin: 4px 0 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .price { font-size: 11px; color: #10b981; font-weight: bold; }
    .btns { display: flex; gap: 4px; margin-top: 6px; }
    .btns button { flex: 1; padding: 5px 0; font-size: 11px; border-radius: 6px; }
    .panel { background: #1c1c24; border-radius: 12px; padding: 12px; border: 1px solid #282834; }
    .row { display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #282834; font-size: 13px; gap: 6px; }
    .sub-pill { background: #121216; padding: 8px; border-radius: 8px; margin-bottom: 10px; font-size: 12px; color: #9ca3af; }
    .nav { position: fixed; bottom: 0; left: 0; right: 0; background: #18181f; border-top: 1px solid #282834; display: flex; padding: 6px; }
    .nav button { flex: 1; background: transparent; color: #71717a; font-size: 12px; padding: 8px 0; border-radius: 8px; }
    .nav button.on { color: #a78bfa; background: rgba(139,92,246,0.15); }
    .hide { display: none; }
  </style>
</head>
<body>
  <h3 style="margin:0 0 12px;">DeckForge <span style="color:#8b5cf6">V3</span></h3>

  <div id="tab1">
    <form class="bar" onsubmit="doSearch(event)">
      <input id="q" placeholder="Search cards (e.g. Sol Ring)..." />
      <button id="sbtn">Search</button>
    </form>
    <div id="status" style="font-size:12px; color:#fca5a5; margin-bottom:8px;"></div>
    <div id="results" class="grid"></div>
  </div>

  <div id="tab2" class="hide">
    <div class="panel">
      <div class="bar">
        <select id="deckSel" onchange="switchItem('decks', this.value)"></select>
        <button style="background:#ef4444;padding:10px 12px;" onclick="delContainer('decks')">Del</button>
      </div>
      <div class="bar">
        <input id="newDeckName" placeholder="New deck name..." />
        <button style="background:#10b981;" onclick="addContainer('decks','newDeckName')">+ Deck</button>
      </div>
      <div style="margin-bottom:10px; font-weight:bold;">Active Deck: <span id="dCount">0</span> Cards • <span id="dTotal" style="color:#10b981">$0.00</span></div>
      <div id="dList"></div>
    </div>
  </div>

  <div id="tab3" class="hide">
    <div class="panel">
      <div class="bar">
        <select id="folderSel" onchange="switchItem('folders', this.value)"></select>
        <button style="background:#ef4444;padding:10px 12px;" onclick="delContainer('folders')">Del</button>
      </div>
      <div class="bar">
        <input id="newFolderName" placeholder="New folder name..." />
        <button style="background:#10b981;" onclick="addContainer('folders','newFolderName')">+ Folder</button>
      </div>
      <div class="sub-pill">All Folders Combined: <b id="allCount" style="color:#fff">0</b> Cards • <b id="allTotal" style="color:#10b981">$0.00</b></div>
      <div id="colToast" style="font-size:12px; color:#10b981; font-weight:bold; margin-bottom:6px;"></div>
      <div style="margin-bottom:10px; font-weight:bold;">This Folder: <span id="cCount">0</span> Cards • <span id="cTotal" style="color:#10b981">$0.00</span></div>
      <div id="cList"></div>
    </div>
  </div>

  <nav class="nav">
    <button id="n1" class="on" onclick="showTab(1)">Search</button>
    <button id="n2" onclick="showTab(2)">Decks</button>
    <button id="n3" onclick="showTab(3)">Collection</button>
  </nav>

  <script src="core.js"></script>
</body>
</html>
