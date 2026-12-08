// ai.js — how the nine players you do not control think.
// Every outfield player has a role (goalkeeper, defender, midfielder, forward)
// and a home slot in the formation. When their team has the ball they spread
// into attack shape and make runs; when they lose it they press the carrier
// or fall back to mark. The goalkeeper holds the line and dives at shots.

import { BALL, FORMATION, PITCH, PLAYER } from './config.js';
import { angleTo, clamp, distance } from './physics.js';

export function teamPlayers(players, teamKey) {
  return players.filter((p) => p.team.key === teamKey);
}

export function opponentKey(teamKey) {
  return teamKey === 'home' ? 'away' : 'home';
}

/** Where a player stands when the ball is dead: their formation slot, mirrored by attack direction. */
export function formationSpot(player, pitchDirection = 1) {
  const slot = FORMATION[player.index];
  const dir = player.team.attackDirection * pitchDirection;
  const fx = dir > 0 ? slot.x : 1 - slot.x;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + slot.y * PITCH.height,
  };
}

/** The goal a team attacks, as an {x, y} point at the centre of the mouth. */
export function attackGoal(team) {
  const cy = PITCH.y + PITCH.height / 2;
  return {
    x: team.attackDirection > 0 ? PITCH.x + PITCH.width : PITCH.x,
    y: cy,
  };
}

/** The goal a team defends. */
export function defendGoal(team) {
  const cy = PITCH.y + PITCH.height / 2;
  return {
    x: team.attackDirection > 0 ? PITCH.x : PITCH.x + PITCH.width,
    y: cy,
  };
}

/**
 * One AI tick for a single uncontrolled player. `ball` is the match ball,
 * `carrier` the player who owns it (or null), `controlled` the human's player.
 * Returns nothing; it steers the player and may pass or shoot.
 */
export function aiTick(player, ctx, dt) {
  const { ball, carrier, players, match } = ctx;
  const myTeam = teamPlayers(players, player.team.key);
  const foes = teamPlayers(players, opponentKey(player.team.key));
  const myGoal = defendGoal(player.team);
  const theirGoal = attackGoal(player.team);
  const hasBall = carrier === player;
  const weHaveBall = carrier && carrier.team.key === player.team.key;

  if (player.role === 'GK') {
    goalkeeperTick(player, ctx, dt);
    return;
  }

  if (hasBall) {
    aiWithBall(player, ctx, dt);
    return;
  }

  if (weHaveBall) {
    // Support the carrier: push up-field into space, away from the nearest foe.
    const spot = formationSpot(player);
    const push = 90;
    let tx = spot.x + player.team.attackDirection * push;
    let ty = spot.y;
    // The forward makes a run behind the defence when the carrier is a midfielder.
    if (player.role === 'FW' && carrier && carrier.role === 'MF') {
      tx = theirGoal.x - player.team.attackDirection * 190;
      ty = PITCH.y + PITCH.height * (carrier.y < PITCH.y + PITCH.height / 2 ? 0.3 : 0.7);
    }
    // Drift away from the closest opponent so the pass has a lane.
    const near = nearestFoe(player, foes);
    if (near && distance(player.x, player.y, near.x, near.y) < 90) {
      const a = angleTo(near.x, near.y, player.x, player.y);
      tx += Math.cos(a) * 50;
      ty += Math.sin(a) * 50;
    }
    player.steer(clamp(tx, PITCH.x + 20, PITCH.x + PITCH.width - 20), clamp(ty, PITCH.y + 30, PITCH.y + PITCH.height - 30), dt, PLAYER.walkSpeed * 0.95);
    return;
  }

  // We do not have the ball: the closest two outfielders press the carrier,
  // everyone else drops into a compact shape between ball and own goal.
  const pressers = myTeam
    .filter((p) => p.role !== 'GK' && p !== ctx.controlled)
    .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
  const pressing = pressers[0] === player || pressers[1] === player;
  if (pressing && carrier) {
    // Press, but stop a step short so the carrier cannot nutmeg past easily.
    const a = angleTo(ball.x, ball.y, player.x, player.y);
    const tx = ball.x + Math.cos(a) * (PLAYER.radius + BALL.radius + 10);
    const ty = ball.y + Math.sin(a) * (PLAYER.radius + BALL.radius + 10);
    player.steer(tx, ty, dt, PLAYER.walkSpeed * 1.05);
    tryTackle(player, carrier, ctx);
  } else {
    const spot = formationSpot(player);
    const mx = (spot.x + myGoal.x) / 2 + (ball.x - spot.x) * 0.25;
    const my = (spot.y + myGoal.y) / 2 + (ball.y - spot.y) * 0.25;
    player.steer(mx, my, dt, PLAYER.walkSpeed * 0.9);
  }
  void match;
}

