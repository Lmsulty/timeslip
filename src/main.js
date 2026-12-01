import * as THREE from 'three';
import { World } from './world.js';
import { SPAWN } from './terrain.js';
import { BLOCK, BLOCK_TYPES } from './blocks.js';
import { Player } from './player.js';
import { Interaction } from './interaction.js';
import { FpsCounter } from './fps.js';
import { EditStore, clearAllPlanetEdits } from './storage.js';
import { Hotbar } from './hotbar.js';
import { Inventory } from './inventory.js';
import { CreativeToggle } from './creative.js';
import { InventoryScreen } from './inventoryScreen.js';
import { applyUiTheme, THEME, PLANET } from './theme.js';
import { setupDebugPlanetKey, takeArrival, forgetPlanet } from './planets.js';
import { Cutscene } from './cutscene.js';
import { Ship, chooseShipSite } from './ship.js';
import { ShipPicker } from './shipPicker.js';
import { DayNight } from './dayNight.js';
import { TimeSlip } from './timeSlip.js';
import { Underwater } from './underwater.js';
import { updateCurve, cullBentChunks } from './curve.js';
import { GraphicsSettings } from './graphics.js';
import { Mobs } from './mobs.js';
import { Kevin } from './kevin.js';
import { RenameBox, resetKevinName } from './kevinName.js';
import { KevinVoice } from './kevinVoice.js';
import { KevinBubble } from './kevinBubble.js';
import { KevinCaption } from './kevinCaption.js';
import { KevinTalk, forgetAnchorLine } from './kevinTalk.js';
import { KevinChat } from './kevinChat.js';
import { KevinBuilder } from './kevinBuild.js';
import { KevinOrders } from './kevinOrders.js';
import { KevinGhost } from './kevinGhost.js';
import { TitleScreen } from './titleScreen.js';
import { TimeAnchors, clearAnchorSave } from './timeAnchor.js';
import { growOvergrowth, weatherBuilds, tidyOvergrowth, keepOvergrowthSupported } from './overgrowth.js';
import { IS_MULTIPLAYER, playerName, leaveMultiplayer } from './mode.js';
import { MultiplayerMenu } from './multiplayerMenu.js';

// Interface colours (CSS variables) from theme.js, before anything is shown.
applyUiTheme();

// ---- Single-player or multiplayer? (mode.js) ----
// Multiplayer is a separate mode: everyone shares one world (home, for now),
// saved online instead of in this browser. Kevin, creatures, the rocket,
// Time anchors and overgrowth stay in single-player, so in multiplayer
// they're switched off below (look for MP). Everything else is the same.
// (Weathering is part of overgrowth, so it's off too.)
const MP = IS_MULTIPLAYER;
const multiplayerMenu = new MultiplayerMenu(); // Join / Leave buttons and the status

// ---- Graphics quality (Low / Medium / High / Auto, see graphics.js) ----
// Loaded first: edge smoothing (antialias) must be decided before the renderer is made.
const graphics = new GraphicsSettings();

// ---- Renderer: draws the 3D scene onto a <canvas> ----
// Sharpness (pixel ratio) is set by the graphics level, further down.
const renderer = new THREE.WebGLRenderer({ antialias: graphics.level.antialias });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// ---- Scene: sky and distance haze ----
// The actual colours are set by the day/night cycle (dayNight.js + theme.js).
// The haze fades land out before the edge of the loaded chunks, so the world
// seems to go on forever. Where it starts and ends depends on the draw
// distance, so the graphics level sets it. How it fades: curve.js.
const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0xffffff, graphics.level.haze[0], graphics.level.haze[1]);

// ---- Lights: soft sky light + the big sun (or starlight at night), so each cube face gets a different shade ----
const ambientLight = new THREE.HemisphereLight();
const mainLight = new THREE.DirectionalLight();
scene.add(ambientLight, mainLight, mainLight.target); // target = the spot the light points at

