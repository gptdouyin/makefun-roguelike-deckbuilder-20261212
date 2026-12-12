# Brass Tide — Roguelike Deckbuilder

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/gptdouyin/makefun-roguelike-deckbuilder-20261212/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/gptdouyin/makefun-roguelike-deckbuilder-20261212/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

Entered in the make.fun bounty [Make the best roguelike deckbuilder game](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600).

An original roguelike deckbuilder built for the make.fun bounty. You are
the Cartographer, climbing the drowned observatory through **12 floors of
branching rooms** — battles, elites, rest camps, a drowned market and
mystery events — to sink **The Flooded Astrolabe** at the top.

Every combat shows the full deckbuilder grammar: your **draw pile, hand,
discard pile and energy orb**, and enemies with **visible intents**
(attack damage, blocks, buffs and debuffs telegraphed before they act).
Win fights to draft new cards from 22-card pool, buy cards and relics at
the market, rest or train at camp, and collect 6 relics (Pocket Dynamo,
Brass Sextant, Barnacle Charm, Surgeon's Lantern, Tide Coin, Keel Plate).
Statuses — Strength, Weak, Vulnerable, Thorns, Block — all interact.
Every run ends at the boss: victory or the tide claims you.

## Play

- **Click a card** or press **1–5** — play it (Energy cost in the gold pip)
- **E / Space** or the big gold orb — end turn
- **Click a glowing room** on the map — climb to it
- **Esc** — pause · **M** — sound on/off

The game is plain static files under `game/` (no build step, no network,
WebAudio synth only). Serve the repo root with `node serve.ts` and open
http://localhost:8080, or serve `game/` with any static server.

## Layout

- `main.ts` — entry program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` (Node 22 standard library).
- `game/index.html` — the page; all styling is inline.
- `game/src/main.js` — combat engine, screens (map/reward/rest/shop/event),
  rendering, input, HUD, screenshot staging.
- `game/src/cards.js` — 22-card catalogue, starter deck, reward drafts, relics.
- `game/src/enemies.js` — 8 enemies with intent cycles, including the boss.
- `game/src/mapgen.js` — 12-floor branching run map with guaranteed elite/shop.
- `game/src/audio.js` — WebAudio synth: hits, coins, heals, jingles.
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.
- `screenshots/` — real browser renders of the game.

MIT licensed. All art, sound, names and code are original to this entry.
