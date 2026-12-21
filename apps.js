const API = 'https://scryfall.com', HDR = { headers: { 'Accept': 'application/json' } };
let deck = JSON.parse(localStorage.getItem('df_d') || '[]');
let col = JSON.parse(localStorage.getItem('df_c') || '[]');
let savedDecks = JSON.parse(localStorage.getItem('df_sd') || '{}');
let found = new Array(), pod = null, peer = null, conns = new Array(), hostConn = null, mySeat = 0, advOpen = false;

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

function toggleRuleUI() {
  advOpen = !advOpen;
  document.getElementById('simpleRules').className = advOpen ? 'hide' : '';
  document.getElementById('advRules').className = advOpen ? '' : 'hide';
  document.getElementById('ruleTabBtn').textContent = advOpen ? 'Switch to Simple' : 'Switch to Advanced';
}

function applyPreset() {
  const p = document.getElementById('presetSel').value, isCmd = document.getElementById('fmt').value === 'commander';
  if (p === 'standard') {
    document.getElementById('rLife').value = isCmd ? '40' : '20';
    document.getElementById('rPoison').value = '10'; document.getElementById('rLands').value = '1';
    document.getElementById('rTrig').checked = true; document.getElementById('rSick').checked = true;
    document.getElementById('rDraw').checked = false; document.getElementById('rDouble').checked = false;
  } else if (p === 'blitz') {
    document.getElementById('rLife').value = '20'; document.getElementById('rPoison').value = '10';
    document.getElementById('rLands').value = '2'; document.getElementById('rTrig').checked = true;
    document.getElementById('rSick').checked = false; document.getElementById('rDraw').checked = false;
    document.getElementById('rDouble').checked = true;
  } else if (p === 'giant') {
    document.getElementById('rLife').value = '60'; document.getElementById('rPoison').value = '15';
    document.getElementById('rLands').value = '1'; document.getElementById('rTrig').checked = true;
    document.getElementById('rSick').checked = true; document.getElementById('rDraw').checked = true;
    document.getElementById('rDouble').checked = false;
  }
}

function getRules() {
  if (!advOpen) applyPreset();
  return {
    life: parseInt(document.getElementById('rLife').value),
    poison: parseInt(document.getElementById('rPoison').value),
    lands: parseInt(document.getElementById('rLands').value),
    trig: document.getElementById('rTrig').checked,
    sick: document.getElementById('rSick').checked,
    draw: document.getElementById('rDraw').checked,
    dbl: document.getElementById('rDouble').checked
  };
}

const imgUrl = c => c.image_uris?.small || (c.card_faces && c.card_faces.at(0)?.image_uris?.small) || '';

async function search(e) {
  e.preventDefault(); const q = document.getElementById('q').value.trim(); if (!q) return;
  const msg = document.getElementById('sMsg'); msg.textContent = ''; document.getElementById('sbtn').textContent = '...';
  try {
    const res = await fetch(`${API}/cards/search?q=${encodeURIComponent(q)}`, HDR), r = await res.json();
    if (!res.ok) { msg.textContent = r.details || 'No cards found.'; found = new Array(); }
    else found = (r.data || new Array()).slice(0, 15);
  } catch (err) { msg.textContent = 'Error: ' + err.message; found = new Array(); }
  document.getElementById('sbtn').textContent = 'Search';
  document.getElementById('res').innerHTML = found.map((c, i) => `<div class="card"><img src="${imgUrl(c)}"/><div class="cname">${c.name}</div><div class="cprice">$${c.prices?.usd || '0.00'}</div><div class="cbtns"><button style="background:#10b981" onclick="add('deck',${i})">+Deck</button><button onclick="add('col',${i})">+Col</button></div></div>`).join('');
}