// ---- Saving: remembers the player's block changes between visits ----
// Each planet has its own seed (theme.js), and so its own terrain and its own save.
const SEED = PLANET.seed;
const savedMessage = document.getElementById('saved');
let hideSavedTimer = null;
function flashSaved() {
  // Flash "Saved" in the corner for a second.
  savedMessage.classList.add('show');
  clearTimeout(hideSavedTimer);
  hideSavedTimer = setTimeout(() => savedMessage.classList.remove('show'), 1000);
}
// Multiplayer: memory only. The shared world is saved online (multiplayer.js),
// and your single-player saves are never touched.
const editStore = new EditStore(SEED, flashSaved, { persist: !MP });
// What the player is carrying. The same inventory on every planet.
const inventory = new Inventory(flashSaved, { persist: !MP });
if (MP) {
  // Multiplayer: creative mode, with a hotbar of building blocks (never saved).
  const starter = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.PLANKS, BLOCK.WOOD,
    BLOCK.STONE_BRICKS, BLOCK.GLASS, BLOCK.GLOW_LAMP, BLOCK.LEAVES];
  starter.forEach((id, slot) => { inventory.slots[slot] = { block: id, count: 1 }; });
  inventory.creative = true;
}

// ---- World: chunks load and unload around the player as they move ----
const world = new World(SEED, editStore);
scene.add(world.group);

// ---- Camera + player: the player moves the camera around ----
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500);
const player = new Player(camera, world, renderer.domElement, document.getElementById('overlay'));

// ---- Day/night cycle (press T to speed it up) ----
const dayNight = new DayNight(scene, camera, ambientLight, mainLight, graphics.level);
// ---- The time slip clocks: a trip timer, from takeoff at home to landing back (timeSlip.js) ----
// At home, the day/night cycle follows home's own clock. Away, a readout in the corner shows the trip.
const timeSlip = new TimeSlip(document.getElementById('time-readout'), dayNight);
if (MP) {
  timeSlip.disabled = true; // multiplayer: never save the single-player clocks
  timeSlip.trip = null;
}
// Sea-coloured view with your head under water (underwater.js).
const underwater = new Underwater(scene, camera, world, ambientLight, () => graphics.level.haze);

// ---- The spaceship, parked near where you start (ship.js) ----
// Near the middle of chunk (0, 0), or on the nearest island if that's sea.
// Its spot is chosen before any land loads, so its invisible hull is in
// place from the start.
const land = world.terrain.findLand(SPAWN.x, SPAWN.z);
const shipSite = chooseShipSite(world.terrain, editStore, land);
world.setShipCells(shipSite.cells);
const ship = new Ship(scene, shipSite);

// ---- Home catches up after a trip (home only) ----
// Time anchors gather things on the home clock (timeAnchor.js). Back from a
// trip, they catch up on everything they gathered while you were away, your
// builds age a little after a long trip, and nature creeps into what you
// built and dug (overgrowth.js). Once per trip,
// and before any land is drawn, so it's all there from the first frame.
const atHome = THEME.planet === 'home' && !MP; // (single-player only)
const timeAnchors = atHome ? new TimeAnchors(scene, world, editStore, timeSlip) : null;
let homeNews = null; // what Kevin tells you about it: { gathered, grown, aged }
keepOvergrowthSupported(world); // vines, moss and bushes go when what they grow on goes
if (atHome) {
  tidyOvergrowth({ world, editStore, ship: shipSite }); // nothing left floating from older saves
  const gathered = timeAnchors.gatherAll();
  const tripHomeSeconds = timeSlip.homeCatchUp();
  if (tripHomeSeconds !== null) {
    const trip = { world, editStore, ship: shipSite, homeSeconds: tripHomeSeconds };
    const aged = weatherBuilds(trip); // first, so vines can grow on the aged walls too
    const grew = growOvergrowth(trip);
    homeNews = { gathered, grown: grew.vines + grew.moss + grew.bushes + grew.grass, aged };
  }
}

// You (and Kevin) start beside the ship's ramp. Build the ground around it
// right away so there's something to stand on; the rest streams in over the
// next second.
world.loadAroundNow(shipSite.door.x + 0.5, shipSite.door.z + 0.5);
const spawn = findSpawn(shipSite.door.x, shipSite.door.z);
player.spawn(spawn.x, spawn.y, spawn.z);
// Start looking at the starter sinkhole, so a new player sees a cave straight
// away. (Planets with no caves don't have one.)
const starter = world.terrain.starter;
if (starter) {
  const toStarter = Math.hypot(starter.x - spawn.x, starter.z - spawn.z);
  player.yaw = Math.atan2(-(starter.x - spawn.x), -(starter.z - spawn.z));
  player.pitch = -Math.atan2(spawn.y + 1.62 - starter.top, toStarter); // aim at the middle of the hole
}
player.updateCamera();