/** The carrier's brain: dribble up-field, pass to a freer teammate, shoot in range. */
function aiWithBall(player, ctx, dt) {
  const { ball, players } = ctx;
  const theirGoal = attackGoal(player.team);
  const distGoal = distance(player.x, player.y, theirGoal.x, theirGoal.y);
  const foes = teamPlayers(players, opponentKey(player.team.key));
  const nearFoe = nearestFoe(player, foes);
  const pressured = nearFoe && distance(player.x, player.y, nearFoe.x, nearFoe.y) < 70;

  // Shoot when close and roughly central, more often when pressured.
  const central = Math.abs(player.y - theirGoal.y) < 120;
  if ((distGoal < 300 && central) || (distGoal < 190 && pressured)) {
    const spread = 0.12;
    const aim = angleTo(player.x, player.y, theirGoal.x, theirGoal.y) + (Math.random() - 0.5) * spread;
    ctx.shoot(player, aim);
    return;
  }

  // Pass when pressed or when a teammate is clearly freer up-field.
  const mates = teamPlayers(players, player.team.key).filter((p) => p !== player && p.role !== 'GK');
  let bestMate = null;
  let bestScore = 0;
  for (const mate of mates) {
    const ahead = (mate.x - player.x) * player.team.attackDirection;
    if (ahead < -20) continue;
    const foeNear = foes.reduce((m, f) => Math.min(m, distance(mate.x, mate.y, f.x, f.y)), 9999);
    const score = ahead * 0.6 + foeNear;
    if (score > bestScore) {
      bestScore = score;
      bestMate = mate;
    }
  }
  if ((pressured && bestMate) || (bestMate && bestScore > 420 && Math.random() < 0.02)) {
    ctx.pass(player, bestMate);
    return;
  }

  // Otherwise dribble toward the goal, veering away from the nearest defender.
  let tx = theirGoal.x - player.team.attackDirection * 60;
  let ty = theirGoal.y;
  if (nearFoe) {
    const a = angleTo(nearFoe.x, nearFoe.y, player.x, player.y);
    tx = player.x + Math.cos(a) * 120 + player.team.attackDirection * 80;
    ty = player.y + Math.sin(a) * 120;
  }
  const speed = player.tired ? PLAYER.walkSpeed * 0.8 : PLAYER.walkSpeed * 1.08;
  player.steer(clamp(tx, PITCH.x + 10, PITCH.x + PITCH.width - 10), clamp(ty, PITCH.y + 20, PITCH.y + PITCH.height - 20), dt, speed);
  void ball;
}

/** Goalkeeper: hold the line, shuffle with the ball, dive when a shot comes in. */
function goalkeeperTick(player, ctx, dt) {
  const { ball, carrier } = ctx;
  const myGoal = defendGoal(player.team);
  const goalX = myGoal.x + (player.team.attackDirection > 0 ? 12 : -12);
  const cy = PITCH.y + PITCH.height / 2;
  // Stand on the line between the ball and the centre of the goal, a step out.
  const t = clamp((ball.x - myGoal.x) / (PITCH.width * player.team.attackDirection), -1, 1);
  const tx = goalX + (ball.x - myGoal.x) * 0.06;
  const ty = clamp(cy + (ball.y - cy) * 0.45, cy - PITCH.goalWidth / 2 + 10, cy + PITCH.goalWidth / 2 - 10);
  player.steer(tx, ty, dt, PLAYER.walkSpeed * 1.1);
  void t;

  // Dive: when a loose ball flies at the goal, rush to cut it off.
  if (!carrier && ball.speed > 380) {
    const headingToGoal =
      (player.team.attackDirection > 0 && ball.vx < 0) || (player.team.attackDirection < 0 && ball.vx > 0);
    const nearLine = Math.abs(ball.x - myGoal.x) < 320;
    if (headingToGoal && nearLine) {
      player.steer(ball.x, ball.y, dt, PLAYER.sprintSpeed);
    }
  }
}

/** A defender close to the carrier lunges: a timed tackle may win the ball. */
function tryTackle(player, carrier, ctx) {
  if (player.tackleTimer > 0) return;
  const d = distance(player.x, player.y, carrier.x, carrier.y);
  if (d > PLAYER.tackleRange + 6) return;
  player.tackleTimer = PLAYER.tackleCooldown;
  if (Math.random() < PLAYER.stealChance) {
    ctx.stealBall(player, carrier);
  } else {
    // A mistimed tackle leaves the defender wrong-footed for a beat.
    player.vx *= 0.2;
    player.vy *= 0.2;
    player.tackleTimer = PLAYER.tackleCooldown * 1.6;
  }
}

function nearestFoe(player, foes) {
  let best = null;
  let bestD = Infinity;
  for (const f of foes) {
    const d = distance(player.x, player.y, f.x, f.y);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}
