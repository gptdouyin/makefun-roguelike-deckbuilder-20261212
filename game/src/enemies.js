// Enemy catalogue. Intents cycle deterministically per enemy type.
// move: { kind:'attack'|'block'|'buff'|'debuff'|'attackBlock', dmg, block, str, weak, vuln, hits, label }
export const ENEMIES = {
  barnacleImp: {
    name: 'Barnacle Imp', emoji: '🦀', hp: [24, 30], color: '#7fb069',
    moves: [
      { kind: 'attack', dmg: 5, label: 'Claw' },
      { kind: 'attack', dmg: 4, hits: 2, label: 'Double Snap' },
      { kind: 'buff', str: 2, label: 'Harden' },
    ],
  },
  drownedDeckhand: {
    name: 'Drowned Deckhand', emoji: '🧟', hp: [30, 38], color: '#8ecae6',
    moves: [
      { kind: 'attack', dmg: 7, label: 'Hook Swing' },
      { kind: 'debuff', weak: 1, label: 'Slimy Grapple' },
      { kind: 'attack', dmg: 6, label: 'Hook Swing' },
    ],
  },
  kelpWitch: {
    name: 'Kelp Witch', emoji: '🧙', hp: [26, 34], color: '#95d5b2',
    moves: [
      { kind: 'debuff', vuln: 2, label: 'Curse of the Deep' },
      { kind: 'attack', dmg: 8, label: 'Kelp Lash' },
      { kind: 'buff', block: 8, label: 'Kelp Ward' },
    ],
  },
  boilerGolem: {
    name: 'Boiler Golem', emoji: '🤖', hp: [44, 54], color: '#e0a458',
    moves: [
      { kind: 'attack', dmg: 10, label: 'Steam Fist' },
      { kind: 'block', block: 10, label: 'Seal Plates' },
      { kind: 'attack', dmg: 12, label: 'Overpressure' },
    ],
  },
  tideSerpent: {
    name: 'Tide Serpent', emoji: '🐍', hp: [36, 46], color: '#52b788',
    moves: [
      { kind: 'attack', dmg: 6, hits: 2, label: 'Coil Bite' },
      { kind: 'debuff', weak: 2, label: 'Constrict' },
      { kind: 'attack', dmg: 11, label: 'Devour' },
    ],
  },
  lanternWraith: {
    name: 'Lantern Wraith', emoji: '👻', hp: [32, 40], color: '#b8c0ff',
    moves: [
      { kind: 'attack', dmg: 9, label: 'Cold Light' },
      { kind: 'buff', str: 3, label: 'Kindle' },
      { kind: 'attack', dmg: 7, hits: 2, label: 'Flicker Strike' },
    ],
  },
  rustKnight: {
    name: 'Rust Knight', emoji: '🛡', hp: [52, 62], color: '#adb5bd',
    moves: [
      { kind: 'block', block: 12, label: 'Shield Wall' },
      { kind: 'attack', dmg: 11, label: 'Rusty Blade' },
      { kind: 'buff', str: 2, label: 'Oiled Joints' },
    ],
  },
  floodAstrolabe: {
    name: 'The Flooded Astrolabe', emoji: '🔭', hp: [95, 95], color: '#ffd60a', boss: true,
    moves: [
      { kind: 'attack', dmg: 12, label: 'Tidal Cannon' },
      { kind: 'debuff', vuln: 2, weak: 1, label: 'Drowning Charts' },
      { kind: 'attack', dmg: 8, hits: 2, label: 'Twin Floodgates' },
      { kind: 'buff', str: 3, block: 10, label: 'Calibrate the Deep' },
      { kind: 'attack', dmg: 16, label: 'Final Deluge' },
    ],
  },
};

export function enemyPoolForFloor(floor, elite = false) {
  if (floor <= 3) return ['barnacleImp', 'drownedDeckhand', 'kelpWitch'];
  if (floor <= 7) return ['barnacleImp', 'drownedDeckhand', 'kelpWitch', 'tideSerpent', 'lanternWraith', 'boilerGolem'];
  return ['tideSerpent', 'lanternWraith', 'boilerGolem', 'rustKnight', 'kelpWitch'];
}
export function elitePoolForFloor(floor) {
  if (floor <= 5) return ['boilerGolem', 'rustKnight'];
  return ['rustKnight', 'tideSerpent', 'lanternWraith'];
}
