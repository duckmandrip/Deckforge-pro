const API_BASE = 'https://' + 'api.' + 'scryfall.com';
let state = JSON.parse(localStorage.getItem('df_v2') || 'null');
if (!state) {
  state = { curDeck: 'Main Deck', decks: { 'Main Deck': new Array() }, curFolder: 'Main Binder', folders: { 'Main Binder': new Array() } };
}
let found = new Array();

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
  if (!state[type][name]) state[type][name] = new Array();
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
  const next = Object.keys(state[type]).at(0);
  if (type === 'decks') state.curDeck = next;
  else state.curFolder = next;
  saveAndRender();
}
async function doSearch(e) {
  e.preventDefault();
  const raw = document.getElementById('q').value.trim();
  const query = typeof buildFilteredQuery === 'function' ? buildFilteredQuery(raw) : raw;
  const st = document.getElementById('status'), btn = document.getElementById('sbtn');
  if (!query) { st.textContent = 'Enter a card name or select a filter.'; return; }
  st.textContent = ''; btn.textContent = '...';
  try {
    const res = await fetch(API_BASE + '/cards/search?q=' + encodeURIComponent(query));
    const data = await res.json();
    if (!res.ok) { st.textContent = data.details || 'No cards found.'; found = new Array(); }
    else {
      const rawList = data.data || new Array();
      const filtered = typeof applyOwnershipFilter === 'function' ? applyOwnershipFilter(rawList) : rawList;
      found = filtered.slice(0, 18);
      if (!found.length) st.textContent = 'No cards matched your ownership filter.';
    }
  } catch (err) { st.textContent = 'Connection error: ' + err.message; found = new Array(); }
  btn.textContent = 'Search';
  renderSearch();
}

function renderSearch() {
  document.getElementById('results').innerHTML = found.map((c, idx) => {
    const img = (c.image_uris && c.image_uris.small) || (c.card_faces && c.card_faces.at(0).image_uris.small) || '';
    const price = (c.prices && c.prices.usd) || '0.00';
    const ownedQty = typeof getOwnedCount === 'function' ? getOwnedCount(c.name) : 0;
    const badge = ownedQty > 0 ? `<div class="own-tag">OWNED (${ownedQty})</div>` : '';
    return `<div class="card">${badge}<img src="${img}"/><div class="name">${c.name}</div><div class="price">$${price}</div><div class="btns"><button style="background:#10b981" onclick="addCard('decks',${idx})">+Deck</button><button onclick="addCard('folders',${idx})">+Folder</button></div></div>`;
  }).join('');
}


function pushCardToDeck(cardObj) {
  const dList = state.decks[state.curDeck];
  const existing = dList.find(x => x.id === cardObj.id);
  if (existing) existing.count += 1;
  else dList.push({ id: cardObj.id, name: cardObj.name, price: cardObj.price, count: 1 });
}

function addCard(type, idx) {
  const card = found.at(idx);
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
  const fList = state.folders[state.curFolder] || new Array();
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

  const dList = state.decks[state.curDeck] || new Array();
  document.getElementById('dCount').textContent = dList.reduce((s, x) => s + x.count, 0);
  document.getElementById('dTotal').textContent = '$' + dList.reduce((s, x) => s + (x.price * x.count), 0).toFixed(2);
  document.getElementById('dList').innerHTML = dList.length ? dList.map(x => `<div class="row"><span>${x.count}x ${x.name} ($${(x.price * x.count).toFixed(2)})</span><div><button style="background:#282834;padding:4px 9px;margin-right:4px" onclick="modCard('decks','${x.id}',-1)">-</button><button style="background:#282834;padding:4px 9px" onclick="modCard('decks','${x.id}',1)">+</button></div></div>`).join('') : '<div style="color:#71717a">Empty deck.</div>';

  const fList = state.folders[state.curFolder] || new Array();
  document.getElementById('cCount').textContent = fList.reduce((s, x) => s + x.count, 0);
  document.getElementById('cTotal').textContent = '$' + fList.reduce((s, x) => s + (x.price * x.count), 0).toFixed(2);
  document.getElementById('cList').innerHTML = fList.length ? fList.map(x => `<div class="row"><span>${x.count}x ${x.name} ($${(x.price * x.count).toFixed(2)})</span><div style="display:flex;gap:4px;"><button style="background:#10b981;padding:4px 8px;font-size:11px;" onclick="folderToDeck('${x.id}')">+Deck</button><button style="background:#282834;padding:4px 9px" onclick="modCard('folders','${x.id}',-1)">-</button><button style="background:#282834;padding:4px 9px" onclick="modCard('folders','${x.id}',1)">+</button></div></div>`).join('') : '<div style="color:#71717a">Empty folder.</div>';

  let grandCnt = 0, grandVal = 0;
  Object.values(state.folders).forEach(arr => arr.forEach(x => { grandCnt += x.count; grandVal += x.price * x.count; }));
  document.getElementById('allCount').textContent = grandCnt;
  document.getElementById('allTotal').textContent = '$' + grandVal.toFixed(2);
}

saveAndRender();
