// render.js — everything the eye sees, drawn on one canvas.
// The pitch is mown in alternating stripes, the stands ring it with a crowd
// that jumps when a goal goes in, and the scoreboard bar is always on top:
// team names, score, clock and half, so every screenshot carries the match.

import { BALL, CROWD, HUD_HEIGHT, PITCH, PLAYER, TEAMS, VIEW } from './config.js';
import { PHASE } from './match.js';

const GRASS_A = '#3f9e4d';
const GRASS_B = '#379145';
const LINE = '#f4fbf4';
const STAND = '#1d2b45';
const CROWD_COLORS = ['#e8e8e8', '#f2c14e', '#e26d5a', '#7fb3ff', '#9be08a', '#d9a0e8'];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.crowdSeed = [];
    const rnd = mulberry(20261207);
    for (let i = 0; i < CROWD.cols * CROWD.rows * 2; i++) {
      this.crowdSeed.push({ color: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)], phase: rnd() * Math.PI * 2 });
    }
    this.time = 0;
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.scale = Math.min(this.canvas.width / VIEW.width, this.canvas.height / VIEW.height);
    this.offsetX = (this.canvas.width - VIEW.width * this.scale) / 2;
    this.offsetY = (this.canvas.height - VIEW.height * this.scale) / 2;
  }

  draw(match, input, now) {
    const ctx = this.ctx;
    this.time = now / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#101826';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
    this.drawStands(match);
    this.drawPitch();
    this.drawGoals();
    this.drawPlayers(match);
    this.drawBall(match);
    this.drawScoreboard(match);
    this.drawOverlays(match, input);
  }

  drawStands(match) {
    const ctx = this.ctx;
    const jump = match.crowdExcitement;
    // The bowl around the pitch: dark stands with a dotted crowd.
    ctx.fillStyle = STAND;
    ctx.fillRect(0, HUD_HEIGHT, VIEW.width, VIEW.height - HUD_HEIGHT);
    const top = PITCH.y - 26;
    const bottom = PITCH.y + PITCH.height + 26;
    const left = PITCH.x - 26;
    const right = PITCH.x + PITCH.width + 26;
    let i = 0;
    for (let row = 0; row < CROWD.rows; row++) {
      for (let col = 0; col < CROWD.cols; col++) {
        const s = this.crowdSeed[i % this.crowdSeed.length];
        i++;
        const x = left + (col / (CROWD.cols - 1)) * (right - left);
        const bounce = jump > 0 ? Math.abs(Math.sin(this.time * 9 + s.phase)) * 9 * jump : 0;
        // Top stand and bottom stand.
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(x, top - row * 7 - bounce, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, bottom + row * 7 + bounce, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Floodlight glow in the corners.
    const glow = ctx.createRadialGradient(90, HUD_HEIGHT + 40, 10, 90, HUD_HEIGHT + 40, 220);
    glow.addColorStop(0, 'rgba(255,244,200,0.20)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, HUD_HEIGHT, 320, 260);
    const glow2 = ctx.createRadialGradient(VIEW.width - 90, HUD_HEIGHT + 40, 10, VIEW.width - 90, HUD_HEIGHT + 40, 220);
    glow2.addColorStop(0, 'rgba(255,244,200,0.20)');
    glow2.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(VIEW.width - 320, HUD_HEIGHT, 320, 260);
  }

  drawPitch() {
    const ctx = this.ctx;
    const { x, y, width, height } = PITCH;
    // Mown stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? GRASS_A : GRASS_B;
      ctx.fillRect(x + (width / stripes) * i, y, width / stripes + 1, height);
    }
    ctx.strokeStyle = LINE;
    ctx.lineWidth = PITCH.lineWidth;
    // Boundary.
    ctx.strokeRect(x, y, width, height);
    // Halfway line and centre circle.
    const cx = x + width / 2;
    const cy = y + height / 2;
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, y + height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, PITCH.centerRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = LINE;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and spots, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(side === 0 ? x : x + width - PITCH.boxWidth, cy - PITCH.boxHeight / 2, PITCH.boxWidth, PITCH.boxHeight);
      ctx.strokeRect(side === 0 ? x : x + width - 64, cy - 120, 64, 240);
      ctx.beginPath();
      ctx.arc(gx + dir * PITCH.spotDistance, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * PITCH.boxWidth, cy, 52, side === 0 ? -Math.PI / 2.6 : Math.PI - Math.PI / 2.6, side === 0 ? Math.PI / 2.6 : Math.PI + Math.PI / 2.6);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cxp, cyp, a0, a1] of [
      [x, y, 0, Math.PI / 2],
      [x + width, y, Math.PI / 2, Math.PI],
      [x + width, y + height, Math.PI, Math.PI * 1.5],
      [x, y + height, Math.PI * 1.5, Math.PI * 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cxp, cyp, 14, a0, a1);
      ctx.stroke();
    }
  }

  drawGoals() {
    const ctx = this.ctx;
    const cy = PITCH.y + PITCH.height / 2;
    const half = PITCH.goalWidth / 2;
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? -1 : 1;
      // Net: white mesh on a dark frame.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(side === 0 ? gx - PITCH.goalDepth : gx, cy - half, PITCH.goalDepth, PITCH.goalWidth);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(side === 0 ? gx - PITCH.goalDepth : gx, cy - half, PITCH.goalDepth, PITCH.goalWidth);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        const ny = cy - half + (PITCH.goalWidth / 5) * i;
        ctx.beginPath();
        ctx.moveTo(side === 0 ? gx - PITCH.goalDepth : gx, ny);
        ctx.lineTo(side === 0 ? gx : gx + PITCH.goalDepth, ny);
        ctx.stroke();
      }
      for (let i = 1; i < 3; i++) {
        const nx = gx + dir * (PITCH.goalDepth / 3) * i;
        ctx.beginPath();
        ctx.moveTo(nx, cy - half);
        ctx.lineTo(nx, cy + half);
        ctx.stroke();
      }
    }
  }

  drawPlayers(match) {
    for (const p of match.players) this.drawPlayer(p, match);
  }

  drawPlayer(p, match) {
    const ctx = this.ctx;
    const team = p.team;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.9, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring.
    if (p.controlled && match.phase === PHASE.PLAY) {
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 7 + Math.sin(this.time * 6) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body: kit-coloured circle with trim ring and a facing tick.
    ctx.fillStyle = team.kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.kitTrim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius - 1.5, 0, Math.PI * 2);
    ctx.stroke();
    // Head.
    ctx.fillStyle = team.skin;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.facing) * 4, p.y + Math.sin(p.facing) * 4 - 3, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Shirt number, tiny but readable when the shot is shrunk.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.index + 1), p.x, p.y + 5);
    // Kick flash.
    if (p.kickFlash > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, p.kickFlash * 6)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Name tag for the controlled player.
    if (p.controlled && match.phase === PHASE.PLAY) {
      ctx.font = 'bold 12px system-ui, sans-serif';
      const label = `${p.name}  ·  ${p.role}`;
      const w = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(10,16,28,0.85)';
      roundRect(ctx, p.x - w / 2, p.y - PLAYER.radius - 30, w, 20, 10);
      ctx.fill();
      ctx.fillStyle = '#ffe14d';
      ctx.fillText(label, p.x, p.y - PLAYER.radius - 19);
    }
    // Stamina bar under the controlled player.
    if (p.controlled && match.phase === PHASE.PLAY) {
      const w = 44;
      ctx.fillStyle = 'rgba(10,16,28,0.7)';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 6, w, 5);
      ctx.fillStyle = p.tired ? '#ff5a4e' : '#7ee787';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 6, w * (p.stamina / 100), 5);
    }
  }

  drawBall(match) {
    const ctx = this.ctx;
    const b = match.ball;
    const moving = b.speed > 60;
    // Shadow and a faint motion trail when it travels.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + BALL.radius, BALL.radius * 0.9, BALL.radius * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    if (moving) {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x - (b.vx / b.speed) * 26, b.y - (b.vy / b.speed) * 26);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Classic black-and-white ball: white body, dark patches.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL.radius, 0, Math.PI * 2);
    ctx.stroke();
    const rot = this.time * 2 + b.spin;
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(rot) * 3, b.y + Math.sin(rot) * 3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * 7, b.y + Math.sin(a) * 7, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawScoreboard(match) {
    const ctx = this.ctx;
    // Bar.
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, VIEW.width, HUD_HEIGHT);
    ctx.fillStyle = '#1c2c4a';
    ctx.fillRect(0, HUD_HEIGHT - 3, VIEW.width, 3);
    const cx = VIEW.width / 2;
    // Home block.
    scoreBlock(ctx, 300, TEAMS.home, match.score.home, 'left');
    scoreBlock(ctx, 980, TEAMS.away, match.score.away, 'right');
    // Centre: clock + half + score.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${match.score.home}  -  ${match.score.away}`, cx, 24);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffe14d';
    const halfLabel = match.phase === PHASE.FULLTIME ? 'FT' : match.half === 1 ? '1st HALF' : '2nd HALF';
    ctx.fillText(`${match.clockText()}   ${halfLabel}`, cx, 50);
    // Title at the left edge.
    ctx.textAlign = 'left';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText("STRIKER'S GREEN", 24, 26);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#9fb4d8';
    ctx.fillText('Azure Comets vs Ember Foxes', 24, 48);
    // Right edge: mute + pause hints.
    ctx.textAlign = 'right';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('M mute   ·   P pause   ·   R restart', VIEW.width - 24, 26);
    ctx.fillText('WASD move · J pass · K shoot · Tab switch', VIEW.width - 24, 48);
  }

  drawOverlays(match, input) {
    const ctx = this.ctx;
    if (match.phase === PHASE.MENU) this.drawMenu(match);
    if (match.phase === PHASE.FULLTIME) this.drawFullTime(match);
    if (match.phase === PHASE.HALFTIME) this.drawBanner('HALF TIME', `${match.score.home} - ${match.score.away}`);
    if (match.paused && match.phase === PHASE.PLAY) this.drawBanner('PAUSED', 'Press P to resume');
    if (match.phase === PHASE.GOAL) {
      this.drawBanner(`GOAL!  ${match.lastGoalTeam === 'home' ? 'AZURE COMETS' : 'EMBER FOXES'}`, match.message.replace('GOAL! ', ''));
    } else if (match.messageTimer > 0 && match.phase === PHASE.PLAY) {
      this.drawToast(match.message);
    }
    if (match.phase === PHASE.PLAY && match.ball.owner === match.controlled) {
      this.drawHint('You have the ball — J to pass, K to shoot, hold Shift to sprint');
    }
    void input;
  }

  drawToast(text) {
    const ctx = this.ctx;
    ctx.font = 'bold 20px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 28;
    ctx.fillStyle = 'rgba(10,16,28,0.8)';
    roundRect(ctx, VIEW.width / 2 - w / 2, HUD_HEIGHT + 14, w, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, VIEW.width / 2, HUD_HEIGHT + 32);
  }

  drawHint(text) {
    const ctx = this.ctx;
    ctx.font = '13px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 20;
    ctx.fillStyle = 'rgba(10,16,28,0.65)';
    roundRect(ctx, VIEW.width / 2 - w / 2, VIEW.height - 34, w, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#dbe7ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, VIEW.width / 2, VIEW.height - 21);
  }

  drawBanner(big, small) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,12,22,0.55)';
    ctx.fillRect(0, HUD_HEIGHT, VIEW.width, VIEW.height - HUD_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText(big, VIEW.width / 2, VIEW.height / 2 - 30);
    if (small) {
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(small, VIEW.width / 2, VIEW.height / 2 + 26);
    }
  }

  drawMenu(match) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,12,22,0.72)';
    ctx.fillRect(0, HUD_HEIGHT, VIEW.width, VIEW.height - HUD_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText("STRIKER'S GREEN", VIEW.width / 2, 210);
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('A five-a-side street football match — first to the final whistle wins', VIEW.width / 2, 262);
    // The two teams, facing off.
    teamCard(ctx, VIEW.width / 2 - 260, 320, TEAMS.home, 'You control the Comets');
    teamCard(ctx, VIEW.width / 2 + 60, 320, TEAMS.away, 'The Foxes press hard');
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#dbe7ff';
    ctx.fillText('WASD / arrows — move    ·    J — pass    ·    K — shoot    ·    Shift — sprint    ·    Tab — switch player', VIEW.width / 2, 470);
    ctx.fillText('Click the pitch to pass toward the click  ·  P — pause  ·  M — mute  ·  R — restart', VIEW.width / 2, 500);
    // Start button (also clickable with the mouse).
    ctx.fillStyle = '#ffe14d';
    roundRect(ctx, VIEW.width / 2 - 130, 540, 260, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#101826';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('KICK OFF  (Enter)', VIEW.width / 2, 569);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = '#9fb4d8';
    ctx.fillText('90-minute match in 2½ minutes  ·  goals, throw-ins, half time, full time', VIEW.width / 2, 630);
    void match;
  }

  drawFullTime(match) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,12,22,0.78)';
    ctx.fillRect(0, HUD_HEIGHT, VIEW.width, VIEW.height - HUD_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const home = match.score.home;
    const away = match.score.away;
    const result = home > away ? 'AZURE COMETS WIN!' : away > home ? 'EMBER FOXES WIN!' : 'IT IS A DRAW!';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('FULL TIME', VIEW.width / 2, 210);
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${TEAMS.home.short}  ${home}  -  ${away}  ${TEAMS.away.short}`, VIEW.width / 2, 290);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = home === away ? '#dbe7ff' : '#7ee787';
    ctx.fillText(result, VIEW.width / 2, 350);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#dbe7ff';
    ctx.fillText(
      `Shots  ${match.stats.shots.home} - ${match.stats.shots.away}      Passes  ${match.stats.passes.home} - ${match.stats.passes.away}      Tackles  ${match.stats.tackles.home} - ${match.stats.tackles.away}`,
      VIEW.width / 2,
      410,
    );
    ctx.fillStyle = '#ffe14d';
    roundRect(ctx, VIEW.width / 2 - 130, 460, 260, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#101826';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('PLAY AGAIN  (R)', VIEW.width / 2, 489);
  }
}

function scoreBlock(ctx, x, team, goals, side) {
  // Block: 116 wide. `x` is its left edge for home, its right edge for away.
  const bx = side === 'left' ? x : x - 116;
  ctx.fillStyle = team.kit;
  roundRect(ctx, bx, 10, 116, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(team.short, bx + 10, 33);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(goals), bx + 106, 33);
}

function teamCard(ctx, x, y, team, note) {
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, x, y, 200, 110, 12);
  ctx.fill();
  ctx.strokeStyle = team.kit;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, 200, 110, 12);
  ctx.stroke();
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(x + 100, y + 38, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(team.short, x + 100, y + 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(team.name, x + 100, y + 76);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText(note, x + 100, y + 96);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
