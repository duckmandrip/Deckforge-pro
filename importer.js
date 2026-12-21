function toggleImportBox(target) {
  const id = target === 'decks' ? 'deckImportBox' : 'colImportBox';
  const box = document.getElementById(id);
  if (box) box.classList.toggle('hide');
}

function setImpStatus(target, msg) {
  const id = target === 'decks' ? 'deckImpStatus' : 'colImpStatus';
  const el = document.getElementById(id);
  if (el) el.textContent = msg;
}

function splitCsvRow(line, sep) {
  const out = new Array();
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line.charAt(i);
    if (ch === '"') {
      if (inQ && line.charAt(i + 1) === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === sep && !inQ) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}
function handleCsvFile(inputEl, target) {
  const file = inputEl && inputEl.files && inputEl.files.at(0);
  if (!file) { setImpStatus(target, 'No file in picker.'); return; }
  setImpStatus(target, 'Reading ' + file.name + ' (' + Math.round(file.size / 1024) + ' KB)...');
  let finished = false;
  const timer = setTimeout(() => {
    if (!finished) setImpStatus(target, 'Still waiting on Android file stream. Save CSV to phone Downloads folder first.');
  }, 3000);
  const reader = new FileReader();
  reader.onload = function(e) {
    finished = true;
    clearTimeout(timer);
    const text = (e.target && e.target.result) || '';
    if (!text.trim()) {
      setImpStatus(target, 'Error: File came through empty (0 bytes). Save CSV locally to Downloads first.');
      return;
    }
    const boxId = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
    const box = document.getElementById(boxId);
    if (box) box.value = text;
    processImportString(text, target);
  };
  reader.onerror = function() {
    finished = true;
    clearTimeout(timer);
    setImpStatus(target, 'Read blocked by Android. Save CSV to Downloads folder first.');
  };
  reader.readAsText(file);
}
function parseImportData(rawText, defaultTarget) {
  const clean = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = clean.split('\n').map(l => l.trim()).filter(Boolean);
  const items = new Array();
  if (!lines.length) return items;

  const first = lines.at(0);
  const sep = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const cols = splitCsvRow(first, sep).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const nameIdx = cols.findIndex(c => c === 'name' || c === 'cardname');
  const qtyIdx = cols.findIndex(c => c === 'quantity' || c === 'count' || c === 'qty');
  const idIdx = cols.findIndex(c => c === 'scryfallid');
  const bNameIdx = cols.findIndex(c => c === 'bindername' || c === 'foldername' || c === 'folder' || c === 'deck' || c === 'listname');
  const bTypeIdx = cols.findIndex(c => c === 'bindertype');

  if (nameIdx !== -1 || idIdx !== -1) {
    for (let i = 1; i < lines.length; i++) {
      const row = splitCsvRow(lines.at(i), sep);
      const name = nameIdx !== -1 ? (row.at(nameIdx) || '') : '';
      const rawId = idIdx !== -1 ? (row.at(idIdx) || '') : '';
      const scryId = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(rawId) ? rawId : '';
      let qty = qtyIdx !== -1 ? parseInt(row.at(qtyIdx), 10) : 1;
      if (isNaN(qty) && qtyIdx !== -1) qty = parseInt(row.at(qtyIdx + 1), 10);
      if (isNaN(qty) || qty < 1) qty = 1;
      let bName = bNameIdx !== -1 ? (row.at(bNameIdx) || '').trim() : '';
      if (bName.toLowerCase() === 'collection') bName = 'Collection';
      const bType = bTypeIdx !== -1 ? (row.at(bTypeIdx) || '').toLowerCase().trim() : '';
      if (!name && !scryId) continue;
      const dest = bType.includes('deck') ? 'decks' : (bType.includes('binder') || bType.includes('folder') || bType.includes('list') ? 'folders' : defaultTarget);
      items.push({ name, scryId, qty, bName, dest });
    }
    return items;
  }

  let activeHeader = '';
  for (let i = 0; i < lines.length; i++) {
    const ln = lines.at(i);
    if (ln.startsWith('//')) { activeHeader = ln.replace(/^\/\/\s*/, '').trim(); continue; }
    const m = ln.match(/^(\d+)x?\s+(.+)$/i);
    const qty = m ? parseInt(m.at(1), 10) : 1;
    let name = (m ? m.at(2) : ln).replace(/\s*\([A-Z0-9]+\)\s*\d*.*$/, '').trim();
    if (name) items.push({ name, scryId: '', qty, bName: activeHeader, dest: defaultTarget });
  }
  return items;
}
async function runBulkImport(target) {
  const id = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
  const el = document.getElementById(id);
  const boxId = target === 'decks' ? 'deckImportBox' : 'colImportBox';
  const fileIn = document.querySelector('#' + boxId + ' input');
  if ((!el || !el.value.trim()) && fileIn && fileIn.files && fileIn.files.at(0)) {
    handleCsvFile(fileIn, target);
    return;
  }
  if (!el || !el.value.trim()) { setImpStatus(target, 'Paste text or choose a CSV file first.'); return; }
  await processImportString(el.value, target);
}

async function processImportString(rawText, target) {
  const items = parseImportData(rawText, target);
  if (!items.length) { setImpStatus(target, 'No valid cards found.'); return; }
  const uniqueMap = new Map();
  items.forEach(it => {
    const key = it.scryId || it.name.toLowerCase().split(' // ').at(0);
    if (!uniqueMap.has(key)) uniqueMap.set(key, it.scryId ? { id: it.scryId } : { name: it.name.split(' // ').at(0) });
  });
  const uniqueIds = Array.from(uniqueMap.values());
  const cardCache = new Map();
  const totalChunks = Math.ceil(uniqueIds.length / 70);
  for (let c = 0; c < totalChunks; c++) {
    setImpStatus(target, 'Fetching batch ' + (c + 1) + ' of ' + totalChunks + ' (' + uniqueIds.length + ' unique)...');
    const slice = uniqueIds.slice(c * 70, (c + 1) * 70);
    const res = await fetch(API_BASE + '/cards/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifiers: slice })
    });
    const json = await res.json();
    (json.data || new Array()).forEach(card => {
      cardCache.set(card.id, card);
      cardCache.set(card.name.toLowerCase().split(' // ').at(0), card);
    });
  }
  let added = 0;
  const deckSet = new Set();
  const folderSet = new Set();
  items.forEach(it => {
    const card = (it.scryId && cardCache.get(it.scryId)) || cardCache.get(it.name.toLowerCase().split(' // ').at(0));
    if (!card) return;
    const obj = extractCardData(card);
    obj.count = it.qty;
    const store = it.dest === 'decks' ? state.decks : state.folders;
    const bucket = it.bName || (it.dest === 'decks' ? state.curDeck : state.curFolder);
    if (it.dest === 'decks') deckSet.add(bucket);
    else folderSet.add(bucket);
    if (!store[bucket]) store[bucket] = new Array();
    const ex = store[bucket].find(x => x.name === obj.name);
    if (ex) ex.count += obj.count;
    else store[bucket].push(obj);
    if (it.dest === 'decks' && !state.commanders[bucket]) {
      const words = bucket.toLowerCase().split(/\s+/).filter(w => w.length > 3);
      if (words.some(w => obj.name.toLowerCase().includes(w)) && /legendary/i.test(obj.type)) state.commanders[bucket] = obj.id;
    }
    added += it.qty;
  });
  if (folderSet.size > 0) state.curFolder = Array.from(folderSet).at(0);
  if (deckSet.size > 0) state.curDeck = Array.from(deckSet).at(0);
  try { saveAndRender(); } catch (e) { alert('Storage error: ' + e.message); }
  const msg = 'Done! ' + added + ' cards -> ' + folderSet.size + ' folder(s) & ' + deckSet.size + ' deck(s)!';
  setImpStatus(target, msg);
  const toast = document.getElementById('colToast');
  if (toast) toast.textContent = msg;
}

function exportDeckText() {
  const list = state.decks[state.curDeck] || new Array();
  const txt = list.map(c => c.count + ' ' + c.name).join('\n');
  navigator.clipboard.writeText(txt).then(() => alert('Deck copied!'));
}
