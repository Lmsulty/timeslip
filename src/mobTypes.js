// ==========================================================
//  MOB TYPES: every creature in the game, grouped by planet.
//  THEME.planet (theme.js) picks which planet's creatures appear.
//  Colours live in theme.js (THEME.mobs); everything else is here.
//
//  To add a creature: copy one, change the numbers and parts, and add its
//  colours to THEME.mobs. The logic is in mobs.js (spawning, moving,
//  hitting), mobBrains.js (behaviour) and mobModel.js (drawing).
//
//  Distances are in blocks, speeds in blocks per second, times in seconds.
//  [a, b] means "a random number between a and b".
// ==========================================================

export const MOB_TYPES = {
  home: {
    grazer: {
      name: 'Grazer',
      colors: 'grazer',        // which colour set in THEME.mobs
      brain: 'herd',           // behaviour, from mobBrains.js

      // ---- Body ----
      halfWidth: 0.65,         // collision box: 1.3 wide (square from above)...
      height: 1.4,             // ...and this tall
      health: 5,               // hits it takes

      // ---- Moving ----
      walkSpeed: 1.3,
      fleeSpeed: 4.5,
      turnSpeed: 3,            // how fast it turns (radians per second)
      jumpSpeed: 7.5,          // enough to hop up one block
      knockback: { push: 6, up: 4.5 }, // how far a hit sends it flying
      stride: 1.1,             // blocks moved per full step of the legs
      legSwing: 0.55,          // how far the legs swing (radians)

      // ---- Behaviour (used by the 'herd' brain) ----
      wanderTime: [3, 7],      // how long it walks before deciding again
      grazeTime: [2, 5],       // how long it stands eating
      idleTime: [1, 3],        // how long it stands still
      choices: { wander: 0.45, graze: 0.35, idle: 0.2 }, // how often it picks each
      fleeTime: [4, 6],        // how long it runs after being hit
      panicRadius: 10,         // herd-mates this close run too
      herdSize: [2, 4],
      herdSpread: 3,           // how far apart a herd spawns
      stayWithin: 6,           // wanders back if it gets further than this from its herd
      maxDrop: 3,              // won't walk off a drop higher than this (unless fleeing)

      // ---- What you get for defeating it ----
      // item: an item or block name (items.js / blocks.js)
      // count: [least, most], a whole number between them (both included)
      drops: [{ item: 'grazer fleece', count: [1, 2] }],

      // ---- Spawning ----
      spawn: {
        ground: 'grass',       // block name it must stand on (blocks.js)
        time: 'any',           // 'any', 'day' or 'night'
        maxCount: 16,          // most that can be around at once (times mobScale in theme.js)
        chance: 0.5,           // chance per second of trying to spawn a new herd
        minDistance: 24,       // never closer to the player than this
      },

      // ---- Looks: a list of boxes ----
      // The creature faces +z. y = 0 is the ground under its feet.
      //   size:  [width (x), height (y), length (z)]
      //   at:    centre of the box
      //   color: a colour name from its set in THEME.mobs
      //   bone:  what moves it: 'body', 'head' (dips to graze), or 'leg'
      //   leg:   for legs, which step group: legs in group 0 move together,
      //          and group 1 moves the opposite way (a "tripod" walk, like insects)
      //   glow:  true = this part glows (stays bright in the dark, see glowCritter)
      head: { pivot: [0, 0.95, 0.85], grazeDip: 0.6 }, // the head turns around its neck, here
      parts: [
        { size: [1.3, 0.75, 1.8], at: [0, 0.83, 0], color: 'body', bone: 'body' },
        { size: [1.1, 0.12, 1.5], at: [0, 0.43, 0], color: 'belly', bone: 'body' },
        { size: [0.36, 0.22, 0.36], at: [0, 1.3, -0.55], color: 'plates', bone: 'body' },
        { size: [0.4, 0.26, 0.4], at: [0, 1.32, 0], color: 'plates', bone: 'body' },
        { size: [0.36, 0.22, 0.36], at: [0, 1.3, 0.55], color: 'plates', bone: 'body' },

        { size: [0.9, 0.55, 0.6], at: [0, 0.95, 1.15], color: 'head', bone: 'head' },
        { size: [0.6, 0.32, 0.36], at: [0, 0.74, 1.52], color: 'snout', bone: 'head' },
        { size: [0.1, 0.32, 0.1], at: [-0.28, 1.36, 1.2], color: 'stalks', bone: 'head' },
        { size: [0.1, 0.32, 0.1], at: [0.28, 1.36, 1.2], color: 'stalks', bone: 'head' },
        { size: [0.18, 0.18, 0.18], at: [-0.28, 1.56, 1.2], color: 'eyes', bone: 'head' },
        { size: [0.18, 0.18, 0.18], at: [0.28, 1.56, 1.2], color: 'eyes', bone: 'head' },

        // Six legs. Each swings from its hip (the top of the leg).
        { size: [0.22, 0.5, 0.22], at: [-0.52, 0.25, 0.62], color: 'legs', bone: 'leg', leg: 0 },
        { size: [0.22, 0.5, 0.22], at: [0.52, 0.25, 0.62], color: 'legs', bone: 'leg', leg: 1 },
        { size: [0.22, 0.5, 0.22], at: [-0.52, 0.25, 0], color: 'legs', bone: 'leg', leg: 1 },
        { size: [0.22, 0.5, 0.22], at: [0.52, 0.25, 0], color: 'legs', bone: 'leg', leg: 0 },
        { size: [0.22, 0.5, 0.22], at: [-0.52, 0.25, -0.62], color: 'legs', bone: 'leg', leg: 0 },
        { size: [0.22, 0.5, 0.22], at: [0.52, 0.25, -0.62], color: 'legs', bone: 'leg', leg: 1 },
      ],
    },

    glowCritter: {
      name: 'Glow critter',
      colors: 'glowCritter',
      brain: 'shy',            // keeps its distance, runs if you get close

      // ---- Body ----
      halfWidth: 0.3,
      height: 0.8,             // fits through 1-block gaps
      health: 2,

      // ---- Moving ----
      walkSpeed: 1.6,
      fleeSpeed: 5.5,          // a bit faster than you, so it's hard to catch
      turnSpeed: 5,
      jumpSpeed: 7.5,
      knockback: { push: 5, up: 4 },
      stride: 0.45,            // small steps: its legs scurry quickly
      legSwing: 0.7,

      // ---- Behaviour (used by the 'shy' brain) ----
      wanderTime: [2, 5],
      idleTime: [1, 3],
      choices: { wander: 0.6, idle: 0.4 },
      fleeTime: [3, 5],        // how long it runs after being hit
      scaredDistance: 8,       // runs away if you come closer than this...
      safeDistance: 12,        // ...until it's this far away again
      watchDistance: 15,       // closer than this (but not scared): stops and watches you
      maxDrop: 3,
      herdSize: [1, 2],        // alone or in pairs
      herdSpread: 2,
      leaveTime: 4,            // at dawn it runs off for this long, then vanishes

      drops: [{ item: 'glow dust', count: [1, 1] }], // not when it leaves at dawn: only if you catch it

      // ---- Spawning ----
      spawn: {
        ground: 'grass',
        time: 'night',         // only comes out at night, and leaves at dawn
        maxCount: 8,
        chance: 0.6,
        minDistance: 20,
      },

      // ---- Glow (logic in mobGlow.js) ----
      // Parts marked glow: true ignore the darkness. Around each critter
      // there's also a soft halo, a pool of light on the ground, and (for the
      // nearest ones, see glowLights in theme.js) a real light.
      glow: {
        pulseSpeed: 2,         // how fast the glow gently pulses
        halo: 1.4,             // size of the soft halo around it
        pool: 3.5,             // width of the pool of light on the ground
        haloStrength: 0.35,    // how bright the halo is (0 = none)
        poolStrength: 0.35,
        light: { strength: 2.2, reach: 6 }, // the real light: brightness, and how far it reaches
      },

      // ---- Looks ----
      head: { pivot: [0, 0.45, 0.25], grazeDip: 0, alertLift: 0.3 }, // lifts its head to watch you
      parts: [
        { size: [0.5, 0.38, 0.56], at: [0, 0.37, 0], color: 'body', bone: 'body' },
        { size: [0.42, 0.1, 0.48], at: [0, 0.17, 0], color: 'glow', bone: 'body', glow: true }, // glowing belly
        { size: [0.06, 0.06, 0.3], at: [0, 0.42, -0.4], color: 'body', bone: 'body' },          // tail
        { size: [0.1, 0.1, 0.1], at: [0, 0.44, -0.58], color: 'glow', bone: 'body', glow: true }, // tail tip

        { size: [0.4, 0.34, 0.3], at: [0, 0.52, 0.38], color: 'body', bone: 'head' },
        { size: [0.14, 0.16, 0.04], at: [-0.1, 0.55, 0.54], color: 'eyes', bone: 'head' },
        { size: [0.14, 0.16, 0.04], at: [0.1, 0.55, 0.54], color: 'eyes', bone: 'head' },
        { size: [0.04, 0.04, 0.02], at: [-0.07, 0.59, 0.565], color: 'shine', bone: 'head', glow: true },
        { size: [0.04, 0.04, 0.02], at: [0.13, 0.59, 0.565], color: 'shine', bone: 'head', glow: true },
        { size: [0.03, 0.34, 0.03], at: [-0.1, 0.86, 0.36], color: 'antennae', bone: 'head' },
        { size: [0.03, 0.34, 0.03], at: [0.1, 0.86, 0.36], color: 'antennae', bone: 'head' },
        { size: [0.09, 0.09, 0.09], at: [-0.1, 1.05, 0.36], color: 'glow', bone: 'head', glow: true },
        { size: [0.09, 0.09, 0.09], at: [0.1, 1.05, 0.36], color: 'glow', bone: 'head', glow: true },

        // Four thin legs. Diagonal pairs step together (a trot).
        { size: [0.07, 0.2, 0.07], at: [-0.18, 0.1, 0.18], color: 'legs', bone: 'leg', leg: 0 },
        { size: [0.07, 0.2, 0.07], at: [0.18, 0.1, -0.18], color: 'legs', bone: 'leg', leg: 0 },
        { size: [0.07, 0.2, 0.07], at: [0.18, 0.1, 0.18], color: 'legs', bone: 'leg', leg: 1 },
        { size: [0.07, 0.2, 0.07], at: [-0.18, 0.1, -0.18], color: 'legs', bone: 'leg', leg: 1 },
      ],
    },
  },

  // ==========================================================
  //  WATER WORLD
  // ==========================================================
  water: {
    reefEel: {
      name: 'Reef eel',
      colors: 'reefEel',
      brain: 'shy',            // swims off if you get close or hit it
      kevinLine: 'seeReefEel',    // what Kevin says the first time you see one on a visit (kevinBrain.js)

      // ---- Swimming (logic in mobs.js) ----
      // Swimmers float in the sea instead of walking: no gravity while in
      // water, they keep to the middle of the water, and treat anything that
      // isn't water (land, the sea floor, the air) as a wall.
      swims: { minDepth: 2 },  // only appears where the sea is at least this many blocks deep

      // ---- Body ----
      halfWidth: 0.3,
      height: 0.36,
      health: 3,

      // ---- Moving ----
      walkSpeed: 1.4,          // swimming speed when calm...
      fleeSpeed: 4.5,          // ...and when fleeing
      turnSpeed: 2.5,
      jumpSpeed: 0,            // never hops
      knockback: { push: 4, up: 0 },
      stride: 1.6,             // blocks swum per full wave of its body
      legSwing: 0,             // no legs

      // ---- The wavy swimming motion (mobModel.js) ----
      // Each segment sways sideways a little later than the one in front, so
      // a wave runs from head to tail.
      wave: {
        spacing: 0.8,          // how far behind each segment is in the wave (bigger = more wiggles along it)
        amplitude: 0.14,       // how far the tail swings sideways, in blocks
        turn: 0.45,            // how much each segment twists with the wave (radians)
        idleSpeed: 2.2,        // keeps gently waving even when it's not swimming
      },

      // ---- Behaviour (used by the 'shy' brain) ----
      wanderTime: [3, 7],
      idleTime: [1, 3],        // hovers in place
      choices: { wander: 0.75, idle: 0.25 },
      fleeTime: [3, 5],
      scaredDistance: 5,       // swims off if you come closer than this...
      safeDistance: 9,         // ...until it's this far away again
      watchDistance: 0,        // never stops to look at you
      maxDrop: 0,
      herdSize: [1, 2],
      herdSpread: 3,

      drops: [{ item: 'eel scale', count: [1, 1] }],

      // ---- Spawning ----
      spawn: {
        ground: 'water',       // swimmers: the block they swim in
        time: 'any',
        maxCount: 6,           // REEF EEL SPAWN COUNT: most around at once (times mobScale in theme.js)
        chance: 0.5,
        minDistance: 16,
      },

      // ---- Looks ----
      // bone: 'segment' = sways with the swimming wave. segment: 0 is the
      // head end; bigger numbers are further down the body and swing more.
      head: { pivot: [0, 0.18, 1.0], grazeDip: 0 },
      parts: eelParts(),
    },
  },

  // ==========================================================
  //  LAVA PLANET
  // ==========================================================
  lava: {
    cinderGolem: {
      name: 'Cinder golem',
      colors: 'cinderGolem',
      brain: 'neutral',        // ignores you, unless you hit it: then it shoves you away
      kevinLine: 'seeCinderGolem',    // what Kevin says the first time you see one on a visit (kevinBrain.js)

      // ---- Body ----
      halfWidth: 0.6,
      height: 1.95,
      health: 8,

      // ---- Moving ----
      walkSpeed: 0.8,          // slow and heavy
      fleeSpeed: 0.8,
      turnSpeed: 1.5,
      jumpSpeed: 7.5,
      knockback: { push: 1.5, up: 2 }, // barely budges when hit
      stride: 1.3,
      legSwing: 0.35,

      // ---- Behaviour (used by the 'neutral' brain) ----
      wanderTime: [3, 6],
      idleTime: [3, 7],
      choices: { wander: 0.4, idle: 0.6 },
      maxDrop: 2,
      herdSize: [1, 1],        // always alone
      shove: {
        windup: 0.3,           // seconds it takes to turn on you after a hit
        reach: 3.5,            // you only get shoved if you're this close
        speed: 15,             // how hard (about 2.5 blocks of push)
        up: 5,                 // a little hop
        grumpyTime: 3,         // seconds it keeps glaring at you afterwards
      },

      drops: [{ item: 'cinder shard', count: [1, 1] }],

      // ---- Spawning ----
      spawn: {
        ground: 'black glass',
        time: 'any',
        maxCount: 4,           // CINDER GOLEM SPAWN COUNT: most around at once (times mobScale in theme.js)
        chance: 0.3,
        minDistance: 20,
      },

      // ---- Glow (mobGlow.js): its cracks shine at night, with a soft halo but no real light ----
      glow: {
        pulseSpeed: 1.2,       // slow, smouldering pulse
        halo: 2.4,
        pool: 3,
        haloStrength: 0.22,
        poolStrength: 0.3,
        light: null,           // no real light (keeps the game smooth)
      },

      // ---- Looks ----
      // hip: where a leg or arm swings from (if not its top).
      head: { pivot: [0, 1.55, 0.1], grazeDip: 0 },
      parts: [
        // Legs, and arms swinging the opposite way to the leg on the same side.
        { size: [0.45, 0.6, 0.5], at: [-0.3, 0.3, 0], color: 'glassDark', bone: 'leg', leg: 0 },
        { size: [0.45, 0.6, 0.5], at: [0.3, 0.3, 0], color: 'glassDark', bone: 'leg', leg: 1 },
        { size: [0.35, 0.8, 0.4], at: [-0.8, 1.0, 0], color: 'glassDark', bone: 'leg', leg: 1 },
        { size: [0.35, 0.8, 0.4], at: [0.8, 1.0, 0], color: 'glassDark', bone: 'leg', leg: 0 },

        { size: [1.0, 0.25, 0.6], at: [0, 0.72, 0], color: 'glass', bone: 'body' },  // hips
        { size: [1.2, 0.75, 0.8], at: [0, 1.2, 0], color: 'glass', bone: 'body' },   // chest
        { size: [0.4, 0.35, 0.5], at: [-0.75, 1.5, 0], color: 'sheen', bone: 'body' }, // shoulders
        { size: [0.4, 0.35, 0.5], at: [0.75, 1.5, 0], color: 'sheen', bone: 'body' },
        { size: [0.55, 0.4, 0.5], at: [0, 1.75, 0.15], color: 'glass', bone: 'head' },
        { size: [0.45, 0.06, 0.4], at: [0, 1.97, 0.15], color: 'sheen', bone: 'head' },

        // Glowing cracks (glow: true), like the ember cracks in the ground.
        { size: [0.13, 0.07, 0.04], at: [-0.13, 1.8, 0.41], color: 'core', bone: 'head', glow: true }, // eyes
        { size: [0.13, 0.07, 0.04], at: [0.13, 1.8, 0.41], color: 'core', bone: 'head', glow: true },
        { size: [0.08, 0.5, 0.04], at: [0.15, 1.22, 0.41], color: 'crack', bone: 'body', glow: true },  // chest
        { size: [0.36, 0.06, 0.04], at: [-0.06, 1.05, 0.41], color: 'crack', bone: 'body', glow: true },
        { size: [0.06, 0.28, 0.04], at: [-0.3, 1.3, 0.41], color: 'crack', bone: 'body', glow: true },
        { size: [0.04, 0.4, 0.08], at: [0.61, 1.2, 0.1], color: 'crack', bone: 'body', glow: true },    // sides
        { size: [0.04, 0.35, 0.08], at: [-0.61, 1.15, -0.15], color: 'crack', bone: 'body', glow: true },
        { size: [0.5, 0.06, 0.04], at: [0.05, 1.3, -0.41], color: 'crack', bone: 'body', glow: true },  // back
        { size: [0.06, 0.4, 0.04], at: [-0.15, 1.12, -0.41], color: 'crack', bone: 'body', glow: true },
        { size: [0.04, 0.4, 0.06], at: [-0.98, 1.0, 0.05], color: 'crack', bone: 'leg', leg: 1, hip: 1.4, glow: true }, // arms
        { size: [0.04, 0.4, 0.06], at: [0.98, 0.95, -0.05], color: 'crack', bone: 'leg', leg: 0, hip: 1.4, glow: true },
        { size: [0.06, 0.3, 0.04], at: [-0.25, 0.32, 0.26], color: 'crack', bone: 'leg', leg: 0, hip: 0.6, glow: true }, // legs
        { size: [0.06, 0.25, 0.04], at: [0.35, 0.36, 0.26], color: 'crack', bone: 'leg', leg: 1, hip: 0.6, glow: true },
      ],
    },
  },

  // ==========================================================
  //  HOARVEIL (the ice planet)
  // ==========================================================
  ice: {
    frostCrawler: {
      name: 'Frost crawler',
      colors: 'frostCrawler',
      brain: 'shy',            // scuttles about in little groups, runs if you get close
      kevinLine: 'seeFrostCrawler',    // what Kevin says the first time you see one on a visit (kevinBrain.js)

      // ---- Body ----
      halfWidth: 0.35,
      height: 0.6,
      health: 2,

      // ---- Moving ----
      walkSpeed: 2,
      fleeSpeed: 5.5,          // a bit faster than you
      turnSpeed: 6,            // quick, twitchy turns
      jumpSpeed: 7.5,
      knockback: { push: 5, up: 4 },
      stride: 0.35,            // tiny fast steps
      legSwing: 0.6,

      // ---- Behaviour (used by the 'shy' brain) ----
      wanderTime: [1.5, 3.5],
      idleTime: [0.5, 2],
      choices: { wander: 0.65, idle: 0.35 },
      fleeTime: [2, 4],
      scaredDistance: 7,       // runs if you come closer than this...
      safeDistance: 12,        // ...until it's this far away again
      watchDistance: 0,        // never stops to look at you
      stayWithin: 4,           // wanders back towards its group if it strays further than this
      maxDrop: 3,
      herdSize: [3, 4],        // little groups
      herdSpread: 2,

      drops: [{ item: 'frost crystal', count: [1, 1] }],

      // ---- Spawning ----
      spawn: {
        ground: 'snow',
        time: 'any',
        maxCount: 9,           // FROST CRAWLER SPAWN COUNT: most around at once (times mobScale in theme.js)
        chance: 0.4,
        minDistance: 20,
      },

      // ---- Glow (mobGlow.js): a faint glow like the crystal ice, no real light ----
      glow: {
        pulseSpeed: 2.5,
        halo: 1.1,
        pool: 2.2,
        haloStrength: 0.22,
        poolStrength: 0.28,
        light: null,
      },

      // ---- Looks ----
      head: { pivot: [0, 0.3, 0.32], grazeDip: 0 },
      parts: [
        { size: [0.55, 0.2, 0.7], at: [0, 0.32, 0], color: 'shell', bone: 'body' },
        { size: [0.45, 0.08, 0.6], at: [0, 0.19, 0], color: 'shellDark', bone: 'body' },
        { size: [0.36, 0.18, 0.24], at: [0, 0.3, 0.44], color: 'shellDark', bone: 'head' },
        { size: [0.06, 0.06, 0.03], at: [-0.07, 0.35, 0.565], color: 'eyes', bone: 'head' }, // four little eyes
        { size: [0.06, 0.06, 0.03], at: [0.07, 0.35, 0.565], color: 'eyes', bone: 'head' },
        { size: [0.05, 0.05, 0.03], at: [-0.14, 0.31, 0.565], color: 'eyes', bone: 'head' },
        { size: [0.05, 0.05, 0.03], at: [0.14, 0.31, 0.565], color: 'eyes', bone: 'head' },

        // Crystal spikes on its back (glow: true), like the crystal ice.
        { size: [0.1, 0.22, 0.1], at: [0, 0.52, 0.08], color: 'crystal', bone: 'body', glow: true },
        { size: [0.08, 0.16, 0.08], at: [0.15, 0.49, -0.12], color: 'crystal', bone: 'body', glow: true },
        { size: [0.08, 0.14, 0.08], at: [-0.14, 0.48, -0.04], color: 'crystal', bone: 'body', glow: true },
        { size: [0.08, 0.14, 0.08], at: [0, 0.48, -0.26], color: 'crystal', bone: 'body', glow: true },

        ...crawlerLegs(),
      ],
    },
  },
};

