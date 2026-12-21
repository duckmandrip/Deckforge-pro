const API = 'https://scryfall.com', HDR = { headers: { 'Accept': 'application/json' } };
let deck = JSON.parse(localStorage.getItem('df_d') || '[]');
let col = JSON.parse(localStorage.getItem('df_c') || '[]');
let savedDecks = JSON.parse(localStorage.getItem('df_sd') || '{}');
let found = [], pod = null, peer = null, conns = [], hostConn = null, mySeat = 0;

const save = () => {
  localStorage.setItem('df_d', JSON.stringify(deck));
  localStorage.setItem('df_c', JSON.stringify(col));
  localStorage.setItem('df_sd', JSON.stringify(savedDecks));
};

const tab = n => [1,2,3,4,5].forEach(i => {
  document.getElementById('p'+i).className = i===n ? '' : 'hide';
  document.getElementById('b'+i).className = i===n ? 'on' : '';
});

const toggleMode = () => {
  const isPvp = document.getElementById('modeSel').value === 'pvp';
  document.getElementById('cpuBox').className = isPvp ? 'hide' : '';
  document.getElementById('pvpBox').className = isPvp ? '' : 'hide';
};

const imgUrl = c => c.image_uris?.small || c.card_faces?.[0]?.image_uris?.small || '';

async function search(e) {
  e.preventDefault(); const q = document.getElementById('q').value.trim(); if (!q) return;
  const msg = document.getElementById('sMsg'); msg.textContent = ''; document.getElementById('sbtn').textContent = '...';
  try {
    const res = await fetch(`${API}/cards/search?q=${encodeURIComponent(q)}`, HDR), r = await res.json();
    if (!res.ok) { msg.textContent = r.details || 'No cards found.'; found = []; }
    else found = (r.data || []).slice(0, 15);
  } catch (err) { msg.textContent = 'Error: ' + err.message; found = []; }
  document.getElementById('sbtn').textContent = 'Search';
  document.getElementById('res').innerHTML = found.map((c, i) => `<div class="card"><img src="${imgUrl(c)}"/><div class="cname">${c.name}</div><div class="cprice">$${c.prices?.usd || '0.00'}</div><div class="cbtns"><button style="background:#10b981" onclick="add('deck',${i})">+Deck</button><button onclick="add('col',${i})">+Col</button></div></div>`).join('');
}

function addCardObj(target, card, count) {
  const list = target === 'deck' ? deck : col, ex = list.find(x => x.card.id === card.id);
  if (ex) ex.count += count; else list.push({ card, count });
}

const add = (t, i) => { addCardObj(t, found[i], 1); save(); render(); };
const mod = (t, id, d) => {
  if (t==='deck') deck = deck.map(x => x.card.id===id ? {...x, count:x.count+d} : x).filter(x => x.count>0);
  else col = col.map(x => x.card.id===id ? {...x, count:x.count+d} : x).filter(x => x.count>0);
  save(); render();
};

function saveDeckSlot() {
  const name = document.getElementById('deckName').value.trim();
  if (!name || !deck.length) return alert('Enter a deck name and add cards first.');
  savedDecks[name] = JSON.parse(JSON.stringify(deck));
  save(); render(); alert(`Saved "${name}"!`);
}

function loadDeckSlot(name) {
  if (!savedDecks[name]) return;
  deck = JSON.parse(JSON.stringify(savedDecks[name]));
  save(); render();
}

