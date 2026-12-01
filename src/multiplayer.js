import { createClient } from '@supabase/supabase-js';
import { BLOCK, BLOCK_TYPES } from './blocks.js';
import { RemotePlayers } from './remotePlayers.js';
import { multiplayerPlanet } from './mode.js';

// ==========================================================
//  MULTIPLAYER: the network side (only downloaded once you join)
//
//  Uses Supabase Realtime on the project in .env (the public anon key only):
//    Presence   who's here, and their names
//    Broadcast  "move":   your position, up to 10 times a second while you move
//               "blocks": blocks you broke or placed, sent straight away
//  Plus one database table, mp_blocks (supabase/multiplayer.sql), holding
//  every block anyone has changed, so someone joining later sees them too.
//
//  Every planet is its own room: its own channel ("world-home") and its own
//  rows in the table. The room's planet comes from multiplayerPlanet() in
//  mode.js, the only place that decides it.
//
//  Joining, step by step:
//    1. connect to the live channel (block changes that arrive now are held)
//    2. load every changed block from the table and apply them
//    3. apply the held changes on top, so nothing is missed in between
//    4. ready: you can break and place blocks
// ==========================================================

const TABLE = 'mp_blocks';
const SEND_EVERY = 0.1;         // seconds between position updates while moving (10 a second)
const STILL_EVERY = 2;          // standing still: a small "still here" this often
const SAVE_EVERY = 0.3;         // seconds between saving changed blocks to the table
const CONNECT_TIMEOUT_MS = 10000;
const PAGE_SIZE = 1000;         // the table hands out at most this many rows per request
const MAX_BLOCKS_PER_MESSAGE = 200;

// Is this a block someone may set? (Checked on everything that arrives, so a
// broken or made-up message can't put anything odd into your world.)
function isValidBlock(x, y, z, id) {
  return Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z) &&
    Math.abs(x) < 100000 && Math.abs(z) < 100000 && y >= 0 && y < 96 &&
    Number.isInteger(id) && id >= 0 && id < BLOCK_TYPES.length &&
    id !== BLOCK.SHIP_HULL && id !== BLOCK.CORE;
}

const round = (n, places) => Math.round(n * 10 ** places) / 10 ** places;

export class Multiplayer {
  // ui: the menu side (multiplayerMenu.js): setStatus() and showError().
  constructor({ scene, camera, world, player, name, ui }) {
    this.world = world;
    this.player = player;
    this.name = name;
    this.ui = ui;
    this.planet = multiplayerPlanet();
    this.id = crypto.randomUUID(); // this tab, for this visit
    this.others = new RemotePlayers(scene, camera);

    this.ready = false;      // the shared world has loaded: blocks can be changed
    this.failed = false;
    this.connected = false;
    this.held = [];          // block changes that arrived before the world loaded
    this.applying = false;   // true while applying someone else's change (so it isn't sent back)
    this.outgoing = [];      // your changes, waiting for the next "blocks" message
    this.unsaved = new Map(); // your changes, waiting to be saved to the table ("x,y,z" -> row)
    this.saving = false;
    this.saveTimer = 0;
    this.sendTimer = 0;
    this.lastSent = null;    // the position last sent
    this.sinceSent = 0;

    // Every block you change (and nothing else) is shared.
    world.onChange((x, y, z, oldId, newId) => {
      if (this.applying || !this.ready) return;
      this.outgoing.push([x, y, z, newId]);
      this.unsaved.set(`${x},${y},${z}`, { planet: this.planet, x, y, z, block: newId });
    });

    // Closing the tab: save what's left and say goodbye.
    window.addEventListener('pagehide', () => {
      this.flushBlocks();
      this.saveBlocks();
      if (this.channel) this.supabase.removeChannel(this.channel);
    });
  }

  // ---- Connecting ----

