// Brass Tide — a roguelike deckbuilder of the drowned observatory.
// Climb 12 floors of branching rooms, draft cards, gather relics, and sink
// the Flooded Astrolabe. Static, offline, keyboard + mouse.
import { CARDS, STARTER_DECK, RELICS, RELIC_POOL, pickRewardCards } from './cards.js';
import { ENEMIES, enemyPoolForFloor, elitePoolForFloor } from './enemies.js';
import { generateMap, nodePos, NODE_META, FLOORS } from './mapgen.js';
import { sfx, setMuted, isMuted } from './audio.js';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const W = cv.width, H = cv.height;
const overlay = document.getElementById('overlay');
const hud = document.getElementById('hud');
const logEl = document.getElementById('log');
const msgEl = document.getElementById('msg');
const endturnBtn = document.getElementById('endturn');
const hintEl = document.getElementById('controlsHint');

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = parseInt(params.get('seed') || '7', 10) || 7;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(SEED);

const S = {
  screen: 'title', // title | map | battle | reward | rest | shop | event | over | win
  paused: false,
  run: 0,
  hp: 75, maxHp: 75, gold: 99, deck: [], relics: [],
  map: null,
  combat: null,
  shop: null,
  hoverCard: -1,
  floats: [], // floating combat text
  time: 0,
};

