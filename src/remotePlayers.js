import * as THREE from 'three';
import { bendMaterial } from './curve.js';
import { toScreen } from './kevinTag.js';
import { HALF_WIDTH, HEIGHT } from './player.js';

// ==========================================================
//  OTHER PLAYERS (multiplayer only)
//
//  Each other player is a little blocky space explorer: suit, helmet with a
//  dark visor, arms and legs, plus a name tag over their head. Positions
//  arrive about 10 times a second (multiplayer.js). In between, each figure
//  glides towards the newest position, so it moves smoothly instead of
//  jumping. Legs and arms swing while they walk.
//
//  The boxes use the bent material, so figures follow the curved world
//  like the land and creatures do (curve.js).
// ==========================================================

const SMOOTHING = 12;     // how quickly a figure catches up with its newest position (bigger = snappier)
const SNAP_DISTANCE = 8;  // further than this from where it should be (e.g. respawned): jump straight there
const TAG_FADE_START = 32; // name tags start fading this many blocks away...
const TAG_FADE_END = 48;   // ...and are gone by here
const TAG_ABOVE = 2.15;    // blocks above their feet
const BODY_MARGIN = 0.1;   // extra room around other players when placing blocks (their position is a moment old)

// Suit colours, picked by each player's id, so everyone keeps the same colour.
const SUIT_COLOURS = ['#e8833a', '#3a8fe8', '#d64b6a', '#4fbf6a', '#9a6ae0', '#e0c23a', '#3ac2c2', '#f0f0f0'];
const TRIM = '#3b3f4a';   // boots, gloves and the belt
const VISOR = '#1b2230';  // the dark helmet glass

const box = new THREE.BoxGeometry(1, 1, 1);
const materials = new Map(); // one material per colour, shared by everyone
function material(colour) {
  if (!materials.has(colour)) {
    materials.set(colour, bendMaterial(new THREE.MeshLambertMaterial({ color: colour })));
  }
  return materials.get(colour);
}

// A box `w` wide, `h` tall, `d` deep, centred at (x, y, z) inside `parent`.
function part(parent, colour, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(box, material(colour));
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.frustumCulled = false; // the curve moves things away from where Three.js thinks they are
  parent.add(mesh);
  return mesh;
}

