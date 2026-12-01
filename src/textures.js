import * as THREE from 'three';
import { makeRandom } from './random.js';
import { THEME, hexToRgb } from './theme.js';

// All block textures are drawn here, pixel by pixel, in code.
// Each texture is a 16 x 16 tile. They're all packed into one image
// (the "atlas") so every block can share a single material.

const TILE = 16;        // pixels per tile side
const ATLAS_TILES = 8;  // atlas is 8 x 8 tiles = 128 x 128 pixels (room for 64 textures)
const ATLAS_SIZE = TILE * ATLAS_TILES;

// ---- Colours: all come from theme.js ----
// Turn every '#rrggbb' in THEME.textures into [r, g, b] numbers, keeping the same shape.
function toRgb(value) {
  if (typeof value === 'string') return hexToRgb(value);
  if (Array.isArray(value)) return value.map(toRgb);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toRgb(v)]));
}
const C = toRgb(THEME.textures);

// ---- Little colour helpers ----

// Make a colour lighter (f > 1) or darker (f < 1).
function shade([r, g, b], f) {
  return [r * f, g * f, b * f];
}

// Pick one colour from a list at random.
function pick(rand, colors) {
  return colors[Math.floor(rand() * colors.length)];
}

// A 16 x 16 grid of colours that tile painters draw into.
class Tile {
  constructor() {
    this.pixels = new Uint8ClampedArray(TILE * TILE * 4); // red, green, blue, alpha per pixel
  }

  // Wraps around the edges, so cracks and streaks continue on the other side
  // and the texture repeats without visible seams.
  // alpha: 255 = solid (the usual), smaller = see-through (only 'crystal'
  // blocks show this in the world; pixels never set are fully see-through).
  set(x, y, [r, g, b], alpha = 255) {
    x = ((x % TILE) + TILE) % TILE;
    y = ((y % TILE) + TILE) % TILE;
    const i = (y * TILE + x) * 4;
    this.pixels[i] = r;
    this.pixels[i + 1] = g;
    this.pixels[i + 2] = b;
    this.pixels[i + 3] = alpha;
  }

  get(x, y) {
    x = ((x % TILE) + TILE) % TILE;
    y = ((y % TILE) + TILE) % TILE;
    const i = (y * TILE + x) * 4;
    return [this.pixels[i], this.pixels[i + 1], this.pixels[i + 2]];
  }
}

// ---- The tile painters: one function per texture ----
// Each gets an empty tile and its own seeded random function.

function paintDirt(t, rand) {
  // Reddish clay in horizontal layers, like soil seen in a cut bank.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.dirt.base));
  }
  // Two gently wavy layer lines, each with a thin lighter line on top.
  for (const home of [4, 11]) {
    let y = home;
    for (let x = 0; x < TILE; x++) {
      if (rand() < 0.25) y += rand() < 0.5 ? -1 : 1;
      y = Math.max(home - 1, Math.min(home + 1, y));
      t.set(x, y, C.dirt.band);
      if (rand() < 0.7) t.set(x, y - 1, C.dirt.bandLight);
    }
  }
  // A few small pebbles: a light pixel with a dark one underneath.
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(rand() * TILE);
    const y = Math.floor(rand() * TILE);
    t.set(x, y, C.dirt.pebble);
    t.set(x, y + 1, C.dirt.pebbleDark);
    if (rand() < 0.5) t.set(x + 1, y, C.dirt.pebble);
  }
}

function paintGrassTop(t, rand) {
  // Golden meadow seen from above: neat rows of little tufts, each a short
  // diagonal stroke with a lit tip and a shadow beside it, plus a few flowers.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.grassTop.base));
  }
  // Tufts sit on a staggered grid (every 4 pixels, every other row shifted),
  // nudged a little so it doesn't look too regular.
  for (let gy = 0; gy < TILE; gy += 4) {
    for (let gx = 0; gx < TILE; gx += 4) {
      const x = gx + ((gy / 4) % 2) * 2 + Math.floor(rand() * 2);
      const y = gy + Math.floor(rand() * 2);
      t.set(x, y + 2, C.grassTop.tuftShadow);    // base of the stroke
      t.set(x + 1, y + 1, pick(rand, C.grassTop.base));
      t.set(x + 2, y, C.grassTop.tuft);          // lit tip, leaning up-right
      t.set(x + 1, y + 2, C.grassTop.tuftShadow); // shadow beside it
    }
  }
  // A few flowers.
  for (let i = 0; i < 3; i++) {
    t.set(Math.floor(rand() * TILE), Math.floor(rand() * TILE), pick(rand, C.grassTop.flower));
  }
}

