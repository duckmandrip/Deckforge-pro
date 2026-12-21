function toggleImportBox(target) {
  const boxId = target === 'decks' ? 'deckImportBox' : 'colImportBox';
  const box = document.getElementById(boxId);
  box.className = box.className === 'fbox' ? 'fbox hide' : 'fbox';
}

function parseDeckText(raw) {
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  const parsed = new Array();
  let nextIsCmdr = false;

  lines.forEach(line => {
    const low = line.toLowerCase();
    if (low === 'commander' || low === 'commander:' || low === '// commander') {
      nextIsCmdr = true;
      return;
    }
    if (low.startsWith('//') || low === 'deck' || low === 'mainboard' || low === 'sideboard') {
      nextIsCmdr = false;
      return;
    }
    const isCmdr = nextIsCmdr || low.includes('*cmdr*');
    nextIsCmdr = false;

    const clean = line.replace(/\*[^*]+\*/g, '').replace(/\([^)]+\)\s*\S*/g, '').trim();
    const match = clean.match(/^(\d+)x?\s+(.+)$/i);
    const count = match ? parseInt(match.at(1), 10) : 1;
    const name = (match ? match.at(2) : clean).trim();

    if (name) parsed.push({ name, count, isCmdr });
  });
  return parsed;
}

async function runBulkImport(target) {
  const txtId = target === 'decks' ? 'deckImpTxt' : 'colImpTxt';
  const stId = target === 'decks' ? 'deckImpStatus' : 'colImpStatus';
  const btnId = target === 'decks' ? 'deckImpBtn' : 'colImpBtn';

  const entries = parseDeckText(document.getElementById(txtId).value);
  const st = document.getElementById(stId);
  const btn = document.getElementById(btnId);

  if (!entries.length) { st.textContent = 'Paste a card list first.'; return; }
  btn.disabled = true;
  st.textContent = `Fetching ${entries.length} unique cards...`;

  let imported = 0;
  let notFound = new Array();

  for (let i = 0; i < entries.length; i += 70) {
    const chunk = entries.slice(i, i + 70);
    const identifiers = chunk.map(item => ({ name: item.name }));

    try {
      const res = await fetch(API_BASE + '/cards/collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers })
      });
      const data = await res.json();
      const cards = data.data || new Array();

      chunk.forEach(entry => {
        const match = cards.find(c =>
          c.name.toLowerCase() === entry.name.toLowerCase() ||
          c.name.toLowerCase().startsWith(entry.name.toLowerCase() + ' //')
        );
        if (match) {
          const cardObj = extractCardData(match);
          const list = target === 'decks' ? state.decks[state.curDeck] : state.folders[state.curFolder];
          const existing = list.find(x => x.id === cardObj.id);
          if (existing) existing.count += entry.count;
          else list.push({ ...cardObj, count: entry.count });

          if (target === 'decks' && entry.isCmdr) state.commanders[state.curDeck] = cardObj;
          imported += entry.count;
        } else {
          notFound.push(entry.name);
        }
      });
    } catch (err) {
      st.textContent = 'Import error: ' + err.message;
      btn.disabled = false;
      return;
    }
  }

  saveAndRender();
  btn.disabled = false;
  document.getElementById(txtId).value = '';
  st.textContent = `Imported ${imported} cards!` + (notFound.length ? ` Missing: ${notFound.slice(0, 4).join(', ')}` : '');
}

function exportDeckText() {
  const list = state.decks[state.curDeck] || new Array();
  const cmd = state.commanders[state.curDeck];
  if (!list.length) return alert('Active deck is empty.');
  const lines = list.map(x => `${x.count} ${x.name}${cmd && cmd.id === x.id ? ' *CMDR*' : ''}`);
  navigator.clipboard.writeText(lines.join('\n')).then(() => alert(`Copied "${state.curDeck}" to clipboard!`));
}