// Find a safe spot to stand: untouched ground (grass at home, see
// terrain.spawnOn in theme.js) with two blocks of air above (not inside a
// cave opening). Searches in growing squares around (x, z).
function findSpawn(x, z) {
  const ground = BLOCK_TYPES.findIndex((type) => type.name === THEME.terrain.spawnOn);
  for (let r = 0; r <= 12; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; // only the ring's edge
        const h = world.terrain.height(x + dx, z + dz);
        if (world.getBlock(x + dx, h, z + dz) === ground &&
            !world.isSolid(x + dx, h + 1, z + dz) &&
            !world.isSolid(x + dx, h + 2, z + dz)) {
          return { x: x + dx + 0.5, y: h + 1, z: z + dz + 0.5 };
        }
      }
    }
  }
  return { x: x + 0.5, y: world.getSurfaceY(x, z), z: z + 0.5 }; // fallback
}

// ---- Creatures: spawn near the player, wander, and can be hit (mobs.js) ----
const mobs = new Mobs(scene, world, player, camera, dayNight);

// ---- Kevin, your robot companion: follows you everywhere (kevin.js) ----
const kevin = new Kevin(scene, world, player, camera, document.getElementById('kevin-tag'));
if (MP) {
  // Multiplayer: Kevin stays home. He's still made (other parts expect him), just never shown or updated.
  kevin.renderer.mesh.visible = false;
  if (kevin.renderer.glowMesh) kevin.renderer.glowMesh.visible = false;
  kevin.face.mesh.visible = false;
}

// ---- Breaking and placing blocks (and hitting creatures) ----
// The hotbar's scroll wheel only works while playing (mouse captured).
const hotbar = new Hotbar(document.getElementById('hotbar'), inventory, () => player.locked);
const interaction = new Interaction(camera, world, player, scene, hotbar, inventory, mobs, MP ? null : kevin);
interaction.anchors = timeAnchors; // right-click a Time anchor to collect (at home)

// ---- Renaming Kevin: look at him and press N (kevinName.js) ----
if (!MP) new RenameBox(document.getElementById('kevin-rename'), player, () => interaction.lookingAtKevin);

// ---- Kevin talking: speech bubble, captions, voice (M to mute) and remarks (kevinTalk.js) ----
const kevinVoice = new KevinVoice(document.getElementById('kevin-voice'), (text) => hotbar.showText(text));
const kevinTalk = new KevinTalk(kevin, player, dayNight, camera,
  new KevinBubble(document.getElementById('kevin-bubble')),
  new KevinCaption(document.getElementById('kevin-caption')), kevinVoice);
timeSlip.setTalk(kevinTalk, player); // Kevin's time slip warnings
kevinTalk.watchCreatures(mobs);      // he remarks the first time you see each creature
if (homeNews) kevinTalk.homeNews(homeNews.gathered, homeNews.grown, homeNews.aged); // after his landing line

// ---- Kevin building things you ask for in the chat (kevinBuild.js) ----
const kevinBuilder = new KevinBuilder({
  kevin, world, player, inventory, talk: kevinTalk, scene,
  aim: (reach) => interaction.raycast(reach), // where you're pointing (he looks further than you can reach)
});

// ---- Kevin's to-do list: up to 3 jobs from one message (kevinOrders.js) ----
// He asks where each build goes, showing a ghost preview where you point (kevinGhost.js).
const kevinOrders = new KevinOrders({
  kevin, builder: kevinBuilder, talk: kevinTalk, player, ghost: new KevinGhost(scene),
});

// ---- Chatting with Kevin: press Enter (kevinChat.js; replies from askKevin() in kevinReply.js) ----
if (!MP) {
  new KevinChat(document.getElementById('kevin-chat'), {
    player, kevin, orders: kevinOrders, talk: kevinTalk, hotbar, inventory, mobs, dayNight,
  });
}

// ---- Creative mode: press C for unlimited blocks ----
// ---- Inventory screen: press E or Tab ----
const inventoryScreen = new InventoryScreen(document.getElementById('inventory'), inventory, player);
inventoryScreen.craftingPanel.onCraft = (id) => kevinTalk.crafted(id); // Kevin notices your first Time anchor