function paintGrassSide(t, rand) {
  // The whole side is a thick mat of moss and roots: no soil showing.
  // Darker fibres run up and down; roots tangle near the bottom.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.grassSide.base));
  }
  // Vertical fibres of random length.
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(rand() * TILE);
    const y0 = 1 + Math.floor(rand() * 10);
    const length = 2 + Math.floor(rand() * 4);
    for (let y = y0; y < y0 + length && y < TILE; y++) t.set(x, y, C.grassSide.streak);
  }
  // Roots: the bottom 3 rows are speckled with root colour, thicker at the very bottom.
  for (let y = TILE - 3; y < TILE; y++) {
    const chance = (y - (TILE - 4)) * 0.22;
    for (let x = 0; x < TILE; x++) if (rand() < chance) t.set(x, y, C.grassSide.root);
  }
  // Top row: the meadow colour, so the edge between top and side reads cleanly.
  for (let x = 0; x < TILE; x++) t.set(x, 0, C.grassSide.edge);
}

function paintStone(t, rand) {
  // Warm rock in horizontal bedding layers, with a crack or two between them.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.stone.base));
  }
  // Three layer lines, each with a lit edge above it. Each one stops a
  // pixel or more short of the tile's sides (a different amount at each
  // end), so it never joins up with the next block's line. Lines that ran
  // edge to edge made long unbroken stripes across walls and cave floors.
  const layers = [
    { home: 3 + Math.floor(rand() * 2), from: 2 + Math.floor(rand() * 3), to: 13 },
    { home: 8 + Math.floor(rand() * 2), from: 1, to: 9 + Math.floor(rand() * 3) },
    { home: 12 + Math.floor(rand() * 2), from: 4 + Math.floor(rand() * 3), to: 12 + Math.floor(rand() * 2) },
  ];
  for (const { home, from, to } of layers) {
    let y = home;
    for (let x = from; x <= to; x++) {
      if (rand() < 0.12) y += rand() < 0.5 ? -1 : 1;
      y = Math.max(home - 1, Math.min(home + 1, y));
      t.set(x, y, C.stone.layer);
      t.set(x, y - 1, C.stone.layerLight);
    }
  }
  paintStoneSpecks(t, rand);
  paintStoneEdges(t);
}

// Stone's top and bottom: the same rock seen from above, so no layer lines,
// just darker pebbles and pale flecks.
function paintStoneTop(t, rand) {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.stone.base));
  }
  for (let i = 0; i < 6; i++) {
    const x = 1 + Math.floor(rand() * 12);
    const y = 1 + Math.floor(rand() * 12);
    t.set(x, y, C.stone.layer);
    t.set(x + 1, y, C.stone.layer);
    t.set(x, y + 1, C.stone.crack);
    t.set(x + 1, y - 1, C.stone.layerLight);
  }
  paintStoneSpecks(t, rand);
  paintStoneEdges(t);
}

// Short cracks and pale flecks, kept inside the tile's edges.
function paintStoneSpecks(t, rand) {
  for (let c = 0; c < 2; c++) {
    const x = 1 + Math.floor(rand() * 13);
    const y = 1 + Math.floor(rand() * 11);
    for (let i = 0; i < 3; i++) t.set(x, y + i, C.stone.crack);
  }
  for (let i = 0; i < 6; i++) {
    t.set(1 + Math.floor(rand() * 14), 1 + Math.floor(rand() * 14), C.stone.fleck);
  }
}

// A thin, slightly darker seam along the bottom and right of the tile. Side
// by side, every block gets one fine line between it and the next, so stone
// reads as separate blocks, even in a dark cave where the small colour
// differences inside the tile disappear.
function paintStoneEdges(t) {
  for (let i = 0; i < TILE; i++) {
    t.set(i, TILE - 1, C.stone.seam);
    t.set(TILE - 1, i, C.stone.seam);
  }
}

function paintWoodSide(t, rand) {
  // Red-brown bark with rings around the trunk every few pixels,
  // each with a lit line above it, and the odd knot.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.woodSide.base));
  }
  for (let ring = 0; ring < 4; ring++) {
    const y = ring * 4 + 3;
    for (let x = 0; x < TILE; x++) {
      // Rings are mostly straight, with an occasional one-pixel step.
      const dip = rand() < 0.15 ? 1 : 0;
      t.set(x, y + dip, C.woodSide.ring);
      t.set(x, y - 1 + dip, C.woodSide.ringLight);
    }
  }
  for (let k = 0; k < 2; k++) {
    const x = Math.floor(rand() * TILE);
    const y = Math.floor(rand() * TILE);
    t.set(x, y, C.woodSide.knot);
    t.set(x + 1, y, C.woodSide.knot);
  }
}

function paintWoodTop(t, rand) {
  // Cut log end: rings around the centre, bark around the rim.
  const centre = 7.5;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      if (x === 0 || y === 0 || x === TILE - 1 || y === TILE - 1) {
        t.set(x, y, pick(rand, C.woodTop.bark));
        continue;
      }
      const d = Math.hypot(x - centre, y - centre);
      const ring = Math.floor(d * 0.75 + rand() * 0.3) % 2;
      let color = ring === 0 ? C.woodTop.ringLight : C.woodTop.ringDark;
      if (d < 1.2) color = C.woodTop.heart; // dark heart in the middle
      t.set(x, y, shade(color, 0.96 + rand() * 0.08));
    }
  }
}

