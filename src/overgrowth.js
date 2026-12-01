import { BLOCK, BLOCK_TYPES, WEATHERS_INTO, isSolidId, vinesTowards } from './blocks.js';
import { CHUNK_SIZE, WORLD_HEIGHT } from './world.js';
import { DAY_LENGTH_SECONDS } from './dayNight.js';

// ==========================================================
//  HOME OVERGROWS WHILE YOU'RE AWAY.
//
//  When you come home after a trip, nature has crept back in, based on how
//  much home time passed (the trip's home clock, timeSlip.js). It only grows
//  where YOU changed the world (the untouched wild is already nature), found
//  from the world save (storage.js), anywhere on home:
//
//    - vines: flat ivy hanging down from the top edge of walls you built
//    - moss: a thin carpet on top of blocks you built
//    - bushes: 1-2 bush blocks on ground you cleared
//    - grass: grass growing back on natural dirt you uncovered. The ONLY
//             time a block is changed, and only dirt that was always there
//             (never a block you placed).
//
//  Vines and moss are flat panels (blocks.js `thin`) you can walk through.
//  Nothing ever floats: vines need your block right behind them, moss and
//  bushes need something under them, and if that block is ever removed,
//  they go with it (keepOvergrowthSupported).
//
//  Safety rules, for every spot:
//    - it only ever fills empty AIR: it never breaks, replaces or moves a
//      block (apart from grass on natural dirt, above)
//    - it needs open sky above, so nothing grows inside houses or caves
//    - not in a gap between two blocks (a doorway), or right next to one
//    - not inside a build (blocks you placed on 3 sides of it)
//    - not near the spaceship or its ramp
//    - not near a Time anchor (ANCHOR_PROTECTION)
//
//  WEATHERING: after a LONG trip, some of your builds also look their age.
//  A few planks, stone bricks, glass blocks and logs you placed swap for
//  their weathered look (cracked planks, cracked stone bricks, cracked
//  glass, weathered wood: blocks.js). Same shape, just as solid, and
//  breaking one gives back the original block, so nothing is ever lost or
//  deleted. Only blocks YOU placed (never the wild, never the rocket), never
//  near a Time anchor, and the ones out in the weather first: tops open to
//  the sky, then outside walls. Blocks hidden inside a wall or facing into a
//  room never weather. A trip only ever ages a small share of your builds.
//
//  It runs once per trip, as home loads (main.js, timeSlip.homeCatchUp),
//  before any land is drawn. Spots in land that isn't loaded are written
//  straight into the save, so it's quick wherever your builds are.
// ==========================================================

// ==========================================================
//  OVERGROWTH SETTINGS: tweak these.
//  (Home days: 1 minute on the water world = 10 home days, on the lava
//  planet = 1.7, on Hoarveil = 0.7. A home day is 6 minutes at home.)
// ==========================================================
export const OVERGROWTH_SETTINGS = {
  on: true,              // false = no overgrowth (and no weathering) at all
  minDays: 3,            // trips shorter than this many home days grow nothing
  // How many things grow (a vine, a bush or a grass patch each). It rises
  // with home time but slows down, never going past `maxGrowths`:
  // growths = maxGrowths x days / (days + halfDays).
  // E.g. 10 days -> 6, 20 days -> 10, 50 days -> 17, 100 days -> 21, 600 days -> 28.
  maxGrowths: 30,
  halfDays: 40,          // after this many home days, it's half of maxGrowths
  maxBlocks: 60,         // hard cap on blocks added or changed in one trip
  // How often each kind is picked (out of the total).
  kinds: { vines: 4, moss: 2, grass: 3, bush: 2 },
  vineLength: 2,         // vines hang down at most this many blocks from the top of a wall
  anchorProtection: 8,   // blocks within this distance of a Time anchor stay clear
  shipClearance: 6,      // ...and within this distance of the ship's ramp
                         // (both protect your builds from weathering too)

  // ---- Weathering: some of your builds look older after a long trip ----
  weathering: {
    on: true,            // false = builds never weather
    minDays: 15,         // trips shorter than this many home days weather nothing
                         // (1.5 minutes on the water world)
    // The share of your builds that weathers on one trip. It rises with home
    // time but slows down, never going past `maxShare`:
    // share = maxShare x extra / (extra + halfDays), where extra = days - minDays.
    // E.g. 20 days -> 3% (3 blocks of a 100-block house), 40 days -> 7.5%,
    // 100 days -> 10%, 600 days -> 12%.
    maxShare: 0.12,
    halfDays: 15,
    maxBlocks: 150,      // hard cap on blocks weathered in one trip, however big your builds
  },
};
// ==========================================================

