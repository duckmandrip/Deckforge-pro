const API_BASE = 'https://' + 'api.' + 'scryfall.com';
let state = JSON.parse(localStorage.getItem('df_v2') || 'null');
if (!state) {
  state = { curDeck: 'Main Deck', decks: { 'Main Deck': new Array() }, commanders: {}, curFolder: 'Main Binder', folders: { 'Main Binder': new Array() } };
}
if (!state.commanders) state.commanders = {};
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
  if (type === 'decks') delete state.commanders[cur];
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

function extractCardData(c) {
  const img = (c.image_uris && c.image_uris.small) || (c.card_faces && c.card_faces.at(0).image_uris.small) || '';
  const art = (c.image_uris && c.image_uris.art_crop) || (c.card_faces && c.card_faces.at(0).image_uris.art_crop) || img;
  return {
    id: c.id,
    name: c.name,
    price: parseFloat((c.prices && c.prices.usd) || 0),
    img: img,
    art: art,
    type: c.type_line || 'Other',
    cmc: Math.floor(c.cmc || 0),
    colors: (c.color_identity || new Array()).join('') || 'C'
  };
}
function renderSearch() {
  document.getElementById('results').innerHTML = found.map((c, idx) => {
    const d = extractCardData(c);
    const ownedQty = typeof getOwnedCount === 'function' ? getOwnedCount(c.name) : 0;
    const badge = ownedQty > 0 ? `<div class="own-tag">OWNED (${ownedQty})</div>` : '';
    return `<div class="card">${badge}<img src="${d.img}"/><div class="name">${d.name}</div><div class="price">$${d.price.toFixed(2)}</div><div class="btns"><button style="background:#10b981" onclick="addCard('decks',${idx})">+Deck</button><button onclick="addCard('folders',${idx})">+Folder</button></div></div>`;
  }).join('');
}

function pushCardToDeck(cardObj) {
  const dList = state.decks[state.curDeck];
  const existing = dList.find(x => x.id === cardObj.id);
  if (existing) existing.count += 1;
  else dList.push({ ...cardObj, count: 1 });
}

function addCard(type, idx) {
  const cardObj = extractCardData(found.at(idx));
  if (type === 'decks') pushCardToDeck(cardObj);
  else {
    const fList = state.folders[state.curFolder];
    const existing = fList.find(x => x.id === cardObj.id);
    if (existing) existing.count += 1;
    else fList.push({ ...cardObj, count: 1 });
  }
  saveAndRender();
}

function folderToDeck(cardId) {
  const cardObj = (state.folders[state.curFolder] || new Array()).find(x => x.id === cardId);
  if (!cardObj) return;
  pushCardToDeck(cardObj);
  saveAndRender();
  const banner = document.getElementById('colToast');
  banner.textContent = `Added 1x ${cardObj.name} to "${state.curDeck}"!`;
  setTimeout(() => { banner.textContent = ''; }, 2000);
}

function setCommander(cardId) {
  const cardObj = (state.decks[state.curDeck] || new Array()).find(x => x.id === cardId);
  if (!cardObj) return;
  if (state.commanders[state.curDeck]?.id === cardId) delete state.commanders[state.curDeck];
  else state.commanders[state.curDeck] = cardObj;
  saveAndRender();
}

function modCard(type, id, delta) {
  const key = (type === 'decks') ? state.curDeck : state.curFolder;
  state[type][key] = state[type][key].map(x => x.id === id ? { ...x, count: x.count + delta } : x).filter(x => x.count > 0);
  if (type === 'decks' && state.commanders[key]?.id === id && !state[type][key].some(x => x.id === id)) {
    delete state.commanders[key];
  }
  saveAndRender();
}

function getMainType(t) {
  const low = (t || '').toLowerCase();
  if (low.includes('creature')) return 'Creatures';
  if (low.includes('planeswalker')) return 'Planeswalkers';
  if (low.includes('instant')) return 'Instants';
  if (low.includes('sorcery')) return 'Sorceries';
  if (low.includes('artifact')) return 'Artifacts';
  if (low.includes('enchantment')) return 'Enchantments';
  if (low.includes('land')) return 'Lands';
  return 'Other';
}