function addCardObj(target, card, count) {
  const list = target === 'deck' ? deck : col, ex = list.find(x => x.card.id === card.id);
  if (ex) ex.count += count; else list.push({ card, count });
}
const add = (t, i) => { addCardObj(t, found.at(i), 1); save(); render(); };
const mod = (t, id, d) => {
  if (t==='deck') deck = deck.map(x => x.card.id===id ? {...x, count:x.count+d} : x).filter(x => x.count>0);
  else col = col.map(x => x.card.id===id ? {...x, count:x.count+d} : x).filter(x => x.count>0);
  save(); render();
};

function saveDeckSlot() {
  const name = document.getElementById('deckName').value.trim();
  if (!name || !deck.length) return alert('Enter a deck name and add cards first.');
  savedDecks[name] = JSON.parse(JSON.stringify(deck)); save(); render(); alert(`Saved "${name}"!`);
}
function loadDeckSlot(name) {
  if (!savedDecks[name]) return;
  deck = JSON.parse(JSON.stringify(savedDecks[name])); save(); render();
}

async function importManaBox() {
  const lines = document.getElementById('impTxt').value.split('\n').map(l => l.trim()).filter(Boolean);
  const target = document.getElementById('impTarget').value, st = document.getElementById('impStatus');
  if (!lines.length) return; document.getElementById('impBtn').disabled = true;
  for (let i = 0; i < lines.length; i++) {
    st.textContent = `Fetching ${i+1} of ${lines.length}...`;
    const m = lines.at(i).match(/^(\d+)x?\s+([^(]+)/i), count = m ? parseInt(m.at(1)) : 1, name = (m ? m.at(2) : lines.at(i)).trim();
    const card = await fetch(`${API}/cards/named?fuzzy=${encodeURIComponent(name)}`, HDR).then(r => r.json()).catch(() => null);
    if (card && card.id) addCardObj(target, card, count);
    await new Promise(r => setTimeout(r, 90));
  }
  save(); render(); document.getElementById('impBtn').disabled = false;
  st.textContent = 'Import complete!'; document.getElementById('impTxt').value = '';
}
function expandDeck(list) {
  let pool = new Array();
  list.forEach(({ card, count }) => { for (let i = 0; i < count; i++) pool.push(card); });
  return pool.sort(() => Math.random() - 0.5);
}

function makeSeat(name, isCpu, hp, lib, ready = true) {
  return { name, isCpu, life: hp, poison: 0, lands: 0, landsThisTurn: 0, board: new Array(), lib, hand: lib.splice(0, 7), ready };
}

function startCpuPod() {
  if (!deck.length) return alert('Build or load your deck first!');
  const rules = getRules();
  const picks = ['cpu1', 'cpu2', 'cpu3'].map(id => document.getElementById(id).value).filter(Boolean);
  if (!picks.length) return alert('Save a deck first and assign at least 1 CPU seat!');
  mySeat = 0;
  const seats = [makeSeat('You (P1)', false, rules.life, expandDeck(deck))];
  picks.forEach((dName, idx) => seats.push(makeSeat(`CPU ${idx+2} (${dName})`, true, rules.life, expandDeck(savedDecks[dName]))));
  pod = { mode: 'cpu', rules, turnIdx: 0, targetIdx: 1, log: [`${seats.length}-Player CPU Pod started (${rules.life} HP)!`], seats };
  renderPod();
}

function hostPod() {
  if (!deck.length) return alert('Load or build your deck first!');
  conns = new Array(); mySeat = 0;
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
        document.getElementById('roomStatus').textContent = `Joined as Player ${mySeat+1}! Waiting for host...`;
      } else if (msg.type === 'state') {
        pod = msg.pod;
        const me = pod.seats.at(mySeat);
        if (!me.ready) {
          const lib = expandDeck(deck);
          me.lib = lib; me.hand = lib.splice(0, 7); me.ready = true;
          broadcastPod();
        }
        renderPod();
      }
    });
  });
}