const TRIES = 600;       // gives up after this many attempts (keeps it quick)
const INSIDE_LOOK = 8;   // how far it looks for walls to tell "inside a build"
const DROP_LOOK = 8;     // how far down it looks for the ground under a cleared spot
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Blocks that count as "built by you". Not leaves, grass or overgrowth
// (they could be earlier overgrowth, and vines on bushes look odd).
const NOT_BUILT = new Set([
  BLOCK.AIR, BLOCK.WATER, BLOCK.LEAVES, BLOCK.GRASS, BLOCK.SHIP_HULL,
  BLOCK.MOSS, BLOCK.VINES_E, BLOCK.VINES_W, BLOCK.VINES_S, BLOCK.VINES_N, BLOCK.BUSH,
]);
// Blocks that need the neighbour in their `attach` direction (blocks.js) to stay.
const NEEDS_SUPPORT = BLOCK_TYPES.filter((type) => type.attach);
// Ground a bush can grow on.
const BUSH_GROUND = new Set([BLOCK.GRASS, BLOCK.DIRT, BLOCK.SAND, BLOCK.STONE]);

// How many things grow for a trip of `days` home days.
export function growthsFor(days) {
  const s = OVERGROWTH_SETTINGS;
  if (!s.on || days < s.minDays) return 0;
  return Math.round((s.maxGrowths * days) / (days + s.halfDays));
}

