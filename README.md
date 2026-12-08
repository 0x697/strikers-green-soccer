# Striker's Green

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/0x697/strikers-green-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/0x697/strikers-green-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete five-a-side football game that plays offline in a desktop browser,
built for the make.fun "Make the best soccer game" bounty
(`best-soccer-game-20261207-1600`).

Azure Comets vs Ember Foxes, a 90-minute match in two and a half real
minutes: kickoff, passing, shooting, tackling, stamina, AI teammates and
opponents, a diving goalkeeper, throw-ins, half time and full time, with a
scoreboard and clock always on screen. Sounds are synthesized live with
WebAudio; there are no audio files and no network requests.

## Play

Open `game/index.html` in desktop Chrome (or `node serve.ts` and open
http://localhost:8080).

- WASD / arrow keys — move
- J — pass (or click the pitch to pass toward the click)
- K — shoot
- Shift — sprint (drains stamina)
- Tab — switch to another Comet
- P — pause, M — mute, R — restart, Enter — kick off

## Screenshots

`?shot=kickoff|attack|goal|fulltime&seed=1` poses deterministic moments of
the match for the entry's screenshots; `shots.json` lists the four shipped
shots.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`
- `game/index.html` — the page
- `game/src/config.js` — pitch, teams, match and tuning constants
- `game/src/physics.js` — ball and player movement, posts, goals
- `game/src/ai.js` — roles, pressing, support runs, goalkeeper dives
- `game/src/match.js` — match state machine, clock, goals, restarts
- `game/src/render.js` — pitch, crowd, players, scoreboard, screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized WebAudio sounds
- `game/src/shots.js` — deterministic screenshot scenes
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

License: MIT.