function paintLeaves(t, rand) {
  // Deep shadow, covered in little fans of needles: three short strokes
  // spreading up-left, up and up-right from one point, with lit tips.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.leaves.shadow));
  }
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(rand() * TILE);
    const y = Math.floor(rand() * TILE);
    const needle = pick(rand, C.leaves.needle);
    for (const dx of [-1, 0, 1]) {
      t.set(x + dx, y - 1, needle);
      t.set(x + dx * 2, y - 2, needle);
      t.set(x + dx * 2, y - 3, C.leaves.lit); // tip catches the light
    }
    t.set(x, y, needle); // where the needles join
  }
}

function paintSand(t, rand) {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      // Soft wavy ripples across the tile.
      const ripple = (y + Math.round(Math.sin(x * 0.7) * 1.2) + TILE) % 5 === 0;
      const base = ripple ? C.sand.ripple : pick(rand, C.sand.base);
      t.set(x, y, base);
    }
  }
  for (let i = 0; i < 10; i++) {
    const color = rand() < 0.5 ? C.sand.speckDark : C.sand.speckLight;
    t.set(Math.floor(rand() * TILE), Math.floor(rand() * TILE), color);
  }
}

function paintPlanks(t, rand) {
  // 4 boards, each 4 pixels tall: 3 rows of wood + 1 dark seam.
  for (let b = 0; b < 4; b++) {
    const base = shade(C.planks.board, 0.92 + rand() * 0.12); // each board a slightly different tone
    const joint = (b * 7 + 3 + Math.floor(rand() * 3)) % TILE; // where this board's end meets the next
    for (let row = 0; row < 4; row++) {
      const y = b * 4 + row;
      for (let x = 0; x < TILE; x++) {
        let color;
        if (row === 3) color = C.planks.seam;                 // seam between boards
        else if (x === joint) color = C.planks.joint;         // end joint
        else if (row === 0) color = shade(base, 1.06);       // top edge catches the light
        else color = shade(base, 0.96 + rand() * 0.08);
        t.set(x, y, color);
      }
    }
    // Grain: a couple of short darker streaks along each board.
    for (let s = 0; s < 2; s++) {
      const y = b * 4 + 1 + Math.floor(rand() * 2);
      const x0 = Math.floor(rand() * TILE);
      const len = 3 + Math.floor(rand() * 4);
      for (let x = x0; x < x0 + len; x++) {
        if (x % TILE !== joint) t.set(x, y, shade(base, 0.86));
      }
    }
  }
}

function paintCore(t, rand) {
  // Dark, dense rock with pale streaks running sideways through it.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.core.base));
  }
  for (let v = 0; v < 3; v++) {
    let y = Math.floor(rand() * TILE);
    const x0 = Math.floor(rand() * TILE);
    const length = 6 + Math.floor(rand() * 7);
    for (let x = x0; x < x0 + length; x++) {
      t.set(x, y, C.core.vein);
      if (rand() < 0.25) y += rand() < 0.5 ? -1 : 1; // streaks wander a little
    }
  }
  for (let i = 0; i < 8; i++) {
    t.set(Math.floor(rand() * TILE), Math.floor(rand() * TILE), C.core.speck);
  }
}

function paintStoneBricks(t, rand) {
  // Rows of bricks 4 pixels tall (3 brick + 1 mortar). Every other row is
  // shifted half a brick, like a real wall.
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 0 ? 0 : 4;
    for (let r = 0; r < 4; r++) {
      const y = row * 4 + r;
      for (let x = 0; x < TILE; x++) {
        const brickEdge = (x + offset) % 8 === 0;
        let color;
        if (r === 3 || brickEdge) color = C.stoneBricks.mortar;
        else if (r === 0) color = C.stoneBricks.highlight;      // top of each brick catches the light
        else color = pick(rand, C.stoneBricks.base);
        t.set(x, y, color);
      }
    }
  }
  // A few chips and stains.
  for (let i = 0; i < 6; i++) {
    t.set(Math.floor(rand() * TILE), Math.floor(rand() * TILE), C.stoneBricks.chip);
  }
}

function paintGlowLamp(t, rand) {
  // A dark frame with a warm glowing middle, split into 4 panes by a cross.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const edge = x === 0 || y === 0 || x === TILE - 1 || y === TILE - 1;
      const innerEdge = x === 1 || y === 1 || x === TILE - 2 || y === TILE - 2;
      const cross = x === 7 || x === 8 || y === 7 || y === 8;
      let color;
      if (edge) color = C.glowLamp.frame;
      else if (innerEdge || cross) color = C.glowLamp.frameLight;
      else {
        // Brighter towards the middle of the lamp.
        const d = Math.hypot(x - 7.5, y - 7.5);
        color = d < 4.5 ? C.glowLamp.core : pick(rand, C.glowLamp.glow);
      }
      t.set(x, y, color);
    }
  }
}

