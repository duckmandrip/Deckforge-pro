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
  const lines = clean.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (!lines.length) return new Array();

  const first = lines.at(0);
  let sep = ',';
  if (first.split('\t').length > first.split(',').length) sep = '\t';
  else if (first.split(';').length > first.split(',').length) sep = ';';

  if (first.includes(sep)) {
    const headers = splitCsvRow(first, sep).map(h => h.replace(/^"|"$/g, '').trim().toLowerCase());
    const nameIdx = headers.findIndex(h => h === 'name' || h === 'card name');
    const qtyIdx = headers.findIndex(h => h === 'quantity' || h === 'count');
    const binderIdx = headers.findIndex(h => h === 'binder name' || h === 'binder' || h === 'folder name' || h === 'folder' || h === 'deck name' || h === 'deck');
    const typeIdx = headers.findIndex(h => h === 'binder type' || h === 'list type' || h === 'category');
    const cmdrIdx = headers.findIndex(h => h === 'commander' || h === 'is commander');

    if (nameIdx > -1) {
      const items = new Array();
      for (let i = 1; i < lines.length; i++) {
        const cols = splitCsvRow(lines.at(i), sep);
        const name = cols.at(nameIdx);
        if (!name) continue;
        const count = qtyIdx > -1 ? (parseInt(cols.at(qtyIdx), 10) || 1) : 1;
        const rawGroup = binderIdx > -1 ? cols.at(binderIdx).trim() : '';
        const groupName = rawGroup || (defaultTarget === 'decks' ? state.curDeck : state.curFolder);
        const bType = typeIdx > -1 ? (cols.at(typeIdx) || '').trim().toLowerCase() : '';
        const isDeck = bType === 'deck' || bType.includes('deck') || (typeIdx === -1 && defaultTarget === 'decks');
        const isCmdr = cmdrIdx > -1 && (cols.at(cmdrIdx) || '').trim().toLowerCase() === 'true';
        items.push({ name, count, groupName, isDeck, isCmdr });
      }
      return items;
    }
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
    if (name) parsed.push({ name, count, groupName: curGroup, isDeck: curIsDeck, isCmdr });
  });
  return parsed;
}
function handleCsvFile(inputEl, target) {
  const file = inputEl.files && inputEl.files.at(0);
  if (!file) return;
  const stId = target === 'decks' ? 'deckImpStatus' : 'colImpStatus';
  const st = document.getElementById(stId);
  st.textContent = `Reading ${file.name}...`;

  const reader = new FileReader();
  reader.onload = function(evt) {
    const content = evt.target.result || '';
    inputEl.value = '';
    processImportString(content, target);
  };
  reader.onerror = function() {
    st.textContent = 'Failed to read file.';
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

  const entries = parseImportData(rawText, target);
  if (!entries.length) {
    st.textContent = 'No valid cards found in file.';
    return;
  }

  btn.disabled = true;
  const uniqueNames = Array.from(new Set(entries.map(e => e.name)));
  const cardMap = {};
  let missing = 0;

  for (let i = 0; i < uniqueNames.length; i += 70) {
    st.textContent = `Importing ${Math.min(i + 70, uniqueNames.length)} / ${uniqueNames.length} unique cards...`;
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
        else missing++;
      });
    } catch (err) {
      st.textContent = 'Network error: ' + err.message;
      btn.disabled = false;
      return;
    }
    if (i + 70 < uniqueNames.length) await new Promise(r => setTimeout(r, 110));
  }

  let totalCards = 0;
  const groups = new Set();

  entries.forEach(entry => {
    const cardObj = cardMap[entry.name.toLowerCase()];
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
