// ==========================================================
//  SINGLE-PLAYER OR MULTIPLAYER?
//
//  "Join multiplayer" on the title screen marks THIS browser tab as a
//  multiplayer tab and reloads the page. The mark lives in sessionStorage,
//  which belongs to one tab only: a refresh keeps you in multiplayer,
//  closing the tab forgets it, and other tabs carry on in single-player.
//  "Leave multiplayer" removes the mark and reloads.
//
//  This file is tiny on purpose and imports nothing, so theme.js (which runs
//  before everything else) can use it. All the actual network code is in
//  multiplayer.js, which is only downloaded once you join.
// ==========================================================

const MODE_KEY = 'voxelgame.multiplayer';   // sessionStorage: '1' = this tab is in multiplayer
const NAME_KEY = 'voxelgame.mp.name';        // localStorage: the name you typed last time
export const MAX_NAME_LENGTH = 16;

function readMode() {
  try {
    return sessionStorage.getItem(MODE_KEY) === '1';
  } catch {
    return false; // storage blocked: just play single-player
  }
}

// true while this tab is in multiplayer. Decided once, as the page loads.
export const IS_MULTIPLAYER = readMode();

// ---- Which planet's room are we in? ----
// Each planet will be its own room: its own live channel and its own rows
// in the database table. For now multiplayer is always on home.
// (Later: return the planet you flew to instead, and let the rocket work
// in multiplayer. Everything else already follows this one function.)
export function multiplayerPlanet() {
  return 'home';
}

// Join: remember the name, mark this tab, reload into multiplayer.
export function enterMultiplayer(name) {
  try {
    saveName(name);
    sessionStorage.setItem(MODE_KEY, '1');
  } catch (err) {
    console.warn('Could not switch to multiplayer:', err);
    return false; // without the mark the reload would just be single-player again
  }
  location.reload();
  return true;
}

// Leave: unmark this tab and reload into normal single-player.
export function leaveMultiplayer() {
  try {
    sessionStorage.removeItem(MODE_KEY);
  } catch (err) {
    console.warn('Could not leave multiplayer:', err);
  }
  location.reload();
}

// ---- Your name in multiplayer ----

// Tidy a typed name: no spaces at the ends, not too long.
export function cleanName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
}

// The name you typed last time ('' if none).
export function savedName() {
  try {
    return cleanName(localStorage.getItem(NAME_KEY));
  } catch {
    return '';
  }
}

function saveName(name) {
  const clean = cleanName(name);
  if (clean) localStorage.setItem(NAME_KEY, clean);
  else localStorage.removeItem(NAME_KEY);
}

// Your name for this visit: the saved one, or "Traveller ###" if it's empty.
export function playerName() {
  return savedName() || `Traveller ${Math.floor(100 + Math.random() * 900)}`;
}