function paintGlass(t) {
  // A thin frame round the edge; the middle stays see-through (pixels never
  // set are fully transparent). A few streaks of shine across the pane.
  for (let i = 0; i < TILE; i++) {
    t.set(i, 0, C.glass.frame);
    t.set(i, TILE - 1, C.glass.frameShade);
    t.set(0, i, C.glass.frame);
    t.set(TILE - 1, i, C.glass.frameShade);
  }
  // Shine: two short diagonal lines in the upper-left.
  for (let i = 0; i < 4; i++) {
    t.set(3 + i, 6 - i, C.glass.shine);
    t.set(3 + i, 9 - i, C.glass.shine);
  }
  t.set(11, 11, C.glass.shine); // a small glint bottom-right
}

function paintFelt(t, rand) {
  // Soft matted fleece, pressed into a panel with a ring of stitches.
  // Side by side, the blocks look like a quilt.
  const c = C.felt;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, c.base));
  }
  // Fuzz: short, slanting fibres, some lighter and some darker.
  for (let i = 0; i < 22; i++) {
    const x = Math.floor(rand() * TILE);
    const y = Math.floor(rand() * TILE);
    const color = rand() < 0.5 ? c.fiberLight : c.fiberDark;
    t.set(x, y, color);
    t.set(x + (rand() < 0.5 ? -1 : 1), y + 1, color);
  }
  // Seam round the edge of the panel.
  for (let i = 0; i < TILE; i++) {
    t.set(i, 0, c.seam);
    t.set(0, i, c.seam);
    t.set(i, TILE - 1, c.seamShade);
    t.set(TILE - 1, i, c.seamShade);
  }
  // Stitches: a dashed line two pixels in from the edge.
  for (let i = 3; i <= TILE - 4; i += 2) {
    t.set(i, 2, c.stitch);
    t.set(i, TILE - 3, c.stitch);
    t.set(2, i, c.stitch);
    t.set(TILE - 3, i, c.stitch);
  }
}

// ---- Atlas layout ----
// Order here = position in the atlas (left to right, then next row).
// Names must match the `textures` entries in blocks.js.
function paintWater(t, rand) {
  // Teal water with soft darker patches and a few light wavy ripple lines.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.water.base));
  }
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(rand() * TILE);
    const y = Math.floor(rand() * TILE);
    t.set(x, y, C.water.deep);
    t.set(x + 1, y, C.water.deep);
  }
  // Ripples: short wavy lines that wrap around the edges, so the sea has no seams.
  for (const row of [3, 8, 13]) {
    let y = row;
    const start = Math.floor(rand() * TILE);
    for (let k = 0; k < 7; k++) {
      if (rand() < 0.35) y += rand() < 0.5 ? -1 : 1;
      t.set(start + k, y, C.water.ripple);
    }
  }
}

function paintBlackGlass(t, rand) {
  // Glassy black rock: dark speckled base, a couple of soft diagonal streaks
  // of reflection, and a few bright glints.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, C.blackGlass.base));
  }
  for (const start of [3, 11]) {
    for (let k = 0; k < 9; k++) {
      if (rand() < 0.8) t.set(start + k, k + Math.floor(rand() * 2), C.blackGlass.sheen);
    }
  }
  for (let i = 0; i < 3; i++) {
    t.set(Math.floor(rand() * TILE), Math.floor(rand() * TILE), C.blackGlass.glint);
  }
}

function paintEmberCrack(t, rand) {
  // Molten rock seen through a crack: glowing orange with darker red swirls,
  // white-hot spots, and a few flakes of black crust floating on top. A line
  // of these blocks across the ground reads as one glowing crack.
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      // Soft wavy bands of hotter and cooler rock.
      const wave = Math.sin(x * 0.7 + Math.sin(y * 0.5) * 2) + Math.sin(y * 0.9 - x * 0.3);
      const color = wave > 1.1 ? C.emberCrack.core : wave < -0.9 ? C.emberCrack.edge : pick(rand, C.emberCrack.glow);
      t.set(x, y, color);
    }
  }
  // Flakes of black crust: small clumps of 1-3 pixels.
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(rand() * TILE);
    const y = Math.floor(rand() * TILE);
    t.set(x, y, pick(rand, C.emberCrack.crust));
    if (rand() < 0.6) t.set(x + 1, y, pick(rand, C.emberCrack.crust));
    if (rand() < 0.4) t.set(x, y + 1, pick(rand, C.emberCrack.crust));
  }
}

function paintSnow(t, rand) {
  // Soft white snow: gentle blue-grey shadows in little drifts, and a few
  // bright sparkles where the light catches it.
  const c = C.snow;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, c.base));
  }
  // Drifts: short soft shadow lines, slightly wavy.
  for (const row of [4, 11]) {
    let y = row;
    const start = Math.floor(rand() * TILE);
    for (let k = 0; k < 6; k++) {
      if (rand() < 0.3) y += rand() < 0.5 ? -1 : 1;
      t.set(start + k, y, c.shadow);
    }
  }
  for (let i = 0; i < 5; i++) t.set(Math.floor(rand() * TILE), Math.floor(rand() * TILE), c.sparkle);
}

