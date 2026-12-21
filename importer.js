function toggleImportBox(target) {
  const boxId = target === 'decks' ? 'deckImportBox' : 'colImportBox';
  const box = document.getElementById(boxId);
  box.className = box.className === 'fbox' ? 'fbox hide' : 'fbox';
}

function splitCsvRow(line, sep) {
  const out = new Array();
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line.at(i);
    if (ch === '"') {
      if (inQ && line.at(i + 1) === '"') { cur += '"'; i++; }
      else { inQ = !inQ; }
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

function parseImportData(rawText, defaultTarget) {
  const clean = rawText.replace(/\u0000/g, '').replace(/^\uFEFF/, '').trim();
  let lines = clean.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  if (!lines.length) return { items: new Array(), debug: 'File was empty (0 bytes)' };

  let forcedSep = '';
  if (/^sep\s*=\s*[,;\t]/i.test(lines.at(0))) {
    forcedSep = lines.at(0).slice(-1);
    lines = lines.slice(1);
  }
  if (!lines.length) return { items: new Array(), debug: 'No rows after sep= line' };

  const first = lines.at(0);
  let sep = forcedSep || ',';
  if (!forcedSep) {
    if (first.split('\t').length > first.split(',').length) sep = '\t';
    else if (first.split(';').length > first.split(',').length) sep = ';';
  }

  if (first.includes(sep)) {
    const row0 = splitCsvRow(first, sep).map(h => h.replace(/^"|"$/g, '').trim().toLowerCase());
    const hasHeader = row0.some(h => h.includes('name') || h.includes('quant') || h.includes('binder') || h.includes('set') || h.includes('scryfall'));

    let nameIdx = row0.findIndex(h => h === 'name' || h === 'card name' || h === 'card' || h === 'title');
    if (nameIdx === -1) nameIdx = row0.findIndex(h => h.includes('name') && !h.includes('binder') && !h.includes('set') && !h.includes('folder'));
    let qtyIdx = row0.findIndex(h => h.includes('quant') || h === 'count' || h === 'qty');
    let binderIdx = row0.findIndex(h => h.includes('binder name') || h === 'binder' || h === 'folder name' || h === 'folder' || h === 'deck name' || h === 'deck' || h === 'list');
    let typeIdx = row0.findIndex(h => h.includes('binder type') || h === 'list type' || h === 'category');
    let cmdrIdx = row0.findIndex(h => h.includes('commander'));
    let scryIdx = row0.findIndex(h => h === 'scryfall id' || h === 'scryfall_id');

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

    if (nameIdx === -1 && scryIdx === -1) {
      return { items: new Array(), debug: 'Headers found: ' + row0.join(' | ') };
    }

    const items = new Array();
    const startRow = hasHeader ? 1 : 0;

    for (let i = startRow; i < lines.length; i++) {
      const cols = splitCsvRow(lines.at(i), sep);
      const name = nameIdx > -1 ? (cols.at(nameIdx) || '').replace(/^"|"$/g, '').trim() : '';
      const scryId = scryIdx > -1 ? (cols.at(scryIdx) || '').replace(/^"|"$/g, '').trim() : '';
      if (!name && !scryId) continue;

      const count = qtyIdx > -1 ? (parseInt(cols.at(qtyIdx), 10) || 1) : 1;
      const rawGroup = binderIdx > -1 ? (cols.at(binderIdx) || '').replace(/^"|"$/g, '').trim() : '';
      const groupName = rawGroup || (defaultTarget === 'decks' ? state.curDeck : state.curFolder);
      const bType = typeIdx > -1 ? (cols.at(typeIdx) || '').replace(/^"|"$/g, '').trim().toLowerCase() : '';
      const isDeck = bType === 'deck' || bType.includes('deck') || (typeIdx === -1 && defaultTarget === 'decks');
      const isCmdr = cmdrIdx > -1 && (cols.at(cmdrIdx) || '').replace(/^"|"$/g, '').trim().toLowerCase() === 'true';
      items.push({ name, scryId, count, groupName, isDeck, isCmdr });
    }
    return { items, debug: '' };
  }

  const parsed = new Array();
  let curGroup = defaultTarget === 'decks' ? state.curDeck : state.curFolder;
  let curIsDeck = defaultTarget === 'decks';
  let nextIsCmdr = false;

  lines.forEach(line => {
    const low = line.toLowerCase();
    if (low === 'commander' || low === 'commander:' || low === '// commander') { nextIsCmdr = true; return; }
    if (low === 'deck' || low === 'mainboard' || low === 'sideboard') return;
    const isCmdr = nextIsCmdr || low.includes('*cmdr*');
    nextIsCmdr = false;
    const stripped = line.replace(/\*[^*]+\*/g, '').replace(/\([^)]+\)\s*\S*/g, '').trim();
    const m = stripped.match(/^(\d+)x?\s+(.+)$/i);
    const count = m ? parseInt(m.at(1), 10) : 1;
    const name = (m ? m.at(2) : stripped).trim();
    if (name) parsed.push({ name, scryId: '', count, groupName: curGroup, isDeck: curIsDeck, isCmdr });
  });
  return { items: parsed, debug: 'First line: ' + first.slice(0, 60) };
}
function handleCsvFile(inputEl, target) {
  const file = inputEl.files && inputEl.files.at(0);
  if (!file) return;
  const stId = target === 'decks' ? 'deckImpStatus' : 'colImpStatus';
  const st = document.getElementById(stId);

  if (file.size === 0) {
    st.textContent = 'File read as 0 bytes by browser. Try selecting from Internal Storage -> Download.';
    inputEl.value = '';
    return;
  }

  st.textContent = `Reading ${file.name}...`;
  const reader = new FileReader();
  reader.onload = function(evt) {
    const content = evt.target.result || '';
    inputEl.value = '';
    processImportString(content, target);
  };
  reader.onerror = function() {
    st.textContent = 'Browser blocked reading file.';
    inputEl.value = '';
  };
  reader.readAsText(file);
}

function runBulkImport(target) {
  const txtId = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
  const raw = document.getElementById(txtId).value;
  processImportString(raw, target);
}

async function processImportString(rawText, target) {
  const stId = target === 'decks' ? 'deckImpStatus' : 'colImpStatus';
  const btnId = target === 'decks' ? 'deckImpBtn' : 'colImpBtn';
  const txtId = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
  const st = document.getElementById(stId);
  const btn = document.getElementById(btnId);

  const result = parseImportData(rawText, target);
  const entries = result.items;
  if (!entries.length) {
    st.textContent = `Cards not recognized. (${result.debug})`;
    return;
  }

  btn.disabled = true;
  const uniqueMap = new Map();
  entries.forEach(e => {
    const key = (e.scryId || e.name).toLowerCase();
    if (!uniqueMap.has(key)) uniqueMap.set(key, e.scryId ? { id: e.scryId } : { name: e.name });
  });

  const uniqueKeys = Array.from(uniqueMap.keys());
  const cardMap = {};
  let missing = 0;

  for (let i = 0; i < uniqueKeys.length; i += 70) {
    st.textContent = `Importing ${Math.min(i + 70, uniqueKeys.length)} / ${uniqueKeys.length} unique cards...`;
    const chunkKeys = uniqueKeys.slice(i, i + 70);
    const identifiers = chunkKeys.map(k => uniqueMap.get(k));

    try {
      const res = await fetch(API_BASE + '/cards/collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers })
      });
      const data = await res.json();
      const cards = data.data || new Array();

      chunkKeys.forEach(k => {
        const req = uniqueMap.get(k);
        const match = req.id
          ? cards.find(c => c.id === req.id)
          : cards.find(c => c.name.toLowerCase() === req.name.toLowerCase() || c.name.toLowerCase().startsWith(req.name.toLowerCase() + ' //'));
        if (match) cardMap[k] = extractCardData(match);
        else missing++;
      });
    } catch (err) {
      st.textContent = 'Network error: ' + err.message;
      btn.disabled = false;
      return;
    }
    if (i + 70 < uniqueKeys.length) await new Promise(r => setTimeout(r, 110));
  }

  let totalCards = 0;
  const groups = new Set();

  entries.forEach(entry => {
    const key = (entry.scryId || entry.name).toLowerCase();
    const cardObj = cardMap[key];
    if (!cardObj) return;

    const bucket = entry.isDeck ? 'decks' : 'folders';
    const grp = entry.groupName;
    if (!state[bucket][grp]) state[bucket][grp] = new Array();

    const list = state[bucket][grp];
    const existing = list.find(x => x.id === cardObj.id);
    if (existing) existing.count += entry.count;
    else list.push({ ...cardObj, count: entry.count });

    if (entry.isDeck) {
      state.curDeck = grp;
      if (entry.isCmdr) state.commanders[grp] = cardObj;
    } else {
      state.curFolder = grp;
    }
    groups.add(grp);
    totalCards += entry.count;
  });

  saveAndRender();
  btn.disabled = false;
  document.getElementById(txtId).value = '';
  st.textContent = `Done! Imported ${totalCards} cards into ${groups.size} folder(s)/deck(s).` + (missing ? ` (${missing} not matched)` : '');
}

function exportDeckText() {
  const list = state.decks[state.curDeck] || new Array();
  const cmd = state.commanders[state.curDeck];
  if (!list.length) return alert('Active deck is empty.');
  const lines = list.map(x => `${x.count} ${x.name}${cmd && cmd.id === x.id ? ' *CMDR*' : ''}`);
  navigator.clipboard.writeText(lines.join('\n')).then(() => alert(`Copied "${state.curDeck}" to clipboard!`));
}