// The reef eel's body: a head and a chain of segments getting thinner
// towards the tail, with a fin along its back and a tail fin.
function eelParts() {
  const parts = [
    { size: [0.34, 0.3, 0.42], at: [0, 0.18, 1.0], color: 'body', bone: 'segment', segment: 0 },     // head
    { size: [0.3, 0.06, 0.36], at: [0, 0.04, 1.0], color: 'belly', bone: 'segment', segment: 0 },
    { size: [0.04, 0.07, 0.07], at: [-0.17, 0.23, 1.12], color: 'eyes', bone: 'segment', segment: 0 },
    { size: [0.04, 0.07, 0.07], at: [0.17, 0.23, 1.12], color: 'eyes', bone: 'segment', segment: 0 },
  ];
  const SEGMENTS = 7;
  for (let i = 1; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;            // 0 near the head, 1 at the tail
    const w = 0.3 - 0.16 * t;          // thinner towards the tail
    const h = 0.28 - 0.14 * t;
    const z = 1.0 - 0.36 * i;
    parts.push({ size: [w, h, 0.38], at: [0, 0.18, z], color: i % 2 ? 'body' : 'back', bone: 'segment', segment: i });
    parts.push({ size: [w * 0.8, 0.04, 0.34], at: [0, 0.18 - h / 2 - 0.01, z], color: 'belly', bone: 'segment', segment: i });
    if (i >= 2 && i <= 5) {            // fin along its back
      parts.push({ size: [0.03, 0.1, 0.34], at: [0, 0.18 + h / 2 + 0.05, z], color: 'fin', bone: 'segment', segment: i });
    }
  }
  // Tail fin, at the very end.
  parts.push({ size: [0.03, 0.3, 0.28], at: [0, 0.18, 1.0 - 0.36 * SEGMENTS - 0.3], color: 'fin', bone: 'segment', segment: SEGMENTS + 1 });
  return parts;
}

// The frost crawler's eight legs: a short "knee" sticking out sideways, then
// the leg down to the snow. Legs step in two alternating groups.
function crawlerLegs() {
  const parts = [];
  [0.25, 0.08, -0.09, -0.26].forEach((z, i) => {
    for (const side of [-1, 1]) {
      const leg = (i + (side > 0 ? 1 : 0)) % 2;
      parts.push({ size: [0.14, 0.06, 0.07], at: [side * 0.32, 0.3, z], color: 'legs', bone: 'leg', leg, hip: 0.3 });
      parts.push({ size: [0.07, 0.3, 0.07], at: [side * 0.38, 0.15, z], color: 'legs', bone: 'leg', leg });
    }
  });
  return parts;
}