function paintPackedIce(t, rand) {
  // Blue ice, packed hard: cloudy darker patches and pale cracks running
  // across it that join up from block to block.
  const c = C.packedIce;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) t.set(x, y, pick(rand, c.base));
  }
  for (let i = 0; i < 4; i++) {
    const x = Math.floor(rand() * TILE);
    const y = Math.floor(rand() * TILE);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1]]) t.set(x + dx, y + dy, c.deep);
  }
  // Cracks: a few wandering lines, each a step at a time.
  for (let n = 0; n < 3; n++) {
    let x = Math.floor(rand() * TILE);
    let y = Math.floor(rand() * TILE);
    const dx = rand() < 0.5 ? 1 : -1;
    for (let k = 0; k < 9; k++) {
      t.set(x, y, c.crack);
      if (rand() < 0.5) x += dx; else y += 1;
    }
  }
}

function paintCrystalIce(t, rand) {
  // Glowing crystal: see-through blue-white, with brighter facet lines
  // running diagonally (like the flat faces of a crystal catching the light)
  // and a thin brighter rim, so a cluster shows its block edges.
  const c = C.crystalIce;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const rim = x === 0 || y === 0 || x === TILE - 1 || y === TILE - 1;
      const facet = (x + y) % 7 === 0 || (x - y + TILE) % 11 === 0;
      if (rim) t.set(x, y, c.edge, 225);
      else if (facet) t.set(x, y, c.facet, 210);
      else t.set(x, y, pick(rand, c.base), 120);
    }
  }
  for (let i = 0; i < 4; i++) t.set(1 + Math.floor(rand() * 14), 1 + Math.floor(rand() * 14), c.sparkle, 255);
}

function paintCloudIce(t, rand) {
  // Pale frosted ice, almost white: soft swirls of frost (like a frozen
  // cloud) with a hint of blue in the hollows.
  const c = C.cloudIce;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const swirl = Math.sin(x * 0.8 + Math.sin(y * 0.6) * 2.2) + Math.sin(y * 0.7 - x * 0.4);
      t.set(x, y, swirl > 1.0 ? c.frost : swirl < -1.1 ? c.hollow : pick(rand, c.base));
    }
  }
  for (let i = 0; i < 4; i++) t.set(Math.floor(rand() * TILE), Math.floor(rand() * TILE), c.frost);
}

function paintPearlTile(t, rand) {
  // Four teal tiles with pearly grout between them. Each tile is lit on its
  // top-left and shaded on its bottom-right, with a little sparkle.
  const c = C.pearlTile;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const tx = x % 8; // position inside its tile (tiles are 8 x 8, grout on row/column 0)
      const ty = y % 8;
      let color;
      if (tx === 0 && ty === 0) color = c.groutShade; // where the grout lines cross
      else if (tx === 0 || ty === 0) color = c.grout;
      else if (tx === 7 || ty === 7) color = c.tileDark;
      else if (tx + ty <= 4) color = c.tileLight;
      else color = pick(rand, c.tile);
      t.set(x, y, color);
    }
  }
  // A sparkle on two of the tiles.
  t.set(2, 2, c.sparkle);
  t.set(10, 10, c.sparkle);
}

function paintEmberLamp(t, rand) {
  // A heavy black glass frame round a molten core: orange glow, a hotter
  // ring, and a white-hot middle. No cross through it (unlike the glow lamp),
  // so it reads as one big bright light.
  const c = C.emberLamp;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const edge = x === 0 || y === 0 || x === TILE - 1 || y === TILE - 1;
      const innerEdge = x === 1 || y === 1 || x === TILE - 2 || y === TILE - 2;
      const corner = (x < 3 || x > TILE - 4) && (y < 3 || y > TILE - 4);
      let color;
      if (edge || corner) color = c.frame;
      else if (innerEdge) color = c.frameLight;
      else {
        const d = Math.hypot(x - 7.5, y - 7.5);
        color = d < 2.6 ? c.core : d < 4.4 ? c.hot : pick(rand, c.glow);
      }
      t.set(x, y, color);
    }
  }
}

