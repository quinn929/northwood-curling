# NORTHWOOD ICE CLUB: Granite & Broom

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/quinn929/northwood-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/quinn929/northwood-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

An original 3D curling game built from scratch with Three.js r170 (offline ES modules, zero build step, zero external network requests) for the make.fun **Make the best curling game** competition.

## Features
- **Nordic Timber Curling Arena (`Sheet B`)**: Pebbled frost ice with procedural bump & sheen, standard House rings (12-ft blue, 8-ft white, 4-ft crimson, button + brass center pin), Hog/Tee/Back/Center lines, cedar sideboards, stone racks, wall sconces, and overhead timber trusses.
- **Last-Rock Dual Modes (End 4 / 4, Hammer)**:
  - **Last-Rock Sweep Drill**: Locked `4.29 m/s` short draw (`IN-TURN ↻`, tied 2–2). Time `SPACE` between the Red Hog Line and Gold guard to curl cleanly to the button, with coaching feedback for short, early, or over-swept releases.
  - **Last-Rock Free Challenge**: Full aim, weight, and curl control on the same tactical 5-stone house (toggle `2–2 TIED` or `2–3 DOWN 1`). Rewards +1 draw, +2 raise takeout, and +3 controlled tap solutions.
- **Calibrated Physics & Sweep Telemetry**: Fixed-step `1/120s` integration with calibrated weights (`GUARD 3.87`, `DRAW 4.36`, `TEE 4.45`, `BACK 4.61`, `TAKE-OUT 6.85 m/s` + `0.01 m/s` fine slider), late-break curl, stamina-backed sweeping, elastic collisions, and locked read-only delivery telemetry comparing no-sweep vs live solver projection.
- **Full Matches & Planned-Sweep AI Skip**: 4- or 6-end matches (`VS AI SKIP` and `2P LOCAL HOT-SEAT`), Hammer transfer, Free Guard Zone protection on the first 4 stones, Hogged/Through validation, order-invariant equal-distance scoring, and a two-stage AI Skip that selects deterministic sweep plans using forward simulations.
- **Broadcast HUD & Procedural Audio**: Deep-pine and brass scoreboard with crisp Hammer badge, shot-rock marker, brass end-measurement caliper ring with boundary margin spokes, four camera angles (`BROADCAST`, `TACTICAL`, `OVERHEAD`, `FOLLOW`), responsive `1024px` layout, and WebAudio synthesized slide/sweep/clack/bell acoustics.

## Controls
- **Aim**: Move mouse across the sheet (or `A` / `D` / `←` / `→`; adjusts world `X` axis in Tactical view)
- **Weight**: `1`–`5` calibrated presets (`GUARD`, `DRAW`, `TEE`, `BACK`, `TAKE-OUT`), scroll wheel, `0.01 m/s` slider, or `W` / `S` / `↑` / `↓`
- **Curl Turn**: `Q` (`OUT-TURN ↺`), `E` (`IN-TURN ↻`), or `Tab` to toggle
- **Deliver Stone**: Left-click on ice or press `Enter` (parameters lock during flight and in Sweep Drill)
- **Sweep**: Hold `Space` or mouse button during delivery
- **Camera / Audio / Retry**: `C` cycle camera (`Broadcast` / `Tactical` / `Overhead` / `Follow`), `N` mute audio, `R` retry or reset

## Local Run & Determinism Check
```bash
node serve.ts --port 8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
