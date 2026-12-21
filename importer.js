function toggleImportBox(t) { const b = document.getElementById(t === 'decks' ? 'deckImportBox' : 'colImportBox'); if (b) b.classList.toggle('hide'); }
function setImpStatus(t, msg) {
  const el = document.getElementById(t === 'decks' ? 'deckImpStatus' : 'colImpStatus'); if (el) el.textContent = msg;
  const toast = document.getElementById('colToast'); if (toast && t === 'folders') toast.textContent = msg;
}
function splitCsvRow(line, sep) {
  const out = new Array(); let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line.charAt(i);
    if (ch === '"') { if (inQ && line.charAt(i + 1) === '"') { cur += '"'; i++; } else inQ = !inQ; }
    else if (ch === sep && !inQ) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim()); return out;
}
async function readFileUniversal(file) {
  if (file.text) { try { const t = await file.text(); if (t && t.trim()) return t; } catch (e) {} }
  try { const t2 = await new Response(file).text(); if (t2 && t2.trim()) return t2; } catch (e) {}
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.onerror = () => rej(new Error('File access blocked by Android')); r.readAsText(file); });
}
async function handleCsvFile(inputEl, target) {
  const file = inputEl && inputEl.files && inputEl.files.at(0);
  if (!file) { setImpStatus(target, 'No file selected.'); return; }
  setImpStatus(target, 'Reading ' + file.name + ' (' + Math.round(file.size / 1024) + ' KB)...');
  try {
    const text = await readFileUniversal(file);
    if (!text || !text.trim()) { setImpStatus(target, 'File came through empty (0B). Save CSV locally to Downloads first or paste text.'); return; }
    const box = document.getElementById(target === 'decks' ? 'deckImpTxt' : 'colImpTxt');
    if (box) box.value = text;
    await processImportString(text, target);
  } catch (err) { setImpStatus(target, 'Read failed: ' + err.message + ' — Download CSV to phone first or paste text.'); }
}
document.addEventListener('DOMContentLoaded', () => {
  const cIn = document.getElementById('colFileIn'), dIn = document.getElementById('deckFileIn');
  if (cIn) cIn.addEventListener('change', () => handleCsvFile(cIn, 'folders'));
  if (dIn) dIn.addEventListener('change', () => handleCsvFile(dIn, 'decks'));
});
function parseImportData(rawText, defaultTarget) {
  const lines = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
  const items = new Array(); if (!lines.length) return items;
  const first = lines.at(0), sep = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const cols = splitCsvRow(first, sep).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const nameIdx = cols.findIndex(c => c === 'name' || c === 'cardname'), qtyIdx = cols.findIndex(c => c === 'quantity' || c === 'count' || c === 'qty');
  const idIdx = cols.findIndex(c => c === 'scryfallid'), bNameIdx = cols.findIndex(c => ['bindername', 'foldername', 'folder', 'deck', 'listname'].includes(c));
  const bTypeIdx = cols.findIndex(c => c === 'bindertype');
  if (nameIdx !== -1 || idIdx !== -1) {
    for (let i = 1; i < lines.length; i++) {
      const row = splitCsvRow(lines.at(i), sep), name = nameIdx !== -1 ? (row.at(nameIdx) || '') : '', rawId = idIdx !== -1 ? (row.at(idIdx) || '') : '';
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
  let hdr = '';
  for (let i = 0; i < lines.length; i++) {
    const ln = lines.at(i);
    if (ln.startsWith('//')) { hdr = ln.replace(/^\/\/\s*/, '').trim(); continue; }
    const m = ln.match(/^(\d+)x?\s+(.+)$/i), qty = m ? parseInt(m.at(1), 10) : 1;
    const name = (m ? m.at(2) : ln).replace(/\s*\([A-Z0-9]+\)\s*\d*.*$/, '').trim();
    if (name) items.push({ name, scryId: '', qty, bName: hdr, dest: defaultTarget });
  }
  return items;
}
async function runBulkImport(target) {
  const el = document.getElementById(target === 'decks' ? 'deckImpTxt' : 'colImpTxt'), fileIn = document.getElementById(target === 'decks' ? 'deckFileIn' : 'colFileIn');
  if ((!el || !el.value.trim()) && fileIn && fileIn.files && fileIn.files.at(0)) { await handleCsvFile(fileIn, target); return; }
  if (!el || !el.value.trim()) { setImpStatus(target, 'Choose a CSV file or paste text first.'); return; }
  await processImportString(el.value, target);
}
async function processImportString(rawText, target) {
  const items = parseImportData(rawText, target);
  if (!items.length) { setImpStatus(target, 'No valid cards found.'); return; }
  if (target === 'folders' && ((document.getElementById('impMode') || {}).value || 'merge') === 'replace') { state.decks = {}; state.folders = {}; state.commanders = {}; }
  const uMap = new Map();
  items.forEach(it => { const k = it.scryId || it.name.toLowerCase().split(' // ').at(0); if (!uMap.has(k)) uMap.set(k, it.scryId ? { id: it.scryId } : { name: it.name.split(' // ').at(0) }); });
  const uIds = Array.from(uMap.values()), cache = new Map(), chunks = Math.ceil(uIds.length / 70);
  for (let c = 0; c < chunks; c++) {
    setImpStatus(target, 'Fetching batch ' + (c + 1) + ' of ' + chunks + ' (' + uIds.length + ' unique)...');
    const json = await (await fetch(API_BASE + '/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifiers: uIds.slice(c * 70, (c + 1) * 70) }) })).json();
    (json.data || new Array()).forEach(card => { cache.set(card.id, card); cache.set(card.name.toLowerCase().split(' // ').at(0), card); });
  }
  let added = 0; const deckSet = new Set(), folderSet = new Set();
  items.forEach(it => {
    const card = (it.scryId && cache.get(it.scryId)) || cache.get(it.name.toLowerCase().split(' // ').at(0)); if (!card) return;
    const obj = extractCardData(card); obj.count = it.qty;
    const store = it.dest === 'decks' ? state.decks : state.folders, bucket = it.bName || (it.dest === 'decks' ? state.curDeck : state.curFolder);
    if (it.dest === 'decks') deckSet.add(bucket); else folderSet.add(bucket);
    if (!store[bucket]) store[bucket] = new Array();
    const ex = store[bucket].find(x => x.name === obj.name);
    if (ex) ex.count += obj.count; else store[bucket].push(obj);
    if (it.dest === 'decks' && !state.commanders[bucket]) {
      const words = bucket.toLowerCase().split(/\s+/).filter(w => w.length > 3);
      if (words.some(w => obj.name.toLowerCase().includes(w)) && /legendary/i.test(obj.type)) state.commanders[bucket] = obj.id;
    }
    added += it.qty;
  });
  if (!Object.keys(state.folders).length) state.folders['Main Binder'] = new Array();
  if (!Object.keys(state.decks).length) state.decks['Main Deck'] = new Array();
  if (folderSet.size > 0) state.curFolder = Array.from(folderSet).at(0);
  if (deckSet.size > 0) state.curDeck = Array.from(deckSet).at(0);
  saveAndRender();
  setImpStatus(target, 'Done! ' + added + ' cards -> ' + folderSet.size + ' folder(s) & ' + deckSet.size + ' deck(s)!');
}
function exportDeckText() {
  const txt = (state.decks[state.curDeck] || new Array()).map(c => c.count + ' ' + c.name).join('\n');
  navigator.clipboard.writeText(txt).then(() => alert('Deck copied!'));
}
