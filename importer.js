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
function readFileAsync(file) {
  return new Promise((resolve, reject) => {
    if (file.text) {
      file.text().then(txt => {
        if (txt && txt.trim().length > 0) return resolve(txt);
        fallbackReader(file, resolve, reject);
      }).catch(() => fallbackReader(file, resolve, reject));
    } else {
      fallbackReader(file, resolve, reject);
    }
  });
}

function fallbackReader(file, resolve, reject) {
  const reader = new FileReader();
  reader.onload = e => resolve((e.target && e.target.result) || '');
  reader.onerror = () => reject(new Error('File read blocked by browser'));
  reader.readAsText(file);
}

async function handleCsvFile(inputEl, target) {
  const file = inputEl.files && inputEl.files.at(0);
  if (!file) return;
  setImpStatus(target, 'Reading ' + file.name + ' (' + file.size + ' bytes)...');
  try {
    let text = await readFileAsync(file);
    if (!text || !text.trim()) {
      await new Promise(r => setTimeout(r, 450));
      text = await readFileAsync(file);
    }
    if (!text || !text.trim()) {
      setImpStatus(target, 'Error: File read as 0 bytes from Drive/cloud. Download CSV to local Downloads folder first.');
      inputEl.value = '';
      return;
    }
    const boxId = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
    const box = document.getElementById(boxId);
    if (box) box.value = text;
    await processImportString(text, target);
  } catch (err) {
    setImpStatus(target, 'Read error: ' + err.message);
  }
  inputEl.value = '';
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
  const bNameIdx = cols.findIndex(c => c === 'bindername' || c === 'folder' || c === 'deck');
  const bTypeIdx = cols.findIndex(c => c === 'bindertype');

  if (nameIdx !== -1 || idIdx !== -1) {
    for (let i = 1; i < lines.length; i++) {
      const row = splitCsvRow(lines.at(i), sep);
      const name = nameIdx !== -1 ? (row.at(nameIdx) || '') : '';
      const scryId = idIdx !== -1 ? (row.at(idIdx) || '') : '';
      const qty = qtyIdx !== -1 ? (parseInt(row.at(qtyIdx), 10) || 1) : 1;
      const bName = bNameIdx !== -1 ? (row.at(bNameIdx) || '') : '';
      const bType = bTypeIdx !== -1 ? (row.at(bTypeIdx) || '').toLowerCase() : '';
      if (!name && !scryId) continue;
      const dest = bType.includes('deck') ? 'decks' : (bType.includes('binder') ? 'folders' : defaultTarget);
      items.push({ name, scryId, qty, bName, dest });
    }
    return items;
  }

  let activeHeader = '';
  for (let i = 0; i < lines.length; i++) {
    const ln = lines.at(i);
    if (ln.startsWith('//')) {
      activeHeader = ln.replace(/^\/\/\s*/, '').trim();
      continue;
    }
    const m = ln.match(/^(\d+)x?\s+(.+)$/i);
    const qty = m ? parseInt(m.at(1), 10) : 1;
    let name = m ? m.at(2) : ln;
    name = name.replace(/\s*\([A-Z0-9]+\)\s*\d*.*$/, '').trim();
    if (name) items.push({ name, scryId: '', qty, bName: activeHeader, dest: defaultTarget });
  }
  return items;
}
async function runBulkImport(target) {
  const id = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
  const el = document.getElementById(id);
  if (!el || !el.value.trim()) {
    setImpStatus(target, 'Paste text or choose a CSV file first.');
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
  const totalChunks = Math.ceil(items.length / 70);
  for (let c = 0; c < totalChunks; c++) {
    setImpStatus(target, 'Fetching batch ' + (c + 1) + ' of ' + totalChunks + '...');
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
      if (!store[bucket]) store[bucket] = new Array();
      const ex = store[bucket].find(x => x.name === obj.name);
      if (ex) ex.count += obj.count;
      else store[bucket].push(obj);
      added += it.qty;
    });
  }
  saveAndRender();
  setImpStatus(target, 'Imported ' + added + ' cards across ' + items.length + ' entries!');
}

function exportDeckText() {
  const list = state.decks[state.curDeck] || new Array();
  const txt = list.map(c => c.count + ' ' + c.name).join('\n');
  navigator.clipboard.writeText(txt).then(() => alert('Deck copied!'));
}
