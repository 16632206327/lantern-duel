// main.js — Lantern Duel game flow: duel state, rendering, player input,
// rival AI, combat, modes (ladder / quick / blitz), meta-progress, shots.

const $ = (id) => document.getElementById(id);
const LANE_NAMES = ['WEST LANE', 'CENTRE LANE', 'EAST LANE'];
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? (Date.now() % 100000));
let rngState = seed >>> 0 || 1;
const rng = () => { // mulberry32: same seed, same shuffle — screenshots reproduce
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const instant = params.has('shot'); // screenshot states never wait on animation

// ---------- meta-progress (localStorage) ----------
const meta = JSON.parse(localStorage.getItem('lantern-duel') ?? '{}');
meta.seen ??= []; meta.wins ??= 0; meta.losses ??= 0; meta.ladder ??= 0; meta.ach ??= [];
const saveMeta = () => localStorage.setItem('lantern-duel', JSON.stringify(meta));
function seeCard(card) {
  if (!meta.seen.includes(card.id)) { meta.seen.push(card.id); saveMeta(); }
  if (meta.seen.length >= 36) unlock('collector');
}
function unlock(id) {
  if (!meta.ach.includes(id)) { meta.ach.push(id); saveMeta(); }
}

// ---------- duel state ----------
let G = null; // current game
function newSide(name, face, hp, shield = 0) {
  return { name, face, hp, maxHp: hp, shield, energy: 3, maxEnergy: 3,
           deck: buildDeck(rng), hand: [], lanes: [null, null, null], fatigue: 0 };
}
function startDuel(mode, rivalIdx = 0) {
  const rival = mode === 'ladder' ? RIVALS[rivalIdx]
    : { name: mode === 'blitz' ? 'Vey the Quick' : 'Mara of the Night Market',
        face: mode === 'blitz' ? '🦊' : '🧕', hp: 30, shield: 0, skill: 0.7,
        title: mode === 'blitz' ? 'Blitz rival · 20s turns' : 'Quick duel · fair table' };
  G = { mode, rivalIdx, rival, turn: 1, busy: false, over: false,
        me: newSide('You, Lantern Keeper', '🏮', 30),
        opp: newSide(rival.name, rival.face, rival.hp, rival.shield),
        selected: -1, laneCursor: 1, burnDealt: 0, played: 0, timer: null, secondsLeft: 20 };
  for (let i = 0; i < 5; i++) { draw(G.me, true); draw(G.opp, true); }
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  log(mode === 'ladder' ? `${rival.name} lights their lanterns. Your move, keeper.`
                        : 'The lanterns are lit. Your move, keeper.');
  render();
  startTurnTimer();
}
function draw(side, silent = false) {
  if (side.deck.length === 0) {
    side.fatigue += 1;
    hurtHero(side, side.fatigue, 'fatigue');
    if (!silent) log(`${side.name}: empty deck — fatigue ${side.fatigue}!`);
    return null;
  }
  const card = side.deck.pop();
  if (side.hand.length < 7) side.hand.push(card);
  if (side === G?.me) seeCard(card);
  return card;
}

// ---------- damage helpers ----------
function hurtHero(side, amount, why = '') {
  const absorbed = Math.min(side.shield, amount);
  side.shield -= absorbed;
  side.hp -= amount - absorbed;
  if (why === 'burn' && side === G.opp) { G.burnDealt += amount; if (G.burnDealt >= 10) unlock('burn'); }
  return amount - absorbed;
}
function checkOver() {
  if (!G || G.over) return false;
  if (G.opp.hp <= 0 || G.me.hp <= 0) { endDuel(G.opp.hp <= 0 && G.me.hp > 0); return true; }
  return false;
}

// ---------- playing cards ----------
function applySuitEffect(side, foe, card) {
  const mine = side === G.me;
  if (card.suit === 'ember') {
    hurtHero(foe, card.power, mine ? 'burn' : '');
    sfx.burn();
    return `burns ${foe === G.opp ? 'the rival' : 'you'} for ${card.power}`;
  }
  if (card.suit === 'tide') {
    side.hp = Math.min(side.maxHp, side.hp + card.power + 1);
    if (card.rank >= 6) draw(side, true);
    sfx.heal();
    return `mends ${card.power + 1}${card.rank >= 6 ? ' and draws' : ''}`;
  }
  if (card.suit === 'grove') {
    side.shield += card.power + 1;
    sfx.shield();
    return `wards +${card.power + 1} shield`;
  }
  side.energy = Math.min(9, side.energy + 1); // gale refund
  return card.swift ? 'arrives swift — strikes twice' : 'refunds 1 energy';
}
function playCard(side, foe, handIdx, laneIdx) {
  const card = side.hand[handIdx];
  if (!card || side.lanes[laneIdx] || card.cost > side.energy) return false;
  side.energy -= card.cost;
  side.hand.splice(handIdx, 1);
  side.lanes[laneIdx] = card;
  seeCard(card);
  if (side === G.me) {
    G.played += 1;
    if (side.lanes.every(Boolean)) unlock('big-board');
  }
  const note = applySuitEffect(side, foe, card);
  log(`${side === G.me ? 'You summon' : `${G.rival.name} summons`} ${card.art} ${card.name} (${card.label}) — ${note}.`);
  sfx.play();
  return true;
}

// ---------- combat ----------
async function combatPhase(attacker, defender) {
  for (let lane = 0; lane < 3; lane++) {
    const guardian = attacker.lanes[lane];
    if (!guardian || G.over) continue;
    const strikes = guardian.swift ? 2 : 1;
    for (let s = 0; s < strikes; s++) {
      if (guardian.hp <= 0) break;
      const target = defender.lanes[lane];
      if (target) {
        target.hp -= guardian.atk;
        if (target.thorns) guardian.hp -= target.thorns;
        floatOn(defender === G.opp ? 'opp' : 'me', lane, `-${guardian.atk}`);
        log(`${guardian.art} ${guardian.name} hits ${target.name} for ${guardian.atk}${target.hp <= 0 ? ' — it falls!' : ''}`);
      } else {
        const dealt = hurtHero(defender, guardian.atk);
        floatOn(defender === G.opp ? 'opp' : 'me', lane, `-${guardian.atk}`);
        log(`${guardian.art} ${guardian.name} strikes ${defender === G.opp ? 'the rival keeper' : 'you'} for ${guardian.atk}${dealt < guardian.atk ? ' (shielded)' : ''}.`);
      }
      sfx.hit();
      render();
      if (!instant) await sleep(620);
      cleanupDead();
      render();
      if (checkOver()) return;
    }
  }
}
function cleanupDead() {
  for (const side of [G.me, G.opp])
    side.lanes = side.lanes.map((c) => (c && c.hp > 0 ? c : (c && sfx.death(), null)));
}

// ---------- rival AI ----------
function rivalTurn() {
  const { opp, me } = G;
  // Play greedily: best value-per-energy first, weakest lane first;
  // skill = chance to make the smart play instead of a random affordable one.
  let guard = 0;
  while (guard++ < 8) {
    const affordable = opp.hand.map((c, i) => [c, i]).filter(([c]) => c.cost <= opp.energy);
    const openLanes = [0, 1, 2].filter((l) => !opp.lanes[l]);
    if (!affordable.length || !openLanes.length) break;
    let pick, lane;
    if (rng() < G.rival.skill) {
      pick = affordable.sort((a, b) => (b[0].atk + b[0].hp) / b[0].cost - (a[0].atk + a[0].hp) / a[0].cost)[0];
      lane = openLanes.sort((a, b) => (me.lanes[a]?.hp ?? 99) - (me.lanes[b]?.hp ?? 99))[0];
      // lethal check: a swift/ember play that ends it is always taken
      const lethal = affordable.find(([c]) => c.suit === 'ember' && c.power >= me.hp + me.shield);
      if (lethal) pick = lethal;
    } else {
      pick = affordable[Math.floor(rng() * affordable.length)];
      lane = openLanes[Math.floor(rng() * openLanes.length)];
    }
    if (!playCard(opp, me, pick[1], lane)) break;
    if (checkOver()) return;
  }
}

// ---------- turn flow ----------
function startTurnTimer() {
  clearInterval(G?.timer);
  $('timer-wrap').style.visibility = G?.mode === 'blitz' && !G.over ? 'visible' : 'hidden';
  if (!G || G.mode !== 'blitz' || G.over || instant) return;
  G.secondsLeft = 20;
  G.timer = setInterval(() => {
    if (!G || G.busy || G.over) return;
    G.secondsLeft -= 0.1;
    $('timer-bar').style.width = `${Math.max(0, G.secondsLeft / 20 * 100)}%`;
    if (G.secondsLeft <= 0) { log('Blitz clock runs out — turn passes!'); endTurn(); }
  }, 100);
}
async function endTurn() {
  if (!G || G.busy || G.over) return;
  G.busy = true; G.selected = -1;
  clearInterval(G.timer);
  render();
  await combatPhase(G.me, G.opp);
  if (G.over) return;
  log(`${G.rival.name} takes their turn…`);
  render();
  if (!instant) await sleep(650);
  G.opp.maxEnergy = Math.min(8, G.opp.maxEnergy + (G.turn > 1 ? 1 : 0));
  G.opp.energy = G.opp.maxEnergy;
  draw(G.opp);
  rivalTurn();
  render();
  if (G.over) return;
  if (!instant) await sleep(650);
  await combatPhase(G.opp, G.me);
  if (G.over) return;
  G.turn += 1;
  G.me.maxEnergy = Math.min(8, G.me.maxEnergy + 1);
  G.me.energy = G.me.maxEnergy;
  draw(G.me);
  G.busy = false;
  sfx.turn();
  log(`Turn ${G.turn} — your move, keeper.`);
  render();
  startTurnTimer();
  checkOver();
}

function endDuel(won) {
  G.over = true; G.busy = false;
  clearInterval(G.timer);
  if (!instant) {
    if (won) { meta.wins += 1; unlock('first-win'); if (G.mode === 'blitz') unlock('blitz-win');
               if (G.me.hp >= 25) unlock('flawless');
               if (G.mode === 'ladder') { meta.ladder = Math.max(meta.ladder, G.rivalIdx + 1);
                 if (G.rivalIdx >= 2) unlock('ladder-3');
                 if (G.rivalIdx >= 4) unlock('champion'); } }
    else meta.losses += 1;
    saveMeta();
  }
  won ? sfx.win() : sfx.lose();
  const nextRival = G.mode === 'ladder' && won && G.rivalIdx < 4 ? RIVALS[G.rivalIdx + 1] : null;
  $('end-panel').innerHTML = `
    <div class="result-face">${won ? '🏮✨' : '🌧️🕯️'}</div>
    <h2>${won ? 'VICTORY — the lanterns are yours!' : 'DEFEAT — the lights go out…'}</h2>
    <p class="blurb">${won
      ? `You outshone ${G.rival.name} in ${G.turn} turns.${nextRival ? ` Next: <b>${nextRival.name}</b> (${nextRival.hp} life).` : G.mode === 'ladder' ? ' You are the Grand Lantern Keeper!' : ''}`
      : `${G.rival.name} keeps the table this time. Shuffle up and try a different suit mix.`}</p>
    <div class="end-stats">
      <div><b>${Math.max(0, G.me.hp)} / ${G.me.maxHp}</b><span>your life left</span></div>
      <div><b>${Math.max(0, G.opp.hp)} / ${G.opp.maxHp}</b><span>rival life left</span></div>
      <div><b>${G.turn}</b><span>turns</span></div>
      <div><b>${G.played}</b><span>cards summoned</span></div>
      <div><b>${meta.seen.length}/36</b><span>atlas collected</span></div>
      <div><b>${meta.wins}W · ${meta.losses}L</b><span>career</span></div>
    </div>
    ${nextRival ? `<button class="big-btn" id="btn-next">Face ${nextRival.name} →</button>` : ''}
    <button class="big-btn" id="btn-rematch">${won ? 'Play again' : 'Rematch'}</button>
    <button class="big-btn secondary" id="btn-end-menu">Title screen</button>`;
  $('end-screen').classList.remove('hidden');
  $('btn-rematch').onclick = () => startDuel(G.mode, G.rivalIdx);
  $('btn-end-menu').onclick = showTitle;
  if (nextRival) $('btn-next').onclick = () => startDuel('ladder', G.rivalIdx + 1);
  render();
}

// ---------- rendering ----------
function log(text) { $('log').textContent = text; }
function cardHTML(card, extra = '') {
  const suit = SUITS[card.suit];
  return `<div class="card ${extra}" style="--suit:${suit.color};--soft:${suit.soft}" title="${card.name} — ${card.effect}">
    <div class="cost">${card.cost}</div>
    <div class="rank-suit">${suit.icon} ${card.rank}</div>
    <div class="art">${card.art}</div>
    <div class="cname">${card.name}</div>
    <div class="effect">${card.effect}</div>
    <div class="stats"><span class="stat atk">⚔ ${card.atk}</span>
    <span class="stat hp ${card.hp < card.maxHp ? 'hurt' : ''}">♥ ${card.hp}</span></div></div>`;
}
function heroHTML(side, isMe) {
  return `<div class="face">${side.face}</div><div>
    <div class="who">${side.name}</div>
    <div class="sub">${isMe ? 'Lantern Keeper · you' : G.rival.title}</div>
    <div class="vitals"><span class="vital hp">♥ ${Math.max(0, side.hp)}/${side.maxHp}</span>
    <span class="vital sh">🛡 ${side.shield}</span>
    <span class="vital en">◆ ${side.energy}/${side.maxEnergy} energy</span></div>
    <div class="hpbar"><i style="width:${Math.max(0, side.hp / side.maxHp * 100)}%"></i></div></div>`;
}
function render() {
  if (!G) return;
  $('mode-banner').textContent =
    G.mode === 'ladder' ? `🏮 Ladder · Rival ${G.rivalIdx + 1}/5 · Turn ${G.turn}` :
    G.mode === 'blitz' ? `⏱ Blitz · 20s turns · Turn ${G.turn}` : `⚔ Quick Duel · Turn ${G.turn}`;
  $('atlas-count').textContent = `${meta.seen.length}/36`;
  $('opp-hero').innerHTML = heroHTML(G.opp, false);
  $('my-hero').innerHTML = heroHTML(G.me, true);
  $('opp-hand').innerHTML = G.opp.hand.map((_, i) =>
    `<div class="card-back" style="--tilt:${(i - 2) * 3}deg">🏮</div>`).join('')
    + `<div class="deckpile" style="align-self:center">${G.opp.hand.length} cards<br>in hand</div>`;
  $('opp-deck').innerHTML = `<div class="pile">🏮</div>${G.opp.deck.length} in deck`;
  $('my-deck').innerHTML = `<div class="pile">🏮</div>${G.me.deck.length} in deck`;
  const laneHTML = (side, who) => side.lanes.map((card, i) => {
    const targetable = who === 'me' && G.selected >= 0 && !card && !G.busy && !G.over;
    return `<div class="lane ${targetable ? 'targetable' : ''} ${who === 'me' && G.laneCursor === i && G.selected >= 0 ? 'cursor' : ''}"
      data-lane="${i}" data-who="${who}"><span class="lane-name">${LANE_NAMES[i]}</span>
      ${card ? cardHTML(card) : '<div class="empty">🏮</div>'}</div>`;
  }).join('');
  $('opp-lanes').innerHTML = laneHTML(G.opp, 'opp');
  $('my-lanes').innerHTML = laneHTML(G.me, 'me');
  $('my-hand').innerHTML = G.me.hand.map((card, i) =>
    cardHTML(card, `${i === G.selected ? 'selected' : ''} ${card.cost > G.me.energy ? 'unaffordable' : ''}`)
      .replace('<div class="card', `<div data-hand="${i}" class="card`)).join('')
    || '<div style="color:#cdbf9f">No cards in hand — end the turn to draw.</div>';
  $('turn-banner').textContent = G.over ? 'Duel over' : G.busy ? `${G.rival.name.split(' ')[0]}'s turn…` : `Your turn · ◆ ${G.me.energy}`;
  $('btn-end').disabled = G.busy || G.over;
  document.querySelectorAll('[data-hand]').forEach((el) =>
    el.addEventListener('click', () => selectCard(Number(el.dataset.hand))));
  document.querySelectorAll('#my-lanes .lane').forEach((el) =>
    el.addEventListener('click', () => tryPlay(Number(el.dataset.lane))));
}
function floatOn(who, lane, text, cls = '') {
  const el = document.querySelector(`#${who}-lanes .lane[data-lane="${lane}"]`);
  if (!el) return;
  const span = document.createElement('span');
  span.className = `float-num ${cls}`; span.textContent = text;
  span.style.left = '55px'; span.style.top = '40px';
  el.appendChild(span);
  el.classList.add('shake');
  setTimeout(() => { span.remove(); el.classList.remove('shake'); }, 1150);
}
function selectCard(i) {
  if (!G || G.busy || G.over) return;
  const card = G.me.hand[i];
  if (!card) return;
  if (card.cost > G.me.energy) { log(`Not enough energy for ${card.name} (needs ◆${card.cost}).`); sfx.error(); return; }
  if (!G.me.lanes.some((l) => !l)) { log('All three lanes are full — end the turn and let them fight.'); sfx.error(); return; }
  G.selected = G.selected === i ? -1 : i;
  sfx.select();
  if (G.selected >= 0) log(`${card.art} ${card.name} ready — choose a glowing lane.`);
  render();
}
function tryPlay(lane) {
  if (!G || G.busy || G.over || G.selected < 0) return;
  if (G.me.lanes[lane]) { log('That lane is occupied.'); sfx.error(); return; }
  if (playCard(G.me, G.opp, G.selected, lane)) {
    G.selected = -1;
    render();
    checkOver();
  }
}

// ---------- title / overlays ----------
function showTitle() {
  clearInterval(G?.timer);
  $('end-screen').classList.add('hidden');
  $('title-screen').classList.remove('hidden');
  $('title-suits').innerHTML = Object.values(SUITS).map((s) =>
    `<div class="suit-chip" style="--suit:${s.color}"><b>${s.icon} ${s.name}</b> · ${s.blurb}</div>`).join('');
  $('ladder-progress').textContent = meta.ladder >= 5 ? '👑 All 5 rivals beaten — replay the climb'
    : `Progress: ${meta.ladder}/5 rivals beaten · next: ${RIVALS[Math.min(meta.ladder, 4)].name}`;
  $('title-stats').textContent =
    `Career ${meta.wins}W · ${meta.losses}L · Atlas ${meta.seen.length}/36 · Achievements ${meta.ach.length}/8`;
  $('atlas-count').textContent = `${meta.seen.length}/36`;
}
function showAtlas() {
  $('atlas-title-count').textContent = `— ${meta.seen.length}/36 collected`;
  $('atlas-grid').innerHTML = Object.keys(SUITS).map((suitKey) =>
    Array.from({ length: 9 }, (_, r) => {
      const card = makeCard(suitKey, r + 1);
      const seen = meta.seen.includes(card.id);
      return `<div class="atlas-cell ${seen ? '' : 'unseen'}" style="--suit:${SUITS[suitKey].color}">
        <div class="a-art">${seen ? card.art : '🏮'}</div><b>${SUITS[suitKey].icon} ${card.rank} ${seen ? card.name : '???'}</b>
        ⚔${card.atk} ♥${card.hp} ◆${card.cost}</div>`;
    }).join('')).join('');
  $('achievements').innerHTML = ACHIEVEMENTS.map((a) =>
    `<span class="ach ${meta.ach.includes(a.id) ? 'got' : ''}" title="${a.desc}">${meta.ach.includes(a.id) ? '★' : '☆'} ${a.name}</span>`).join('');
  $('atlas-screen').classList.remove('hidden');
}

// ---------- input ----------
document.querySelectorAll('.mode-card').forEach((el) =>
  el.addEventListener('click', () => {
    const mode = el.dataset.mode;
    startDuel(mode, mode === 'ladder' ? Math.min(meta.ladder, 4) : 0);
  }));
$('btn-end').addEventListener('click', endTurn);
$('btn-menu').addEventListener('click', showTitle);
$('btn-help').addEventListener('click', () => $('help-screen').classList.remove('hidden'));
$('btn-title-help').addEventListener('click', () => $('help-screen').classList.remove('hidden'));
$('btn-atlas').addEventListener('click', showAtlas);
$('btn-title-atlas').addEventListener('click', showAtlas);
$('btn-sound').addEventListener('click', () => {
  setMuted(!isMuted());
  $('btn-sound').textContent = isMuted() ? '♪ Off' : '♪ On';
});
document.querySelectorAll('[data-close]').forEach((el) =>
  el.addEventListener('click', () => $(el.dataset.close).classList.add('hidden')));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { showTitle(); return; }
  if (e.key === 'h' || e.key === 'H') { $('help-screen').classList.toggle('hidden'); return; }
  if (e.key === 'a' || e.key === 'A') { showAtlas(); return; }
  if (e.key === 'm' || e.key === 'M') { $('btn-sound').click(); return; }
  if (!G || G.busy || G.over || !$('title-screen').classList.contains('hidden')) return;
  if (/^[1-7]$/.test(e.key)) selectCard(Number(e.key) - 1);
  else if (e.key === 'ArrowLeft') { G.laneCursor = (G.laneCursor + 2) % 3; render(); }
  else if (e.key === 'ArrowRight') { G.laneCursor = (G.laneCursor + 1) % 3; render(); }
  else if (e.key === 'Enter') { G.selected >= 0 ? tryPlay(G.laneCursor) : endTurn(); }
  else if (e.key === 'e' || e.key === 'E') endTurn();
});