function paintFrostGlass(t, rand) {
  // A see-through window (drawn like crystal ice: each pixel has its own
  // see-through-ness) with a pale rim, etched frost fronds curling in from all
  // four corners, an etched diamond in the middle, a faint blue tint over the
  // clear parts, and sparkles. Much more detailed than plain glass.
  const c = C.frostGlass;
  const corners = [[1, 1], [14, 1], [1, 14], [14, 14]];
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      if (x === 0 || y === 0) { t.set(x, y, c.rim, 240); continue; }
      if (x === TILE - 1 || y === TILE - 1) { t.set(x, y, c.rimShade, 240); continue; }
      // Etched frost: curly fronds growing in from the nearest corner.
      let d = Infinity, cx = 0, cy = 0;
      for (const [px, py] of corners) {
        const dd = Math.hypot(x - px, y - py);
        if (dd < d) { d = dd; cx = px; cy = py; }
      }
      const curl = Math.sin(d * 1.7 + Math.atan2(y - cy, x - cx) * 4);
      // The etched diamond in the middle.
      const diamond = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      if (d < 5.5 && curl > 0.35) t.set(x, y, c.frost, 230 - Math.round(d * 14));
      else if (diamond > 3.6 && diamond < 4.6) t.set(x, y, c.frost, 170);
      else t.set(x, y, c.pane, 55); // nearly clear, faintly blue
    }
  }
  // Sparkles: a bright star in the middle of the diamond, and a few glints.
  t.set(7, 7, c.sparkle, 255);
  t.set(8, 8, c.sparkle, 255);
  t.set(7, 8, c.frost, 220);
  t.set(8, 7, c.frost, 220);
  for (let i = 0; i < 4; i++) t.set(2 + Math.floor(rand() * 12), 2 + Math.floor(rand() * 12), c.sparkle, 255);
}

function paintTimeAnchor(t, rand) {
  // A deep violet-black block with a bright core, in a ring split into three
  // colours, one for each planet you had to visit (teal, orange, ice blue).
  // Faint runes sit in the corners.
  const c = C.timeAnchor;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const edge = x === 0 || y === 0 || x === TILE - 1 || y === TILE - 1;
      const dx = x - 7.5;
      const dy = y - 7.5;
      const d = Math.hypot(dx, dy);
      let color = pick(rand, c.base);
      if (edge) color = c.frame;
      else if (d < 1.8) color = c.core;
      else if (d < 2.9) color = c.coreGlow;
      else if (d > 4.3 && d < 5.9) {
        // Which third of the ring: split by angle, with a dark gap between thirds.
        const turn = (Math.atan2(dy, dx) / (Math.PI * 2) + 1.25) % 1; // 0 at the top, going round
        const third = Math.floor(turn * 3);
        const gap = Math.abs((turn * 3) % 1 - 0.5) > 0.44;
        if (!gap) color = [c.water, c.lava, c.ice][third];
      }
      t.set(x, y, color);
    }
  }
  // Runes: tiny marks in each corner.
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) {
    t.set(x, y, c.rune);
    t.set(x + (x < 8 ? 1 : -1), y, c.rune);
    t.set(x, y + (y < 8 ? 1 : -1), c.rune);
  }
}

function paintVines(t, rand) {
  // Ivy for a flat panel on a wall: wavy strands running top to bottom
  // (they line up with the panel above, so stacked vines look like one
  // plant), some ending early, with little leaves along them. The rest is
  // see-through, so the wall shows between the strands.
  const c = C.vines;
  for (let v = 0; v < 6; v++) {
    let x = Math.floor(v * 2.7 + rand() * 2);
    const start = x;
    const length = rand() < 0.5 ? TILE : 8 + Math.floor(rand() * 8);
    for (let y = 0; y < length; y++) {
      // Wander a little, but come back to the start by the bottom so the
      // strands meet the panel below.
      if (y > 1 && y < TILE - 3 && rand() < 0.3) x += rand() < 0.5 ? -1 : 1;
      if (y >= TILE - 3) x += Math.sign(start - x);
      t.set(x, y, pick(rand, c.stem));
      if (rand() < 0.35) {
        const side = rand() < 0.5 ? -1 : 1;
        t.set(x + side, y, pick(rand, c.leaf));
        t.set(x + side * 2, y, pick(rand, c.leaf));
        t.set(x + side, y - 1, c.leafLit);
      }
    }
  }
}

function paintMoss(t, rand) {
  // A carpet of moss seen from above: soft and lumpy, with a few holes
  // and ragged edges so it looks grown, not laid.
  const c = C.moss;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const edge = Math.min(x, y, TILE - 1 - x, TILE - 1 - y);
      if (edge === 0 && rand() < 0.45) continue; // ragged edge
      if (rand() < 0.06) continue;               // small holes
      t.set(x, y, pick(rand, c.base));
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = 1 + Math.floor(rand() * 14);
    const y = 1 + Math.floor(rand() * 14);
    t.set(x, y, c.tuft);
    t.set(x + 1, y, c.tuftLit);
  }
}

