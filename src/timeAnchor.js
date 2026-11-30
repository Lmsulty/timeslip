import * as THREE from 'three';
import { BLOCK } from './blocks.js';
import { ITEM, displayName } from './items.js';
import { THEME } from './theme.js';
import { DAY_LENGTH_SECONDS } from './dayNight.js';
import { CHUNK_SIZE } from './world.js';
import { bendMaterial } from './curve.js';

// ==========================================================
//  TIME ANCHORS GATHER RESOURCES (home only).
//
//  A Time anchor placed on home slowly gathers things (wood, stone, sand,
//  leaves, and now and then glow dust or grazer fleece), based on how much
//  HOME time passes (the home clock in timeSlip.js). Home time keeps running
//  while you're on other planets, and runs much faster near the black hole,
//  so a trip away fills your anchors up. Each one holds up to a cap.
//
//  Right-click an anchor to collect what's inside. Breaking it gives you its
//  contents too. A small sparkle floats above an anchor with things waiting:
//  bigger the fuller it is, and pulsing when it's full.
//
//  On other planets anchors don't gather anything and this file isn't used.
//
//  Saved in the browser (SAVE_KEY): what's inside each anchor, and the home
//  clock reading when it last gathered. WHERE the anchors are comes from the
//  normal world save (storage.js), so that always stays right.
// ==========================================================

// ==========================================================
//  TIME ANCHOR SETTINGS: tweak these.
//  (A home day = 6 real minutes at home. Near the black hole home days fly
//  by: 1 minute on the water world = 10 home days, on the lava planet = 1.7,
//  on Hoarveil = 0.7.)
// ==========================================================
export const ANCHOR_SETTINGS = {
  gatherPerDay: 2,  // items gathered per home day (per anchor)
  cap: 64,          // the most one anchor can hold; it stops gathering when full
  // What it finds: each item gathered is one of these, picked by weight
  // (out of the total, so 4 out of 100 = a 4% chance each time).
  finds: [
    { id: BLOCK.WOOD, weight: 30 },
    { id: BLOCK.STONE, weight: 30 },
    { id: BLOCK.SAND, weight: 16 },
    { id: BLOCK.LEAVES, weight: 16 },
    { id: ITEM.GLOW_DUST, weight: 4 },      // rare
    { id: ITEM.GRAZER_FLEECE, weight: 4 },  // rare
  ],
};
// (The overgrowth protection radius around anchors is in overgrowth.js.)
// ==========================================================

const SAVE_KEY = 'voxelgame.anchors.v1';
const GATHER_EVERY = 2;        // seconds between gathering checks while at home
const SPARKLE_HEIGHT = 1.45;   // the sparkle floats this far above the anchor's bottom
const SPARKLE_COLORS = THEME.textures.timeAnchor; // its core and glow match the block

const SECONDS_PER_ITEM = DAY_LENGTH_SECONDS / ANCHOR_SETTINGS.gatherPerDay;
const TOTAL_WEIGHT = ANCHOR_SETTINGS.finds.reduce((sum, find) => sum + find.weight, 0);

function randomFind() {
  let roll = Math.random() * TOTAL_WEIGHT;
  for (const find of ANCHOR_SETTINGS.finds) {
    roll -= find.weight;
    if (roll < 0) return find.id;
  }
  return ANCHOR_SETTINGS.finds[0].id;
}

const keyOf = (x, y, z) => `${x},${y},${z}`;
const countOf = (anchor) => Object.values(anchor.items).reduce((sum, n) => sum + n, 0);

// Forget every anchor's contents ("Reset everything", from any planet).
export function clearAnchorSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (err) {
    console.warn('Could not clear the Time anchors:', err);
  }
}

