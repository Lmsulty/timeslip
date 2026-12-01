import './multiplayer.css';
import { IS_MULTIPLAYER, enterMultiplayer, leaveMultiplayer, savedName, MAX_NAME_LENGTH } from './mode.js';

// ==========================================================
//  MULTIPLAYER: the menu side (buttons, status, the "couldn't connect" box)
//
//  Single-player title screen: a name box and "Join multiplayer", under Play.
//  In multiplayer: the connection status (in the menu, and a small badge at
//  the top of the screen while playing), and "Leave multiplayer".
//  Looks: multiplayer.css. The network side: multiplayer.js.
// ==========================================================

export class MultiplayerMenu {
  constructor() {
    // CSS uses this to show the right buttons and hide single-player-only things.
    document.documentElement.classList.toggle('multiplayer', IS_MULTIPLAYER);

    const nameBox = document.getElementById('mp-name');
    nameBox.maxLength = MAX_NAME_LENGTH;
    nameBox.value = savedName();
    const join = () => {
      if (!enterMultiplayer(nameBox.value)) this.showError("Couldn't switch to multiplayer in this browser.");
    };
    document.getElementById('mp-join').addEventListener('click', (e) => {
      e.stopPropagation();
      join();
    });
    // Typing a name: keep the keys to the box (not the game), Enter joins.
    nameBox.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Enter' || e.code === 'NumpadEnter') join();
    });
    nameBox.addEventListener('click', (e) => e.stopPropagation());

    document.getElementById('mp-leave').addEventListener('click', (e) => {
      e.stopPropagation();
      leaveMultiplayer();
    });

    this.statusText = document.getElementById('mp-status-text');
    this.badge = document.createElement('div');
    this.badge.id = 'mp-badge';
    document.body.appendChild(this.badge);
  }

  // kind: 'busy' (connecting), 'online' or 'error'. Shown in the menu and the badge.
  setStatus(text, kind) {
    for (const el of [this.statusText, this.badge]) {
      el.textContent = text;
      el.dataset.kind = kind;
    }
  }

  // Joining didn't work: a friendly box with a way back to single-player.
  showError(message) {
    this.setStatus('Offline', 'error');
    document.exitPointerLock?.(); // free the mouse so the button can be clicked
    if (this.errorBox) return;
    const box = this.errorBox = document.createElement('div');
    box.id = 'mp-error';
    box.innerHTML = `
      <div class="mp-error-card">
        <h2>Couldn't join multiplayer</h2>
        <p></p>
        <p class="mp-error-hint">Your single-player game hasn't been touched.</p>
        <button type="button">Back to the title screen</button>
      </div>`;
    box.querySelector('p').textContent = message; // textContent: shown as plain text
    box.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      leaveMultiplayer();
    });
    document.body.appendChild(box);
  }
}
