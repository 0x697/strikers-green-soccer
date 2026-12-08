// match.js — the match itself: state machine, clock, goals, restarts.
// States: menu -> kickoff -> play -> (goal | throwin) -> kickoff ... -> halftime
// -> kickoff -> play -> fulltime. The human controls one Azure Comet; Tab or
// an automatic switch hands control to the Comet nearest the ball.

import { BALL, FORMATION, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { Ball, Player, angleTo, clamp, distance, goalScored, separatePlayers } from './physics.js';
import { aiTick, attackGoal, defendGoal, formationSpot, teamPlayers } from './ai.js';

export const PHASE = {
  MENU: 'menu',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  THROWIN: 'throwin',
  HALFTIME: 'halftime',
  FULLTIME: 'fulltime',
};

export class Match {
  constructor(sound) {
    this.sound = sound;
    this.ball = new Ball();
    this.players = [];
    this.phase = PHASE.MENU;
    this.phaseTimer = 0;
    this.score = { home: 0, away: 0 };
    this.elapsed = 0; // real seconds of play (pauses and celebrations excluded)
    this.half = 1;
    this.controlled = null;
    this.lastScorer = null;
    this.lastGoalTeam = null;
    this.message = '';
    this.messageTimer = 0;
    this.crowdExcitement = 0;
    this.throwInTeam = null;
    this.throwInSpot = null;
    this.paused = false;
    this.stats = { shots: { home: 0, away: 0 }, passes: { home: 0, away: 0 }, tackles: { home: 0, away: 0 } };
    this.buildSquads();
    this.resetPositions(1);
  }

  buildSquads() {
    this.players = [];
    for (const [teamKey, team] of Object.entries(TEAMS)) {
      const names = { home: ['Ari Kencana', 'Bima Laut', 'Candra Biru', 'Danu Langit', 'Eko Samudra'], away: ['Fajar Api', 'Gilang Bara', 'Hendra Pijar', 'Irfan Merah', 'Joko Kilat'] }[teamKey];
      FORMATION.forEach((slot, i) => {
        const spot = formationSpot({ team, index: i });
        this.players.push(new Player(team, i, names[i], slot.role, spot.x, spot.y));
      });
    }
  }

  /** Put everyone in formation for a kickoff; `direction` is who attacks right. */
  resetPositions(direction) {
    for (const p of this.players) {
      const spot = formationSpot(p, direction);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.facing = p.team.attackDirection > 0 ? 0 : Math.PI;
      p.hasBall = false;
    }
    // The conceding team's forward takes the kickoff at the centre spot.
    const cx = PITCH.x + PITCH.width / 2;
    const cy = PITCH.y + PITCH.height / 2;
    const kicker = this.players.find((p) => p.role === 'FW' && p.team.key === this.kickoffTeam);
    if (kicker) {
      kicker.x = cx - 24;
      kicker.y = cy;
    }
    const partner = this.players.find((p) => p.role === 'MF' && p.team.key === this.kickoffTeam);
    if (partner) {
      partner.x = cx + 24;
      partner.y = cy + 10;
    }
    // The team not taking the kickoff gives the centre spot room: their
    // midfielder and forward drop back toward their own goal so nobody
    // starts standing on top of the kickoff taker.
    for (const p of this.players) {
      if (p.team.key !== this.kickoffTeam && (p.role === 'MF' || p.role === 'FW')) {
        p.x = clamp(p.x - p.team.attackDirection * 150, PITCH.x + 60, PITCH.x + PITCH.width - 60);
      }
    }
    this.ball.reset(cx, cy);
    this.ball.owner = kicker ?? null;
    if (kicker) kicker.hasBall = true;
    this.pickControlled();
  }

  get kickoffTeam() {
    return this._kickoffTeam ?? 'home';
  }

  set kickoffTeam(team) {
    this._kickoffTeam = team;
  }

  startMatch() {
    this.score = { home: 0, away: 0 };
    this.elapsed = 0;
    this.half = 1;
    this.kickoffTeam = 'home';
    this.stats = { shots: { home: 0, away: 0 }, passes: { home: 0, away: 0 }, tackles: { home: 0, away: 0 } };
    this.resetPositions(1);
    this.phase = PHASE.KICKOFF;
    this.phaseTimer = MATCH.kickoffPauseSeconds;
    this.showMessage('KICK OFF!', 1.4);
    this.sound.whistle(1);
  }

  showMessage(text, seconds) {
    this.message = text;
    this.messageTimer = seconds;
  }

  /** The on-screen clock: real seconds mapped onto a 90-minute match. */
  clockText() {
    const minutes = Math.floor((this.elapsed / MATCH.durationSeconds) * MATCH.gameMinutes);
    const seconds = Math.floor((((this.elapsed / MATCH.durationSeconds) * MATCH.gameMinutes) % 1) * 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  get controlledPlayer() {
    return this.controlled;
  }

  /** Control passes to the home player nearest the ball (kept, or the new one). */
  pickControlled() {
    const home = teamPlayers(this.players, 'home');
    let best = home[0];
    let bestD = Infinity;
    for (const p of home) {
      if (p.role === 'GK') continue;
      const d = distance(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (this.controlled) this.controlled.controlled = false;
    this.controlled = best;
    best.controlled = true;
  }

  cycleControlled() {
    const home = teamPlayers(this.players, 'home').filter((p) => p.role !== 'GK');
    const i = home.indexOf(this.controlled);
    const next = home[(i + 1) % home.length];
    if (this.controlled) this.controlled.controlled = false;
    this.controlled = next;
    next.controlled = true;
    this.sound.click();
  }

  /** Human input for one frame: move vector, sprint, and edge-triggered actions. */
  applyInput(input, dt) {
    const p = this.controlled;
    if (!p || this.phase !== PHASE.PLAY || this.paused) return;
    const sprinting = input.sprint && p.stamina > 1 && !p.tired;
    const maxSpeed = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    p.drainStamina(dt, sprinting);
    if (input.moveX !== 0 || input.moveY !== 0) {
      const len = Math.hypot(input.moveX, input.moveY);
      const tx = p.x + (input.moveX / len) * 120;
      const ty = p.y + (input.moveY / len) * 120;
      p.steer(tx, ty, dt, maxSpeed);
    } else {
      p.vx *= PLAYER.friction;
      p.vy *= PLAYER.friction;
    }
    if (input.passPressed) this.pass(p, input.aimPoint ?? null);
    if (input.shootPressed) {
      const goal = attackGoal(p.team);
      const aim = input.aimPoint
        ? angleTo(p.x, p.y, input.aimPoint.x, input.aimPoint.y)
        : angleTo(p.x, p.y, goal.x, goal.y);
      this.shoot(p, aim);
    }
    if (input.tacklePressed) this.tryPlayerTackle(p);
    if (input.switchPressed) this.cycleControlled();
  }

  /** Pass to a teammate: nearest to the aim point, or the best lane forward. */
  pass(passer, aimPoint) {
    if (this.ball.owner !== passer) return;
    const mates = teamPlayers(this.players, passer.team.key).filter((p) => p !== passer);
    let target = null;
    if (aimPoint) {
      let bestD = Infinity;
      for (const m of mates) {
        const d = distance(m.x, m.y, aimPoint.x, aimPoint.y);
        if (d < bestD) {
          bestD = d;
          target = m;
        }
      }
    } else {
      // No aim: the freest teammate ahead of the passer.
      let bestScore = -Infinity;
      for (const m of mates) {
        if (m.role === 'GK') continue;
        const ahead = (m.x - passer.x) * passer.team.attackDirection;
        const d = distance(m.x, m.y, passer.x, passer.y);
        const score = ahead * 2 - d;
        if (score > bestScore) {
          bestScore = score;
          target = m;
        }
      }
    }
    if (!target) return;
    const lead = 0.35;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const angle = angleTo(passer.x, passer.y, tx, ty);
    const dist = distance(passer.x, passer.y, tx, ty);
    const speed = clamp(BALL.passSpeed + dist * 0.9, BALL.passSpeed, BALL.maxSpeed);
    passer.hasBall = false;
    passer.kickFlash = 0.15;
    passer.stamina = Math.max(0, passer.stamina - PLAYER.staminaPassCost);
    this.ball.kick(angle, speed, passer);
    this.ball.lastTouch = passer;
    this.stats.passes[passer.team.key]++;
    this.sound.pass();
    this.passTarget = target;
  }

  /** Shoot at the goal the player's team attacks. */
  shoot(shooter, aim) {
    if (this.ball.owner !== shooter) return;
    const goal = attackGoal(shooter.team);
    const dist = distance(shooter.x, shooter.y, goal.x, goal.y);
    const power = clamp(0.75 + (1 - dist / 900) * 0.5, 0.7, 1.15);
    shooter.hasBall = false;
    shooter.kickFlash = 0.18;
    shooter.stamina = Math.max(0, shooter.stamina - PLAYER.staminaShootCost);
    this.ball.kick(aim, BALL.shotSpeed * power, shooter);
    this.ball.lastTouch = shooter;
    this.stats.shots[shooter.team.key]++;
    this.sound.kick(power);
    this.passTarget = null;
  }

  /** The controlled player lunges at the carrier when close enough. */
  tryPlayerTackle(p) {
    const carrier = this.ball.owner;
    if (!carrier || carrier.team.key === p.team.key || p.tackleTimer > 0) return;
    const d = distance(p.x, p.y, carrier.x, carrier.y);
    if (d > PLAYER.tackleRange + 10) return;
    p.tackleTimer = PLAYER.tackleCooldown;
    this.stats.tackles[p.team.key]++;
    if (Math.random() < PLAYER.stealChance + 0.1) {
      this.stealBall(p, carrier);
    } else {
      p.vx *= 0.2;
      p.vy *= 0.2;
      this.sound.tackle();
    }
  }

  stealBall(tackler, carrier) {
    carrier.hasBall = false;
    this.ball.owner = tackler;
    this.ball.lastTouch = tackler;
    tackler.hasBall = true;
    tackler.kickFlash = 0.12;
    this.sound.tackle();
    if (tackler.team.key === 'home') this.pickControlled();
  }

  /** One simulation step. */
  update(dt) {
    this.messageTimer = Math.max(0, this.messageTimer - dt);
    this.crowdExcitement = Math.max(0, this.crowdExcitement - dt * CROWD_DECAY);
    this.sound.update(dt);
    if (this.paused) return;

    switch (this.phase) {
      case PHASE.MENU:
      case PHASE.FULLTIME:
      case PHASE.HALFTIME:
        this.idleDrift(dt);
        break;
      case PHASE.KICKOFF:
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.phase = PHASE.PLAY;
          this.showMessage(this.half === 1 ? 'First half' : 'Second half', 1.2);
        }
        break;
      case PHASE.GOAL:
        this.phaseTimer -= dt;
        this.celebrateDrift(dt);
        if (this.phaseTimer <= 0) {
          this.kickoffTeam = this.lastGoalTeam === 'home' ? 'away' : 'home';
          this.resetPositions(this.half === 1 ? 1 : -1);
          this.phase = PHASE.KICKOFF;
          this.phaseTimer = MATCH.kickoffPauseSeconds;
        }
        break;
      case PHASE.THROWIN:
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.restartThrowIn();
          this.phase = PHASE.PLAY;
        }
        break;
      case PHASE.PLAY:
        this.playStep(dt);
        break;
      default:
        break;
    }
  }

  /** Players mill about gently while the menu or the full-time screen shows. */
  idleDrift(dt) {
    const t = performance.now() / 1000;
    for (const p of this.players) {
      const spot = formationSpot(p, this.half === 1 ? 1 : -1);
      const wobble = Math.sin(t * 0.8 + p.index * 1.7 + (p.team.key === 'home' ? 0 : 3)) * 6;
      p.steer(spot.x, spot.y + wobble, dt, PLAYER.walkSpeed * 0.4);
      p.integrate(dt);
    }
    this.ball.step(dt);
  }

  /** During a goal celebration the scorer runs to the corner and the crowd jumps. */
  celebrateDrift(dt) {
    if (this.lastScorer) {
      const corner = {
        x: this.lastScorer.team.attackDirection > 0 ? PITCH.x + PITCH.width - 40 : PITCH.x + 40,
        y: this.lastScorer.team.attackDirection > 0 ? PITCH.y + 50 : PITCH.y + PITCH.height - 50,
      };
      this.lastScorer.steer(corner.x, corner.y, dt, PLAYER.sprintSpeed * 0.8);
      this.lastScorer.integrate(dt);
    }
    this.ball.step(dt);
  }

  playStep(dt) {
    this.elapsed += dt;
    if (this.elapsed >= MATCH.halfSeconds && this.half === 1) {
      this.half = 2;
      this.showMessage('HALF TIME', 2.4);
      this.sound.whistle(2);
      this.kickoffTeam = 'away';
      this.resetPositions(-1);
      this.phase = PHASE.KICKOFF;
      this.phaseTimer = MATCH.kickoffPauseSeconds;
      return;
    }
    if (this.elapsed >= MATCH.durationSeconds) {
      this.phase = PHASE.FULLTIME;
      this.showMessage('FULL TIME', 999);
      this.sound.whistle(3);
      return;
    }

    // AI for everyone except the controlled player.
    const ctx = {
      ball: this.ball,
      carrier: this.ball.owner,
      players: this.players,
      controlled: this.controlled,
      match: this,
      shoot: (p, aim) => this.shoot(p, aim),
      pass: (p, m) => this.pass(p, { x: m.x, y: m.y }),
      stealBall: (t, c) => this.stealBall(t, c),
    };
    for (const p of this.players) {
      if (p === this.controlled) continue;
      aiTick(p, ctx, dt);
    }
    for (const p of this.players) p.integrate(dt);
    separatePlayers(this.players);

    // The ball: dribble, loose-ball pickup, goal, or out of play.
    const events = this.ball.step(dt, () => this.sound.bounce());
    if (events.includes('bounce') || events.includes('post')) this.sound.bounce();

    if (!this.ball.owner) {
      this.tryPickup();
    }
    const scorer = goalScored(this.ball);
    if (scorer) {
      this.onGoal(scorer);
      return;
    }
    if (this.ball.x < PITCH.x - BALL.radius - 6 || this.ball.x > PITCH.x + PITCH.width + BALL.radius + 6) {
      // Crossed a goal line outside the posts: a goal kick, ball back in play.
      this.onThrowIn(this.ball.lastTouch ? this.ball.lastTouch.team.key : 'home');
      return;
    }
    if (this.ball.y < PITCH.y - 30 || this.ball.y > PITCH.y + PITCH.height + 30) {
      this.onThrowIn(this.ball.lastTouch ? this.ball.lastTouch.team.key : 'home');
    }
  }

  /** A loose ball near a player's feet is trapped and dribbled. */
  tryPickup() {
    if (this.ball.speed > 420) return; // too hot to trap; let it run
    let best = null;
    let bestD = Infinity;
    for (const p of this.players) {
      const d = distance(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best && bestD < PLAYER.radius + BALL.radius + 6) {
      this.ball.owner = best;
      best.hasBall = true;
      best.facing = angleTo(best.x, best.y, attackGoal(best.team).x, attackGoal(best.team).y);
      if (best.team.key === 'home') this.pickControlled();
      // A pass that arrives is received, not stolen, by its target.
      this.passTarget = null;
    }
  }

  onGoal(scoringTeam) {
    this.score[scoringTeam]++;
    this.lastGoalTeam = scoringTeam;
    this.lastScorer = this.ball.lastTouch;
    this.phase = PHASE.GOAL;
    this.phaseTimer = MATCH.goalCelebrationSeconds;
    this.crowdExcitement = 1;
    this.sound.goalCheer();
    this.sound.whistle(1);
    const scorerName = this.lastScorer ? this.lastScorer.name.toUpperCase() : '';
    this.showMessage(`GOAL! ${scorerName}`, MATCH.goalCelebrationSeconds);
    this.ball.owner = null;
    if (this.lastScorer) this.lastScorer.hasBall = false;
  }

  onThrowIn(lastTouchTeam) {
    // Possession goes to the other team; the ball restarts from the touchline.
    this.throwInTeam = lastTouchTeam === 'home' ? 'away' : 'home';
    this.throwInSpot = {
      x: clamp(this.ball.x, PITCH.x + 40, PITCH.x + PITCH.width - 40),
      y: this.ball.y < PITCH.y + PITCH.height / 2 ? PITCH.y + 6 : PITCH.y + PITCH.height - 6,
    };
    this.phase = PHASE.THROWIN;
    this.phaseTimer = MATCH.throwInPauseSeconds;
    this.showMessage('Throw-in', 1);
  }

  restartThrowIn() {
    const taker = teamPlayers(this.players, this.throwInTeam).find((p) => p.role === 'MF')
      ?? teamPlayers(this.players, this.throwInTeam)[1];
    if (!taker) return;
    taker.x = this.throwInSpot.x;
    taker.y = this.throwInSpot.y;
    this.ball.reset(this.throwInSpot.x, this.throwInSpot.y);
    this.ball.owner = taker;
    taker.hasBall = true;
    if (taker.team.key === 'home') this.pickControlled();
  }

  togglePause() {
    if (this.phase === PHASE.PLAY || this.paused) {
      this.paused = !this.paused;
      this.sound.click();
    }
  }

  restart() {
    this.startMatch();
    this.paused = false;
  }
}

const CROWD_DECAY = 0.25;