// The share of your builds (0 to maxShare) that weathers on a trip of `days` home days.
export function weatherShareFor(days) {
  const w = OVERGROWTH_SETTINGS.weathering;
  if (!OVERGROWTH_SETTINGS.on || !w.on || days < w.minDays) return 0;
  const extra = days - w.minDays;
  return (w.maxShare * extra) / (extra + w.halfDays);
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Reads (and writes) blocks anywhere on home, loaded or not: the terrain from
// the seed, with the world save on top (like world.js does when it makes a chunk).
class Land {
  constructor(world, editStore, shipCells) {
    this.world = world;
    this.editStore = editStore;
    this.terrain = world.terrain;
    this.ship = new Set(shipCells.map(({ x, y, z }) => `${x},${y},${z}`));
    this.columns = new Map(); // terrain columns already worked out
  }

  where(x, z) {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    return { chunkKey: `${cx},${cz}`, lx: x - cx * CHUNK_SIZE, lz: z - cz * CHUNK_SIZE };
  }

  // The saved change at (x, y, z), or undefined if it's untouched.
  edit(x, y, z) {
    const { chunkKey, lx, lz } = this.where(x, z);
    return this.editStore.forChunk(chunkKey)?.get(`${lx},${y},${lz}`);
  }

  column(x, z) {
    const key = `${x},${z}`;
    let col = this.columns.get(key);
    if (!col) this.columns.set(key, (col = this.terrain.column(x, z)));
    return col;
  }

  at(x, y, z) {
    if (y < 0 || y >= WORLD_HEIGHT) return BLOCK.AIR;
    if (this.ship.has(`${x},${y},${z}`)) return BLOCK.SHIP_HULL;
    if (this.world.isLoadedAt(x, z)) return this.world.getBlock(x, y, z);
    const edit = this.edit(x, y, z);
    if (edit !== undefined) return edit;
    const col = this.column(x, z);
    return y > col.top ? BLOCK.AIR : this.terrain.blockInColumn(x, y, z, col);
  }

  solid(x, y, z) {
    return isSolidId(this.at(x, y, z));
  }

  built(x, y, z) {
    const edit = this.edit(x, y, z);
    return edit !== undefined && !NOT_BUILT.has(edit);
  }

  set(x, y, z, id) {
    if (this.world.isLoadedAt(x, z)) return this.world.setBlock(x, y, z, id);
    const { chunkKey, lx, lz } = this.where(x, z);
    this.editStore.record(chunkKey, lx, y, lz, id, this.terrain.blockAt(x, y, z));
    return true;
  }
}

// Everything the player changed, from the world save: built blocks
// ({ x, y, z, id }), cleared spots ({ x, y, z }) and Time anchors.
function playerChanges(editStore) {
  const built = [];
  const cleared = [];
  const anchors = [];
  for (const [chunkKey, blocks] of editStore.edits) {
    const [cx, cz] = chunkKey.split(',').map(Number);
    for (const [pos, id] of blocks) {
      const [lx, y, lz] = pos.split(',').map(Number);
      const spot = { x: cx * CHUNK_SIZE + lx, y, z: cz * CHUNK_SIZE + lz };
      if (id === BLOCK.AIR) cleared.push(spot);
      else if (!NOT_BUILT.has(id)) built.push({ ...spot, id });
      if (id === BLOCK.TIME_ANCHOR) anchors.push(spot);
    }
  }
  return { built, cleared, anchors };
}

// The safety rules both overgrowth and weathering follow (see the top of the file).
function safetyRules(land, ship, anchors) {
  const s = OVERGROWTH_SETTINGS;
  const near = (a, x, y, z, r) => (a.x - x) ** 2 + (a.y - y) ** 2 + (a.z - z) ** 2 <= r * r;
  // The ship's footprint, plus room around it.
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const c of ship.cells) {
    minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
    minZ = Math.min(minZ, c.z); maxZ = Math.max(maxZ, c.z);
  }
  const protectedSpot = (x, y, z) =>
    anchors.some((a) => near(a, x, y, z, s.anchorProtection)) ||
    Math.hypot(x - ship.door.x, z - ship.door.z) <= s.shipClearance ||
    (x >= minX - 2 && x <= maxX + 2 && z >= minZ - 2 && z <= maxZ + 2);

  const openSky = (x, y, z) => {
    for (let yy = y + 1; yy < WORLD_HEIGHT; yy++) if (land.solid(x, yy, z)) return false;
    return true;
  };
  // A gap between two blocks, like a doorway.
  const gap = (x, y, z) =>
    (land.solid(x - 1, y, z) && land.solid(x + 1, y, z)) ||
    (land.solid(x, y, z - 1) && land.solid(x, y, z + 1));
  const byGap = (x, y, z) =>
    gap(x, y, z) || SIDES.some(([dx, dz]) => !land.solid(x + dx, y, z + dz) && gap(x + dx, y, z + dz));
  // Built blocks on 3 or more sides (looking straight out each way) = inside a build.
  const inside = (x, y, z) => {
    let walls = 0;
    for (const [dx, dz] of SIDES) {
      for (let i = 1; i <= INSIDE_LOOK; i++) {
        if (!land.solid(x + dx * i, y, z + dz * i)) continue;
        if (land.built(x + dx * i, y, z + dz * i)) walls++;
        break;
      }
    }
    return walls >= 3;
  };
  return { protectedSpot, openSky, byGap, inside };
}

