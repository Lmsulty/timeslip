import { makeRandom } from './random.js';
import { THEME, hexToRgb } from './theme.js';

// Pixel-art pictures for items (items.js), drawn in code, 16 x 16 pixels.
// Unlike block tiles, these have a see-through background and a dark
// outline, so they read clearly as small objects in a slot.
// Colours come from theme.js (THEME.items).

const SIZE = 16;

// '#rrggbb' -> [r, g, b], keeping the shape of THEME.items.
function toRgb(value) {
  if (typeof value === 'string') return hexToRgb(value);
  if (Array.isArray(value)) return value.map(toRgb);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toRgb(v)]));
}
const C = toRgb(THEME.items);

function pick(rand, colors) {
  return colors[Math.floor(rand() * colors.length)];
}

// A 16 x 16 picture. Pixels never set stay fully see-through.
class Sprite {
  constructor() {
    this.pixels = new Uint8ClampedArray(SIZE * SIZE * 4);
  }

  set(x, y, [r, g, b]) {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    this.pixels.set([r, g, b, 255], (y * SIZE + x) * 4);
  }

  isFilled(x, y) {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return false;
    return this.pixels[(y * SIZE + x) * 4 + 3] > 0;
  }

  // Draw a 1-pixel dark line round everything drawn so far.
  outline(color) {
    const edge = [];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (this.isFilled(x, y)) continue;
        if (this.isFilled(x - 1, y) || this.isFilled(x + 1, y) ||
            this.isFilled(x, y - 1) || this.isFilled(x, y + 1)) edge.push([x, y]);
      }
    }
    for (const [x, y] of edge) this.set(x, y, color);
  }
}

// ---- The painters: one per item ----

function paintGrazerFleece(s, rand) {
  // A fluffy tuft of rusty-orange fleece: round puffs squashed together.
  // Each puff is lit from the top-left, with a shadowy crease where it meets
  // the next, so it looks lumpy and soft.
  // Small puffs round the edge give it a bumpy, cloud-like outline.
  const puffs = [
    [8, 9.5, 3.6],   // centre x, centre y, radius
    [3.8, 10.2, 2.3],
    [5.6, 6.6, 2.3],
    [9, 4.6, 2.3],
    [12.2, 7.2, 2.3],
    [12.3, 11, 2.2],
    [9.2, 12.8, 2.2],
    [5.6, 12.8, 2.1],
  ];
  const c = C.grazerFleece;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      // Which puff is this pixel deepest inside (and how deep in the next one)?
      let best = null;
      let depth = 0;
      let nextDepth = 0;
      for (const [px, py, r] of puffs) {
        const d = r - Math.hypot(x + 0.5 - px, y + 0.5 - py);
        if (d > depth) { nextDepth = depth; depth = d; best = [px, py, r]; }
        else if (d > nextDepth) nextDepth = d;
      }
      if (!best) continue;
      const [px, py, r] = best;
      // Where on that puff: negative = top-left (lit), positive = bottom-right (shadow).
      const side = ((x + 0.5 - px) + (y + 0.5 - py)) / r;
      let color = pick(rand, c.base);
      if (side < -0.6) color = c.light;
      else if (side > 0.7) color = c.dark;
      // Where two puffs meet (about equally deep in both): a shadowy crease.
      if (nextDepth > 0 && depth - nextDepth < 0.7 && side > -0.6) color = c.dark;
      s.set(x, y, color);
    }
  }
  s.outline(c.outline);
}

function paintGlowDust(s, rand) {
  // A small heap of glittering teal dust, with a few sparks floating above.
  const c = C.glowDust;
  for (let x = 2; x <= 13; x++) {
    const across = (x + 0.5 - 8) / 6.2; // -1 at the left edge, 1 at the right
    const height = Math.round(5.5 * Math.sqrt(Math.max(0, 1 - across * across)));
    const top = 14 - height;
    for (let y = top; y <= 13; y++) {
      let color = pick(rand, c.base);
      if (y === top) color = c.light;              // lit top of the heap
      else if (y === 13 || across > 0.6) color = c.dark; // shadowed bottom and right side
      s.set(x, y, color);
    }
  }
  // Glitter in the heap.
  for (let i = 0; i < 7; i++) {
    const x = 3 + Math.floor(rand() * 10);
    const y = 9 + Math.floor(rand() * 4);
    if (s.isFilled(x, y)) s.set(x, y, c.sparkle);
  }
  s.outline(c.outline);
  // Floating sparks (drawn after the outline, so they have none): little plus shapes and a dot.
  for (const [x, y] of [[4, 3], [11, 2]]) {
    s.set(x, y, c.sparkle);
    s.set(x - 1, y, c.light);
    s.set(x + 1, y, c.light);
    s.set(x, y - 1, c.light);
    s.set(x, y + 1, c.light);
  }
  s.set(8, 5, c.sparkle);
}