// ---- Creative mode: press C for unlimited blocks (works in the inventory screen too) ----
new CreativeToggle(document.getElementById('creative-badge'), inventory,
  () => player.locked || inventoryScreen.isOpen);

// ---- Performance readout in the top-left corner ----
const fps = new FpsCounter(document.getElementById('fps'), renderer, world, dayNight, player, mobs);

// ---- Graphics buttons on the pause screen, and Auto mode ----
graphics.attach({
  renderer, world, scene, dayNight, player, fps, mobs,
  buttons: document.getElementById('graphics'),
  notice: document.getElementById('notice'),
});

// ---- Title screen (first load) and pause menu (Esc), see titleScreen.js ----
// On the title screen the camera looks up at the black hole, from a spot
// near the rocket.
const titleScreen = new TitleScreen({
  overlay: document.getElementById('overlay'), player, camera,
  terrain: world.terrain, from: shipSite.door,
  holeDirection: dayNight.dome.material.uniforms.holeDirection.value,
  dayNight, // night sky behind the title screen (just the look: the clocks keep going)
  graphics, // full quality behind the title screen, your own setting after Play
});
player.updateOverlay(); // tidies the screen behind the title screen from the start

// ---- Takeoff and landing cutscenes (cutscene.js) ----
const cutscene = new Cutscene({
  scene, camera, player, kevin, talk: kevinTalk, ship, world, dayNight,
  getHaze: () => graphics.level.haze,
  fade: document.getElementById('cutscene-fade'),
  skipHint: document.getElementById('cutscene-skip'),
  cover: document.getElementById('arrival-cover'),
  stepOut: document.getElementById('step-out'),
  timeSlip,
});
// Arrived by ship? Then the rocket comes in to land first. (Back home by
// ship, Kevin says how much home aged as the door opens. Back home any
// other way, e.g. the debug P key: the trip just quietly ends.)
// Arriving by rocket also skips the title screen: it's the pause menu from then on.
if (MP) {
  // Multiplayer: no rocket trips, so no landing and no trip to end.
} else if (takeArrival()) {
  titleScreen.skip();
  cutscene.landing();
}
else if (THEME.planet === 'home') timeSlip.endTrip();

// ---- Boarding the ship: near its ramp, press R to pick a planet (shipPicker.js) ----
// Picking a planet plays the takeoff, then travels there.
// (Not in multiplayer: the rocket stays parked.)
const shipPicker = MP ? null : new ShipPicker(document.getElementById('ship-hint'),
  document.getElementById('ship-picker'), player, shipSite.door, (name) => cutscene.takeoff(name), timeSlip);

// ---- Debug: press P to jump to the next planet, no cutscene (switch off in planets.js) ----
if (!MP) setupDebugPlanetKey(() => !!cutscene.active);

// ---- "Reset this planet" button on the pause screen ----
// Only this planet's builds. Your inventory, the clocks, Kevin's name and
// the other planets all stay as they are.
document.getElementById('reset').addEventListener('click', (e) => {
  e.stopPropagation(); // don't also start the game
  if (MP) return; // (hidden in multiplayer anyway)
  if (!confirm(`Reset ${PLANET.name}?\n\nEverything you've built or broken on this planet will be lost. ` +
    'Your inventory and your other planets are kept.')) return;
  editStore.clear();
  timeAnchors?.clear(); // at home, what the Time anchors gathered goes too
  location.reload(); // start fresh: the planet regenerates from its seed
});

// ---- "Reset everything" button: a brand new game ----
document.getElementById('reset-all').addEventListener('click', (e) => {
  e.stopPropagation();
  if (MP) return; // (hidden in multiplayer anyway)
  if (!confirm('Reset EVERYTHING?\n\n' +
    'This wipes your builds on every planet, your inventory, the time slip clocks ' +
    'and your robot\'s name, and sends you back home.\n\n' +
    'This can\'t be undone.')) return;
  editStore.clear();      // this planet (and stops it saving again as the page reloads)
  clearAllPlanetEdits();  // ...and every other planet
  inventory.clear();
  timeSlip.clear();
  timeAnchors?.clear();   // what the Time anchors gathered (at home)...
  clearAnchorSave();      // ...and from anywhere
  resetKevinName();       // back to "Kevin"
  forgetAnchorLine();     // he'll comment on your first Time anchor again
  forgetPlanet();         // the reload starts at home
  location.reload();
});