function paintBush(t, rand) {
  // A round leafy bush: rounded corners (see-through), light yellow-green
  // leaves (unlike the dark teal tree needles), darker inside, a few berries.
  const c = C.bush;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const dx = Math.max(0, Math.abs(x - 7.5) - 4);
      const dy = Math.max(0, Math.abs(y - 7.5) - 4);
      if (Math.hypot(dx, dy) > 3.6) continue; // outside the rounded corners
      t.set(x, y, pick(rand, c.shadow));
    }
  }
  // Clumps of leaves, lit on top.
  for (let i = 0; i < 22; i++) {
    const x = 1 + Math.floor(rand() * 14);
    const y = 1 + Math.floor(rand() * 14);
    if (!t.pixels[(y * TILE + x) * 4 + 3]) continue;
    t.set(x, y, pick(rand, c.leaf));
    if (x + 1 < TILE && t.pixels[(y * TILE + x + 1) * 4 + 3]) t.set(x + 1, y, pick(rand, c.leaf));
    if (y > 0 && t.pixels[((y - 1) * TILE + x) * 4 + 3]) t.set(x, y - 1, c.lit);
  }
  for (let i = 0; i < 4; i++) {
    const x = 3 + Math.floor(rand() * 10);
    const y = 3 + Math.floor(rand() * 10);
    t.set(x, y, c.berry);
  }
}

// ---- Weathered blocks: your builds at home, aged by a long trip (overgrowth.js) ----
// Each one starts as exactly the same picture as the block it was (the same
// random seed, so the same boards and bricks), then gets faded, grimy and
// cracked on top. Cracks stay inside the tile's edges, so they never line up
// into long stripes across a wall.

const W = C.weathered;

// The block it was, then `age` on top.
function aged(original, age) {
  return (t, rand) => {
    PAINTERS[original](t, makeRandom(tileSeed(original)));
    age(t, rand);
  };
}

// Mix every drawn pixel `amount` of the way towards `color` (see-through
// pixels, like a glass pane's middle, stay see-through).
function fade(t, color, amount) {
  for (let i = 0; i < t.pixels.length; i += 4) {
    if (!t.pixels[i + 3]) continue;
    for (let c = 0; c < 3; c++) t.pixels[i + c] += (color[c] - t.pixels[i + c]) * amount;
  }
}

// A crack wandering from (x, y), mostly in direction (dx, dy), for `length`
// pixels: `dark` in the crack, with the odd `light` chipped edge beside it.
function crack(t, rand, x, y, dx, dy, length, dark, light) {
  for (let i = 0; i < length; i++) {
    if (x < 1 || x > TILE - 2 || y < 1 || y > TILE - 2) return; // never touches the edge
    t.set(x, y, dark);
    if (light && rand() < 0.35) t.set(x + (dy ? 1 : 0), y + (dx ? 1 : 0), light);
    // Mostly straight on, now and then a step to the side.
    if (rand() < 0.35) {
      if (dx) y += rand() < 0.5 ? -1 : 1;
      else x += rand() < 0.5 ? -1 : 1;
    }
    x += dx;
    y += dy;
  }
}

// A few spots of `colors` dotted around (inside the edges).
function spots(t, rand, colors, count) {
  for (let i = 0; i < count; i++) {
    t.set(1 + Math.floor(rand() * (TILE - 2)), 1 + Math.floor(rand() * (TILE - 2)), pick(rand, colors));
  }
}

// Planks: silvery-grey old timber, a long split along a board or two, rot spots.
function agePlanks(t, rand) {
  fade(t, W.woodFade, 0.38);
  crack(t, rand, 2 + Math.floor(rand() * 4), 5 + Math.floor(rand() * 2), 1, 0, 8 + Math.floor(rand() * 4), W.woodCrack, W.woodCrackEdge);
  crack(t, rand, 7 + Math.floor(rand() * 5), 13, 1, 0, 4 + Math.floor(rand() * 3), W.woodCrack, null);
  spots(t, rand, [W.grime], 3);
}

// Stone bricks: a little greyer, cracks running down through the bricks, lichen.
function ageStoneBricks(t, rand) {
  fade(t, W.stoneFade, 0.18);
  crack(t, rand, 4 + Math.floor(rand() * 3), 1, 0, 1, 9, W.brickCrack, W.brickCrackEdge);
  crack(t, rand, 10 + Math.floor(rand() * 3), 8, 0, 1, 6, W.brickCrack, W.brickCrackEdge);
  // A clump of lichen low down, and a few loose specks.
  const lx = 2 + Math.floor(rand() * 10);
  for (let i = 0; i < 6; i++) t.set(lx + Math.floor(rand() * 3), 11 + Math.floor(rand() * 3), pick(rand, W.lichen));
  spots(t, rand, [W.grime], 4);
}

// Glass: a grimy frame and a star of cracks across the pane.
function ageGlass(t, rand) {
  fade(t, W.grime, 0.25);
  // (In the lower right, clear of the shine streaks in the upper left.)
  const x = 10 + Math.floor(rand() * 2);
  const y = 10 + Math.floor(rand() * 2);
  for (const [dx, dy, length] of [[1, -1, 4], [-1, -1, 5], [-1, 1, 4], [1, 1, 3], [-1, 0, 4], [0, -1, 4]]) {
    crack(t, rand, x, y, dx, dy, length, W.glassCrack, null);
  }
  // Grime in the corners of the frame.
  for (const [cx, cy] of [[1, TILE - 2], [TILE - 2, TILE - 2], [1, 1]]) t.set(cx, cy, W.grime);
}