// Make home overgrow after a trip of `homeSeconds` (home time).
// ship: { cells, door } from ship.js. Returns what grew: { vines, bushes, grass }
// (blocks of each, plus moss), all zero if nothing did.
export function growOvergrowth({ world, editStore, ship, homeSeconds }) {
  const grew = { vines: 0, moss: 0, bushes: 0, grass: 0 };
  let growths = growthsFor(homeSeconds / DAY_LENGTH_SECONDS);
  if (growths <= 0) return grew;

  const s = OVERGROWTH_SETTINGS;
  const land = new Land(world, editStore, ship.cells);
  const { built, cleared, anchors } = playerChanges(editStore);
  if (!built.length && !cleared.length) return grew;
  const { protectedSpot, openSky, byGap, inside } = safetyRules(land, ship, anchors);

  const canGrow = (x, y, z) =>
    land.at(x, y, z) === BLOCK.AIR && !protectedSpot(x, y, z) && openSky(x, y, z) &&
    !byGap(x, y, z) && !inside(x, y, z);

  let blocksLeft = s.maxBlocks;
  const place = (x, y, z, id) => {
    if (blocksLeft <= 0 || !land.set(x, y, z, id)) return false;
    blocksLeft--;
    return true;
  };

  // From a cleared spot, down to the lowest cleared air (just above the ground).
  const groundUnder = ({ x, y, z }) => {
    for (let i = 0; i < DROP_LOOK && land.at(x, y - 1, z) === BLOCK.AIR; i++) y--;
    return { x, y, z };
  };

  // ---- The three kinds of growth. Each returns true if it grew. ----

  // Ivy hanging down from the top edge of a wall you built.
  function growVine() {
    const b = pick(built);
    const [dx, dz] = pick(SIDES);
    const x = b.x + dx;
    const z = b.z + dz;
    let y = b.y;
    // Up to the top of the wall (as long as the space in front stays open).
    for (let i = 0; i < DROP_LOOK && land.built(b.x, y + 1, b.z) && land.at(x, y + 1, z) === BLOCK.AIR; i++) y++;
    if (land.built(b.x, y + 1, b.z) || !canGrow(x, y, z)) return false;
    const vines = vinesTowards(-dx, -dz); // clinging to the wall behind
    const length = 1 + Math.floor(Math.random() * s.vineLength);
    for (let i = 0; i < length; i++) {
      if (i > 0 && (!land.built(b.x, y - i, b.z) || !canGrow(x, y - i, z))) break;
      if (!place(x, y - i, z, vines)) break;
      grew.vines++;
    }
    return true;
  }

  // A thin carpet of moss on top of a block you built.
  function growMoss() {
    const b = pick(built);
    if (!land.solid(b.x, b.y, b.z) || !canGrow(b.x, b.y + 1, b.z)) return false;
    if (place(b.x, b.y + 1, b.z, BLOCK.MOSS)) grew.moss++;
    return true;
  }

  // A small bush (1 or 2 bush blocks) on natural ground you cleared, not
  // right up against your builds (so paths beside them stay clear).
  function growBush() {
    const { x, y, z } = groundUnder(pick(cleared));
    if (!BUSH_GROUND.has(land.at(x, y - 1, z)) || land.edit(x, y - 1, z) !== undefined) return false;
    if (!canGrow(x, y, z)) return false;
    for (const [dx, dz] of SIDES) {
      if (land.built(x + dx, y, z + dz) || land.built(x + dx, y + 1, z + dz)) return false;
    }
    if (!place(x, y, z, BLOCK.BUSH)) return false;
    grew.bushes++;
    if (Math.random() < 0.3 && canGrow(x, y + 1, z) && place(x, y + 1, z, BLOCK.BUSH)) grew.bushes++;
    return true;
  }

  // Grass back on natural dirt you uncovered (open sky above it).
  function growGrass() {
    const { x, y, z } = groundUnder(pick(cleared));
    if (land.at(x, y - 1, z) !== BLOCK.DIRT || land.edit(x, y - 1, z) !== undefined) return false;
    if (land.at(x, y, z) !== BLOCK.AIR || !openSky(x, y - 1, z) || protectedSpot(x, y, z)) return false;
    if (!place(x, y - 1, z, BLOCK.GRASS)) return false;
    grew.grass++;
    return true;
  }

  // ---- Grow until the budget's used up (or it runs out of tries) ----
  const kinds = [];
  if (built.length) kinds.push({ grow: growVine, weight: s.kinds.vines }, { grow: growMoss, weight: s.kinds.moss });
  if (cleared.length) kinds.push({ grow: growBush, weight: s.kinds.bush }, { grow: growGrass, weight: s.kinds.grass });
  const total = kinds.reduce((sum, k) => sum + k.weight, 0);
  for (let i = 0; i < TRIES && growths > 0 && blocksLeft > 0; i++) {
    let roll = Math.random() * total;
    const kind = kinds.find((k) => (roll -= k.weight) < 0) ?? kinds[0];
    if (kind.grow()) growths--;
  }
  return grew;
}

// ---- Weathering ----

const WEATHERED = new Set(Object.values(WEATHERS_INTO)); // the weathered blocks themselves
const WEATHER_LOOK_LIMIT = 2000; // on a really huge build, only this many blocks are looked at (keeps it quick)
const SKY_WEIGHT = 3;            // a top open to the sky ages this much faster than one outside wall