// A soft round dot for the sparkle's halo (white, fading out to the edge).
function makeSoftDot() {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const fade = Math.max(0, 1 - r);
      data.set([255, 255, 255, Math.round(255 * fade * fade)], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export class TimeAnchors {
  // world: to notice anchors being placed and broken. editStore: where they
  // already are. timeSlip: the home clock. scene: for the sparkles.
  constructor(scene, world, editStore, timeSlip) {
    this.scene = scene;
    this.timeSlip = timeSlip;
    this.anchors = new Map(); // "x,y,z" -> { x, y, z, last, items: { id: count }, sparkle }
    this.gatherTimer = GATHER_EVERY;
    this.clock = 0;
    this.disabled = false;

    // The sparkle's look, shared by every anchor.
    this.coreGeometry = new THREE.OctahedronGeometry(1, 0);
    this.coreMaterial = bendMaterial(new THREE.MeshBasicMaterial({ color: SPARKLE_COLORS.core }));
    this.haloGeometry = new THREE.PlaneGeometry(1, 1);
    this.haloMaterial = bendMaterial(new THREE.MeshBasicMaterial({
      map: makeSoftDot(), color: SPARKLE_COLORS.coreGlow, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));

    this.load(editStore);
    world.onChange((x, y, z, oldId, newId) => {
      if (newId === BLOCK.TIME_ANCHOR) this.add(x, y, z);
      else if (oldId === BLOCK.TIME_ANCHOR) this.remove(x, y, z);
    });
  }

  // Find every placed anchor in the world save, and what's inside each one.
  load(editStore) {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {};
    } catch (err) {
      console.warn('Could not load the Time anchors:', err);
    }
    for (const [chunkKey, blocks] of editStore.edits) {
      const [cx, cz] = chunkKey.split(',').map(Number);
      for (const [pos, id] of blocks) {
        if (id !== BLOCK.TIME_ANCHOR) continue;
        const [lx, y, lz] = pos.split(',').map(Number);
        const x = cx * CHUNK_SIZE + lx;
        const z = cz * CHUNK_SIZE + lz;
        const old = saved[keyOf(x, y, z)];
        this.add(x, y, z, old && { last: Number(old.last) || 0, items: this.cleanItems(old.items) });
      }
    }
  }

  // Only real finds with sensible counts (so a broken save can't add junk).
  cleanItems(items) {
    const clean = {};
    for (const { id } of ANCHOR_SETTINGS.finds) {
      const n = Math.floor(Number(items?.[id]) || 0);
      if (n > 0) clean[id] = Math.min(n, ANCHOR_SETTINGS.cap);
    }
    return clean;
  }

  save() {
    if (this.disabled) return; // wiped by a reset: don't save it back as the page reloads
    const data = {};
    for (const [key, anchor] of this.anchors) data[key] = { last: anchor.last, items: anchor.items };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (err) {
      console.warn('Could not save the Time anchors:', err);
    }
  }

  // "Reset this planet" (at home): forget every anchor's contents.
  clear() {
    this.disabled = true;
    clearAnchorSave();
  }

  // A new anchor starts empty and starts gathering from now.
  add(x, y, z, saved = null) {
    const key = keyOf(x, y, z);
    if (this.anchors.has(key)) return;
    const anchor = { x, y, z, last: this.timeSlip.homeTotal, items: {}, sparkle: null, ...saved };
    this.anchors.set(key, anchor);
    this.save();
  }

  remove(x, y, z) {
    const key = keyOf(x, y, z);
    const anchor = this.anchors.get(key);
    if (!anchor) return;
    this.setSparkle(anchor, false);
    this.anchors.delete(key);
    this.save();
  }

  has(x, y, z) {
    return this.anchors.has(keyOf(x, y, z));
  }

  // ---- Gathering ----

  // Add whatever this anchor has gathered since it last checked. Returns
  // how many items it gathered.
  gather(anchor) {
    const now = this.timeSlip.homeTotal;
    if (anchor.last > now) anchor.last = now; // the clocks were reset
    const due = Math.floor((now - anchor.last) / SECONDS_PER_ITEM);
    if (due <= 0) return 0;
    const room = ANCHOR_SETTINGS.cap - countOf(anchor);
    const gathered = Math.max(0, Math.min(due, room));
    for (let i = 0; i < gathered; i++) {
      const id = randomFind();
      anchor.items[id] = (anchor.items[id] ?? 0) + 1;
    }
    // Full: time spent full is simply lost (it doesn't pile up for later).
    if (gathered < due) anchor.last = now;
    else anchor.last += due * SECONDS_PER_ITEM;
    return gathered;
  }

  // Bring every anchor up to date. Returns how many items they gathered in all.
  gatherAll() {
    let gathered = 0;
    for (const anchor of this.anchors.values()) gathered += this.gather(anchor);
    this.save();
    return gathered;
  }

  // ---- Collecting (interaction.js) ----

  // Right-click: move everything from the anchor at (x, y, z) into the
  // inventory. Whatever doesn't fit stays in the anchor. Returns the message
  // to show above the hotbar ("+6 Wood   +4 Stone").
  collect(x, y, z, inventory) {
    const anchor = this.anchors.get(keyOf(x, y, z));
    if (!anchor) return '';
    this.gather(anchor);
    const got = [];
    let full = false;
    // Most first, so the message leads with the big numbers.
    const stacks = Object.entries(anchor.items).map(([id, n]) => [Number(id), n]).sort((a, b) => b[1] - a[1]);
    for (const [id, count] of stacks) {
      const added = inventory.add(id, count);
      if (added > 0) got.push(`+${added} ${displayName(id)}`);
      if (added < count) full = true;
      if (count - added > 0) anchor.items[id] = count - added;
      else delete anchor.items[id];
    }
    this.save();
    if (!stacks.length) return 'Time anchor: nothing gathered yet';
    if (full) got.push('Inventory full (the rest stays in the anchor)');
    return got.join('   ');
  }

  // The hint above the hotbar while you aim at an anchor.
  hint(x, y, z) {
    const anchor = this.anchors.get(keyOf(x, y, z));
    if (!anchor) return '';
    this.gather(anchor);
    const n = countOf(anchor);
    if (!n) return 'Time anchor: gathering...';
    const full = n >= ANCHOR_SETTINGS.cap ? ' (full)' : '';
    return `Time anchor: ${n} waiting${full}. Right-click to collect`;
  }

  // ---- Every frame ----
  // playing = the clocks are running (so gathering happens on the home clock).
  update(dt, camera) {
    this.clock += dt;
    this.gatherTimer -= dt;
    if (this.gatherTimer <= 0) {
      this.gatherTimer = GATHER_EVERY;
      let changed = false;
      for (const anchor of this.anchors.values()) if (this.gather(anchor)) changed = true;
      if (changed) this.save();
    }
    for (const anchor of this.anchors.values()) this.updateSparkle(anchor, camera);
  }

  // Show or hide an anchor's sparkle (made the first time it's needed).
  setSparkle(anchor, on) {
    if (on && !anchor.sparkle) {
      const core = new THREE.Mesh(this.coreGeometry, this.coreMaterial);
      const halo = new THREE.Mesh(this.haloGeometry, this.haloMaterial);
      const group = new THREE.Group();
      group.add(halo, core);
      group.position.set(anchor.x + 0.5, anchor.y + SPARKLE_HEIGHT, anchor.z + 0.5);
      group.userData = { core, halo, phase: Math.random() * 10 };
      this.scene.add(group);
      anchor.sparkle = group;
    } else if (!on && anchor.sparkle) {
      this.scene.remove(anchor.sparkle);
      anchor.sparkle = null;
    }
  }

  // Bob and spin; bigger the fuller it is, pulsing when full.
  updateSparkle(anchor, camera) {
    const n = countOf(anchor);
    this.setSparkle(anchor, n > 0);
    const group = anchor.sparkle;
    if (!group) return;
    const { core, halo, phase } = group.userData;
    const t = this.clock + phase;
    const fill = Math.min(1, n / ANCHOR_SETTINGS.cap);
    const pulse = fill >= 1 ? 1 + 0.25 * Math.sin(t * 6) : 1;
    group.position.y = anchor.y + SPARKLE_HEIGHT + Math.sin(t * 2) * 0.08;
    core.scale.setScalar((0.09 + 0.1 * fill) * pulse);
    core.rotation.y = t * 1.5;
    halo.scale.setScalar((0.35 + 0.45 * fill) * pulse);
    halo.quaternion.copy(camera.quaternion); // always faces you
  }
}
