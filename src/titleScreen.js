import './titleScreen.css';
import * as THREE from 'three';
import { THEME } from './theme.js';

// ==========================================================
//  THE TITLE SCREEN AND THE PAUSE MENU
//
//  They're the same box (#overlay in index.html), in two modes:
//    Title screen (first load): "TIMESLIP", the story (the ship's log),
//      Play, and fold-out Controls and Settings. Behind it, the camera
//      looks up at the black hole from a spot near the rocket, always under
//      a night sky (only the look of the sky: the real clocks keep going),
//      drawn at full quality whatever the Graphics setting (graphics.js).
//      The black hole's faint outer ring is drawn as one clean line here.
//    Pause menu (Esc, once you've played): "Paused", Resume, Controls
//      (open), Settings, "Story so far" to read the story again, and
//      "Back to title screen" (main.js).
//  Arriving by rocket skips the title screen (the landing plays instead).
//
//  When it shows: player.js (it shows whenever the mouse is free and no
//  other menu is open). Starting play: only the Play / Resume button
//  (also player.js).
//  Looks: titleScreen.css. Colours: the --menu-* ones in theme.js.
// ==========================================================

// Where the title screen's camera sits, and where the black hole goes on screen.
const VIEW = {
  ahead: 35,    // blocks from the rocket's ramp towards the black hole (so the rocket's behind you)
  up: [7, 11, 15], // blocks above the ground (or sea): standing on a rise, looking up.
                   // Tries the lowest first, going higher only if no spot nearby has a clear view.
  search: 32,   // looks this far around that spot (nearest first) for one with a clear view:
  lookOut: 40,  // within this many blocks (further away it fades into the haze), no tree or crystal may show...
  menuSide: 0.5, // ...on the menu's side of the screen (left of this, 0 = left edge, 1 = right),
                 // and nothing may rise above the horizon...
  skyLine: 0.5,  // ...higher than this far down (so it can't cover the black hole).
                 // Plain ground behind the menu, and hills and trees low down on the right, are fine.
  holeX: 0.70,    // where the black hole's centre sits across the screen (0 = left edge, 1 = right): clear of the menu
  ringTop: 0.07,  // its ring's top edge sits this far down from the top of the screen (0.07 = 7%)...
  highest: 0.22,  // ...but its centre no higher than this far down (small black holes: more land below)
  nightHour: 23, // the sky is shown at this hour: full night, stars and galaxy band out
};

export class TitleScreen {
  // overlay: the #overlay box. player + camera: to know when you're playing,
  // and to point the camera. terrain: for the ground height. from: the
  // rocket's ramp ({ x, z }). holeDirection: where the black hole is (dayNight.js).
  // dayNight: to show the night sky behind the title screen. graphics: to
  // draw it at full quality while the title screen shows.
  constructor({ overlay, player, camera, terrain, from, holeDirection, dayNight, graphics }) {
    this.overlay = overlay;
    this.player = player;
    this.camera = camera;
    this.dayNight = dayNight;
    this.graphics = graphics;
    this.hole = holeDirection;
    this.onTitle = true;
    // Which way to look depends only on where the black hole is, so work that out first...
    this.view = {
      x: 0, y: 0, z: 0,
      yaw: Math.atan2(-holeDirection.x, -holeDirection.z), // start looking straight at it
      pitch: Math.asin(holeDirection.y),
    };
    for (let i = 0; i < 4; i++) this.aimAtHole(); // ...nudging it into place on screen...
    // ...then find a spot where, looking that way, nothing gets in the way.
    Object.assign(this.view, findSpot(terrain, from, holeDirection, camera, this.view));
    dayNight.showHour = VIEW.nightHour; // night sky, just for the title screen
    graphics.setFullQuality(true);      // full sharpness and sky detail
    this.setCleanRing(true);
    document.documentElement.classList.add('on-title');

    // Clicking a section's name (CONTROLS, SETTINGS, STORY SO FAR) folds it out or away.
    this.sections = [...overlay.querySelectorAll('[data-section]')];
    for (const section of this.sections) {
      section.querySelector('.menu-section-head').addEventListener('click', (e) => {
        e.stopPropagation();
        e.currentTarget.blur(); // otherwise Space in the game would click it again
        this.toggle(section.dataset.section);
      });
    }
  }