// Some of your builds look older after a trip of `homeSeconds` (home time).
// ship: { cells, door } from ship.js. Returns how many blocks weathered (0 if none).
export function weatherBuilds({ world, editStore, ship, homeSeconds }) {
  const share = weatherShareFor(homeSeconds / DAY_LENGTH_SECONDS);
  if (share <= 0) return 0;

  const land = new Land(world, editStore, ship.cells);
  const { built, anchors } = playerChanges(editStore);
  const { protectedSpot, openSky, inside } = safetyRules(land, ship, anchors);

  // Your builds: blocks you placed that can weather (and ones that already have).
  let fresh = built.filter((b) => WEATHERS_INTO[b.id] !== undefined);
  const buildSize = fresh.length + built.filter((b) => WEATHERED.has(b.id)).length;
  let count = Math.min(OVERGROWTH_SETTINGS.weathering.maxBlocks, Math.round(buildSize * share));
  if (count === 0 && share > 0 && buildSize * OVERGROWTH_SETTINGS.weathering.maxShare >= 1) count = 1;
  if (count === 0 || !fresh.length) return 0;
  if (fresh.length > WEATHER_LOOK_LIMIT) {
    fresh = fresh.sort(() => Math.random() - 0.5).slice(0, WEATHER_LOOK_LIMIT);
  }

  // How out-in-the-weather a block is: its top open to the sky counts most,
  // then each side facing open air outside. A side facing into a room (air
  // inside a build, with a roof over it) or another block doesn't count, so
  // blocks hidden inside walls or facing indoors score 0 and never weather.
  const exposure = ({ x, y, z }) => {
    let weight = openSky(x, y, z) ? SKY_WEIGHT : 0;
    for (const [dx, dz] of SIDES) {
      const nx = x + dx, nz = z + dz;
      if (land.solid(nx, y, nz)) continue;
      if (openSky(nx, y, nz) || !inside(nx, y, nz)) weight++;
    }
    return weight;
  };

  // Pick `count` of them at random, the more exposed ones more likely.
  // (Each gets a random score that's higher the more exposed it is, and the
  // top scores win.)
  const picks = [];
  for (const b of fresh) {
    if (land.at(b.x, b.y, b.z) !== b.id || protectedSpot(b.x, b.y, b.z)) continue;
    const weight = exposure(b);
    if (weight > 0) picks.push({ b, score: Math.random() ** (1 / weight) });
  }
  picks.sort((a, b) => b.score - a.score);

  let weathered = 0;
  for (const { b } of picks.slice(0, count)) {
    if (land.set(b.x, b.y, b.z, WEATHERS_INTO[b.id])) weathered++;
  }
  return weathered;
}

// ---- Nothing floats ----

// Whenever a block is removed (by you, Kevin, anything), vines, moss and
// bushes that were growing on it go too. Call once at startup.
export function keepOvergrowthSupported(world) {
  world.onChange((x, y, z, oldId, newId) => {
    if (isSolidId(newId)) return; // still something there to hold on to
    for (const type of NEEDS_SUPPORT) {
      const [ax, ay, az] = type.attach;
      // The neighbour that would be leaning on this block.
      if (world.getBlock(x - ax, y - ay, z - az) === type.id) world.setBlock(x - ax, y - ay, z - az, BLOCK.AIR);
    }
  });
}

// At home startup: clear away any overgrowth that has nothing to hold on
// to (e.g. from an older version of the game). Before any land loads.
export function tidyOvergrowth({ world, editStore, ship }) {
  const land = new Land(world, editStore, ship.cells);
  const loose = [];
  for (const [chunkKey, blocks] of editStore.edits) {
    const [cx, cz] = chunkKey.split(',').map(Number);
    for (const [pos, id] of blocks) {
      const attach = BLOCK_TYPES[id]?.attach;
      if (!attach) continue;
      const [lx, y, lz] = pos.split(',').map(Number);
      const x = cx * CHUNK_SIZE + lx;
      const z = cz * CHUNK_SIZE + lz;
      if (!land.solid(x + attach[0], y + attach[1], z + attach[2])) loose.push([x, y, z]);
    }
  }
  for (const [x, y, z] of loose) land.set(x, y, z, BLOCK.AIR);
}