function startOnlinePod() {
  const rules = getRules(), total = conns.length + 1;
  if (total < 2) return alert('Wait for at least 1 friend to join!');
  const seats = [makeSeat('Player 1 (Host)', false, rules.life, expandDeck(deck), true)];
  for (let i = 1; i < total; i++) seats.push(makeSeat(`Player ${i+1}`, false, rules.life, new Array(), false));
  pod = { mode: 'pvp', rules, turnIdx: 0, targetIdx: 1, log: [`${total}-Player Online Pod started (${rules.life} HP)!`], seats };
  broadcastPod(); renderPod();
}

function broadcastPod() {
  if (pod?.mode !== 'pvp') return;
  const payload = { type: 'state', pod };
  if (mySeat === 0) conns.forEach(c => { if (c.open) c.send(payload); });
  else if (hostConn?.open) hostConn.send(payload);
}

function triggerEffects(owner, card, phase) {
  if (!pod.rules.trig) return;
  const txt = (card.oracle_text || '').toLowerCase(), tgt = pod.seats.at(pod.targetIdx), mult = pod.rules.dbl ? 2 : 1;
  if (phase === 'etb') {
    if (txt.includes('draw a card') || txt.includes('draw two')) {
      const n = txt.includes('draw two') ? 2 : 1;
      for (let i = 0; i < n; i++) if (owner.lib.length) owner.hand.push(owner.lib.shift());
      pod.log.unshift(`⚡ Trigger (${card.name}): ${owner.name} drew ${n} card(s).`);
    }
    if (txt.includes('gain') && txt.includes('life')) {
      owner.life += 3; pod.log.unshift(`⚡ Trigger (${card.name}): ${owner.name} gained 3 life.`);
    }
    if ((txt.includes('deals') && txt.includes('damage')) || txt.includes('lose')) {
      if (tgt && isAlive(tgt)) { tgt.life -= (2 * mult); pod.log.unshift(`⚡ Trigger (${card.name}): ${2 * mult} dmg to ${tgt.name}.`); }
    }
    if (txt.includes('proliferate')) {
      owner.board.forEach(b => { if (b.ctr > 0) b.ctr++; });
      pod.log.unshift(`⚡ Proliferate (${card.name}): Boosted active counters!`);
    }
  } else if (phase === 'upkeep' && (txt.includes('beginning of your upkeep') || txt.includes('end step'))) {
    if (txt.includes('draw')) {
      if (owner.lib.length) owner.hand.push(owner.lib.shift());
      pod.log.unshift(`⏳ Upkeep (${card.name}): ${owner.name} drew a card.`);
    }
    if (txt.includes('+1/+1 counter')) {
      const perm = owner.board.find(b => b.name === card.name);
      if (perm) { perm.ctr++; pod.log.unshift(`⏳ Upkeep (${card.name}): Added +1/+1 counter.`); }
    }
  }
}
const isAlive = s => s.life > 0 && s.poison < (pod?.rules?.poison || 10);
function nextLivingSeat(idx) {
  for (let i = 1; i <= pod.seats.length; i++) {
    const nxt = (idx + i) % pod.seats.length;
    if (isAlive(pod.seats.at(nxt))) return nxt;
  }
  return idx;
}

function modCounter(seatIdx, permIdx, delta) {
  if (pod.mode === 'pvp' && seatIdx !== mySeat) return;
  const perm = pod.seats.at(seatIdx)?.board.at(permIdx);
  if (!perm) return;
  perm.ctr = Math.max(0, perm.ctr + delta);
  broadcastPod(); renderPod();
}

function modSeatStat(seatIdx, key, delta) {
  if (pod.mode === 'pvp' && seatIdx !== mySeat) return;
  pod.seats.at(seatIdx)[key] = Math.max(0, pod.seats.at(seatIdx)[key] + delta);
  broadcastPod(); renderPod();
}

