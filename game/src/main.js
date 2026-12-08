// main.js — the entry point: wires the match, the renderer, the input and the
// sound together and runs the frame loop. It also reads ?shot=<name>&seed=<n>
// from the URL so the entry's screenshots can pose deterministic moments.

import { SoundEngine } from './audio.js';
import { Input } from './input.js';
import { Match, PHASE } from './match.js';
import { Renderer } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const sound = new SoundEngine();
const match = new Match(sound);
const renderer = new Renderer(canvas);
const input = new Input(canvas, {
  onConfirm: () => {
    sound.ensure();
    if (match.phase === PHASE.MENU) match.startMatch();
    else if (match.phase === PHASE.FULLTIME) match.restart();
  },
  onPause: () => match.togglePause(),
  onMute: () => {
    sound.ensure();
    sound.setMuted(!sound.muted);
  },
  onRestart: () => {
    if (match.phase !== PHASE.MENU) match.restart();
  },
});

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function resize() {
  renderer.resize();
}

window.addEventListener('resize', resize);
resize();

// Screenshot mode: pose a deterministic moment instead of the menu.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const seed = Number(params.get('seed') || '1');
  applyShot(match, shot, seed);
  announce(`Striker's Green — screenshot scene ${shot}`);
  // Freeze the celebration clock so the shot is identical every render.
  if (match.phase === PHASE.GOAL) match.phaseTimer = 2.6;
}

let last = performance.now();
let announcedScore = '';

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  const intent = input.frame();
  if (match.phase === PHASE.MENU) {
    if (input.clickedStartButton()) {
      sound.ensure();
      sound.click();
      match.startMatch();
    }
  } else if (match.phase === PHASE.FULLTIME) {
    if (input.clickedPlayAgainButton()) {
      sound.ensure();
      sound.click();
      match.restart();
    }
  } else {
    // A click on the pitch is a pass toward the click; anywhere else it is ignored.
    if (intent.aimPoint && !input.clickedPitch()) intent.aimPoint = null;
    match.applyInput(intent, dt);
  }

  match.update(dt);
  renderer.draw(match, input, now);

  const scoreText = `${match.score.home}-${match.score.away} ${match.clockText()}`;
  if (scoreText !== announcedScore) {
    announcedScore = scoreText;
    announce(`Striker's Green: Azure Comets ${match.score.home}, Ember Foxes ${match.score.away}, ${match.clockText()}`);
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
