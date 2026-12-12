// Card catalogue for Brass Tide. Each card: id, name, cost, type, text, effect fn keys.
export const CARDS = {
  strike:   { name: 'Brass Strike', cost: 1, type: 'attack', icon: '⚔', desc: 'Deal 6 damage.', dmg: 6 },
  guard:    { name: 'Tide Guard', cost: 1, type: 'skill', icon: '🛡', desc: 'Gain 5 Block.', block: 5 },
  heavy:    { name: 'Anchor Slam', cost: 2, type: 'attack', icon: '⚓', desc: 'Deal 14 damage.', dmg: 14 },
  swift:    { name: 'Quick Squall', cost: 0, type: 'attack', icon: '🌬', desc: 'Deal 3 damage. Draw 1 card.', dmg: 3, draw: 1 },
  mend:     { name: 'Lantern Mend', cost: 1, type: 'skill', icon: '🏮', desc: 'Heal 4 HP. Gain 3 Block.', heal: 4, block: 3 },
  twin:     { name: 'Twin Current', cost: 1, type: 'attack', icon: '〰', desc: 'Deal 4 damage twice.', hits: 2, dmg: 4 },
  vulnerable: { name: 'Rivet Breaker', cost: 1, type: 'attack', icon: '🔨', desc: 'Deal 5 damage. Apply 2 Vulnerable.', dmg: 5, vuln: 2 },
  weakhit:  { name: 'Dousing Wave', cost: 1, type: 'attack', icon: '🌊', desc: 'Deal 4 damage. Apply 2 Weak.', dmg: 4, weak: 2 },
  draw2:    { name: 'Chart the Deep', cost: 1, type: 'skill', icon: '🗺', desc: 'Draw 2 cards.', draw: 2 },
  energy:   { name: 'Storm Dynamo', cost: 0, type: 'skill', icon: '⚡', desc: 'Gain 1 Energy.', energy: 1 },
  bigblock: { name: 'Hull Plating', cost: 2, type: 'skill', icon: '🧱', desc: 'Gain 12 Block.', block: 12 },
  execute:  { name: 'Keel Splitter', cost: 2, type: 'attack', icon: '🪓', desc: 'Deal 10 damage. If the enemy has ≤8 HP, deal 26 instead.', dmg: 10, executeBonus: 26 },
  healbig:  { name: 'Warm Binnacle', cost: 1, type: 'skill', icon: '🔥', desc: 'Heal 8 HP.', heal: 8 },
  strength: { name: 'Raise the Boiler', cost: 1, type: 'power', icon: '♨', desc: 'Gain 2 Strength for the rest of this combat.', str: 2 },
  thorns:   { name: 'Barnacle Hull', cost: 1, type: 'power', icon: '🐚', desc: 'Gain 3 Thorns for the rest of this combat.', thorns: 3 },
  cycle:    { name: 'Ebb and Flow', cost: 0, type: 'skill', icon: '↻', desc: 'Draw 1 card. Gain 2 Block.', draw: 1, block: 2 },
  pierce:   { name: 'Glass Harpoon', cost: 1, type: 'attack', icon: '🎯', desc: 'Deal 7 damage. Ignores Block.', dmg: 7, pierce: true },
  ramp:     { name: 'Pressure Surge', cost: 1, type: 'attack', icon: '💥', desc: 'Deal 3 damage. Gain 1 Strength.', dmg: 3, str: 1 },
  frost:    { name: 'Rime Veil', cost: 1, type: 'skill', icon: '❄', desc: 'Gain 7 Block. Apply 1 Weak.', block: 7, weak: 1 },
  storm:    { name: 'Tempest Bell', cost: 2, type: 'attack', icon: '🔔', desc: 'Deal 9 damage. Draw 2 cards.', dmg: 9, draw: 2 },
  leech:    { name: 'Siphon Kelp', cost: 1, type: 'attack', icon: '🌿', desc: 'Deal 5 damage. Heal 3 HP.', dmg: 5, heal: 3 },
  doubleblock: { name: 'Double Bulkhead', cost: 0, type: 'skill', icon: '🛡', desc: 'Gain 4 Block.', block: 4 },
};

export const STARTER_DECK = [
  'strike', 'strike', 'strike', 'strike', 'strike',
  'guard', 'guard', 'guard', 'guard',
  'swift',
];

// Reward pool: weighted picks, rarer cards appear less often.
export const REWARD_POOL = [
  ['heavy', 3], ['twin', 3], ['vulnerable', 3], ['weakhit', 3], ['draw2', 2],
  ['energy', 2], ['bigblock', 3], ['mend', 3], ['execute', 2], ['healbig', 2],
  ['strength', 2], ['thorns', 2], ['cycle', 3], ['pierce', 2], ['ramp', 2],
  ['frost', 2], ['storm', 1], ['leech', 2], ['doubleblock', 3], ['guard', 2], ['strike', 2],
];

export function pickRewardCards(rng, n = 3) {
  const bag = [];
  for (const [id, w] of REWARD_POOL) for (let i = 0; i < w; i++) bag.push(id);
  const out = [];
  while (out.length < n && bag.length) {
    const i = Math.floor(rng() * bag.length);
    out.push(bag.splice(i, 1)[0]);
  }
  return out;
}

export const RELICS = {
  pocketDynamo: { name: 'Pocket Dynamo', icon: '🔋', desc: 'Gain 1 extra Energy on turn 1 of each combat.' },
  sextant: { name: 'Brass Sextant', icon: '🧭', desc: 'Draw 1 extra card on turn 1 of each combat.' },
  barnacleCharm: { name: 'Barnacle Charm', icon: '🐚', desc: 'Start each combat with 3 Thorns.' },
  surgeonsLantern: { name: "Surgeon's Lantern", icon: '🏮', desc: 'Healing is 50% stronger.' },
  tideCoin: { name: 'Tide Coin', icon: '🪙', desc: 'Gain 30% more gold.' },
  keelPlate: { name: 'Keel Plate', icon: '🛡', desc: 'Start each combat with 6 Block.' },
};
export const RELIC_POOL = Object.keys(RELICS);