function paintEelScale(s, rand) {
  // A rounded, shield-shaped scale: wide at the top, coming to a soft point
  // at the bottom, with a pearly rim and a couple of curved ridges.
  const c = C.eelScale;
  for (let y = 2; y <= 14; y++) {
    const t = (y - 2) / 12; // 0 at the top, 1 at the bottom
    const half = t < 0.45 ? 5.5 : 5.5 * Math.sqrt(Math.max(0, 1 - ((t - 0.45) / 0.58) ** 2));
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - 8;
      if (Math.abs(dx) > half) continue;
      const fromEdge = half - Math.abs(dx);
      let color = pick(rand, c.base);
      if (fromEdge < 1 || y === 2) color = c.rim;                // pearly rim
      else if (dx + (y - 7) < -4) color = c.light;                // shine, top-left
      else if (y === 7 || y === 11) color = c.dark;               // ridges
      else if (dx > 2.5 && y > 8) color = c.dark;                 // shadowed lower right
      s.set(x, y, color);
    }
  }
  s.outline(c.outline);
}

function paintCinderShard(s, rand) {
  // A jagged diagonal chip of black glass with a glowing orange vein through it.
  const c = C.cinderShard;
  // The shard's outline, row by row: [left, right] edge for each row from y = 1.
  const rows = [
    [10, 11], [9, 12], [8, 12], [8, 13], [7, 12], [6, 12], [5, 11], [5, 11],
    [4, 10], [3, 10], [3, 9], [2, 8], [3, 7], [3, 6],
  ];
  rows.forEach(([a, b], i) => {
    const y = i + 1;
    for (let x = a; x <= b; x++) {
      let color = pick(rand, c.base);
      if (x === a || x === a + 1) color = c.light; // glassy facet on the left
      s.set(x, y, color);
    }
  });
  // The vein: a wobbly line running down the middle of the shard.
  rows.forEach(([a, b], i) => {
    const y = i + 1;
    if (y < 2 || y > 13) return;
    const x = Math.round((a + b) / 2 + (rand() < 0.3 ? 1 : 0));
    s.set(x, y, c.glow);
    if (y > 5 && y < 10) s.set(x, y, c.core);
  });
  s.outline(c.outline);
}

function paintFrostCrystal(s, rand) {
  // A crystal point standing upright: light facet on the left, shade on the right.
  const c = C.frostCrystal;
  for (let y = 1; y <= 14; y++) {
    const half = y < 6 ? (y - 1) * 0.75 : y > 12 ? 3.75 - (y - 12) * 0.9 : 3.75;
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - 8;
      if (Math.abs(dx) > half + 0.01) continue;
      let color = pick(rand, c.base);
      if (dx < -half * 0.35) color = c.light;
      else if (dx > half * 0.4) color = c.dark;
      s.set(x, y, color);
    }
  }
  // A small second point leaning against it.
  for (let y = 8; y <= 14; y++) {
    const half = Math.min(1.5, (y - 8) * 0.5);
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - 13;
      if (Math.abs(dx) <= half + 0.01 && !s.isFilled(x, y)) s.set(x, y, dx < 0 ? c.light : c.dark);
    }
  }
  s.outline(c.outline);
  // Sparkles (after the outline, so they have none).
  s.set(7, 5, c.sparkle);
  s.set(6, 9, c.sparkle);
  s.set(3, 3, c.sparkle);
  s.set(2, 3, c.light);
  s.set(4, 3, c.light);
  s.set(3, 2, c.light);
  s.set(3, 4, c.light);
}

const PAINTERS = {
  grazer_fleece: paintGrazerFleece,
  glow_dust: paintGlowDust,
  eel_scale: paintEelScale,
  cinder_shard: paintCinderShard,
  frost_crystal: paintFrostCrystal,
};

// Draw one item picture and return its raw pixels (RGBA, 16 x 16).
// Each has its own fixed seed, so it looks the same every time.
export function paintItem(name) {
  const painter = PAINTERS[name];
  if (!painter) throw new Error(`itemIcons.js: no picture called "${name}"`);
  const sprite = new Sprite();
  painter(sprite, makeRandom(5000 + Object.keys(PAINTERS).indexOf(name) * 7919));
  return sprite.pixels;
}

export const ITEM_ICON_SIZE = SIZE;