// ---------- screenshot states (?shot=cover|title|win|loss) ----------
function shotState(kind) {
  startDuel('ladder', 2); // Old Chen, mid-ladder
  const put = (side, lane, suit, rank, hpLoss = 0) => {
    const card = makeCard(suit, rank);
    card.hp -= hpLoss;
    side.lanes[lane] = card; seeCard(card);
  };
  if (kind === 'cover') {
    G.turn = 6; G.me.hp = 21; G.me.shield = 4; G.me.energy = 5; G.me.maxEnergy = 6;
    G.opp.hp = 17; G.opp.shield = 2; G.opp.energy = 4; G.opp.maxEnergy = 6;
    put(G.opp, 0, 'ember', 7, 3); put(G.opp, 1, 'grove', 8, 5); put(G.opp, 2, 'gale', 5);
    put(G.me, 0, 'tide', 8, 2); put(G.me, 1, 'ember', 9, 4);
    G.me.hand = [makeCard('gale', 9), makeCard('ember', 6), makeCard('tide', 4), makeCard('grove', 7), makeCard('gale', 3)];
    G.me.hand.forEach(seeCard);
    G.opp.hand = G.opp.hand.slice(0, 4);
    G.selected = 0; G.laneCursor = 2;
    log('Turn 6 — Gale Keeper is ready. Choose the glowing East lane!');
  } else if (kind === 'win' || kind === 'loss') {
    G.turn = 9; G.played = 11;
    put(G.me, 0, 'ember', 9); put(G.me, 1, 'gale', 8, 3); put(G.me, 2, 'grove', 6, 2);
    put(G.opp, 1, 'tide', 7, 6);
    G.me.hand = [makeCard('tide', 5), makeCard('ember', 3)];
    if (kind === 'win') { G.me.hp = 14; G.me.shield = 3; G.opp.hp = 0; G.opp.shield = 0; }
    else { G.me.hp = 0; G.me.shield = 0; G.opp.hp = 9; }
    render();
    endDuel(kind === 'win');
    return;
  }
  render();
}

const shot = params.get('shot');
if (shot === 'title') { startDuel('ladder', 0); showTitle(); }
else if (shot) shotState(shot);
else { startDuel('ladder', Math.min(meta.ladder, 4)); showTitle(); }
