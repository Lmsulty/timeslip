import * as THREE from 'three';
import { pickLine } from './kevinBrain.js';
import { speakingTime } from './kevinVoice.js';
import { BLOCK } from './blocks.js';

// Kevin talking: decides WHEN he says something on his own, and makes him
// say it (speech bubble + voice + moving mouth, all at once).
//
// He's "speak when spoken to": he mostly talks when you talk to him (chat,
// building jobs) or at big moments. On his own he speaks up when:
//   Always (each with its own cooldown, if any):
//   - you start playing (hello)
//   - you stare at the black hole for a couple of seconds
//   - you hit him (more annoyed the more you do it; cuts in if he's talking)
//   - you first see one of this planet's creatures (once per creature per
//     visit; waits until he's quiet, never cuts in)
//   - you craft your very first Time anchor (once ever; waits until you've
//     closed the inventory and he's quiet, never cuts in)
//   - back home after a trip: what happened while you were away (your Time
//     anchors gathered things, or the place overgrew). Once per trip, a few
//     seconds after his landing line, when he's quiet; never cuts in.
//   Only if he's been quiet for QUIET_GAP, and each with its own cooldown too:
//   - he falls behind and teleports to you
//   - you fall out of the bottom of the world
//   - the sun sets, or comes up (only sometimes)
//   - nothing has happened for ages (a rare idle remark)
// Rocket, time slip, chat and building lines come from other files and
// always play. He only speaks up while you're playing (not paused or in a menu).
//
// What he says comes from the offline brain (kevinBrain.js).
// say() is also how the chat (kevinChat.js) makes him say his replies.
//
// Lines never overlap. Some (chat replies, a job going wrong) cut in straight
// away. Others wait until he's finished the current line (and are dropped if
// they'd be stale by then). Gameplay remarks are simply skipped if he's busy. If you can't see his speech bubble, the line
// also shows as a caption at the bottom of the screen (kevinCaption.js).

// ==========================================================
//  HOW CHATTY KEVIN IS: tweak these.
// ==========================================================
// The overall rule: after he finishes ANY line, he stays quiet for at least
// this many seconds before saying something on his own (idle remarks, hits,
// teleports, falls, sunset/sunrise). Hello, being hit, the black hole, the
// rocket, time slip warnings, first sight of a creature, the first Time
// anchor, chat replies and building lines ignore this rule.
const QUIET_GAP = 60;

const IDLE_CHATTER = true;        // false = no idle remarks at all
const IDLE_EVERY = [180, 300];    // seconds between idle remarks (random, 3 to 5 minutes)
const DAY_NIGHT_CHANCE = 0.25;    // chance he mentions sunset/sunrise (0 = never, 1 = every time)
const HIT_COOLDOWN = 8;           // seconds before he'll comment on being hit again (ignores QUIET_GAP)
const TELEPORT_COOLDOWN = 180;    // seconds before he'll comment on catching up with you again
const FELL_COOLDOWN = 60;         // seconds before he'll comment on you falling out of the world again
const HOME_NEWS_GAP = 4;          // seconds after his landing line before the home news
const HOME_NEWS_MIN_ITEMS = 2;    // the anchor news needs at least this many items gathered
// ==========================================================

const HELLO_DELAY = 2.5;          // seconds after you first start playing
const STARE_TIME = 2;             // seconds of staring at the black hole before he comments
const STARE_ANGLE = 0.97;         // how close to dead-centre counts as staring (1 = exactly)
const BLACK_HOLE_COOLDOWN = 180;  // seconds before he'll comment on it again
const SIGHT_DISTANCE = 18;        // a creature this close (in blocks)...
const SIGHT_ANGLE = 0.6;          // ...and roughly in front of you (1 = dead centre) counts as "seen"
const SIGHT_EVERY = 0.5;          // seconds between checks for creatures in view
const NIGHT_FROM = 20;            // hour the night starts...
const NIGHT_UNTIL = 6;            // ...and ends (same as mobs.js)
const MAX_WAIT = 6;               // a line waiting its turn is dropped if it waits longer than this
const EVENT_MEMORY = 180;         // seconds he remembers recent events for (sent with chat messages)
const EVENT_COUNT = 5;            // ...and at most this many