function deployCard(owner, card) {
  const type = (card.type_line || '').toLowerCase(), txt = (card.oracle_text || '').toLowerCase(), mult = pod.rules.dbl ? 2 : 1;
  if (type.includes('creature')) {
    const pwr = parseInt(card.power) || 2;
    const initCtr = (pod.rules.trig && txt.includes('enters with') && txt.includes('+1/+1')) ? 1 : 0;
    const haste = !pod.rules.sick || (pod.rules.trig && txt.includes('haste'));
    const lifelink = pod.rules.trig && txt.includes('lifelink'), infect = pod.rules.trig && (txt.includes('infect') || txt.includes('toxic'));
    owner.board.push({ name: card.name, pwr, ctr: initCtr, sick: !haste, lifelink, infect, oracle: card.oracle_text || '' });
    pod.log.unshift(`${owner.name} summoned ${card.name} (${pwr + initCtr} pwr${haste?', Haste':''}).`);
  } else {
    if (pod.rules.trig && txt.includes('+1/+1 counter') && owner.board.length) {
      owner.board.at(0).ctr += 2;
      pod.log.unshift(`${owner.name} cast ${card.name} (+2/+2 counters on ${owner.board.at(0).name}).`);
    } else if (!txt.includes('draw') && !txt.includes('gain')) {
      const tgt = pod.seats.at(pod.targetIdx);
      if (tgt) { tgt.life -= (2 * mult); pod.log.unshift(`${owner.name} cast ${card.name} -> ${2 * mult} dmg to ${tgt.name}.`); }
    } else pod.log.unshift(`${owner.name} cast ${card.name}.`);
  }
  triggerEffects(owner, card, 'etb');
}

function playCard(idx) {
  if (pod.turnIdx !== mySeat) return alert('Wait for your turn!');
  const me = pod.seats.at(mySeat), c = me.hand.at(idx), isLand = (c.type_line || '').toLowerCase().includes('land'), cost = Math.floor(c.cmc || 0);
  if (isLand) {
    if (me.landsThisTurn >= pod.rules.lands) return alert(`Max ${pod.rules.lands} land(s) per turn.`);
    me.lands++; me.landsThisTurn++; me.hand.splice(idx, 1);
    pod.log.unshift(`${me.name} played ${c.name} (${me.lands} mana).`);
    triggerEffects(me, c, 'etb');
  } else {
    if (cost > me.lands) return alert(`Need ${cost} mana.`);
    me.hand.splice(idx, 1);
    deployCard(me, c);
  }
  broadcastPod(); renderPod();
}
function resolveCombat(attacker, defender) {
  if (!defender || !isAlive(defender)) return;
  let totalDmg = 0, heal = 0, poisonDmg = 0;
  attacker.board.forEach(b => {
    if (!b.sick) {
      const hit = b.pwr + b.ctr; totalDmg += hit;
      if (b.lifelink) heal += hit;
      if (b.infect) poisonDmg += 1;
    }
  });
  if (totalDmg > 0) {
    defender.life -= totalDmg;
    if (heal > 0) attacker.life += heal;
    if (poisonDmg > 0) defender.poison += poisonDmg;
    pod.log.unshift(`⚔️ ${attacker.name} hit ${defender.name} for ${totalDmg} dmg${heal?` (+${heal} heal)`:''}${poisonDmg?` (+${poisonDmg} poison)`:''}!`);
  }
}

function endTurn() {
  if (pod.turnIdx !== mySeat) return;
  resolveCombat(pod.seats.at(mySeat), pod.seats.at(pod.targetIdx));
  advanceTurn();
}