  start() {
    const url = import.meta.env.VITE_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) {
      this.fail("Multiplayer isn't set up on this copy of the game.");
      return;
    }
    this.ui.setStatus('Connecting…', 'busy');
    try {
      this.supabase = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false }, // no logins: the anon key only
      });
    } catch (err) {
      this.fail("Couldn't connect to multiplayer.", err);
      return;
    }

    const channel = this.channel = this.supabase.channel(`world-${this.planet}`, {
      config: {
        broadcast: { self: false },       // don't hear our own messages
        presence: { key: this.id },
      },
    });
    channel.on('broadcast', { event: 'move' }, ({ payload }) => this.receiveMove(payload));
    channel.on('broadcast', { event: 'blocks' }, ({ payload }) => this.receiveBlocks(payload));
    channel.on('presence', { event: 'sync' }, () => this.presenceChanged());
    channel.on('presence', { event: 'join' }, () => { this.lastSent = null; }); // say where we are, straight away

    this.timeout = setTimeout(() => {
      if (!this.ready) this.fail("Couldn't connect to multiplayer (it took too long).");
    }, CONNECT_TIMEOUT_MS);

    channel.subscribe((status, err) => {
      if (this.failed) return;
      if (status === 'SUBSCRIBED') this.joined();
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        this.connected = false;
        if (!this.ready) this.fail("Couldn't connect to multiplayer.", err);
        else this.ui.setStatus('Reconnecting…', 'busy'); // Supabase keeps retrying by itself
      }
    });
  }

  // Connected (the first time, or again after the connection dropped).
  async joined() {
    this.connected = true;
    this.lastSent = null;
    try {
      await this.channel.track({ name: this.name });
      // Load the shared world. Again after a reconnect too, to catch up on
      // anything changed while we were cut off.
      await this.loadWorld();
    } catch (err) {
      if (!this.ready) {
        this.fail("Couldn't load the shared world. (Has the multiplayer table been set up in Supabase?)", err);
      } else {
        console.warn('Multiplayer: could not catch up after reconnecting:', err);
      }
      return;
    }
    if (this.failed) return;
    clearTimeout(this.timeout);
    this.ready = true;
    this.presenceChanged();
  }

  // Every changed block in this planet's room, from the table.
  async loadWorld() {
    const rows = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await this.supabase.from(TABLE)
        .select('x,y,z,block')
        .eq('planet', this.planet)
        .order('x').order('y').order('z') // a fixed order, so the pages don't overlap
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < PAGE_SIZE) break;
    }
    if (this.failed) return;
    // The table first, then anything that arrived live while it loaded (newer).
    // (Skipping your own changes that aren't saved yet: after a reconnect,
    // the table can be older than what you just did.)
    const fromTable = rows.filter((r) => !this.unsaved.has(`${r.x},${r.y},${r.z}`));
    this.applyBlocks(fromTable.map((r) => [r.x, r.y, r.z, r.block]), true);
    const held = this.held;
    this.held = [];
    this.applyBlocks(held, true);
  }

  // Something went wrong while joining: stop, and tell the player kindly.
  fail(message, err) {
    if (this.failed) return;
    if (err) console.warn('Multiplayer:', err);
    this.failed = true;
    this.ready = false;
    clearTimeout(this.timeout);
    if (this.channel) this.supabase.removeChannel(this.channel);
    this.others.clear();
    this.ui.showError(message);
  }

  // ---- Who's here ----

  presenceChanged() {
    if (!this.channel) return;
    const state = this.channel.presenceState(); // { id: [ { name }, ... ], ... }
    const list = [];
    for (const [id, entries] of Object.entries(state)) {
      if (id === this.id) continue;
      list.push({ id, name: String(entries[0]?.name ?? 'Traveller').slice(0, 16) });
    }
    this.others.setAll(list);
    if (!this.ready) return;
    const n = list.length;
    this.ui.setStatus(n === 0 ? 'Online · just you so far' : `Online · ${n + 1} explorers here`, 'online');
  }

  // ---- Blocks ----

  receiveBlocks(payload) {
    const list = Array.isArray(payload?.b) ? payload.b : [];
    if (!this.ready) this.held.push(...list); // the world isn't loaded yet: keep them for after
    else this.applyBlocks(list, false);
  }

  // Apply other people's block changes. soon = redraw over the next few
  // frames (a big batch), instead of right away.
  applyBlocks(list, soon) {
    this.applying = true;
    try {
      for (const change of list) {
        if (!Array.isArray(change)) continue;
        const [x, y, z, id] = change;
        if (isValidBlock(x, y, z, id)) this.world.applyRemoteBlock(x, y, z, id, soon);
      }
    } finally {
      this.applying = false;
    }
  }

  // Send your changes to everyone in the room (from update(), so several
  // changes in one moment go in one message).
  flushBlocks() {
    if (!this.outgoing.length || !this.connected) return;
    while (this.outgoing.length) {
      const b = this.outgoing.splice(0, MAX_BLOCKS_PER_MESSAGE);
      this.channel.send({ type: 'broadcast', event: 'blocks', payload: { b } });
    }
  }

  // Save your changes to the table, so people joining later see them.
  async saveBlocks() {
    if (this.saving || !this.unsaved.size || !this.supabase) return;
    const rows = [...this.unsaved.values()].slice(0, 500);
    for (const row of rows) this.unsaved.delete(`${row.x},${row.y},${row.z}`);
    this.saving = true;
    try {
      const { error } = await this.supabase.from(TABLE).upsert(rows, { onConflict: 'planet,x,y,z' });
      if (error) throw error;
    } catch (err) {
      console.warn('Multiplayer: could not save block changes (will try again):', err);
      // Put them back for the next try, unless that block has changed again since.
      for (const row of rows) {
        const key = `${row.x},${row.y},${row.z}`;
        if (!this.unsaved.has(key)) this.unsaved.set(key, row);
      }
      this.saveTimer = -2; // wait a little longer before trying again
    } finally {
      this.saving = false;
    }
  }

  // ---- Positions ----

  receiveMove(p) {
    if (!p || typeof p.id !== 'string' || p.id === this.id) return;
    const nums = [p.x, p.y, p.z, p.yaw, p.pitch];
    if (!nums.every(Number.isFinite)) return;
    this.others.move(p.id, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch });
  }

  sendPosition(dt) {
    this.sendTimer += dt;
    this.sinceSent += dt;
    if (this.sendTimer < SEND_EVERY) return;
    this.sendTimer = 0;
    const me = this.player;
    const now = {
      id: this.id,
      x: round(me.position.x, 2), y: round(me.position.y, 2), z: round(me.position.z, 2),
      yaw: round(me.yaw, 3), pitch: round(me.pitch, 3),
    };
    const last = this.lastSent;
    const moved = !last || now.x !== last.x || now.y !== last.y || now.z !== last.z ||
      now.yaw !== last.yaw || now.pitch !== last.pitch;
    if (!moved && this.sinceSent < STILL_EVERY) return; // nothing new: stay quiet
    this.channel.send({ type: 'broadcast', event: 'move', payload: now });
    this.lastSent = now;
    this.sinceSent = 0;
  }

  // ---- Every frame ----
  update(dt) {
    this.others.update(dt);
    if (!this.ready || !this.connected) return;
    this.sendPosition(dt);
    this.flushBlocks();
    this.saveTimer += dt;
    if (this.saveTimer >= SAVE_EVERY) {
      this.saveTimer = 0;
      this.saveBlocks();
    }
  }
}
