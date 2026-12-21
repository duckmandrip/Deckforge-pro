function toggleImportBox(target) {
  const boxId = target === 'decks' ? 'deckImportBox' : 'colImportBox';
  const box = document.getElementById(boxId);
  box.className = box.className === 'fbox' ? 'fbox hide' : 'fbox';
}

function splitCsvLine(line, sep) {
  const cols = new Array();
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line.at(i);
    if (ch === '"') { inQ = !inQ; }
    else if (ch === sep && !inQ) { cols.push(cur.trim()); cur = ''; }
    else { cur += ch; }
  }
  cols.push(cur.trim());
  return cols;
}

function parseManaBoxCsv(raw, defaultTarget) {
  const clean = raw.replace(/\u0000/g, '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return new Array();

  const first = lines.at(0);
  let sep = ',';
  if (first.split('\t').length > first.split(',').length) sep = '\t';
  else if (first.split(';').length > first.split(',').length) sep = ';';

  const row0 = splitCsvLine(first, sep).map(h => h.replace(/["'\uFEFF]/g, '').trim().toLowerCase());
  const hasHeader = row0.some(h => h.includes('name') || h.includes('quant') || h.includes('binder') || h.includes('set') || h.includes('scryfall'));

  let nameIdx = row0.findIndex(h => h === 'name' || h === 'card name' || h === 'card');
  if (nameIdx === -1) nameIdx = row0.findIndex(h => h.includes('name') && !h.includes('binder') && !h.includes('set') && !h.includes('folder'));
  let qtyIdx = row0.findIndex(h => h.includes('quant') || h === 'count' || h === 'qty');
  let binderIdx = row0.findIndex(h => h.includes('binder name') || h === 'binder' || h === 'folder' || h === 'list' || h === 'deck');
  let typeIdx = row0.findIndex(h => h.includes('binder type') || h === 'type' || h === 'category');
  let cmdrIdx = row0.findIndex(h => h.includes('commander'));

  if (!hasHeader) {
    if (row0.length >= 4 && (row0.at(1) === 'binder' || row0.at(1) === 'deck')) {
      binderIdx = 0; typeIdx = 1; nameIdx = 2;
      qtyIdx = row0.findIndex((v, idx) => idx > 2 && /^\d+$/.test(v));
    } else if (/^\d+$/.test(row0.at(0))) {
      qtyIdx = 0; nameIdx = 1;
    } else {
      nameIdx = 0;
      qtyIdx = row0.findIndex((v, idx) => idx > 0 && /^\d+$/.test(v));
    }
  }

  if (nameIdx === -1) return new Array();
  const items = new Array();
  const startRow = hasHeader ? 1 : 0;

  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCsvLine(lines.at(i), sep).map(c => c.replace(/^"|"$/g, '').trim());
    const name = cols.at(nameIdx);
    if (!name) continue;
    const count = qtyIdx > -1 ? (parseInt(cols.at(qtyIdx), 10) || 1) : 1;
    const rawGroup = binderIdx > -1 ? cols.at(binderIdx) : '';
    const groupName = rawGroup || (defaultTarget === 'decks' ? state.curDeck : state.curFolder);
    const bType = typeIdx > -1 ? (cols.at(typeIdx) || '').toLowerCase() : '';
    const isDeck = bType ? bType.includes('deck') : (defaultTarget === 'decks');
    const isCmdr = cmdrIdx > -1 && (cols.at(cmdrIdx) || '').toLowerCase() === 'true';
    items.push({ name, count, groupName, isDeck, isCmdr });
  }
  return items;
}

function parseDeckText(raw, defaultTarget) {
  const cleanRaw = raw.replace(/\u0000/g, '').replace(/^\uFEFF/, '').trim();
  const firstLine = (cleanRaw.split(/\r?\n/).at(0) || '');
  if (firstLine.includes(',') || firstLine.includes(';') || firstLine.includes('\t')) {
    const csvRes = parseManaBoxCsv(cleanRaw, defaultTarget);
    if (csvRes.length) return csvRes;
  }

  const lines = cleanRaw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const parsed = new Array();
  let nextIsCmdr = false;
  let curGroup = defaultTarget === 'decks' ? state.curDeck : state.curFolder;
  let curIsDeck = defaultTarget === 'decks';

  lines.forEach(line => {
    const low = line.toLowerCase();
    if (low === 'commander' || low === 'commander:' || low === '// commander') { nextIsCmdr = true; return; }
    const secMatch = line.match(/^(?:\/\/|\[)\s*(.+?)\]?$/);
    if (secMatch && !low.startsWith('// deck') && !low.startsWith('// main')) {
      const secTitle = secMatch.at(1).trim();
      if (secTitle.toLowerCase().startsWith('deck:')) { curIsDeck = true; curGroup = secTitle.slice(5).trim() || 'Imported Deck'; }
      else { curGroup = secTitle; }
      return;
    }
    if (low === 'deck' || low === 'mainboard' || low === 'sideboard') return;

    const isCmdr = nextIsCmdr || low.includes('*cmdr*');
    nextIsCmdr = false;

    const clean = line.replace(/\*[^*]+\*/g, '').replace(/\([^)]+\)\s*\S*/g, '').trim();
    const match = clean.match(/^(\d+)x?\s+(.+)$/i);
    const count = match ? parseInt(match.at(1), 10) : 1;
    const name = (match ? match.at(2) : clean).trim();

    if (name) parsed.push({ name, count, groupName: curGroup, isDeck: curIsDeck, isCmdr });
  });
  return parsed;
}
async function handleCsvFile(inputEl, target) {
  const file = inputEl.files && inputEl.files.at(0);
  if (!file) return;
  const txtId = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
  const stId = target === 'decks' ? 'deckImpStatus' : 'colImpStatus';
  const st = document.getElementById(stId);
  st.textContent = `Reading ${file.name}...`;
  try {
    const buf = await file.arrayBuffer();
    const text = new TextDecoder('utf-8').decode(buf);
    document.getElementById(txtId).value = text;
    inputEl.value = '';
    runBulkImport(target);
  } catch (err) {
    st.textContent = 'File read error: ' + err.message;
  }
}

async function runBulkImport(target) {
  const txtId = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
  const stId = target === 'decks' ? 'deckImpStatus' : 'colImpStatus';
  const btnId = target === 'decks' ? 'deckImpBtn' : 'colImpBtn';

  const rawVal = document.getElementById(txtId).value;
  const entries = parseDeckText(rawVal, target);
  const st = document.getElementById(stId);
  const btn = document.getElementById(btnId);

  if (!entries.length) {
    const lines = rawVal.replace(/\u0000/g, '').trim().split(/\r?\n/);
    st.textContent = `Unrecognized. Line 1: "${(lines.at(0)||'').slice(0,50)}" | Line 2: "${(lines.at(1)||'').slice(0,50)}"`;
    return;
  }
  btn.disabled = true;

  const uniqueNames = Array.from(new Set(entries.map(e => e.name)));
  const cardMap = {};
  let notFound = new Array();

  for (let i = 0; i < uniqueNames.length; i += 70) {
    st.textContent = `Fetching ${Math.min(i + 70, uniqueNames.length)} / ${uniqueNames.length} unique cards...`;
    const chunk = uniqueNames.slice(i, i + 70);
    const identifiers = chunk.map(name => ({ name }));

    try {
      const res = await fetch(API_BASE + '/cards/collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers })
      });
      const data = await res.json();
      const cards = data.data || new Array();

      chunk.forEach(reqName => {
        const match = cards.find(c =>
          c.name.toLowerCase() === reqName.toLowerCase() ||
          c.name.toLowerCase().startsWith(reqName.toLowerCase() + ' //')
        );
        if (match) cardMap[reqName.toLowerCase()] = extractCardData(match);
        else notFound.push(reqName);
      });
    } catch (err) {
      st.textContent = 'Import error: ' + err.message;
      btn.disabled = false;
      return;
    }
    if (i + 70 < uniqueNames.length) await new Promise(r => setTimeout(r, 110));
  }

  let importedCount = 0;
  const createdGroups = new Set();

  entries.forEach(entry => {
    const cardObj = cardMap[entry.name.toLowerCase()];
    if (!cardObj) return;

    const bucketType = entry.isDeck ? 'decks' : 'folders';
    const grp = entry.groupName || (entry.isDeck ? state.curDeck : state.curFolder);
    if (!state[bucketType][grp]) state[bucketType][grp] = new Array();

    const list = state[bucketType][grp];
    const existing = list.find(x => x.id === cardObj.id);
    if (existing) existing.count += entry.count;
    else list.push({ ...cardObj, count: entry.count });

    if (entry.isDeck) {
      state.curDeck = grp;
      if (entry.isCmdr) state.commanders[grp] = cardObj;
    } else {
      state.curFolder = grp;
    }
    createdGroups.add(grp);
    importedCount += entry.count;
  });

  saveAndRender();
  btn.disabled = false;
  document.getElementById(txtId).value = '';
  const groupList = Array.from(createdGroups).join(', ');
  st.textContent = `Imported ${importedCount} cards into: ${groupList}` + (notFound.length ? ` | Missing: ${notFound.slice(0, 3).join(', ')}` : '');
}

function exportDeckText() {
  const list = state.decks[state.curDeck] || new Array();
  const cmd = state.commanders[state.curDeck];
  if (!list.length) return alert('Active deck is empty.');
  const lines = list.map(x => `${x.count} ${x.name}${cmd && cmd.id === x.id ? ' *CMDR*' : ''}`);
  navigator.clipboard.writeText(lines.join('\n')).then(() => alert(`Copied "${state.curDeck}" to clipboard!`));
}
