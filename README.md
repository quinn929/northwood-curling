# NORTHWOOD ICE CLUB: Granite & Broom

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/quinn929/northwood-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/quinn929/northwood-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

An original 3D curling game built from scratch with Three.js r170 (offline ES modules, zero build step, zero external network requests) for the make.fun **Make the best curling game** competition.

## Features
- **1924 Nordic Timber Curling Arena (`Sheet B`)**: Glossy pebbled frost ice picking up procedural PMREM clubhouse pendant reflections, hairline-bordered House rings, painted `HOG`/`TEE` edge stencils, woven deep-pine & crimson walkway runner carpets, cedar benches, turned brass stanchions, spare stone & broom racks, warm amber sconce lanterns, mullioned lounge windows, adjacent Sheets A/C context, and the `EST. 1924` club crest wall.
- **Sculpted Stones & Living 3D Curlers**: Smooth `LatheGeometry` speckled granite curling stones with polished striking bands, gooseneck ergonomic handles, and soft radial AO shadows; twin animated 3D sweepers with stone-clearance avoidance and a calling Skip behind the House.
- **Frosted Brush Trail & Impact VFX**: Diagonal chevron broom-stroke trails with glacial-cyan melt halos, smooth coasting running-band sheen, faceted crystalline ice shards, and expanding collision shockwave rings.
- **Last-Rock Dual Modes (End 4 / 4, Hammer)**:
  - **Last-Rock Free Challenge**: Default `2–3 DOWN 1` comeback prefilled with `+1.17 m / 4.44 m/s / OUT-TURN ↺` (editable) — no sweep ends `2–4`, releasing `SPACE` past the Gold guard taps Gold back for a `4–3` win (`5.32 cm` 2nd-point margin), holding through ends `3–3`. Also supports `2–2 TIED` and +1/+2/+3 lines.
  - **Last-Rock Sweep Drill**: Locked `4.29 m/s` short draw (`IN-TURN ↻`, tied 2–2). Time `SPACE` between the Red Hog Line and Gold guard to curl cleanly to the button.
- **Calibrated Physics, Displayed-Aim Fidelity & Triple-Phase HUD**: Fixed-step `1/120s` integration with integer-step prediction (`GUARD 3.87`, `DRAW 4.36`, `TEE 4.45`, `BACK 4.61`, `TAKE-OUT 6.85 m/s`), click/tap launches the exact displayed aim (no re-raycast on click, `Enter` guards focused buttons), cumulative arc-length dashed prediction ribbons with deflected-stone previews, optional Coach outcome previews (`[H]`), selectable `HIGH` / `LITE` performance mode (`[P]` or `?perf=lite`), five playable cameras (`BROADCAST`, `TACTICAL`, `HOUSE CLOSE`, `OVERHEAD`, `FOLLOW`), responsive `1024px` layout, and WebAudio acoustics.
- **Full Matches & Planned-Sweep AI Skip**: 4- or 6-end matches (`VS AI SKIP` and `2P LOCAL HOT-SEAT`), Hammer transfer, Free Guard Zone protection on the first 4 stones, Hogged/Through validation, order-invariant equal-distance scoring, and a two-stage AI Skip that selects deterministic sweep plans via forward simulation.
- **Clean Modular Source (Zero Build Step)**: `game/index.html`, `game/styles.css`, and 17 single-responsibility ES modules (`config`, `rng`, `physics`, `rules`, `ai`, `textures`, `rink`, `stones`, `curlers`, `sweeper`, `overlays`, `camera`, `hud`, `input`, `audio`, `shots`, `main`).

## Controls
- **Aim**: Move mouse across the sheet (or `A` / `D` / `←` / `→`; adjusts world `X` axis in Tactical view)
- **Weight**: `1`–`5` calibrated presets (`GUARD`, `DRAW`, `TEE`, `BACK`, `TAKE-OUT`), scroll wheel, `0.01 m/s` slider, or `W` / `S` / `↑` / `↓`
- **Curl Turn**: `Q` (`OUT-TURN ↺`), `E` (`IN-TURN ↻`), or `Tab` to toggle
- **Deliver Stone**: Left-click on ice or press `Enter` (parameters lock during flight and in Sweep Drill)
- **Sweep**: Hold `Space` or mouse button during delivery
- **Camera / Audio / Coach / Perf / Retry**: `C` cycle camera (`Broadcast` / `Tactical` / `House Close` / `Overhead` / `Follow`), `N` mute audio, `H` toggle Coach outcome previews, `P` toggle `HIGH` / `LITE` performance mode, `R` retry or reset

## Local Run & Determinism Check
```bash
node serve.ts --port 8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