// Remembered in the browser once he's said his Time anchor line, so it's
// only ever said once (forgotten by "Reset everything").
const ANCHOR_LINE_KEY = 'voxelgame.kevinSaidTimeAnchor';
function saidAnchorLine() {
  try {
    return localStorage.getItem(ANCHOR_LINE_KEY) === '1';
  } catch {
    return false;
  }
}
export function forgetAnchorLine() {
  try {
    localStorage.removeItem(ANCHOR_LINE_KEY);
  } catch (err) {
    console.warn('Could not reset Kevin\'s Time anchor line:', err);
  }
}

const look = new THREE.Vector3();
const toMob = new THREE.Vector3();

function randomBetween([a, b]) {
  return a + Math.random() * (b - a);
}

export class KevinTalk {
  constructor(kevin, player, dayNight, camera, bubble, caption, voice) {
    this.kevin = kevin;
    this.player = player;
    this.dayNight = dayNight;
    this.camera = camera;
    this.bubble = bubble;
    this.caption = caption;
    this.voice = voice;
    this.waiting = null;     // a line waiting for him to finish the current one: { line, age }
    // Where the black hole is in the sky (it never moves, see dayNight.js).
    this.blackHole = dayNight.dome.material.uniforms.holeDirection.value;

    this.saidHello = false;
    this.helloTimer = HELLO_DELAY;
    this.idleTimer = randomBetween(IDLE_EVERY);
    this.sinceSpoke = 0;     // seconds since he last said anything
    this.speaking = false;
    this.lineNumber = 0;     // counts lines, so an old line finishing doesn't end a newer one
    this.cooldowns = {};     // seconds left before each kind of gameplay remark can play again
    this.stare = 0;
    this.blackHoleCooldown = 0;
    this.wasNight = this.isNight();
    this.falls = player.falls;
    this.clock = 0;
    this.events = [];        // recent happenings, for the chat's game context: [{ text, key, time }]
    this.mobs = null;        // the creatures (mobs.js), set with watchCreatures()
    this.seenTypes = new Set(); // creature types already remarked on this visit
    this.sightTimer = SIGHT_EVERY;
    this.anchorLinePending = false; // you crafted your first Time anchor: he'll say so when he can
    this.newsPending = null;  // home news after a trip, waiting for him to be free: { kind, count }
  }

  // Back home after a trip (main.js): what happened at home meanwhile.
  // gathered = items the Time anchors gathered, grown = blocks of overgrowth,
  // aged = blocks of your builds that weathered (overgrowth.js). One line
  // covering all of it, said once, when he's free. Nothing happened = nothing said.
  homeNews(gathered, grown, aged = 0) {
    const busy = gathered >= HOME_NEWS_MIN_ITEMS;
    const wild = grown > 0;
    const old = aged > 0;
    let kind = null;
    if (busy && old) kind = 'homeAnchorAgedNews';
    else if (busy && wild) kind = 'homeBothNews';
    else if (busy) kind = 'homeAnchorNews';
    else if (old && wild) kind = 'homeWildAgedNews';
    else if (old) kind = 'homeAgedNews';
    else if (wild) kind = 'homeWildNews';
    if (kind) this.newsPending = { kind, count: gathered, busy, wild, old };
  }

  // You crafted something (craftingPanel.js). The first Time anchor ever gets
  // a line, once you're back playing and he's quiet.
  crafted(id) {
    if (id === BLOCK.TIME_ANCHOR && !saidAnchorLine()) this.anchorLinePending = true;
  }

  // Let him notice creatures (mobs.js), so he remarks the first time you see each kind.
  watchCreatures(mobs) {
    this.mobs = mobs;
  }

