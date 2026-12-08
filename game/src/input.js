// input.js — keyboard and mouse, turned into one frame of intent.
// Movement is WASD or the arrow keys. J passes, K shoots, Shift sprints,
// Tab switches the controlled Comet, P pauses, M mutes, R restarts, Enter
// kicks off. Clicking the pitch passes toward the click; clicking the menu's
// KICK OFF button starts the match. All keys are read per-frame so a held
// key keeps moving the player and a pressed key fires exactly once.

import { PITCH, VIEW } from './config.js';

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyJ: 'pass', KeyZ: 'pass',
  KeyK: 'shoot', KeyX: 'shoot',
  KeyL: 'tackle', KeyC: 'tackle',
  Tab: 'switch',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
  Enter: 'confirm',
};

export class Input {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = hooks; // { onConfirm, onPause, onMute, onRestart }
    this.down = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, clickedPoint: null };
    this.attach(canvas);
  }

  attach(canvas) {
    window.addEventListener('keydown', (e) => {
      const action = KEYMAP[e.code];
      if (!action) return;
      if (action === 'switch') e.preventDefault();
      if (!e.repeat) this.pressed.add(action);
      this.down.add(action);
      if (action === 'confirm') this.hooks.onConfirm?.();
      if (action === 'pause') this.hooks.onPause?.();
      if (action === 'mute') this.hooks.onMute?.();
      if (action === 'restart') this.hooks.onRestart?.();
    });
    window.addEventListener('keyup', (e) => {
      const action = KEYMAP[e.code];
      if (action) this.down.delete(action);
    });
    window.addEventListener('blur', () => {
      this.down.clear();
    });
    canvas.addEventListener('mousemove', (e) => {
      const p = this.toGameCoords(e.clientX, e.clientY);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
    });
    canvas.addEventListener('click', (e) => {
      const p = this.toGameCoords(e.clientX, e.clientY);
      this.mouse.clicked = true;
      this.mouse.clickedPoint = p;
    });
    // Touch: tap the pitch to pass toward the tap.
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.touches[0];
      const p = this.toGameCoords(t.clientX, t.clientY);
      this.mouse.clicked = true;
      this.mouse.clickedPoint = p;
    }, { passive: false });
  }

  /** Window pixels -> the game's 1280x720 logical coordinates. */
  toGameCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = VIEW.width / rect.width;
    const scaleY = VIEW.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  /** One frame of intent for the match. Edge-triggered actions are consumed here. */
  frame() {
    const moveX = (this.down.has('right') ? 1 : 0) - (this.down.has('left') ? 1 : 0);
    const moveY = (this.down.has('down') ? 1 : 0) - (this.down.has('up') ? 1 : 0);
    const out = {
      moveX,
      moveY,
      sprint: this.down.has('sprint'),
      passPressed: this.pressed.has('pass') || this.mouse.clicked,
      shootPressed: this.pressed.has('shoot'),
      tacklePressed: this.pressed.has('tackle'),
      switchPressed: this.pressed.has('switch'),
      // A click aims the pass at the clicked spot, on the pitch only.
      aimPoint: this.mouse.clicked && this.mouse.clickedPoint ? this.mouse.clickedPoint : null,
    };
    this.pressed.clear();
    this.mouse.clicked = false;
    return out;
  }

  /** True when the last click landed inside the menu's KICK OFF button. */
  clickedStartButton() {
    const p = this.mouse.clickedPoint;
    if (!p) return false;
    return p.x >= VIEW.width / 2 - 130 && p.x <= VIEW.width / 2 + 130 && p.y >= 540 && p.y <= 596;
  }

  clickedPlayAgainButton() {
    const p = this.mouse.clickedPoint;
    if (!p) return false;
    return p.x >= VIEW.width / 2 - 130 && p.x <= VIEW.width / 2 + 130 && p.y >= 460 && p.y <= 516;
  }

  /** True when the last click landed on the pitch (not the scoreboard bar). */
  clickedPitch() {
    const p = this.mouse.clickedPoint;
    if (!p) return false;
    return p.y > PITCH.y - 10 && p.y < PITCH.y + PITCH.height + 30;
  }
}