// A joint (hip, shoulder, neck) at (x, y, z): limbs hang from it and swing around it.
function joint(parent, x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

// Does a body standing at p (the centre of its feet) overlap block (bx, by, bz)?
// The same size body as yours (player.js), plus BODY_MARGIN on the sides and
// above (not below their feet, or the blocks beside the one they stand on would count).
function bodyOverlaps(p, bx, by, bz) {
  const w = HALF_WIDTH + BODY_MARGIN;
  return (
    p.x - w < bx + 1 && p.x + w > bx &&
    p.y < by + 1 && p.y + HEIGHT + BODY_MARGIN > by &&
    p.z - w < bz + 1 && p.z + w > bz
  );
}

function colourFor(id) {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return SUIT_COLOURS[hash % SUIT_COLOURS.length];
}

// The figure faces -z (the way the camera looks when yaw is 0), so its
// yaw can be the player's own yaw.
function buildFigure(suit) {
  const root = new THREE.Group();
  const legs = [-0.13, 0.13].map((x) => {
    const hip = joint(root, x, 0.75, 0);
    part(hip, suit, 0.24, 0.6, 0.26, 0, -0.3, 0);
    part(hip, TRIM, 0.26, 0.15, 0.3, 0, -0.68, -0.02); // boot
    return hip;
  });
  part(root, suit, 0.52, 0.66, 0.3, 0, 1.08, 0);     // body
  part(root, TRIM, 0.54, 0.08, 0.32, 0, 0.8, 0);     // belt
  part(root, TRIM, 0.34, 0.4, 0.14, 0, 1.12, 0.21);  // backpack
  const arms = [-0.36, 0.36].map((x) => {
    const shoulder = joint(root, x, 1.36, 0);
    part(shoulder, suit, 0.18, 0.5, 0.2, 0, -0.25, 0);
    part(shoulder, TRIM, 0.2, 0.14, 0.22, 0, -0.56, 0); // glove
    return shoulder;
  });
  const neck = joint(root, 0, 1.42, 0);
  part(neck, suit, 0.46, 0.44, 0.46, 0, 0.23, 0);       // helmet
  part(neck, VISOR, 0.34, 0.2, 0.04, 0, 0.26, -0.235);  // visor, on the front
  return { root, legs, arms, neck };
}

export class RemotePlayers {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.people = new Map(); // id -> one other player (see add())
    this.screen = { x: 0, y: 0 };
    this.point = new THREE.Vector3();
    this.tags = document.createElement('div');
    this.tags.id = 'mp-tags';
    document.body.appendChild(this.tags);
  }

  get count() {
    return this.people.size;
  }

  // Someone new (or a name change). Their figure stays hidden until their first position arrives.
  add(id, name) {
    let person = this.people.get(id);
    if (!person) {
      const figure = buildFigure(colourFor(id));
      figure.root.visible = false;
      this.scene.add(figure.root);
      const tag = document.createElement('div');
      tag.className = 'mp-tag';
      this.tags.appendChild(tag);
      person = {
        figure, tag,
        target: null,                 // newest position heard: { x, y, z, yaw, pitch }
        now: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, // where the figure is drawn
        walkPhase: 0, walking: 0,
      };
      this.people.set(id, person);
    }
    person.tag.textContent = name; // textContent, so any name shows as plain text
  }

  // Someone left: take their figure and tag away.
  remove(id) {
    const person = this.people.get(id);
    if (!person) return;
    this.scene.remove(person.figure.root);
    person.tag.remove();
    this.people.delete(id);
  }

  // Everyone who's here right now (presence): add the new, remove the gone.
  setAll(list) {
    const here = new Set();
    for (const { id, name } of list) {
      here.add(id);
      this.add(id, name);
    }
    for (const id of [...this.people.keys()]) if (!here.has(id)) this.remove(id);
  }

  // A new position from someone: { x, y, z, yaw, pitch }.
  move(id, pos) {
    const person = this.people.get(id);
    if (!person) return; // not in the presence list yet: their next update will place them
    const first = !person.target;
    person.target = pos;
    if (first) Object.assign(person.now, pos); // first time: appear right there
  }

  // Every frame: glide, animate, and move the name tags.
  update(dt) {
    const k = 1 - Math.exp(-SMOOTHING * dt);
    this.camera.updateMatrixWorld(); // this frame's camera, for the name tags
    for (const person of this.people.values()) {
      const { figure, tag, target, now } = person;
      // Shown from their first position until they leave (presence says when).
      // Someone whose window is minimised just stands still meanwhile.
      figure.root.visible = !!target;
      if (!target) {
        tag.style.display = 'none';
        continue;
      }

      const dx = target.x - now.x, dy = target.y - now.y, dz = target.z - now.z;
      const far = Math.hypot(dx, dy, dz) > SNAP_DISTANCE;
      const step = far ? 1 : k;
      now.x += dx * step;
      now.y += dy * step;
      now.z += dz * step;
      // Turn the short way round (from 350° to 10° is 20°, not 340°).
      let turn = (target.yaw - now.yaw) % (Math.PI * 2);
      if (turn > Math.PI) turn -= Math.PI * 2;
      if (turn < -Math.PI) turn += Math.PI * 2;
      now.yaw += turn * step;
      now.pitch += (target.pitch - now.pitch) * step;

      // Walking: swing legs and arms with how fast they're moving across the ground.
      const speed = far || dt <= 0 ? 0 : Math.hypot(dx * k, dz * k) / dt;
      person.walking += (Math.min(1, speed / 4) - person.walking) * Math.min(1, dt * 10);
      person.walkPhase += speed * dt * 2.2;
      const swing = Math.sin(person.walkPhase) * 0.7 * person.walking;
      figure.legs[0].rotation.x = swing;
      figure.legs[1].rotation.x = -swing;
      figure.arms[0].rotation.x = -swing;
      figure.arms[1].rotation.x = swing;
      figure.neck.rotation.x = Math.max(-1, Math.min(1, now.pitch)); // nod to where they're looking

      figure.root.position.set(now.x, now.y, now.z);
      figure.root.rotation.y = now.yaw;

      this.placeTag(tag, now);
    }
  }

  // Put a name tag over someone's head, fading out with distance.
  placeTag(tag, now) {
    this.point.set(now.x, now.y + TAG_ABOVE, now.z);
    const distance = this.point.distanceTo(this.camera.position);
    const fade = 1 - (distance - TAG_FADE_START) / (TAG_FADE_END - TAG_FADE_START);
    const onScreen = fade > 0 && toScreen(this.point, this.camera, this.screen);
    if (!onScreen) {
      tag.style.display = 'none';
      return;
    }
    const size = Math.max(0.6, Math.min(1, 8 / distance));
    tag.style.display = 'block';
    tag.style.opacity = Math.min(1, fade).toFixed(2);
    tag.style.transform =
      `translate(${this.screen.x.toFixed(1)}px, ${this.screen.y.toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(2)})`;
  }

  // Would a block at (bx, by, bz) overlap anyone else's body? Used to stop
  // you placing a block inside another player. Checks both where they last
  // said they are and where their figure is drawn, with a little extra room
  // (BODY_MARGIN), because positions arrive a moment late.
  overlapsBlock(bx, by, bz) {
    for (const { target, now } of this.people.values()) {
      if (!target) continue; // not seen yet
      if (bodyOverlaps(target, bx, by, bz) || bodyOverlaps(now, bx, by, bz)) return true;
    }
    return false;
  }

  // Leaving: take everyone away.
  clear() {
    for (const id of [...this.people.keys()]) this.remove(id);
  }
}
