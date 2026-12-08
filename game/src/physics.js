// physics.js — the ball and the players as moving circles on the pitch.
// The ball has velocity and friction, bounces off the goal posts, and is
// dribbled by whoever owns it; a shot or pass gives it a fresh velocity.
// No offside rule: 5-a-side street rules, the way the game is meant to be played.

import { BALL, PITCH, PLAYER } from './config.js';

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

/** A tiny deterministic RNG so screenshot setups are reproducible. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Ball {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.owner = null; // the player dribbling it, or null while it travels
    this.lastTouch = null;
    this.spin = 0;
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.owner = null;
    this.lastTouch = null;
    this.spin = 0;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  kick(angle, speed, kicker) {
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.owner = null;
    this.lastTouch = kicker ?? this.lastTouch;
    this.spin = (Math.random() - 0.5) * 6;
  }

  /** One physics step: friction, post bounces, pitch bounds. Returns events. */
  step(dt, onBounce) {
    const events = [];
    if (this.owner) {
      // Dribbled: the ball rides just ahead of its owner's feet.
      const o = this.owner;
      this.x = o.x + Math.cos(o.facing) * (PLAYER.radius + BALL.radius + 2);
      this.y = o.y + Math.sin(o.facing) * (PLAYER.radius + BALL.radius + 2);
      this.vx = 0;
      this.vy = 0;
      return events;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const f = Math.pow(BALL.friction, dt * 60);
    this.vx *= f;
    this.vy *= f;
    if (this.speed < BALL.stopSpeed) {
      this.vx = 0;
      this.vy = 0;
    }
    // Bounce off the top and bottom touchlines.
    if (this.y < PITCH.y + BALL.radius) {
      this.y = PITCH.y + BALL.radius;
      this.vy = Math.abs(this.vy) * 0.55;
      events.push('bounce');
    } else if (this.y > PITCH.y + PITCH.height - BALL.radius) {
      this.y = PITCH.y + PITCH.height - BALL.radius;
      this.vy = -Math.abs(this.vy) * 0.55;
      events.push('bounce');
    }
    // Bounce off the goal posts (four small circles at the mouth of each goal).
    for (const post of goalPosts()) {
      const d = distance(this.x, this.y, post.x, post.y);
      if (d < BALL.radius + 4 && d > 0.01) {
        const nx = (this.x - post.x) / d;
        const ny = (this.y - post.y) / d;
        const dot = this.vx * nx + this.vy * ny;
        if (dot < 0) {
          this.vx -= 2 * dot * nx;
          this.vy -= 2 * dot * ny;
          this.vx *= 0.8;
          this.vy *= 0.8;
          events.push('post');
          if (onBounce) onBounce();
        }
        this.x = post.x + nx * (BALL.radius + 4);
        this.y = post.y + ny * (BALL.radius + 4);
      }
    }
    return events;
  }
}

/** The four goal posts, as {x, y} points in pitch coordinates. */
export function goalPosts() {
  const cy = PITCH.y + PITCH.height / 2;
  const half = PITCH.goalWidth / 2;
  return [
    { x: PITCH.x, y: cy - half },
    { x: PITCH.x, y: cy + half },
    { x: PITCH.x + PITCH.width, y: cy - half },
    { x: PITCH.x + PITCH.width, y: cy + half },
  ];
}

/** True when the ball has fully crossed a goal line inside the posts. */
export function goalScored(ball) {
  const cy = PITCH.y + PITCH.height / 2;
  const half = PITCH.goalWidth / 2;
  if (ball.y < cy - half || ball.y > cy + half) return null;
  // The left goal is the home team's goal: a ball crossing it scores for away.
  if (ball.x < PITCH.x - BALL.radius) return 'away';
  // The right goal is the away team's goal: a ball crossing it scores for home.
  if (ball.x > PITCH.x + PITCH.width + BALL.radius) return 'home';
  return null;
}

export class Player {
  constructor(team, index, name, role, homeX, homeY) {
    this.team = team;
    this.index = index;
    this.name = name;
    this.role = role;
    this.homeX = homeX;
    this.homeY = homeY;
    this.x = homeX;
    this.y = homeY;
    this.vx = 0;
    this.vy = 0;
    this.facing = team.attackDirection > 0 ? 0 : Math.PI;
    this.stamina = PLAYER.staminaMax;
    this.sprinting = false;
    this.tackleTimer = 0;
    this.controlled = false;
    this.hasBall = false;
    this.kickFlash = 0;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  /** Steer toward a target point at up to `maxSpeed`, with acceleration. */
  steer(tx, ty, dt, maxSpeed) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      this.vx *= PLAYER.friction;
      this.vy *= PLAYER.friction;
      return;
    }
    const want = Math.min(maxSpeed, d * 4);
    this.vx += (dx / d) * PLAYER.accel * dt;
    this.vy += (dy / d) * PLAYER.accel * dt;
    const s = this.speed;
    if (s > want) {
      this.vx = (this.vx / s) * want;
      this.vy = (this.vy / s) * want;
    }
    if (s > 20) this.facing = Math.atan2(this.vy, this.vx);
  }

  /** Integrate movement and keep the player inside the pitch (plus the goals). */
  integrate(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const margin = PLAYER.radius + 2;
    this.x = clamp(this.x, PITCH.x - PITCH.goalDepth - margin, PITCH.x + PITCH.width + PITCH.goalDepth + margin);
    this.y = clamp(this.y, PITCH.y + margin, PITCH.y + PITCH.height - margin);
    // Players may not walk through the goal mouth walls: keep them out of the
    // goal box sides except through the open mouth.
    this.tackleTimer = Math.max(0, this.tackleTimer - dt);
    this.kickFlash = Math.max(0, this.kickFlash - dt);
  }

  drainStamina(dt, sprinting) {
    this.sprinting = sprinting;
    if (sprinting && this.speed > 60) {
      this.stamina = Math.max(0, this.stamina - PLAYER.staminaDrain * dt);
    } else {
      this.stamina = Math.min(PLAYER.staminaMax, this.stamina + PLAYER.staminaRegen * dt);
    }
  }

  get tired() {
    return this.stamina < 25;
  }
}

/** Push two overlapping players apart so they never stand inside each other. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}