  // The first time a creature with a `kevinLine` (mobTypes.js) is near you
  // and in front of you, he says that line. Once per kind per visit (a visit
  // = until the page reloads, which travelling does). Only when he's quiet:
  // if he's busy, it simply tries again on the next check.
  checkCreatureSightings(dt, playing) {
    this.sightTimer -= dt;
    if (!this.mobs || this.sightTimer > 0) return;
    this.sightTimer = SIGHT_EVERY;
    if (!playing || this.speaking || this.waiting) return;
    const eye = this.camera.position;
    this.camera.getWorldDirection(look);
    for (const mob of this.mobs.list) {
      const type = mob.type;
      if (!type.kevinLine || mob.dying || this.seenTypes.has(type)) continue;
      toMob.set(mob.position.x - eye.x, mob.position.y + mob.height / 2 - eye.y, mob.position.z - eye.z);
      const distance = toMob.length();
      if (distance > SIGHT_DISTANCE || toMob.dot(look) < SIGHT_ANGLE * distance) continue;
      this.seenTypes.add(type);
      this.note(`the player saw a ${type.name.toLowerCase()} for the first time`);
      this.say(pickLine(type.kevinLine), { interrupt: false });
      return;
    }
  }

  // Remember something that happened (for chat replies, see kevinChat.js).
  // A note with the same `key` as the last one replaces it (e.g. a hit streak).
  note(text, key = text) {
    const last = this.events[this.events.length - 1];
    if (last?.key === key) this.events.pop();
    this.events.push({ text, key, time: this.clock });
    if (this.events.length > EVENT_COUNT) this.events.shift();
  }

  // The recent events as one line, e.g. "night fell; the player hit Kevin 3 times in a row".
  recentEventsText() {
    return this.events
      .filter((e) => this.clock - e.time < EVENT_MEMORY)
      .map((e) => e.text)
      .join('; ');
  }

  // Say a line: { text, mood } (from kevinBrain.js, or later the server).
  // interrupt = true: cut off whatever he's saying.
  // interrupt = false: if he's already talking, wait until he's finished
  // (only the newest waiting line is kept).
  // Returns true if he said it or it's waiting its turn.
  say(line, { interrupt = true } = {}) {
    if (!interrupt && this.speaking) {
      this.waiting = { line, age: 0 };
      return true;
    }
    if (interrupt) this.waiting = null; // something more important came up
    const { text, mood } = line;
    const number = ++this.lineNumber;
    this.speaking = true;
    this.kevin.talking = true;
    this.sinceSpoke = 0;
    const time = speakingTime(text);
    if (mood === 'annoyed') this.kevin.annoyedTimer = Math.max(this.kevin.annoyedTimer, time + 1);
    this.bubble.show(text, time);
    this.voice.speak(text, () => {
      if (number !== this.lineNumber) return; // a newer line has taken over
      this.speaking = false;
      this.kevin.talking = false;
    });
    return true;
  }

  // A remark from normal gameplay (teleport, fall, sunset, idle): only
  // if he's been quiet for QUIET_GAP and this kind's own cooldown is over.
  // Returns true if he said it.
  remark(kind, line, cooldown, options) {
    if (this.speaking || this.waiting || this.sinceSpoke < QUIET_GAP) return false;
    if ((this.cooldowns[kind] ?? 0) > 0) return false;
    this.cooldowns[kind] = cooldown;
    return this.say(line, options);
  }

  isNight() {
    const hour = this.dayNight.hour;
    return hour >= NIGHT_FROM || hour < NIGHT_UNTIL;
  }

  // ---- Every frame (after Kevin has moved) ----