// ---- "Back to title screen" button on the pause screen ----
// Everything saves as the page closes, so a reload is all it takes: the
// title screen shows on every load that isn't a rocket landing.
// In multiplayer it leaves, just like "Leave multiplayer".
document.getElementById('back-to-title').addEventListener('click', (e) => {
  e.stopPropagation(); // don't also start the game
  if (MP) leaveMultiplayer();
  else location.reload();
});

// ---- Keep the picture the right shape when the window resizes ----
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- Multiplayer: connect and share (multiplayer.js, only downloaded in multiplayer) ----
// If anything goes wrong, multiplayerMenu shows a friendly message with a
// way back to single-player, and the rest of the game keeps running.
let multiplayer = null;
if (MP) {
  // No breaking or placing until the shared world has loaded.
  interaction.canEdit = () => {
    if (multiplayer?.ready) return true;
    hotbar.showText(multiplayer?.failed ? 'Multiplayer is offline' : 'Still joining the shared world…');
    return false;
  };
  // No placing blocks inside other players (remotePlayers.js).
  interaction.othersAt = (x, y, z) => !!multiplayer?.others.overlapsBlock(x, y, z);
  multiplayerMenu.setStatus('Connecting…', 'busy');
  import('./multiplayer.js')
    .then(({ Multiplayer }) => {
      multiplayer = new Multiplayer({ scene, camera, world, player, name: playerName(), ui: multiplayerMenu });
      multiplayer.start();
    })
    .catch((err) => {
      console.warn('Could not load multiplayer:', err);
      multiplayerMenu.showError("Couldn't load multiplayer. Check your internet connection and try again.");
    });
}

// Everything's set up: the title screen (or the landing) can show now (see index.html).
document.documentElement.classList.add('game-ready');

// ---- Game loop: runs about 60 times per second ----
let lastTime = performance.now();
function loop(now) {
  // dt = seconds since last frame. Capped so a long pause (e.g. switching
  // tabs) doesn't make the player teleport or fall through the floor.
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  world.update(player.position.x, player.position.z); // load/unload chunks, a few ms at most
  if (!cutscene.active) player.update(dt); // during a cutscene the camera is the cutscene's
  titleScreen.update(); // on the title screen, the camera looks at the black hole instead
  if (!MP) {             // (creatures and Kevin: single-player only)
    mobs.update(dt);     // after the player moves, so they react to where you are now
    kevin.update(dt);    // same for Kevin
  }
  ship.update(dt);     // blinks the light on its nose
  shipPicker?.update(); // "Press R to board" near the ramp
  if (!MP) {
    kevinBuilder.update(dt); // places his next block, if he's building something
    kevinOrders.update(dt);  // starts his next job, or waits for you to pick a spot
    kevinTalk.update(dt); // after Kevin moves, so his speech bubble follows him
  }
  multiplayer?.update(dt); // other players glide along; send where you are (multiplayer only)
  interaction.update();
  cutscene.update(dt);  // moves the rocket and the camera (only during a cutscene)
  // Ship and home clocks tick, only while you're playing or in a cutscene
  // (not paused, in the inventory or on the star map). Before dayNight,
  // which follows home time at home.
  timeSlip.update(dt, player.locked || !!cutscene.active);
  timeAnchors?.update(dt, camera); // gather on the home clock, sparkle when there's something waiting
  dayNight.update(dt); // after the player moves, so the sky is centred on the camera
  cutscene.updateSky(); // takeoff: darkens the sky (after dayNight has set its colours)
  underwater.update();  // after dayNight, which sets the haze colour every frame
  // The cylinder bend starts at the camera. Underground, its ground line
  // follows you down so nearby blocks stay cubes: it needs how deep you are
  // your eyes are under the natural ground (the terrain's height, ignoring caves, trees and builds).
  const groundAbove = world.terrain.height(Math.floor(camera.position.x), Math.floor(camera.position.z)) + 1;
  updateCurve(camera, dt, groundAbove - camera.position.y);
  cullBentChunks(world.group, camera);   // skip chunks that are off-screen (after bending)
  renderer.render(scene, camera);
  fps.update(); // after render, so it can read this frame's draw calls
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