  // The black hole's faint outer ring: one clean line (true) or sparkly beads (false, the game).
  setCleanRing(on) {
    this.dayNight.dome.material.uniforms.cleanRing.value = on ? 1 : 0;
  }

  // Fold a section out (closing any other) or away.
  toggle(name) {
    for (const section of this.sections) {
      const open = section.dataset.section === name && !section.classList.contains('is-open');
      section.classList.toggle('is-open', open);
    }
    // On the title screen the story steps aside while something else is open.
    this.overlay.classList.toggle('has-open', this.sections.some((s) => s.classList.contains('is-open')));
  }

  // From now on it's the pause menu: after you first start playing, or
  // straight away when you arrive by rocket.
  skip() {
    if (!this.onTitle) return;
    this.onTitle = false;
    this.dayNight.showHour = null;      // back to the real time of day...
    this.graphics.setFullQuality(false); // ...your own Graphics setting...
    this.setCleanRing(false);            // ...and the black hole as it looks in the game
    document.documentElement.classList.remove('on-title');
    this.overlay.classList.add('is-paused');
    this.toggle(null);       // close whatever was open on the title screen...
    this.toggle('controls'); // ...and show the controls when you first pause
  }

  // ---- Every frame: call straight after player.update() ----
  update() {
    if (!this.onTitle) return;
    if (this.player.locked) {
      this.skip(); // you're playing: the camera is yours again
      return;
    }
    // Still on the title screen: look at the black hole (player.update()
    // just put the camera back at your eyes, so this happens after it).
    this.aimAtHole();
  }

  // Turn the camera so the black hole lands at (holeX, holeY) on screen.
  // The right angles depend on the window's shape, so instead of working
  // them out exactly, it nudges the camera towards the right spot a few
  // times (from where it was last frame, so it's already there after the
  // first frame, and follows along if the window is resized).
  aimAtHole() {
    const view = this.view;
    const camera = this.camera;
    camera.position.set(view.x, view.y, view.z);
    const target = { x: VIEW.holeX * 2 - 1, y: 1 - holeDown(camera) * 2 }; // in screen units: -1 to 1
    for (let i = 0; i < 6; i++) {
      camera.rotation.set(view.pitch, view.yaw, 0);
      camera.updateMatrixWorld();
      // Where the black hole is on screen right now.
      onScreen.copy(this.hole).multiplyScalar(100).add(camera.position).project(camera);
      // Missed by this much: turn towards it (screen units -> radians, roughly).
      // Turning right moves the black hole left on screen; tilting up moves it down.
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      view.yaw -= Math.atan((onScreen.x - target.x) * tanHalf * camera.aspect) * 0.9;
      view.pitch += Math.atan((onScreen.y - target.y) * tanHalf) * 0.9;
    }
    camera.rotation.set(view.pitch, view.yaw, 0);
  }
}

const onScreen = new THREE.Vector3();

// How far down the screen (0 = top, 1 = bottom) the black hole's centre
// should go: as high as it can while its whole ring still fits on screen,
// leaving as much of the land below in view as possible. Black holes look
// bigger from planets closer to them (THEME.blackHole.size), so this differs
// from planet to planet.
function holeDown(camera) {
  const deg = THREE.MathUtils.degToRad;
  const BH = THEME.blackHole;
  const ring = deg(BH.size * BH.swirlSize * 1.15);          // ring's outer edge, plus its soft glow
  const above = Math.asin(Math.sin(deg(BH.height)));         // the black hole's height in the sky
  const tanHalf = Math.tan(deg(camera.fov / 2));
  const topEdge = Math.atan((1 - VIEW.ringTop * 2) * tanHalf); // angle from the screen's centre to the ring's top
  const tilt = above + ring - topEdge;                        // how far up the camera looks
  const down = (1 - Math.tan(above - tilt) / tanHalf) / 2;
  return Math.max(VIEW.highest, down);
}

