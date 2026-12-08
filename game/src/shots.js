// shots.js — deterministic scenes for the entry's screenshots.
// Opening game/index.html with ?shot=<name>&seed=<n> poses the match so the
// screenshot shows a complete game: pitch, two goals, two teams, ball,
// scoreboard and clock in every shot. The shots are renders of the real game
// code, never staged images: each one sets the match state and lets the
// normal renderer draw it.
//
//   kickoff  — teams in kickoff formation, ball on the centre spot, 00:00
//   attack   — the Comets pressing the Foxes' box, 34:12, 1-0
//   goal     — a goal just scored, crowd roaring, 67:45, 2-0
//   fulltime — the final whistle, 90:00, 2-1, full-time screen

import { MATCH, PITCH } from './config.js';
import { PHASE } from './match.js';
import { mulberry32 } from './physics.js';

export function applyShot(match, name, seed) {
  const rnd = mulberry32(seed || 1);
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  const jitter = (amount) => (rnd() - 0.5) * amount;

  // Every shot starts from a fresh kickoff shape, then poses the moment.
  match.startMatch();
  match.paused = false;
  // The on-screen half follows the posed clock, not the kickoff default.
  const syncHalf = () => {
    match.half = match.elapsed >= MATCH.halfSeconds ? 2 : 1;
  };

  if (name === 'kickoff') {
    match.elapsed = 0;
    match.phase = PHASE.PLAY;
    match.phaseTimer = 0;
    return;
  }

  if (name === 'attack') {
    match.elapsed = (34 * 60 + 12) * (MATCH.durationSeconds / MATCH.gameMinutes / 60);
    syncHalf();
    match.messageTimer = 0; // no kickoff toast mid-match
    match.score = { home: 1, away: 0 };
    match.phase = PHASE.PLAY;
    // The Comets' forward dribbles at the edge of the Foxes' box; the Foxes
    // press, the Comets spread for the pass.
    const fw = match.players.find((p) => p.team.key === 'home' && p.role === 'FW');
    fw.x = PITCH.x + PITCH.width - 260 + jitter(20);
    fw.y = cy - 60 + jitter(30);
    fw.hasBall = true;
    match.ball.owner = fw;
    match.ball.x = fw.x;
    match.ball.y = fw.y;
    const mf = match.players.find((p) => p.team.key === 'home' && p.role === 'MF');
    mf.x = PITCH.x + PITCH.width - 430;
    mf.y = cy + 110;
    const df = match.players.filter((p) => p.team.key === 'away' && p.role === 'DF');
    df[0].x = fw.x + 55;
    df[0].y = fw.y - 30;
    df[1].x = fw.x + 70;
    df[1].y = fw.y + 55;
    const gk = match.players.find((p) => p.team.key === 'away' && p.role === 'GK');
    gk.x = PITCH.x + PITCH.width - 14;
    gk.y = cy + 20;
    for (const p of match.players) p.controlled = false;
    match.controlled = fw;
    fw.controlled = true;
    return;
  }

  if (name === 'goal') {
    match.elapsed = (67 * 60 + 45) * (MATCH.durationSeconds / MATCH.gameMinutes / 60);
    syncHalf();
    match.score = { home: 2, away: 0 };
    match.lastGoalTeam = 'home';
    match.lastScorer = match.players.find((p) => p.team.key === 'home' && p.role === 'FW');
    match.ball.x = PITCH.x + PITCH.width - 12;
    match.ball.y = cy - 20;
    match.ball.vx = 0;
    match.ball.vy = 0;
    match.ball.owner = null;
    match.lastScorer.x = PITCH.x + PITCH.width - 160;
    match.lastScorer.y = cy - 120;
    match.phase = PHASE.GOAL;
    match.phaseTimer = 2.6;
    match.crowdExcitement = 1;
    match.showMessage('GOAL! EKO SAMUDRA', 2.6);
    return;
  }

  if (name === 'fulltime') {
    match.elapsed = MATCH.durationSeconds;
    match.score = { home: 2, away: 1 };
    match.half = 2;
    match.stats = { shots: { home: 11, away: 8 }, passes: { home: 64, away: 57 }, tackles: { home: 9, away: 12 } };
    match.phase = PHASE.FULLTIME;
    match.showMessage('FULL TIME', 999);
    return;
  }

  // Unknown shot name: plain kickoff.
  match.elapsed = 0;
  match.phase = PHASE.PLAY;
}
