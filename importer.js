const titleCase = s => String(s || '').trim().replace(/\s+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const sleep = ms => new Promise(r => setTimeout(r, ms));
function toggleImportBox(t) {
  const b = document.getElementById(t === 'decks' ? 'deckImportBox' : 'colImportBox');
  if (b) b.classList.toggle('hide');
}
function setImpStatus(t, msg) {
  const el = document.getElementById(t === 'decks' ? 'deckImpStatus' : 'colImpStatus');
  if (el) el.textContent = msg;
  const toast = document.getElementById('colToast');
  if (toast && t === 'folders') toast.textContent = msg;
}
function parseCsvRows(text, sep) {
  const rows = new Array(); let row = new Array(), cur = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i), nxt = text.charAt(i + 1);
    if (ch === '"') {
      if (inQ && nxt === '"') { cur += '"'; i++; } else inQ = !inQ;
    } else if (ch === sep && !inQ) { row.push(cur.trim()); cur = ''; }
    else if ((ch === '\n' || ch === '\r') && !inQ) {
      if (ch === '\r' && nxt === '\n') i++;
      row.push(cur.trim());
      if (row.some(Boolean)) rows.push(row);
      row = new Array(); cur = '';
    } else cur += ch;
  }
  row.push(cur.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
async function readFileUniversal(file) {
  if (file.text) { try { const t = await file.text(); if (t && t.trim()) return t; } catch (e) {} }
  try { const t2 = await new Response(file).text(); if (t2 && t2.trim()) return t2; } catch (e) {}
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result || ''));
    r.onerror = () => rej(new Error('Storage access blocked — copy CSV to Downloads first'));
    r.readAsText(file);
  });
}
async function handleCsvFile(inputEl, target) {
  const file = inputEl && inputEl.files && inputEl.files.at(0);
  if (!file) { setImpStatus(target, 'No file selected.'); return; }
  setImpStatus(target, 'Reading ' + file.name + ' (' + Math.round(file.size / 1024) + ' KB)...');
  try {
    const text = await readFileUniversal(file);
    if (!text || !text.trim()) { setImpStatus(target, 'Empty file (0B). Move CSV to Downloads folder first.'); return; }
    const box = document.getElementById(target === 'decks' ? 'deckImpTxt' : 'colImpTxt');
    if (box) box.value = text;
    await processImportString(text, target);
  } catch (err) { setImpStatus(target, 'Read failed: ' + err.message); }
}
document.addEventListener('DOMContentLoaded', () => {
  const cIn = document.getElementById('colFileIn'), dIn = document.getElementById('deckFileIn');
  if (cIn) cIn.addEventListener('change', () => handleCsvFile(cIn, 'folders'));
  if (dIn) dIn.addEventListener('change', () => handleCsvFile(dIn, 'decks'));
});
function parseImportData(rawText, defaultTarget) {
  const clean = rawText.replace(/^\uFEFF/, '').trim();
  const items = new Array(); if (!clean) return items;
  const firstLine = clean.split(/\r?\n/).at(0) || '';
  const sep = firstLine.includes('\t') ? '\t' : (firstLine.split(';').length > firstLine.split(',').length ? ';' : ',');
  const rows = parseCsvRows(clean, sep); if (!rows.length) return items;
  const cols = rows.at(0).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const nameIdx = cols.findIndex(c => ['name', 'cardname', 'card'].includes(c));
  const qtyIdx = cols.findIndex(c => ['quantity', 'count', 'qty', 'amount'].includes(c));
  const idIdx = cols.findIndex(c => ['scryfallid', 'id'].includes(c));
  const foilIdx = cols.findIndex(c => c === 'foil');
  const priceIdx = cols.findIndex(c => c === 'purchaseprice');
  const bNameIdx = cols.findIndex(c => ['bindername', 'foldername', 'folder', 'deck', 'deckname', 'listname'].includes(c));
  const bTypeIdx = cols.findIndex(c => ['bindertype', 'type', 'containertype'].includes(c));
  if (nameIdx !== -1 || idIdx !== -1) {
    for (let i = 1; i < rows.length; i++) {
      const r = rows.at(i), name = nameIdx !== -1 ? (r.at(nameIdx) || '') : '', rawId = idIdx !== -1 ? (r.at(idIdx) || '') : '';
      const scryId = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(rawId) ? rawId : '';
      const qty = Math.max(1, parseInt(qtyIdx !== -1 ? r.at(qtyIdx) : '1', 10) || 1);
      const isFoil = foilIdx !== -1 && /foil|etched/i.test(r.at(foilIdx) || '');
      const csvPrice = priceIdx !== -1 ? (parseFloat(r.at(priceIdx)) || 0) : 0;
      const bName = bNameIdx !== -1 ? titleCase(r.at(bNameIdx)) : '';
      const bType = bTypeIdx !== -1 ? (r.at(bTypeIdx) || '').toLowerCase().trim() : '';
      if (!name && !scryId) continue;
      const dest = bType.includes('deck') ? 'decks' : (bType ? 'folders' : defaultTarget);
      items.push({ name, scryId, qty, isFoil, csvPrice, bName, dest });
    }
    return items;
  }
  let hdr = '';
  for (let i = 0; i < rows.length; i++) {
    const ln = rows.at(i).join(' ').trim();
    if (ln.startsWith('//')) { hdr = titleCase(ln.replace(/^\/\/\s*/, '')); continue; }
    const m = ln.match(/^(\d+)x?\s+(.+)$/i), qty = m ? parseInt(m.at(1), 10) : 1;
    const name = (m ? m.at(2) : ln).replace(/\s*\([A-Z0-9]+\)\s*\d*.*$/, '').trim();
    if (name) items.push({ name, scryId: '', qty, isFoil: false, csvPrice: 0, bName: hdr, dest: defaultTarget });
  }
  return items;
}
function pickCommander(bucket, list) {
  const bClean = bucket.toLowerCase().replace(/[^a-z0-9]/g, '');
  const words = bucket.toLowerCase().split(/\s+/).filter(w => w.length > 2 && !['the', 'and', 'deck'].includes(w));
  let best = null, top = 0;
  list.forEach(c => {
    if (!/legendary/i.test(c.type || '') || !/(creature|planeswalker|vehicle)/i.test(c.type || '')) return;
    const nLow = c.name.toLowerCase(), nClean = nLow.replace(/[^a-z0-9]/g, '');
    let sc = words.reduce((s, w) => s + (nLow.includes(w) ? w.length : 0), 0);
    if (bClean.length > 3 && nClean.includes(bClean)) sc += 6;
    if (sc > 0 && (c.rarity === 'mythic' || c.rarity === 'rare')) sc += 2;
    if (sc > top) { top = sc; best = c.id; }
  });
  return best || '';
}
async function fetchBatch(ids) {
  for (let t = 0; t < 2; t++) {
    try {
      const res = await fetch(API_BASE + '/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifiers: ids }) });
      if (res.ok) return await res.json();
    } catch (e) {}
    await sleep(400);
  }
  return { data: new Array() };
}
async function runBulkImport(target) {
  const el = document.getElementById(target === 'decks' ? 'deckImpTxt' : 'colImpTxt');
  const fileIn = document.getElementById(target === 'decks' ? 'deckFileIn' : 'colFileIn');
  if ((!el || !el.value.trim()) && fileIn && fileIn.files && fileIn.files.at(0)) { await handleCsvFile(fileIn, target); return; }
  if (!el || !el.value.trim()) { setImpStatus(target, 'Choose a CSV file or paste text first.'); return; }
  await processImportString(el.value, target);
}
async function processImportString(rawText, target) {
  const items = parseImportData(rawText, target);
  if (!items.length) { setImpStatus(target, 'No valid cards found.'); return; }
  if (target === 'folders' && ((document.getElementById('impMode') || {}).value || 'replace') === 'replace') {
    state.decks = {}; state.folders = {}; state.commanders = {};
  }
  const uMap = new Map();
  items.forEach(it => {
    const k = it.scryId || it.name.toLowerCase().split(' // ').at(0);
    if (!uMap.has(k)) uMap.set(k, it.scryId ? { id: it.scryId } : { name: it.name.split(' // ').at(0) });
  });
  const uIds = Array.from(uMap.values()), cache = new Map(), chunks = Math.ceil(uIds.length / 70);
  for (let c = 0; c < chunks; c++) {
    setImpStatus(target, 'Loading batch ' + (c + 1) + '/' + chunks + ' (' + uIds.length + ' unique)...');
    if (c > 0) await sleep(120);
    const json = await fetchBatch(uIds.slice(c * 70, (c + 1) * 70));
    (json.data || new Array()).forEach(card => { const lo = card.name.toLowerCase(); cache.set(card.id, card); cache.set(lo, card); cache.set(lo.split(' // ').at(0), card); });
  }
  let added = 0; const deckSet = new Set(), folderSet = new Set();
  items.forEach(it => {
    const lo = it.name.toLowerCase(), card = (it.scryId && cache.get(it.scryId)) || cache.get(lo) || cache.get(lo.split(' // ').at(0)); if (!card) return;
    const obj = extractCardData(card); obj.count = it.qty;
    if (it.isFoil && card.prices && card.prices.usd_foil) obj.price = parseFloat(card.prices.usd_foil) || obj.price;
    else if (!obj.price && it.csvPrice) obj.price = it.csvPrice;
    const store = it.dest === 'decks' ? state.decks : state.folders;
    const bucket = it.bName || (it.dest === 'decks' ? state.curDeck : state.curFolder);
    if (it.dest === 'decks') deckSet.add(bucket); else folderSet.add(bucket);
    if (!store[bucket]) store[bucket] = new Array();
    const ex = store[bucket].find(x => x.name === obj.name);
    if (ex) { ex.price = ((ex.price * ex.count) + (obj.price * obj.count)) / (ex.count + obj.count); ex.count += obj.count; }
    else store[bucket].push(obj);
    added += it.qty;
  });
  deckSet.forEach(b => { if (!state.commanders[b]) state.commanders[b] = pickCommander(b, state.decks[b]); });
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
