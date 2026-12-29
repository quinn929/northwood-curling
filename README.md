# NORTHWOOD ICE CLUB: Granite & Broom

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/quinn929/northwood-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/quinn929/northwood-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

An original 3D curling game built from scratch with Three.js r170 (offline ES modules, zero build step, zero external network requests) for the make.fun **Make the best curling game** competition.

## Features
- **Nordic Timber Curling Arena (`Sheet B`)**: Pebbled frost ice with procedural bump & sheen, standard House rings (12-ft blue, 8-ft white, 4-ft crimson, button + brass center pin), Hog/Tee/Back/Center lines, cedar sideboards, stone racks, wall sconces, and overhead timber trusses.
- **Authentic Curling Physics**: Fixed-step `1/120s` integration with pebbled-ice deceleration, late-break curl (`IN-TURN ↻` / `OUT-TURN ↺`), active sweeping (`Space` or mouse hold) that visibly straightens and extends the line while painting live frost brush trails, and elastic stone-stone collisions for take-outs, hit-and-rolls, and raises.
- **Full Rules & Tactical AI Skip**: 4-end or 6-end matches (6 stones per team), Hammer transfer, Free Guard Zone protection on the first 4 stones, Hogged/Through stone validation, plus forward-physics AI Skip and 2P Local hot-seat play.
- **Club Scoreboard & Procedural Audio**: Pine-and-brass scoreboard tracking `END`, `HAMMER`, per-end scoring, remaining stone pips, brass end-measurement caliper ring, and WebAudio synthesized slide/sweep/clack/bell soundscape.

## Controls
- **Aim**: Move mouse across the sheet (or `A` / `D` / `←` / `→`)
- **Weight**: `1`–`5` presets (`GUARD`, `DRAW`, `TEE`, `BACK`, `TAKE-OUT`), scroll wheel, slider, or `W` / `S` / `↑` / `↓`
- **Curl Turn**: `Q` (`OUT-TURN ↺`), `E` (`IN-TURN ↻`), or `Tab` to toggle
- **Deliver Stone**: Left-click on ice or press `Enter`
- **Sweep**: Hold `Space` or mouse button during delivery
- **Camera / Audio / Restart**: `C` cycle camera (`Broadcast` / `House Overhead` / `Follow`), `N` mute audio, `R` restart

## Local Run & Determinism Check
```bash
node serve.ts --port 8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