function renderDeckGrouped(dList) {
  const mode = document.getElementById('deckGroup')?.value || 'type';
  const cmd = state.commanders[state.curDeck];
  if (!dList.length) return '<div style="color:#71717a">Empty deck.</div>';

  if (mode === 'price') {
    const sorted = [...dList].sort((a, b) => (b.price * b.count) - (a.price * a.count));
    return sorted.map(x => deckRowHtml(x, cmd)).join('');
  }

  const groups = {};
  dList.forEach(x => {
    let key = 'All Cards';
    if (mode === 'type') key = getMainType(x.type);
    else if (mode === 'cmc') key = getMainType(x.type) === 'Lands' ? 'Lands (0)' : ((x.cmc >= 6 ? '6+' : (x.cmc || 0)) + ' Mana');
    else if (mode === 'color') key = x.colors && x.colors !== 'C' ? (x.colors.length > 1 ? 'Multicolor' : x.colors) : 'Colorless / Lands';
    if (!groups[key]) groups[key] = new Array();
    groups[key].push(x);
  });

  return Object.keys(groups).sort().map(gName => {
    const items = groups[gName];
    const gCount = items.reduce((s, x) => s + x.count, 0);
    return `<div class="grp-hdr">${gName} (${gCount})</div>` + items.map(x => deckRowHtml(x, cmd)).join('');
  }).join('');
}

function deckRowHtml(x, cmd) {
  const isCmd = cmd && cmd.id === x.id;
  const thumb = x.img ? `<img src="${x.img}" style="width:28px;height:38px;border-radius:4px;object-fit:cover;"/>` : '';
  return `<div class="row"><div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">${thumb}<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${x.count}x ${x.name} <span style="color:#10b981">($${(x.price * x.count).toFixed(2)})</span></span></div><div style="display:flex;gap:4px;"><button style="background:${isCmd?'#f59e0b':'#282834'};color:${isCmd?'#000':'#fff'};padding:4px 7px;font-size:11px;" onclick="setCommander('${x.id}')">★</button><button style="background:#282834;padding:4px 8px" onclick="modCard('decks','${x.id}',-1)">-</button><button style="background:#282834;padding:4px 8px" onclick="modCard('decks','${x.id}',1)">+</button></div></div>`;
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

  const cmd = state.commanders[state.curDeck];
  const cmdBox = document.getElementById('cmdShowcase');
  if (cmd) {
    cmdBox.className = 'cmd-banner';
    cmdBox.innerHTML = `<img src="${cmd.art || cmd.img}"/><div class="cmd-info"><div style="font-size:10px;color:#f59e0b;font-weight:bold;">★ COMMANDER</div><div style="font-size:15px;font-weight:bold;">${cmd.name}</div><div style="font-size:11px;color:#d1d5db;">Identity: ${cmd.colors || 'C'} • $${cmd.price.toFixed(2)}</div></div>`;
  } else {
    cmdBox.className = 'hide';
  }

  const dList = state.decks[state.curDeck] || new Array();
  document.getElementById('dCount').textContent = dList.reduce((s, x) => s + x.count, 0);
  document.getElementById('dTotal').textContent = '$' + dList.reduce((s, x) => s + (x.price * x.count), 0).toFixed(2);
  document.getElementById('dList').innerHTML = renderDeckGrouped(dList);

  const fList = state.folders[state.curFolder] || new Array();
  document.getElementById('cCount').textContent = fList.reduce((s, x) => s + x.count, 0);
  document.getElementById('cTotal').textContent = '$' + fList.reduce((s, x) => s + (x.price * x.count), 0).toFixed(2);
  document.getElementById('cList').innerHTML = fList.length ? fList.map(x => `<div class="row"><div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">${x.img?`<img src="${x.img}" style="width:28px;height:38px;border-radius:4px;object-fit:cover;"/>`:''}<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${x.count}x ${x.name} <span style="color:#10b981">($${(x.price * x.count).toFixed(2)})</span></span></div><div style="display:flex;gap:4px;"><button style="background:#10b981;padding:4px 8px;font-size:11px;" onclick="folderToDeck('${x.id}')">+Deck</button><button style="background:#282834;padding:4px 8px" onclick="modCard('folders','${x.id}',-1)">-</button><button style="background:#282834;padding:4px 8px" onclick="modCard('folders','${x.id}',1)">+</button></div></div>`).join('') : '<div style="color:#71717a">Empty folder.</div>';

  let grandCnt = 0, grandVal = 0;
  Object.values(state.folders).forEach(arr => arr.forEach(x => { grandCnt += x.count; grandVal += x.price * x.count; }));
  document.getElementById('allCount').textContent = grandCnt;
  document.getElementById('allTotal').textContent = '$' + grandVal.toFixed(2);
}

saveAndRender();
