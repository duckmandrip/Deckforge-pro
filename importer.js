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
      if (inQ && line.charAt(i + 1) === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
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
function readFileAsBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const dec = new TextDecoder('utf-8');
        resolve(dec.decode(reader.result));
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsArrayBuffer(file);
  });
}

async function handleCsvFile(inputEl, target) {
  setImpStatus(target, 'Picker returned. Checking file...');
  const file = inputEl && inputEl.files && inputEl.files.at(0);
  if (!file) {
    setImpStatus(target, 'Android returned 0 files. Copy/paste CSV text into box below.');
    return;
  }
  setImpStatus(target, 'Selected: ' + file.name + ' (' + file.size + ' bytes)');
  try {
    let text = '';
    try { text = await readFileAsBuffer(file); } catch (e) {}
    if (!text || !text.trim()) {
      try { text = await file.text(); } catch (e) {}
    }
    if (!text || !text.trim()) {
      setImpStatus(target, 'File is 0 bytes (Drive virtual file). Open CSV in a text viewer, Copy All, and paste below.');
      return;
    }
    const boxId = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
    const box = document.getElementById(boxId);
    if (box) box.value = text;
    await processImportString(text, target);
  } catch (err) {
    setImpStatus(target, 'Read error: ' + err.message);
  }
}
function resolveDestination(bType, bName, defaultTarget) {
  const t = (bType || '').toLowerCase().trim();
  const n = (bName || '').trim();
  if (t.includes('deck')) return 'decks';
  if (t.includes('binder') || t.includes('folder') || t.includes('col') || t.includes('list')) return 'folders';
  if (n && state.decks && state.decks[n] && (!state.folders || !state.folders[n])) return 'decks';
  return defaultTarget;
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
  const cmdIdx = cols.findIndex(c => c === 'commander' || c === 'iscommander');

  if (nameIdx !== -1 || idIdx !== -1) {
    for (let i = 1; i < lines.length; i++) {
      const row = splitCsvRow(lines.at(i), sep);
      const name = nameIdx !== -1 ? (row.at(nameIdx) || '') : '';
      const scryId = idIdx !== -1 ? (row.at(idIdx) || '') : '';
      const qty = qtyIdx !== -1 ? (parseInt(row.at(qtyIdx), 10) || 1) : 1;
      const bName = bNameIdx !== -1 ? (row.at(bNameIdx) || '') : '';
      const bType = bTypeIdx !== -1 ? (row.at(bTypeIdx) || '') : '';
      const isCmd = cmdIdx !== -1 && /^(true|1|yes)$/i.test(row.at(cmdIdx) || '');
      if (!name && !scryId) continue;
      items.push({ name, scryId, qty, bName, isCmd, dest: resolveDestination(bType, bName, defaultTarget) });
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
    if (name) items.push({ name, scryId: '', qty, bName: activeHeader, isCmd: false, dest: defaultTarget });
  }
  return items;
}
async function runBulkImport(target) {
  const id = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
  const el = document.getElementById(id);
  const boxId = target === 'decks' ? 'deckImportBox' : 'colImportBox';
  const fileIn = document.querySelector('#' + boxId + ' input');
  if ((!el || !el.value.trim()) && fileIn && fileIn.files && fileIn.files.at(0)) {
    await handleCsvFile(fileIn, target);
    return;
  }
  if (!el || !el.value.trim()) {
    setImpStatus(target, 'No text or file found (Android cleared file picker). Paste CSV text above.');
    return;
  }
  await processImportString(el.value, target);
}

async function processImportString(rawText, target) {
  const items = parseImportData(rawText, target);
  if (!items.length) {
    setImpStatus(target, 'No valid cards found in input.');
    return;
  }
  let added = 0;
  const deckSet = new Set();
  const folderSet = new Set();
  const totalChunks = Math.ceil(items.length / 70);
  for (let c = 0; c < totalChunks; c++) {
    setImpStatus(target, 'Indexing batch ' + (c + 1) + ' of ' + totalChunks + '...');
    const slice = items.slice(c * 70, (c + 1) * 70);
    const ids = slice.map(it => it.scryId ? { id: it.scryId } : { name: it.name.split(' // ').at(0) });
    const res = await fetch(API_BASE + '/cards/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifiers: ids })
    });
    const json = await res.json();
    const found = json.data || new Array();
    slice.forEach(it => {
      const card = found.find(f => (it.scryId && f.id === it.scryId) || f.name.toLowerCase().startsWith(it.name.toLowerCase().split(' // ').at(0)));
      if (!card) return;
      const obj = extractCardData(card);
      obj.count = it.qty;
      const store = it.dest === 'decks' ? state.decks : state.folders;
      const bucket = it.bName || (it.dest === 'decks' ? state.curDeck : state.curFolder);
      if (it.dest === 'decks') deckSet.add(bucket);
      else folderSet.add(bucket);
      if (!store[bucket]) store[bucket] = new Array();
      const ex = store[bucket].find(x => x.id === obj.id || x.name === obj.name);
      if (ex) ex.count += obj.count;
      else store[bucket].push(obj);
      if (it.dest === 'decks' && it.isCmd) state.commanders[bucket] = obj;
      added += it.qty;
    });
  }
  if (folderSet.size > 0) state.curFolder = Array.from(folderSet).at(0);
  if (deckSet.size > 0) state.curDeck = Array.from(deckSet).at(0);
  saveAndRender();
  setImpStatus(target, 'Indexed ' + added + ' cards -> ' + folderSet.size + ' folder(s) & ' + deckSet.size + ' deck(s)!');
}

function exportDeckText() {
  const list = state.decks[state.curDeck] || new Array();
  const txt = list.map(c => c.count + ' ' + c.name).join('\n');
  navigator.clipboard.writeText(txt).then(() => alert('Deck copied!'));
}

setImpStatus('folders', 'Importer V26 ready.');
setImpStatus('decks', 'Importer V26 ready.');