async function importManaBox() {
  const lines = document.getElementById('impTxt').value.split('\n').map(l => l.trim()).filter(Boolean);
  const target = document.getElementById('impTarget').value, st = document.getElementById('impStatus');
  if (!lines.length) return; document.getElementById('impBtn').disabled = true;
  for (let i = 0; i < lines.length; i++) {
    st.textContent = `Fetching ${i+1} of ${lines.length}...`;
    const m = lines[i].match(/^(\d+)x?\s+([^(]+)/i), count = m ? parseInt(m[1]) : 1, name = (m ? m[2] : lines[i]).trim();
    const card = await fetch(`${API}/cards/named?fuzzy=${encodeURIComponent(name)}`, HDR).then(r => r.json()).catch(() => null);
    if (card && card.id) addCardObj(target, card, count);
    await new Promise(r => setTimeout(r, 90));
  }
  save(); render(); document.getElementById('impBtn').disabled = false;
  st.textContent = 'Import complete!'; document.getElementById('impTxt').value = '';
}
function expandDeck(list) {
  let pool = [];
  list.forEach(({ card, count }) => { for (let i = 0; i < count; i++) pool.push(card); });
  return pool.sort(() => Math.random() - 0.5);
}

function startCpuPod() {
  if (!deck.length) return alert('Build or load your deck first!');
  const hp = document.getElementById('fmt').value === 'commander' ? 40 : 20;
  const picks = ['cpu1', 'cpu2', 'cpu3'].map(id => document.getElementById(id).value).filter(Boolean);
  if (!picks.length) return alert('Save a deck first and assign at least 1 CPU seat!');
  mySeat = 0;
  const myLib = expandDeck(deck);
  const seats = [{ name: 'You (P1)', isCpu: false, life: hp, lands: 0, landPlayed: false, board: [], lib: myLib, hand: myLib.splice(0, 7) }];
  picks.forEach((dName, idx) => {
    const cLib = expandDeck(savedDecks[dName]);
    seats.push({ name: `CPU ${idx+2} (${dName})`, isCpu: true, life: hp, lands: 0, board: [], lib: cLib, hand: cLib.splice(0, 7) });
  });
  pod = { mode: 'cpu', turnIdx: 0, targetIdx: 1, log: [`${seats.length}-Player CPU Pod started!`], seats };
  renderPod();
}

function hostPod() {
  if (!deck.length) return alert('Load or build your deck first!');
  conns = []; mySeat = 0;
  const code = 'pod-' + Math.random().toString(36).substring(2, 7);
  document.getElementById('roomStatus').textContent = 'Creating 4-player pod...';
  peer = new Peer(code);
  peer.on('open', id => {
    document.getElementById('roomStatus').innerHTML = `Pod Code: <b>${id}</b> (1/4 Players joined)`;
    document.getElementById('beginPvpBtn').className = '';
  });
  peer.on('connection', c => {
    if (conns.length >= 3) return c.close();
    conns.push(c);
    const seatNum = conns.length;
    c.on('open', () => {
      c.send({ type: 'welcome', seat: seatNum });
      document.getElementById('roomStatus').innerHTML = `Pod Code: <b>${peer.id}</b> (${conns.length+1}/4 Players ready)`;
    });
    c.on('data', msg => {
      if (msg.type === 'state') {
        pod = msg.pod;
        conns.forEach(other => { if (other !== c && other.open) other.send(msg); });
        renderPod();
      }
    });
  });
}

function joinPod() {
  if (!deck.length) return alert('Load or build your deck first!');
  const id = document.getElementById('joinId').value.trim(); if (!id) return;
  document.getElementById('roomStatus').textContent = 'Joining pod...';
  peer = new Peer();
  peer.on('open', () => {
    hostConn = peer.connect(id);
    hostConn.on('data', msg => {
      if (msg.type === 'welcome') {
        mySeat = msg.seat;
        document.getElementById('roomStatus').textContent = `Joined as Player ${mySeat+1}! Waiting for host to start...`;
      } else if (msg.type === 'state') {
        pod = msg.pod;
        if (!pod.seats[mySeat].ready) {
          const lib = expandDeck(deck);
          pod.seats[mySeat].lib = lib; pod.seats[mySeat].hand = lib.splice(0, 7); pod.seats[mySeat].ready = true;
          broadcastPod();
        }
        renderPod();
      }
    });
  });
}

function startOnlinePod() {
  const hp = document.getElementById('fmt').value === 'commander' ? 40 : 20;
  const total = conns.length + 1;
  if (total < 2) return alert('Wait for at least 1 friend to join!');
  const myLib = expandDeck(deck);
  const seats = [{ name: 'Player 1 (Host)', life: hp, lands: 0, landPlayed: false, board: [], lib: myLib, hand: myLib.splice(0, 7), ready: true }];
  for (let i = 1; i < total; i++) seats.push({ name: `Player ${i+1}`, life: hp, lands: 0, landPlayed: false, board: [], lib: [], hand: [], ready: false });
  pod = { mode: 'pvp', turnIdx: 0, targetIdx: 1, log: [`${total}-Player Online Pod started!`], seats };
  broadcastPod(); renderPod();
}

function broadcastPod() {
  if (pod?.mode !== 'pvp') return;
  const payload = { type: 'state', pod };
  if (mySeat === 0) conns.forEach(c => { if (c.open) c.send(payload); });
  else if (hostConn?.open) hostConn.send(payload);
}
function nextLivingSeat(idx) {
  for (let i = 1; i <= pod.seats.length; i++) {
    const nxt = (idx + i) % pod.seats.length;
    if (pod.seats[nxt].life > 0) return nxt;
  }
  return idx;
}

function playCard(idx) {
  if (pod.turnIdx !== mySeat) return alert('Wait for your turn!');
  const me = pod.seats[mySeat], c = me.hand[idx], isLand = (c.type_line || '').toLowerCase().includes('land'), cost = Math.floor(c.cmc || 0);
  if (isLand) {
    if (me.landPlayed) return alert('Already played a land this turn.');
    me.lands++; me.landPlayed = true; me.hand.splice(idx, 1);
    pod.log.unshift(`${me.name} played ${c.name} (${me.lands} mana).`);
  } else {
    if (cost > me.lands) return alert(`Need ${cost} mana.`);
    me.hand.splice(idx, 1);
    if ((c.type_line || '').toLowerCase().includes('creature')) {
      const pwr = parseInt(c.power) || 2;
      me.board.push({ name: c.name, pwr });
      pod.log.unshift(`${me.name} summoned ${c.name} (${pwr} pwr).`);
    } else {
      const tgt = pod.seats[pod.targetIdx];
      tgt.life -= 2;
      pod.log.unshift(`${me.name} cast ${c.name} -> 2 dmg to ${tgt.name}.`);
    }
  }
  broadcastPod(); renderPod();
}

function endTurn() {
  if (pod.turnIdx !== mySeat) return;
  const me = pod.seats[mySeat], tgt = pod.seats[pod.targetIdx];
  const dmg = me.board.reduce((s, x) => s + x.pwr, 0);
  if (dmg > 0 && tgt && tgt.life > 0) {
    tgt.life -= dmg;
    pod.log.unshift(`${me.name} attacked ${tgt.name} for ${dmg} damage!`);
  }
  advanceTurn();
}

function advanceTurn() {
  const alive = pod.seats.filter(s => s.life > 0);
  if (alive.length <= 1) {
    pod.log.unshift(`🏆 ${alive[0]?.name || 'Nobody'} WINS THE POD!`);
    broadcastPod(); return renderPod();
  }
  pod.turnIdx = nextLivingSeat(pod.turnIdx);
  const active = pod.seats[pod.turnIdx];
  active.landPlayed = false;
  if (active.lib.length) active.hand.push(active.lib.shift());
  pod.log.unshift(`--- ${active.name}'s Turn ---`);

  if (pod.mode === 'cpu' && active.isCpu) {
    const lIdx = active.hand.findIndex(c => (c.type_line || '').toLowerCase().includes('land'));
    if (lIdx > -1) { const l = active.hand.splice(lIdx, 1)[0]; active.lands++; pod.log.unshift(`${active.name} played ${l.name}.`); }
    const sIdx = active.hand.findIndex(c => !(c.type_line || '').toLowerCase().includes('land') && Math.floor(c.cmc || 0) <= active.lands);
    const foeIdx = nextLivingSeat(pod.turnIdx);
    if (sIdx > -1) {
      const sp = active.hand.splice(sIdx, 1)[0];
      if ((sp.type_line || '').toLowerCase().includes('creature')) {
        const pwr = parseInt(sp.power) || 2; active.board.push({ name: sp.name, pwr }); pod.log.unshift(`${active.name} summoned ${sp.name}.`);
      } else { pod.seats[foeIdx].life -= 2; pod.log.unshift(`${active.name} cast ${sp.name} -> 2 dmg to ${pod.seats[foeIdx].name}.`); }
    }
    const cDmg = active.board.reduce((s, x) => s + x.pwr, 0);
    if (cDmg > 0) { pod.seats[foeIdx].life -= cDmg; pod.log.unshift(`${active.name} attacked ${pod.seats[foeIdx].name} for ${cDmg} dmg!`); }
    return setTimeout(advanceTurn, 450);
  }
  if (pod.targetIdx === mySeat || pod.seats[pod.targetIdx]?.life <= 0) pod.targetIdx = nextLivingSeat(mySeat);
  broadcastPod(); renderPod();
}

function renderPod() {
  if (!pod) return;
  const me = pod.seats[mySeat], isMyTurn = pod.turnIdx === mySeat;
  const oppOpts = pod.seats.map((s, i) => i !== mySeat && s.life > 0 ? `<option value="${i}" ${pod.targetIdx===i?'selected':''}>Target: ${s.name}</option>` : '').join('');
  document.getElementById('arena').innerHTML = `
    <div class="pod-grid">${pod.seats.map((s, i) => `<div class="seat ${pod.turnIdx===i?'turn':''}"><b>${s.name}</b><br><span style="color:${s.life>0?'#10b981':'#ef4444'};font-weight:700">${s.life>0?s.life+' HP':'ELIMINATED'}</span> • ${s.lands} Mana<br><span style="color:#9ca3af">Board: ${s.board.map(b=>`${b.name}(${b.pwr})`).join(', ')||'None'}</span></div>`).join('')}</div>
    <div class="sbar">
      <select onchange="pod.targetIdx=parseInt(this.value)">${oppOpts}</select>
      <button style="background:${isMyTurn?'#10b981':'#3f3f46'};" onclick="endTurn()">${isMyTurn?'Attack & Pass':'Waiting...'}</button>
    </div>
    <div style="font-size:12px;font-weight:600;margin-bottom:6px;">Your Hand (${me.hand.length}):</div>
    <div class="grid" style="margin-bottom:10px;">${me.hand.map((c,i)=>`<div class="card" onclick="playCard(${i})"><img src="${imgUrl(c)}"/><div class="cname">${c.name}</div></div>`).join('')}</div>
    <div class="faults" style="background:#121216;border-color:#282834;color:#d1d5db;max-height:110px;overflow-y:auto;">${pod.log.map(l=>`<div>• ${l}</div>`).join('')}</div>`;
}

function renderRow(t, x) {
  const p = (parseFloat(x.card.prices?.usd || 0) * x.count).toFixed(2);
  return `<div class="row-item"><img src="${imgUrl(x.card)}"/><div class="row-info"><div class="row-title">${x.count}x ${x.card.name}</div><div class="row-sub">${(x.card.set||'').toUpperCase()} • <span style="color:#10b981;font-weight:600">$${p}</span></div></div><button style="background:#282834;padding:4px 10px" onclick="mod('${t}','${x.card.id}',-1)">-</button><button style="background:#282834;padding:4px 10px" onclick="mod('${t}','${x.card.id}',1)">+</button></div>`;
}

function render() {
  const isCmd = document.getElementById('fmt').value === 'commander', max = isCmd ? 100 : 60;
  let cnt = 0, val = 0, lands = 0, ramp = 0, draw = 0, rem = 0, cmc = 0, nonL = 0, curve = Array(7).fill(0);
  deck.forEach(({ card, count }) => {
    cnt += count; val += parseFloat(card.prices?.usd || 0) * count;
    const t = (card.type_line || '').toLowerCase(), o = (card.oracle_text || '').toLowerCase();
    if (t.includes('land')) lands += count;
    else {
      nonL += count; cmc += (card.cmc || 0) * count; curve[Math.min(6, Math.floor(card.cmc || 0))] += count;
      if (o.includes('add {') || o.includes('basic land')) ramp += count;
      if (o.includes('draw a card') || o.includes('draw cards')) draw += count;
      if (o.includes('destroy target') || o.includes('exile target') || o.includes('counter target')) rem += count;
    }
  });
  const maxBar = Math.max(...curve, 1);
  document.getElementById('curve').innerHTML = curve.map((v, i) => `<div class="bar-wrap"><div class="bar" style="height:${Math.round((v/maxBar)*34)+2}px"></div><div class="bar-lbl">${i===6?'6+':i}</div></div>`).join('');
  let score = 100, faults = [];
  if (cnt !== max) { faults.push(`Size: ${cnt}/${max}`); score -= Math.min(25, Math.abs(max - cnt) * 2); }
  if (lands < (isCmd ? 35 : 22)) { faults.push(`Low lands (${lands})`); score -= 12; }
  if (ramp < (isCmd ? 10 : 4)) { faults.push(`Low ramp (${ramp})`); score -= 8; }
  if (draw < (isCmd ? 10 : 6)) { faults.push(`Low draw (${draw})`); score -= 8; }
  if (rem < (isCmd ? 8 : 6)) { faults.push(`Low removal (${rem})`); score -= 7; }
  if (nonL && (cmc / nonL) > (isCmd ? 3.5 : 2.8)) { faults.push(`High avg CMC (${(cmc/nonL).toFixed(2)})`); score -= 10; }
  score = Math.max(0, score);
  document.getElementById('dGrade').textContent = `${score>=90?'S':score>=80?'A':score>=70?'B':score>=60?'C':'D'} (${score})`;
  document.getElementById('dCnt').textContent = `${cnt}/${max}`; document.getElementById('dVal').textContent = `$${val.toFixed(2)}`;
  document.getElementById('dFaults').innerHTML = faults.length ? `<b>Faults:</b> ${faults.join(' • ')}` : '<span style="color:#10b981"><b>Optimal:</b> No faults detected.</span>';
  document.getElementById('dList').innerHTML = deck.length ? deck.map(x => renderRow('deck', x)).join('') : '<div style="color:#71717a;font-size:13px;">No cards in deck yet.</div>';
  document.getElementById('cCnt').textContent = col.reduce((s, x) => s + x.count, 0);
  document.getElementById('cVal').textContent = `$${col.reduce((s, x) => s + parseFloat(x.card.prices?.usd || 0) * x.count, 0).toFixed(2)}`;
  document.getElementById('cList').innerHTML = col.length ? col.map(x => renderRow('col', x)).join('') : '<div style="color:#71717a;font-size:13px;">Your binder is empty.</div>';
  const names = Object.keys(savedDecks);
  document.getElementById('savedList').innerHTML = names.map(n => `<button style="background:#282834;padding:4px 8px;font-size:11px;margin:2px;" onclick="loadDeckSlot('${n}')">Load: ${n}</button>`).join('');
  ['cpu1', 'cpu2', 'cpu3'].forEach((id, idx) => {
    const emptyOpt = idx === 0 ? '<option value="">CPU 2: Select Deck</option>' : `<option value="">CPU ${idx+2}: Empty Seat</option>`;
    document.getElementById(id).innerHTML = emptyOpt + names.map(n => `<option value="${n}">${n}</option>`).join('');
  });
}
render();