// Find the title screen's camera spot, near the rocket's ramp, where the
// view (looking the way `look` says: { yaw, pitch }) is clear.
function findSpot(terrain, from, hole, camera, look) {
  // A spare camera, the same shape as the real one, to test spots with.
  const test = new THREE.PerspectiveCamera(camera.fov, camera.aspect, camera.near, camera.far);
  test.rotation.order = camera.rotation.order;
  test.rotation.set(look.pitch, look.yaw, 0);
  const tops = new Map(); // column tops already worked out (spots share most of their columns)
  // The first try: this far from the ramp towards the black hole (so the rocket's behind you).
  const flat = Math.hypot(hole.x, hole.z) || 1;
  const startX = Math.floor(from.x + (hole.x / flat) * VIEW.ahead);
  const startZ = Math.floor(from.z + (hole.z / flat) * VIEW.ahead);
  // Then in growing squares around it, nearest first (and as low as possible).
  for (const up of VIEW.up) {
    for (let r = 0; r <= VIEW.search; r += 4) {
      for (let dx = -r; dx <= r; dx += 4) {
        for (let dz = -r; dz <= r; dz += 4) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; // only the ring's edge
          const spot = eyeAt(terrain, startX + dx, startZ + dz, up);
          if (viewIsClear(terrain, test, spot, tops)) return spot;
        }
      }
    }
  }
  // Nowhere clear (very unlikely): the first try, at the lowest height.
  return { ...eyeAt(terrain, startX, startZ, VIEW.up[0]), notClear: true };
}

// The camera standing at column (x, z): `up` blocks above the ground (or sea).
function eyeAt(terrain, x, z, up) {
  const ground = Math.max(terrain.height(x, z), THEME.terrain.seaLevel || 0);
  return { x: x + 0.5, y: ground + up, z: z + 0.5 };
}

// Looking from `spot`, does anything nearby show where it shouldn't: a tree
// or crystal behind the menu (at night it shows as a black shape poking up
// against the dark haze), or anything above the horizon up near the black
// hole? Checks the top of every other column within VIEW.lookOut blocks, on
// screen. (The ice planet's frozen cloud shelves don't count: they're meant
// to be up high.)
function viewIsClear(terrain, test, spot, tops) {
  test.position.set(spot.x, spot.y, spot.z);
  test.updateMatrixWorld();
  test.matrixWorldInverse.copy(test.matrixWorld).invert();
  const R = VIEW.lookOut;
  for (let dx = -R; dx <= R; dx += 2) {
    for (let dz = -R; dz <= R; dz += 2) {
      if (dx * dx + dz * dz > R * R) continue; // a circle, not a square
      const x = Math.floor(spot.x) + dx;
      const z = Math.floor(spot.z) + dz;
      const key = x + ',' + z;
      let column = tops.get(key);
      if (column === undefined) {
        const col = terrain.column(x, z);
        column = {
          top: Math.max(col.tree ? col.tree.top : col.height, col.height + (col.crystal || 0)) + 1,
          sticksUp: !!col.tree || col.crystal > 0, // a tree or crystal, not just ground
        };
        tops.set(key, column);
      }
      const top = column.top;
      onScreen.set(x + 0.5, top, z + 0.5).applyMatrix4(test.matrixWorldInverse);
      if (onScreen.z >= 0) continue; // behind the camera
      onScreen.applyMatrix4(test.projectionMatrix);
      if (Math.abs(onScreen.x) > 1 || onScreen.y < -1) continue; // off the sides or below the screen
      const across = (onScreen.x + 1) / 2;
      const down = (1 - onScreen.y) / 2;
      if (across < VIEW.menuSide && column.sticksUp) return false; // a tree behind the menu
      if (top > spot.y && down < VIEW.skyLine) return false;      // sticking up into the sky
    }
  }
  return true;
}