function log(text) {
  const d = document.createElement('div');
  d.textContent = text;
  logEl.prepend(d);
  while (logEl.children.length > 7) logEl.lastChild.remove();
}
let msgTimer = null;
function showMsg(text, ms = 1600) {
  msgEl.textContent = text;
  msgEl.classList.add('show');
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => msgEl.classList.remove('show'), ms);
}
function floatText(x, y, text, color = '#ffe9a8', size = 26) {
  S.floats.push({ x, y, text, color, size, born: S.time });
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function hasRelic(id) { return S.relics.includes(id); }
function healAmount(n) { return hasRelic('surgeonsLantern') ? Math.round(n * 1.5) : n; }

function updateHud() {
  document.getElementById('hpfill').style.width = `${Math.max(0, (S.hp / S.maxHp) * 100)}%`;
  document.getElementById('hptext').textContent = `${S.hp} / ${S.maxHp}`;
  document.getElementById('goldpill').textContent = `🪙 ${S.gold}`;
  document.getElementById('deckpill').textContent = `🂠 Deck ${S.deck.length}`;
  document.getElementById('relicpill').textContent = `✦ Relics ${S.relics.length}${S.relics.length ? ': ' + S.relics.map(r => RELICS[r].icon).join(' ') : ''}`;
  const cur = S.map ? S.map.byId.get(S.map.current) : null;
  document.getElementById('floorpill').textContent = cur ? `Floor ${cur.floor + 1} / ${FLOORS} · ${NODE_META[cur.type].label}` : '';
}
function showHud(on) {
  hud.classList.toggle('hidden', !on);
  logEl.classList.toggle('hidden', !on);
  hintEl.classList.toggle('hidden', !on);
}

// ---------- run / map flow ----------
function newRun() {
  rng = mulberry32(SEED + S.run * 7919);
  S.run++;
  S.hp = 75; S.maxHp = 75; S.gold = 99;
  S.deck = STARTER_DECK.slice();
  S.relics = [];
  S.map = generateMap(rng);
  S.combat = null; S.shop = null; S.floats = [];
  logEl.innerHTML = '';
  log(`Run ${S.run} begins. Climb 12 floors to the Flooded Astrolabe.`);
  showHud(true);
  S.screen = 'map';
  overlay.classList.add('hidden');
  endturnBtn.classList.add('hidden');
  updateHud();
}

function reachableNodes() {
  const cur = S.map.byId.get(S.map.current);
  return cur.next.map(id => S.map.byId.get(id));
}

function enterNode(node) {
  S.map.current = node.id;
  S.map.visited.add(node.id);
  updateHud();
  sfx.click();
  if (node.type === 'battle') startCombat(false, false);
  else if (node.type === 'elite') startCombat(true, false);
  else if (node.type === 'boss') startCombat(false, true);
  else if (node.type === 'rest') { S.screen = 'rest'; showRest(); }
  else if (node.type === 'shop') { S.screen = 'shop'; showShop(); }
  else if (node.type === 'event') { S.screen = 'event'; showEvent(); }
  else S.screen = 'map';
}

// ---------- combat ----------
function makeEnemy(id) {
  const def = ENEMIES[id];
  const hp = def.hp[0] + Math.floor(rng() * (def.hp[1] - def.hp[0] + 1));
  return { id, ...def, hp, maxHp: hp, block: 0, str: 0, vuln: 0, weak: 0, moveIdx: 0, flash: 0 };
}
function intentOf(e) { return e.moves[e.moveIdx % e.moves.length]; }

function startCombat(elite, boss) {
  const floor = S.map.byId.get(S.map.current).floor;
  let enemyId;
  if (boss) enemyId = 'floodAstrolabe';
  else if (elite) { const p = elitePoolForFloor(floor); enemyId = p[Math.floor(rng() * p.length)]; }
  else { const p = enemyPoolForFloor(floor); enemyId = p[Math.floor(rng() * p.length)]; }
  const enemy = makeEnemy(enemyId);
  const c = {
    enemy, elite, boss, floor,
    drawPile: shuffle(S.deck), hand: [], discard: [], exhausted: [],
    energy: 3, maxEnergy: 3, block: 0, str: 0, thorns: 0, vuln: 0, weak: 0,
    turn: 0, over: false,
  };
  S.combat = c;
  if (hasRelic('barnacleCharm')) c.thorns += 3;
  if (hasRelic('keelPlate')) c.block += 6;
  S.screen = 'battle';
  overlay.classList.add('hidden');
  endturnBtn.classList.remove('hidden');
  log(`⚔ ${enemy.name} blocks your climb! (${enemy.maxHp} HP)`);
  startPlayerTurn(true);
  updateHud();
}

function drawCards(n) {
  const c = S.combat;
  for (let i = 0; i < n; i++) {
    if (!c.drawPile.length) {
      if (!c.discard.length) break;
      c.drawPile = shuffle(c.discard); c.discard = [];
      log('Discard reshuffled into the draw pile.');
    }
    c.hand.push(c.drawPile.pop());
    sfx.draw();
  }
}
function startPlayerTurn(first = false) {
  const c = S.combat;
  c.turn++;
  c.energy = c.maxEnergy + (first && hasRelic('pocketDynamo') ? 1 : 0);
  c.block = hasRelic('keelPlate') && first ? c.block : 0;
  if (c.vuln > 0) c.vuln--;
  drawCards(5 + (first && hasRelic('sextant') ? 1 : 0));
  log(`— Your turn ${c.turn}: ${c.energy} Energy, ${c.hand.length} cards —`);
}
function endPlayerTurn() {
  const c = S.combat;
  if (!c || c.over) return;
  c.discard.push(...c.hand); c.hand = [];
  enemyAct();
  if (c.enemy.hp > 0 && S.hp > 0) startPlayerTurn(false);
}
function damageEnemy(base, pierce = false) {
  const c = S.combat, e = c.enemy;
  let dmg = base + c.str;
  if (c.weak > 0) dmg = Math.floor(dmg * 0.75);
  if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
  dmg = Math.max(0, dmg);
  if (!pierce && e.block > 0) {
    const blocked = Math.min(e.block, dmg);
    e.block -= blocked; dmg -= blocked;
    if (blocked > 0) floatText(880, 210, `-${blocked} blocked`, '#9fd8ef', 20);
  }
  e.hp -= dmg; e.flash = S.time;
  if (dmg > 0) { floatText(880, 170, `-${dmg}`, '#ffb347', 34); sfx.hit(); }
  return dmg;
}
function damagePlayer(base) {
  const c = S.combat, e = c.enemy;
  let dmg = base + e.str;
  if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
  if (c.vuln > 0) dmg = Math.floor(dmg * 1.5);
  dmg = Math.max(0, dmg);
  if (c.block > 0) {
    const blocked = Math.min(c.block, dmg);
    c.block -= blocked; dmg -= blocked;
    if (blocked > 0) floatText(400, 300, `-${blocked} blocked`, '#9fd8ef', 20);
  }
  S.hp -= dmg;
  if (dmg > 0) { floatText(400, 260, `-${dmg}`, '#ff7b72', 34); sfx.hurt(); }
  if (c.thorns > 0 && e.hp > 0) {
    e.hp -= c.thorns; e.flash = S.time;
    floatText(880, 170, `-${c.thorns} thorns`, '#c3e88d', 22);
  }
  updateHud();
  return dmg;
}
function enemyAct() {
  const c = S.combat, e = c.enemy;
  if (e.hp <= 0) return;
  const mv = intentOf(e);
  e.block = 0;
  if (mv.kind === 'attack') {
    const hits = mv.hits || 1;
    for (let i = 0; i < hits && e.hp > 0 && S.hp > 0; i++) damagePlayer(mv.dmg);
    log(`${e.emoji} ${e.name} uses ${mv.label}${hits > 1 ? ` ×${hits}` : ''}!`);
  } else if (mv.kind === 'block') {
    e.block += mv.block || 0; sfx.block();
    log(`${e.emoji} ${e.name} uses ${mv.label} (+${mv.block} Block).`);
  } else if (mv.kind === 'buff') {
    e.str += mv.str || 0; e.block += mv.block || 0;
    log(`${e.emoji} ${e.name} uses ${mv.label}.`);
  } else if (mv.kind === 'debuff') {
    if (mv.weak) c.weak += mv.weak;
    if (mv.vuln) c.vuln += mv.vuln;
    log(`${e.emoji} ${e.name} uses ${mv.label}!`);
    showMsg(`${e.name}: ${mv.label}!`);
  }
  if (e.vuln > 0) e.vuln--;
  if (e.weak > 0) e.weak--;
  e.moveIdx++;
  if (S.hp <= 0) onCombatLose();
  updateHud();
}
function playCard(idx) {
  const c = S.combat;
  if (!c || c.over || S.screen !== 'battle' || S.paused) return;
  const id = c.hand[idx];
  if (!id) return;
  const card = CARDS[id];
  if (c.energy < card.cost) { showMsg(`Not enough Energy for ${card.name}!`); return; }
  c.energy -= card.cost;
  c.hand.splice(idx, 1);
  sfx.play();
  const e = c.enemy;
  if (card.dmg) {
    let dmg = card.dmg;
    if (card.executeBonus && e.hp <= 8) dmg = card.executeBonus;
    const hits = card.hits || 1;
    for (let i = 0; i < hits && e.hp > 0; i++) damageEnemy(dmg, card.pierce);
  }
  if (card.block) { c.block += card.block; sfx.block(); floatText(400, 330, `+${card.block} Block`, '#9fd8ef', 22); }
  if (card.heal) { const h = Math.min(healAmount(card.heal), S.maxHp - S.hp); S.hp += h; if (h > 0) { sfx.heal(); floatText(400, 300, `+${h} HP`, '#7be495', 24); } }
  if (card.draw) drawCards(card.draw);
  if (card.energy) c.energy += card.energy;
  if (card.str) { c.str += card.str; showMsg(`+${card.str} Strength`); }
  if (card.thorns) { c.thorns += card.thorns; showMsg(`+${card.thorns} Thorns`); }
  if (card.vuln) { e.vuln += card.vuln; showMsg(`${e.name} is Vulnerable (${e.vuln})`); }
  if (card.weak) { e.weak += card.weak; showMsg(`${e.name} is Weak (${e.weak})`); }
  if (card.type === 'power') c.exhausted.push(id); else c.discard.push(id);
  log(`Played ${card.icon} ${card.name}.`);
  updateHud();
  if (e.hp <= 0) onCombatWin();
}
function onCombatWin() {
  const c = S.combat;
  c.over = true;
  endturnBtn.classList.add('hidden');
  const e = c.enemy;
  sfx.die();
  const goldGain = Math.round((c.boss ? 120 : c.elite ? 55 : 25 + rng() * 20) * (hasRelic('tideCoin') ? 1.3 : 1));
  S.gold += goldGain;
  log(`🏆 ${e.name} sunk! +${goldGain} gold.`);
  showMsg(`Victory! +${goldGain} gold`, 1800);
  updateHud();
  setTimeout(() => {
    if (c.boss) { S.screen = 'win'; showWin(); return; }
    if (c.elite) {
      const avail = RELIC_POOL.filter(r => !hasRelic(r));
      if (avail.length) {
        const rid = avail[Math.floor(rng() * avail.length)];
        S.relics.push(rid); sfx.relic();
        log(`✦ Relic gained: ${RELICS[rid].name}`);
        showMsg(`✦ Relic: ${RELICS[rid].name}`, 2200);
      }
    }
    S.screen = 'reward';
    showReward();
  }, 900);
}
function onCombatLose() {
  const c = S.combat;
  if (c) c.over = true;
  endturnBtn.classList.add('hidden');
  S.hp = 0; updateHud();
  sfx.lose();
  setTimeout(() => { S.screen = 'over'; showOver(); }, 800);
}

// ---------- non-combat screens ----------
function setOverlay(html) {
  overlay.innerHTML = html;
  overlay.classList.remove('hidden');
}
function hideOverlay() { overlay.classList.add('hidden'); }

function showReward() {
  const picks = pickRewardCards(rng, 3);
  S.rewardPicks = picks;
  const cardsHtml = picks.map((id, i) => {
    const cd = CARDS[id];
    return `<button class="rewardcard" data-i="${i}" style="width:190px;height:250px;display:flex;flex-direction:column;gap:8px;align-items:center;padding:14px;">
      <div style="font-size:44px;">${cd.icon}</div>
      <div style="font-size:19px;font-weight:bold;color:#f0d48a;">${cd.name}</div>
      <div style="font-size:15px;color:#9fd8ef;">Energy ${cd.cost} · ${cd.type}</div>
      <div style="font-size:15px;line-height:1.4;">${cd.desc}</div>
      <div style="margin-top:auto;font-size:14px;color:#b9c9b8;">Click or press ${i + 1}</div></button>`;
  }).join('');
  setOverlay(`<h2>⚓ Victory Spoils</h2>
    <p>Draft one card into your deck (${S.deck.length} cards), or skip.<br>Gold earned is already in your purse: 🪙 ${S.gold}</p>
    <div class="cardpick">${cardsHtml}</div>
    <div class="row"><button id="skipreward">Skip — keep deck lean</button></div>`);
  overlay.querySelectorAll('.rewardcard').forEach(b => b.addEventListener('click', () => draftReward(parseInt(b.dataset.i, 10))));
  document.getElementById('skipreward').addEventListener('click', finishReward);
}
function draftReward(i) {
  const id = S.rewardPicks[i];
  S.deck.push(id);
  sfx.coin();
  log(`🂠 Drafted ${CARDS[id].name}. Deck now ${S.deck.length} cards.`);
  finishReward();
}
function finishReward() {
  hideOverlay();
  S.screen = 'map';
  updateHud();
  showMsg('Choose your next room ↑');
}

function showRest() {
  const heal = Math.min(healAmount(18), S.maxHp - S.hp);
  setOverlay(`<h2>🏕 Rest Camp</h2>
    <p>A brass brazier, a dry hammock, the fog kept out.<br>
    Current HP ${S.hp} / ${S.maxHp} · Deck ${S.deck.length} cards · Gold 🪙 ${S.gold}</p>
    <div class="row">
      <button id="restheal">Rest — heal ${heal} HP</button>
      <button id="resttrain">Train — gain 1 card draft</button>
    </div>
    <p style="font-size:15px;">Train drafts a random card from the reward pool into your deck.</p>`);
  document.getElementById('restheal').addEventListener('click', () => {
    S.hp += heal; sfx.heal(); log(`🏕 Rested: +${heal} HP.`);
    hideOverlay(); S.screen = 'map'; updateHud();
  });
  document.getElementById('resttrain').addEventListener('click', () => {
    const id = pickRewardCards(rng, 1)[0];
    S.deck.push(id); sfx.relic();
    log(`🏕 Trained: drafted ${CARDS[id].name}.`);
    hideOverlay(); S.screen = 'map'; updateHud();
  });
}

function showShop() {
  if (!S.shop) {
    const cards = pickRewardCards(rng, 3).map(id => ({ id, price: 45 + Math.floor(rng() * 40), sold: false }));
    const relicAvail = RELIC_POOL.filter(r => !hasRelic(r));
    const relic = relicAvail.length ? { id: relicAvail[Math.floor(rng() * relicAvail.length)], price: 120, sold: false } : null;
    const healPrice = 30;
    S.shop = { cards, relic, healPrice };
  }
  const sh = S.shop;
  const cardBtns = sh.cards.map((c, i) => {
    const cd = CARDS[c.id];
    return `<button class="shopcard" data-i="${i}" ${c.sold || S.gold < c.price ? 'disabled' : ''} style="width:175px;height:225px;display:flex;flex-direction:column;gap:6px;align-items:center;padding:12px;">
      <div style="font-size:38px;">${cd.icon}</div><div style="font-weight:bold;color:#f0d48a;">${cd.name}</div>
      <div style="font-size:14px;">${cd.desc}</div>
      <div style="margin-top:auto;color:#ffd60a;">🪙 ${c.sold ? 'SOLD' : c.price}</div></button>`;
  }).join('');
  const relicHtml = sh.relic ? `<button id="shoprelic" ${sh.relic.sold || S.gold < sh.relic.price ? 'disabled' : ''} style="width:200px;height:225px;display:flex;flex-direction:column;gap:6px;align-items:center;padding:12px;">
      <div style="font-size:38px;">${RELICS[sh.relic.id].icon}</div><div style="font-weight:bold;color:#f0d48a;">${RELICS[sh.relic.id].name}</div>
      <div style="font-size:14px;">${RELICS[sh.relic.id].desc}</div>
      <div style="margin-top:auto;color:#ffd60a;">🪙 ${sh.relic.sold ? 'SOLD' : sh.relic.price}</div></button>` : '';
  setOverlay(`<h2>🛒 The Drowned Market</h2>
    <p>"Everything salvaged, nothing cursed. Much." · Your gold: 🪙 ${S.gold} · HP ${S.hp}/${S.maxHp}</p>
    <div class="cardpick">${cardBtns}${relicHtml}</div>
    <div class="row">
      <button id="shopheal" ${S.gold < sh.healPrice || S.hp >= S.maxHp ? 'disabled' : ''}>Bandage — heal 12 HP (🪙 ${sh.healPrice})</button>
      <button id="shopleave">Leave ↑</button>
    </div>`);
  overlay.querySelectorAll('.shopcard').forEach(b => b.addEventListener('click', () => {
    const c = sh.cards[parseInt(b.dataset.i, 10)];
    if (c.sold || S.gold < c.price) return;
    S.gold -= c.price; c.sold = true; S.deck.push(c.id); sfx.coin();
    log(`🛒 Bought ${CARDS[c.id].name} for 🪙${c.price}.`);
    updateHud(); showShop();
  }));
  const rb = document.getElementById('shoprelic');
  if (rb) rb.addEventListener('click', () => {
    if (sh.relic.sold || S.gold < sh.relic.price) return;
    S.gold -= sh.relic.price; sh.relic.sold = true; S.relics.push(sh.relic.id); sfx.relic();
    log(`✦ Bought relic ${RELICS[sh.relic.id].name}.`);
    updateHud(); showShop();
  });
  document.getElementById('shopheal').addEventListener('click', () => {
    if (S.gold < sh.healPrice) return;
    S.gold -= sh.healPrice;
    const h = Math.min(healAmount(12), S.maxHp - S.hp); S.hp += h; sfx.heal();
    log(`🛒 Bandaged: +${h} HP.`);
    updateHud(); showShop();
  });
  document.getElementById('shopleave').addEventListener('click', () => {
    S.shop = null; hideOverlay(); S.screen = 'map'; updateHud();
  });
}

function showEvent() {
  const events = [
    {
      title: '❓ The Sunken Chapel Bell',
      text: 'A barnacled bell tolls under the water. Ring it, and something answers — a gift, or a debt.',
      choices: [
        { label: 'Ring the bell — gain a relic, lose 6 HP', fn: () => {
          const avail = RELIC_POOL.filter(r => !hasRelic(r));
          S.hp = Math.max(1, S.hp - 6);
          if (avail.length) { const rid = avail[Math.floor(rng() * avail.length)]; S.relics.push(rid); log(`🔔 The bell grants ${RELICS[rid].name}! -6 HP.`); }
          else { S.gold += 60; log('🔔 The bell grants 🪙60! -6 HP.'); }
          sfx.relic();
        } },
        { label: 'Take the offering coins — +55 gold', fn: () => { S.gold += 55; sfx.coin(); log('🪙 Took the offering: +55 gold.'); } },
      ],
    },
    {
      title: '❓ Stranded Cartographer',
      text: 'A soaked mapmaker begs passage. Her charts could sharpen your hand — for a price.',
      choices: [
        { label: 'Pay 🪙40 — draft 2 cards', fn: () => {
          if (S.gold < 40) { log('Not enough gold.'); return; }
          S.gold -= 40;
          for (const id of pickRewardCards(rng, 2)) { S.deck.push(id); log(`🗺 Drafted ${CARDS[id].name}.`); }
          sfx.coin();
        } },
        { label: 'Guide her free — heal 10 HP', fn: () => { S.hp = Math.min(S.maxHp, S.hp + healAmount(10)); sfx.heal(); log('Guided her home: +10 HP.'); } },
      ],
    },
  ];
  const ev = events[Math.floor(rng() * events.length)];
  setOverlay(`<h2>${ev.title}</h2><p>${ev.text}</p>
    <div class="row">${ev.choices.map((c, i) => `<button class="evchoice" data-i="${i}">${c.label}</button>`).join('')}</div>`);
  overlay.querySelectorAll('.evchoice').forEach(b => b.addEventListener('click', () => {
    ev.choices[parseInt(b.dataset.i, 10)].fn();
    hideOverlay(); S.screen = 'map'; updateHud();
  }));
}

function showTitle() {
  setOverlay(`<h1>⚓ BRASS TIDE ⚓</h1>
    <p><b>A roguelike deckbuilder of the drowned observatory.</b><br>
    Climb 12 floors of branching rooms. Draft cards, hoard relics, read every enemy's intent —
    and sink <b>The Flooded Astrolabe</b> at the top.</p>
    <p style="font-size:16px;">🖱 Click cards & rooms · ⌨ Keys 1–5 play cards · E ends turn · Esc pauses<br>
    Your deck: 5× Brass Strike, 4× Tide Guard, 1× Quick Squall · 75 HP · 3 Energy per turn</p>
    <div class="row"><button id="startbtn" style="font-size:22px;padding:14px 36px;">▶ Begin the Climb</button>
    <button id="mutebtn">${isMuted() ? '🔇 Unmute' : '🔊 Sound on'}</button></div>`);
  document.getElementById('startbtn').addEventListener('click', () => { sfx.click(); newRun(); });
  document.getElementById('mutebtn').addEventListener('click', (e) => { setMuted(!isMuted()); e.target.textContent = isMuted() ? '🔇 Unmute' : '🔊 Sound on'; });
  showHud(false);
  endturnBtn.classList.add('hidden');
}
function showOver() {
  setOverlay(`<h2>🌊 The Tide Claims Another</h2>
    <p>Your run ended on floor ${S.map.byId.get(S.map.current).floor + 1} of ${FLOORS}.<br>
    Deck ${S.deck.length} cards · Relics ${S.relics.length} · Gold 🪙 ${S.gold}</p>
    <div class="row"><button id="retrybtn" style="font-size:20px;padding:12px 30px;">▶ New Run</button></div>`);
  document.getElementById('retrybtn').addEventListener('click', newRun);
  showHud(true); updateHud();
}
function showWin() {
  sfx.win();
  setOverlay(`<h1 style="font-size:46px;">🏆 THE FLOOD RECEDES 🏆</h1>
    <p>The Flooded Astrolabe dims and dies. Dawn reaches the observatory dome for the first time in a hundred years.<br>
    <b>Victory on floor 12!</b> Final HP ${S.hp}/${S.maxHp} · Deck ${S.deck.length} cards · Relics ${S.relics.length} · Gold 🪙 ${S.gold}</p>
    <div class="row"><button id="againbtn" style="font-size:20px;padding:12px 30px;">▶ Climb Again</button></div>`);
  document.getElementById('againbtn').addEventListener('click', newRun);
  updateHud();
}
function showPause() {
  if (!S.paused) {
    setOverlay(`<h2>⏸ Paused</h2><p>HP ${S.hp}/${S.maxHp} · Deck ${S.deck.length} · Gold 🪙 ${S.gold}<br>Keys 1–5 play cards · E end turn · M mute</p>
      <div class="row"><button id="resumebtn">Resume</button><button id="quitbtn">Abandon run</button></div>`);
    document.getElementById('resumebtn').addEventListener('click', togglePause);
    document.getElementById('quitbtn').addEventListener('click', () => { S.paused = false; S.screen = 'title'; showTitle(); });
  } else hideOverlay();
  S.paused = !S.paused;
}
function togglePause() { showPause(); }

// ---------- rendering ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function wrapText(text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}
function drawBackground() {
  ctx.clearRect(0, 0, W, H);
  // distant arches / portholes
  ctx.save();
  ctx.strokeStyle = 'rgba(176,141,62,0.20)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const x = 90 + i * 270;
    ctx.beginPath(); ctx.arc(x, 300, 95, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 95, 300); ctx.lineTo(x - 95, 460); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 95, 300); ctx.lineTo(x + 95, 460); ctx.stroke();
  }
  // rising bubbles
  ctx.fillStyle = 'rgba(180,220,240,0.16)';
  for (let i = 0; i < 26; i++) {
    const bx = (i * 173) % W;
    const by = (H - ((S.time * 22 + i * 97) % (H + 40))) + 20;
    ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 4), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function intentText(e) {
  const mv = intentOf(e);
  const strBonus = e.str;
  if (mv.kind === 'attack') {
    let d = mv.dmg + strBonus;
    if (e.weak > 0) d = Math.floor(d * 0.75);
    return { icon: '⚔', label: `${mv.label}: ${d}${mv.hits && mv.hits > 1 ? `×${mv.hits}` : ''} damage`, color: '#ff9d76' };
  }
  if (mv.kind === 'block') return { icon: '🛡', label: `${mv.label}: +${mv.block} Block`, color: '#9fd8ef' };
  if (mv.kind === 'buff') return { icon: '⬆', label: `${mv.label}${mv.str ? ` +${mv.str} Strength` : ''}${mv.block ? ` +${mv.block} Block` : ''}`, color: '#c3e88d' };
  return { icon: '☠', label: `${mv.label}${mv.weak ? ` ${mv.weak} Weak` : ''}${mv.vuln ? ` ${mv.vuln} Vulnerable` : ''}`, color: '#e0aaff' };
}
function drawBattle() {
  drawBackground();
  const c = S.combat; if (!c) return;
  const e = c.enemy;
  const bob = Math.sin(S.time * 2) * 5;
  // player
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '96px serif';
  ctx.fillText('🧭', 400, 252 + bob);
  ctx.font = 'bold 24px Georgia';
  ctx.fillStyle = '#f0d48a';
  ctx.fillText('The Cartographer', 400, 300);
  // player block shield
  if (c.block > 0) {
    ctx.fillStyle = '#9fd8ef';
    ctx.font = 'bold 26px Georgia';
    ctx.fillText(`🛡 ${c.block}`, 400, 334);
  }
  // player status row
  ctx.font = '19px Georgia';
  const pstat = [];
  if (c.str > 0) pstat.push(`💪 Str ${c.str}`);
  if (c.thorns > 0) pstat.push(`🌵 Thorns ${c.thorns}`);
  if (c.weak > 0) pstat.push(`🥴 Weak ${c.weak}`);
  if (c.vuln > 0) pstat.push(`🎯 Vuln ${c.vuln}`);
  ctx.fillStyle = '#cfd8c8';
  ctx.fillText(pstat.join('   '), 400, 362);
  // enemy
  const eFlash = (S.time - e.flash) < 0.18;
  ctx.font = '130px serif';
  if (eFlash) ctx.globalAlpha = 0.55;
  ctx.fillText(e.emoji, 880, 258 + bob * 1.4);
  ctx.globalAlpha = 1;
  ctx.font = 'bold 27px Georgia';
  ctx.fillStyle = '#f0d48a';
  ctx.fillText(e.name, 880, 308);
  // enemy hp bar
  const bw = 280;
  ctx.fillStyle = '#33181c'; roundRect(880 - bw / 2, 322, bw, 20, 10); ctx.fill();
  ctx.fillStyle = '#e76f51';
  if (e.hp > 0) { roundRect(880 - bw / 2, 322, bw * Math.max(0, e.hp / e.maxHp), 20, 10); ctx.fill(); }
  ctx.strokeStyle = '#b08d3e'; ctx.lineWidth = 2; roundRect(880 - bw / 2, 322, bw, 20, 10); ctx.stroke();
  ctx.font = 'bold 18px Georgia'; ctx.fillStyle = '#fff';
  ctx.fillText(`${Math.max(0, e.hp)} / ${e.maxHp} HP${e.block > 0 ? ` · 🛡${e.block}` : ''}`, 880, 338);
  // intent bubble
  const it = intentText(e);
  ctx.font = '20px Georgia';
  const tw = ctx.measureText(it.label).width + 90;
  ctx.fillStyle = 'rgba(20,10,10,0.88)';
  roundRect(880 - tw / 2, 66, tw, 44, 22); ctx.fill();
  ctx.strokeStyle = it.color; ctx.lineWidth = 2.5; roundRect(880 - tw / 2, 66, tw, 44, 22); ctx.stroke();
  ctx.fillStyle = it.color;
  ctx.font = '26px serif'; ctx.fillText(it.icon, 880 - tw / 2 + 30, 98);
  ctx.font = 'bold 19px Georgia'; ctx.fillText(it.label, 880 + 12, 95);
  // enemy status
  ctx.font = '19px Georgia'; ctx.fillStyle = '#cfd8c8';
  const estat = [];
  if (e.str > 0) estat.push(`💪 Str ${e.str}`);
  if (e.vuln > 0) estat.push(`🎯 Vuln ${e.vuln}`);
  if (e.weak > 0) estat.push(`🥴 Weak ${e.weak}`);
  ctx.fillText(estat.join('   '), 880, 374);
  ctx.restore();
  drawHand();
  drawPiles();
}
function cardRect(i, n) {
  const cw = 158, ch = 208, gap = 10;
  const total = n * cw + (n - 1) * gap;
  const x0 = (W - total) / 2;
  const baseY = H - ch - 26;
  const lift = S.hoverCard === i ? -26 : 0;
  const arc = Math.abs(i - (n - 1) / 2) * 4;
  return { x: x0 + i * (cw + gap), y: baseY + lift + arc, w: cw, h: ch };
}
function drawHand() {
  const c = S.combat; if (!c) return;
  c.hand.forEach((id, i) => {
    const cd = CARDS[id];
    const r = cardRect(i, c.hand.length);
    const playable = c.energy >= cd.cost;
    const typeColor = cd.type === 'attack' ? '#a83226' : cd.type === 'skill' ? '#24506e' : '#5b4a1e';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
    ctx.fillStyle = playable ? typeColor : '#3a3f45';
    roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = S.hoverCard === i ? '#ffe9a8' : '#b08d3e';
    ctx.lineWidth = S.hoverCard === i ? 4 : 2.5;
    roundRect(r.x, r.y, r.w, r.h, 12); ctx.stroke();
    ctx.textAlign = 'center';
    // energy pip
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(r.x + 22, r.y + 22, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241a02'; ctx.font = 'bold 19px Georgia';
    ctx.fillText(String(cd.cost), r.x + 22, r.y + 29);
    ctx.font = '40px serif';
    ctx.fillText(cd.icon, r.x + r.w / 2, r.y + 76);
    ctx.font = 'bold 18px Georgia';
    ctx.fillStyle = '#f5e6bd';
    ctx.fillText(cd.name, r.x + r.w / 2, r.y + 106);
    ctx.font = '13px Georgia';
    ctx.fillStyle = '#d8cfae';
    ctx.fillText(cd.type.toUpperCase(), r.x + r.w / 2, r.y + 126);
    ctx.font = '15px Georgia';
    ctx.fillStyle = playable ? '#eef3e6' : '#aab3ab';
    wrapText(cd.desc, r.x + r.w / 2, r.y + 152, r.w - 20, 20);
    ctx.font = 'bold 15px Georgia';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`[${i + 1}]`, r.x + r.w / 2, r.y + r.h - 12);
    ctx.restore();
  });
}
function drawPiles() {
  const c = S.combat; if (!c) return;
  ctx.save();
  ctx.textAlign = 'center';
  // draw pile (left)
  ctx.fillStyle = '#17394d'; roundRect(24, H - 190, 96, 140, 10); ctx.fill();
  ctx.strokeStyle = '#b08d3e'; ctx.lineWidth = 2; roundRect(24, H - 190, 96, 140, 10); ctx.stroke();
  ctx.font = '38px serif'; ctx.fillStyle = '#e8dcc0';
  ctx.fillText('🂠', 72, H - 128);
  ctx.font = 'bold 17px Georgia';
  ctx.fillText('DRAW', 72, H - 96);
  ctx.font = 'bold 24px Georgia'; ctx.fillStyle = '#ffe9a8';
  ctx.fillText(String(c.drawPile.length), 72, H - 66);
  // discard (right of hand area, bottom-right above end turn)
  ctx.fillStyle = '#17394d'; roundRect(W - 120, H - 190, 96, 140, 10); ctx.fill();
  ctx.strokeStyle = '#b08d3e'; roundRect(W - 120, H - 190, 96, 140, 10); ctx.stroke();
  ctx.font = '38px serif'; ctx.fillStyle = '#e8dcc0';
  ctx.fillText('🗑', W - 72, H - 128);
  ctx.font = 'bold 17px Georgia';
  ctx.fillText('DISCARD', W - 72, H - 96);
  ctx.font = 'bold 24px Georgia'; ctx.fillStyle = '#ffe9a8';
  ctx.fillText(String(c.discard.length), W - 72, H - 66);
  // energy orb (left-center)
  const ex = 172, ey = H - 104;
  const grad = ctx.createRadialGradient(ex - 12, ey - 14, 6, ex, ey, 52);
  grad.addColorStop(0, '#ffe98a'); grad.addColorStop(0.6, '#e8b84b'); grad.addColorStop(1, '#9a7420');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(ex, ey, 50, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f0d48a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#241a02'; ctx.font = 'bold 34px Georgia';
  ctx.fillText(`${c.energy}/${c.maxEnergy}`, ex, ey + 12);
  ctx.font = 'bold 15px Georgia';
  ctx.fillText('ENERGY', ex, ey + 76);
  ctx.restore();
}
function drawMap() {
  drawBackground();
  const m = S.map; if (!m) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px Georgia'; ctx.fillStyle = '#f0d48a';
  ctx.fillText('⚓ Choose your next room ⚓', W / 2, 48);
  ctx.font = '17px Georgia'; ctx.fillStyle = '#cfd8c8';
  ctx.fillText(`HP ${S.hp}/${S.maxHp} · 🪙 ${S.gold} · Deck ${S.deck.length} · Relics ${S.relics.length} — click a glowing room above you`, W / 2, 76);
  const reach = new Set(reachableNodes().map(n => n.id));
  // edges
  for (const row of m.nodes) for (const n of row) {
    const p = nodePos(n, W, H);
    for (const nid of n.next) {
      const q = nodePos(m.byId.get(nid), W, H);
      const active = n.id === m.current;
      ctx.strokeStyle = active ? 'rgba(240,212,138,0.85)' : 'rgba(140,160,170,0.28)';
      ctx.lineWidth = active ? 3.5 : 2;
      ctx.setLineDash(active ? [9, 6] : []);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // nodes
  for (const row of m.nodes) for (const n of row) {
    const p = nodePos(n, W, H);
    const meta = NODE_META[n.type];
    const isCur = n.id === m.current;
    const isReach = reach.has(n.id);
    const seen = m.visited.has(n.id);
    const r = n.type === 'boss' ? 32 : 23;
    ctx.fillStyle = seen ? '#3d5a2e' : isReach ? '#7a5a14' : 'rgba(18,38,54,0.92)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isCur ? '#ffffff' : meta.color;
    ctx.lineWidth = isCur ? 5 : isReach ? 4 : 2.5;
    ctx.stroke();
    ctx.font = `${n.type === 'boss' ? 28 : 21}px serif`;
    ctx.fillStyle = seen || isReach || isCur ? '#fff' : '#8fa5b3';
    ctx.fillText(meta.icon, p.x, p.y + 8);
    if (isReach || isCur || n.type === 'boss') {
      ctx.font = 'bold 13px Georgia';
      ctx.fillStyle = isReach ? '#ffe9a8' : '#9fb4a8';
      ctx.fillText(meta.label, p.x, p.y + r + 18);
    }
    if (isCur) {
      ctx.font = 'bold 15px Georgia'; ctx.fillStyle = '#fff';
      ctx.fillText('▼ YOU', p.x, p.y - r - 12);
    }
  }
  ctx.restore();
}
function drawFloats() {
  ctx.save();
  ctx.textAlign = 'center';
  S.floats = S.floats.filter(f => S.time - f.born < 1.1);
  for (const f of S.floats) {
    const age = S.time - f.born;
    ctx.globalAlpha = Math.max(0, 1 - age / 1.1);
    ctx.font = `bold ${f.size}px Georgia`;
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 4;
    ctx.strokeText(f.text, f.x, f.y - age * 46);
    ctx.fillText(f.text, f.x, f.y - age * 46);
  }
  ctx.restore();
}
function render() {
  if (S.screen === 'battle') drawBattle();
  else if (S.screen === 'map') drawMap();
  else drawBackground();
  drawFloats();
}

// ---------- input ----------
function framePos(evt) {
  const rect = document.getElementById('frame').getBoundingClientRect();
  return { x: (evt.clientX - rect.left) * (1280 / rect.width), y: (evt.clientY - rect.top) * (720 / rect.height) };
}
cv.addEventListener('mousemove', (evt) => {
  const p = framePos(evt);
  const cy = p.y - 58; // canvas starts below HUD
  S.hoverCard = -1;
  if (S.screen === 'battle' && S.combat) {
    const n = S.combat.hand.length;
    for (let i = 0; i < n; i++) {
      const r = cardRect(i, n);
      if (cy >= r.y - 30 && cy <= r.y + r.h && p.x >= r.x && p.x <= r.x + r.w) { S.hoverCard = i; break; }
    }
  }
  cv.style.cursor = S.hoverCard >= 0 ? 'pointer' : 'default';
});
cv.addEventListener('click', (evt) => {
  if (S.paused) return;
  const p = framePos(evt);
  const cy = p.y - 58;
  if (S.screen === 'battle' && S.combat && !S.combat.over) {
    const n = S.combat.hand.length;
    for (let i = 0; i < n; i++) {
      const r = cardRect(i, n);
      if (cy >= r.y - 30 && cy <= r.y + r.h && p.x >= r.x && p.x <= r.x + r.w) { playCard(i); return; }
    }
  } else if (S.screen === 'map') {
    for (const node of reachableNodes()) {
      const np = nodePos(node, W, H);
      if (Math.hypot(p.x - np.x, cy - np.y) <= 44) { enterNode(node); return; }
    }
  }
});
endturnBtn.addEventListener('click', () => { if (!S.paused) endPlayerTurn(); });
document.getElementById('pausebtn').addEventListener('click', togglePause);
window.addEventListener('keydown', (evt) => {
  const k = evt.key.toLowerCase();
  if (k === 'escape') { if (S.screen === 'battle' || S.screen === 'map') togglePause(); return; }
  if (k === 'm') { setMuted(!isMuted()); showMsg(isMuted() ? 'Sound muted' : 'Sound on'); return; }
  if (S.paused) return;
  if (S.screen === 'battle') {
    if (k >= '1' && k <= '5') playCard(parseInt(k, 10) - 1);
    else if (k === 'e' || k === ' ') { evt.preventDefault(); endPlayerTurn(); }
  } else if (S.screen === 'reward') {
    if (k >= '1' && k <= '3') draftReward(parseInt(k, 10) - 1);
  }
});

// ---------- main loop ----------
let lastTs = 0;
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
  lastTs = ts;
  if (!S.paused) S.time += dt;
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------- screenshot staging (?shot=map|battle|reward|boss) ----------
function stageShot() {
  newRun();
  if (SHOT === 'map') {
    S.screen = 'map';
    showMsg('Choose your next room ↑');
    return;
  }
  if (SHOT === 'battle' || SHOT === 'reward' || SHOT === 'boss') {
    const m = S.map;
    // walk to a battle node (or boss node for boss shot)
    let target = null;
    if (SHOT === 'boss') {
      target = m.nodes[FLOORS - 1][1];
      // teleport current chain: set visited path manually
      m.current = m.nodes[FLOORS - 2][1].id;
      enterNode(target);
    } else {
      const reach = reachableNodes();
      target = reach.find(n => n.type === 'battle') || reach[0];
      enterNode(target);
    }
    if (SHOT === 'reward' && S.combat) {
      // force a near-win: soften enemy so one strike finishes next screenshot run
      S.combat.enemy.hp = 5;
      S.combat.enemy.moveIdx = 0;
    }
    if (SHOT === 'boss' && S.combat) {
      S.combat.enemy.moveIdx = 0;
      S.hp = 68;
      S.deck.push('heavy', 'twin', 'storm');
      S.combat.drawPile = shuffle(S.deck);
      S.combat.hand = [];
      S.combat.energy = S.combat.maxEnergy;
      drawCards(5);
    }
    updateHud();
  }
}
if (SHOT) stageShot();
else showTitle();