// Log sides: grey bark split along the trunk, a bit of lichen.
function ageWoodSide(t, rand) {
  fade(t, W.woodFade, 0.35);
  crack(t, rand, 3 + Math.floor(rand() * 3), 1, 0, 1, 10, W.woodCrack, null);
  crack(t, rand, 10 + Math.floor(rand() * 3), 5, 0, 1, 8, W.woodCrack, null);
  spots(t, rand, W.lichen, 5);
}

// Log ends: grey, with a split from the middle out to the bark.
function ageWoodTop(t, rand) {
  fade(t, W.woodFade, 0.35);
  crack(t, rand, 8, 8, 1, rand() < 0.5 ? -1 : 1, 6, W.woodCrack, null);
  crack(t, rand, 7, 8, -1, 0, 4, W.woodCrack, null);
}

const PAINTERS = {
  grass_top: paintGrassTop,
  grass_side: paintGrassSide,
  dirt: paintDirt,
  stone: paintStone,
  wood_side: paintWoodSide,
  wood_top: paintWoodTop,
  leaves: paintLeaves,
  sand: paintSand,
  planks: paintPlanks,
  core: paintCore,
  // New tiles go at the end, so the existing ones keep their look.
  stone_bricks: paintStoneBricks,
  glow_lamp: paintGlowLamp,
  glass: paintGlass,
  felt: paintFelt,
  water: paintWater,
  black_glass: paintBlackGlass,
  ember_crack: paintEmberCrack,
  snow: paintSnow,
  packed_ice: paintPackedIce,
  crystal_ice: paintCrystalIce,
  cloud_ice: paintCloudIce,
  pearl_tile: paintPearlTile,
  ember_lamp: paintEmberLamp,
  frost_glass: paintFrostGlass,
  time_anchor: paintTimeAnchor,
  vines: paintVines,
  moss: paintMoss,
  bush: paintBush,
  stone_top: paintStoneTop,
  planks_old: aged('planks', agePlanks),
  stone_bricks_old: aged('stone_bricks', ageStoneBricks),
  glass_old: aged('glass', ageGlass),
  wood_side_old: aged('wood_side', ageWoodSide),
  wood_top_old: aged('wood_top', ageWoodTop),
};
const TILE_NAMES = Object.keys(PAINTERS);

// Each tile has its own fixed seed, so it looks the same every time the game loads.
function tileSeed(name) {
  return 1000 + TILE_NAMES.indexOf(name) * 7919;
}

// Draw one tile and return its raw pixels (RGBA).
export function paintTile(name) {
  if (!TILE_NAMES.includes(name)) throw new Error(`No texture called "${name}"`);
  const tile = new Tile();
  PAINTERS[name](tile, makeRandom(tileSeed(name)));
  return tile.pixels;
}

// Build the 64 x 64 atlas image with every tile in its slot.
export function paintAtlas() {
  const pixels = new Uint8ClampedArray(ATLAS_SIZE * ATLAS_SIZE * 4);
  TILE_NAMES.forEach((name, index) => {
    const tilePixels = paintTile(name);
    const ox = (index % ATLAS_TILES) * TILE;
    const oy = Math.floor(index / ATLAS_TILES) * TILE;
    for (let y = 0; y < TILE; y++) {
      const from = y * TILE * 4;
      const to = ((oy + y) * ATLAS_SIZE + ox) * 4;
      pixels.set(tilePixels.subarray(from, from + TILE * 4), to);
    }
  });
  return { pixels, size: ATLAS_SIZE };
}

// Turn the atlas into a Three.js texture, set up to stay crisp and pixelated.
export function createAtlasTexture() {
  const { pixels, size } = paintAtlas();
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas.getContext('2d').putImageData(new ImageData(pixels, size, size), 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;  // close up: big sharp pixels, no blur
  texture.minFilter = THREE.NearestFilter;  // far away: no blur either
  texture.generateMipmaps = false;          // mipmaps would blur distant blocks
  texture.colorSpace = THREE.SRGBColorSpace; // so colours aren't washed out
  return texture;
}

// Where a tile sits in the atlas, as UV coordinates (0..1).
// u goes left -> right; v goes bottom -> top (Three.js flips the canvas so v=1 is the top row).
// The edges are pulled in very slightly so the neighbouring tile can't leak in as a thin line.
const INSET = 0.01 / ATLAS_SIZE;
export function getTileUV(name) {
  const index = TILE_NAMES.indexOf(name);
  if (index === -1) throw new Error(`No texture called "${name}"`);
  const col = index % ATLAS_TILES;
  const row = Math.floor(index / ATLAS_TILES);
  return {
    u0: col / ATLAS_TILES + INSET,
    u1: (col + 1) / ATLAS_TILES - INSET,
    v0: 1 - (row + 1) / ATLAS_TILES + INSET,
    v1: 1 - row / ATLAS_TILES - INSET,
  };
}