function advanceTurn() {
  const alive = pod.seats.filter(isAlive);
  if (alive.length <= 1) {
    pod.log.unshift(`🏆 ${alive.at(0)?.name || 'Nobody'} WINS THE POD!`);
    broadcastPod(); return renderPod();
  }
  pod.turnIdx = nextLivingSeat(pod.turnIdx);
  const active = pod.seats.at(pod.turnIdx);
  active.landsThisTurn = 0;
  active.board.forEach(b => { b.sick = false; triggerEffects(active, { name: b.name, oracle_text: b.oracle }, 'upkeep'); });
  const draws = pod.rules.draw ? 2 : 1;
  for (let i = 0; i < draws; i++) if (active.lib.length) active.hand.push(active.lib.shift());
  pod.log.unshift(`--- ${active.name}'s Turn ---`);

  if (pod.mode === 'cpu' && active.isCpu) {
    for (let lCount = 0; lCount < pod.rules.lands; lCount++) {
      const lIdx = active.hand.findIndex(c => (c.type_line || '').toLowerCase().includes('land'));
      if (lIdx > -1) { const l = active.hand.splice(lIdx, 1).at(0); active.lands++; pod.log.unshift(`${active.name} played ${l.name}.`); }
    }
    const sIdx = active.hand.findIndex(c => !(c.type_line || '').toLowerCase().includes('land') && Math.floor(c.cmc || 0) <= active.lands);
    const foeIdx = nextLivingSeat(pod.turnIdx);
    pod.targetIdx = foeIdx;
    if (sIdx > -1) deployCard(active, active.hand.splice(sIdx, 1).at(0));
    resolveCombat(active, pod.seats.at(foeIdx));
    return setTimeout(advanceTurn, 500);
  }
  if (pod.targetIdx === mySeat || !isAlive(pod.seats.at(pod.targetIdx))) pod.targetIdx = nextLivingSeat(mySeat);
  broadcastPod(); renderPod();
}
function renderPod() {
  if (!pod) return;
  const me = pod.seats.at(mySeat), isMyTurn = pod.turnIdx === mySeat, pCap = pod.rules.poison < 100 ? `/${pod.rules.poison}` : '';
  const oppOpts = pod.seats.map((s, i) => i !== mySeat && isAlive(s) ? `<option value="${i}" ${pod.targetIdx===i?'selected':''}>Target: ${s.name}</option>` : '').join('');
  document.getElementById('arena').innerHTML = `
    <div class="pod-grid">${pod.seats.map((s, sIdx) => `<div class="seat ${pod.turnIdx===sIdx?'turn':''}">
      <b>${s.name}</b><br>
      <span style="color:${isAlive(s)?'#10b981':'#ef4444'};font-weight:700">${isAlive(s)?s.life+' HP':'OUT'}</span> • ${s.lands} Mana<br>
      <span style="color:#a78bfa">Poison: ${s.poison}${pCap} <button class="ctr-btn" onclick="modSeatStat(${sIdx},'poison',1)">+P</button></span>
      ${s.board.map((b, bIdx) => `<div class="perm"><span>${b.name} <b>${b.pwr+b.ctr}</b>${b.ctr?` (+${b.ctr})`:''}${b.sick?' 💤':''}</span><span><button class="ctr-btn" onclick="modCounter(${sIdx},${bIdx},-1)">-</button><button class="ctr-btn" onclick="modCounter(${sIdx},${bIdx},1)">+</button></span></div>`).join('')}
    </div>`).join('')}</div>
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
  let score = 100, faults = new Array();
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
  document.getElementById('dList').innerHTML = deck.length ? deck.map(x => renderRow('deck', x)).join('') : 'Empty deck.';
  document.getElementById('cCnt').textContent = col.reduce((s, x) => s + x.count, 0);
  document.getElementById('cVal').textContent = '$' + col.reduce((s, x) => s + parseFloat(x.card.prices?.usd || 0) * x.count, 0).toFixed(2);
  document.getElementById('cList').innerHTML = col.length ? col.map(x => renderRow('col', x)).join('') : 'Empty binder.';
  const names = Object.keys(savedDecks);
  document.getElementById('savedList').innerHTML = names.map(n => `<button style="background:#282834;padding:4px 8px;font-size:11px;margin:2px;" onclick="loadDeckSlot('${n}')">Load: ${n}</button>`).join('');
  ['cpu1', 'cpu2', 'cpu3'].forEach((id, idx) => {
    const sel = document.getElementById(id); sel.length = 0;
    sel.add(new Option(idx === 0 ? 'CPU 2: Select Deck' : `CPU ${idx+2}: Empty Seat`, ''));
    names.forEach(n => sel.add(new Option(n, n)));
  });
}
render();