  update(dt) {
    const playing = this.player.locked;
    this.clock += dt;
    // Counts from when he stops talking, so a long line doesn't eat into the quiet time.
    this.sinceSpoke = this.speaking ? 0 : this.sinceSpoke + dt;
    for (const kind in this.cooldowns) this.cooldowns[kind] -= dt;
    this.blackHoleCooldown -= dt;
    this.bubble.update(dt, this.kevin.headPoint, this.camera);
    this.caption.update(this.bubble);

    // A line waiting its turn: say it once he's finished (unless it's gone stale).
    if (this.waiting) {
      this.waiting.age += dt;
      if (this.waiting.age > MAX_WAIT) this.waiting = null;
      else if (!this.speaking) {
        const { line } = this.waiting;
        this.waiting = null;
        this.say(line);
      }
    }

    // Hello, a moment after you first start playing.
    if (!this.saidHello && playing) {
      this.helloTimer -= dt;
      if (this.helloTimer <= 0) {
        this.saidHello = true;
        this.say(pickLine('hello'), { interrupt: false });
      }
    }

    // Things that happened to Kevin (kevin.js).
    for (const event of this.kevin.takeEvents()) {
      if (event === 'hit') {
        const streak = this.kevin.hitStreak;
        this.note(streak > 1 ? `the player hit Kevin ${streak} times in a row` : 'the player hit Kevin', 'hit');
        // Hits always get a reaction (cutting in if he's talking), just not every single punch.
        if ((this.cooldowns.hit ?? 0) <= 0) {
          this.cooldowns.hit = HIT_COOLDOWN;
          this.say(streak >= 3 ? pickLine('hitStreak', streak) : pickLine('hit'));
        }
      } else if (event === 'teleport') {
        this.note('Kevin fell behind and teleported back to the player');
        this.remark('teleport', pickLine('teleport'), TELEPORT_COOLDOWN);
      }
    }

    // You fell out of the world (player.js counts it).
    if (this.player.falls !== this.falls) {
      this.falls = this.player.falls;
      this.note('the player fell out of the bottom of the world');
      this.remark('fell', pickLine('fell'), FELL_COOLDOWN);
    }

    // Sunset and sunrise.
    const night = this.isNight();
    if (night !== this.wasNight) {
      this.wasNight = night;
      this.note(night ? 'night fell' : 'the sun came up');
      // Only sometimes (DAY_NIGHT_CHANCE), and only if he's been quiet a while.
      if (playing && Math.random() < DAY_NIGHT_CHANCE) this.remark('dayNight', pickLine(night ? 'nightfall' : 'dawn'), 0);
    }

    // Staring at the black hole.
    const staring = playing && this.camera.getWorldDirection(look).dot(this.blackHole) > STARE_ANGLE;
    this.stare = staring ? this.stare + dt : 0;
    if (this.stare > STARE_TIME && this.blackHoleCooldown <= 0) {
      this.note('the player stared at the black hole');
      if (this.say(pickLine('blackHole'), { interrupt: false })) this.blackHoleCooldown = BLACK_HOLE_COOLDOWN;
    }

    // The first time you see each of this planet's creatures.
    this.checkCreatureSightings(dt, playing);

    // Your first Time anchor (crafted in the inventory, so he waits until you're playing again).
    if (this.anchorLinePending && playing && !this.speaking && !this.waiting) {
      this.anchorLinePending = false;
      try {
        localStorage.setItem(ANCHOR_LINE_KEY, '1');
      } catch (err) {
        console.warn('Could not remember Kevin\'s Time anchor line:', err);
      }
      this.note('the player crafted their first Time anchor');
      this.say(pickLine('timeAnchor'), { interrupt: false });
    }

    // Home news after a trip (once his landing line has finished).
    if (this.newsPending && playing && !this.speaking && !this.waiting && this.sinceSpoke >= HOME_NEWS_GAP) {
      const { kind, count, busy, wild, old } = this.newsPending;
      this.newsPending = null;
      const happened = [];
      if (busy) happened.push(`the player's Time anchors gathered ${count} things`);
      if (wild) happened.push('home overgrew');
      if (old) happened.push('some of the player\'s builds weathered and cracked with age');
      this.note(`while the player was away, ${happened.join(', and ')}`);
      this.say(pickLine(kind, count), { interrupt: false });
    }

        // Once in a long while, an idle remark (night has its own). Switch off with IDLE_CHATTER.
    if (IDLE_CHATTER && playing) {
      this.idleTimer -= dt;
      if (this.idleTimer <= 0 && this.remark('idle', pickLine(night ? 'idleNight' : 'idle'), 0)) {
        this.idleTimer = randomBetween(IDLE_EVERY);
      }
    }
  }
}
