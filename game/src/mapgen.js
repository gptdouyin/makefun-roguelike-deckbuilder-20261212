// Run map: 12 floors, 3 lanes, branching edges upward. Top floor is the boss.
export const FLOORS = 12;
export const LANES = 3;
export const NODE_META = {
  battle: { icon: '⚔', label: 'Battle', color: '#e76f51' },
  elite: { icon: '💀', label: 'Elite', color: '#c9184a' },
  rest: { icon: '🏕', label: 'Rest', color: '#7fb069' },
  shop: { icon: '🛒', label: 'Shop', color: '#ffd60a' },
  event: { icon: '❓', label: 'Mystery', color: '#90a8d8' },
  boss: { icon: '👑', label: 'BOSS', color: '#ffba08' },
  start: { icon: '⛵', label: 'Start', color: '#e8dcc0' },
};

function pickType(rng, floor) {
  if (floor === 0) return 'start';
  if (floor === FLOORS - 1) return 'boss';
  if (floor === FLOORS - 2) return rng() < 0.5 ? 'rest' : 'battle';
  const r = rng();
  if (floor <= 2) return r < 0.85 ? 'battle' : 'event';
  if (r < 0.44) return 'battle';
  if (r < 0.56) return 'event';
  if (r < 0.68) return 'shop';
  if (r < 0.80) return 'rest';
  if (r < 0.90) return 'elite';
  return 'battle';
}

export function generateMap(rng) {
  const nodes = []; // nodes[floor][lane] = {id, floor, lane, type, next:[ids]}
  const byId = new Map();
  let id = 0;
  for (let f = 0; f < FLOORS; f++) {
    const row = [];
    for (let l = 0; l < LANES; l++) {
      const node = { id: id++, floor: f, lane: l, type: pickType(rng, f), next: [], prev: [] };
      row.push(node);
      byId.set(node.id, node);
    }
    nodes[f] = row;
  }
  // Guarantee at least one elite and one shop somewhere in the middle floors.
  const mid = [4, 5, 6, 7, 8];
  nodes[mid[Math.floor(rng() * mid.length)]][Math.floor(rng() * LANES)].type = 'elite';
  nodes[mid[Math.floor(rng() * mid.length)]][Math.floor(rng() * LANES)].type = 'shop';
  // Edges: each node links to 1-2 nodes on the floor above (same lane or adjacent).
  for (let f = 0; f < FLOORS - 1; f++) {
    for (let l = 0; l < LANES; l++) {
      const node = nodes[f][l];
      const targets = [l];
      if (rng() < 0.55) targets.push(l === 0 ? 1 : l === LANES - 1 ? LANES - 2 : (rng() < 0.5 ? l - 1 : l + 1));
      for (const t of new Set(targets)) {
        const up = nodes[f + 1][t];
        node.next.push(up.id); up.prev.push(node.id);
      }
    }
    // Ensure every node above has at least one incoming edge.
    for (let l = 0; l < LANES; l++) {
      const up = nodes[f + 1][l];
      if (!up.prev.length) {
        const from = nodes[f][l];
        from.next.push(up.id); up.prev.push(from.id);
      }
    }
  }
  return { nodes, byId, current: nodes[0][1].id, visited: new Set([nodes[0][1].id]) };
}

export function nodePos(node, W, H) {
  const padX = 180, padTop = 118, padBot = 34;
  const x = padX + node.lane * ((W - padX * 2) / (LANES - 1));
  const y = H - padBot - node.floor * ((H - padTop - padBot) / (FLOORS - 1));
  return { x, y };
}
