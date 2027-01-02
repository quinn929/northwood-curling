# NORTHWOOD ICE CLUB: Granite & Broom

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/quinn929/northwood-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/quinn929/northwood-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

An original 3D curling game built with Three.js r170 (offline ES modules, zero build step, zero runtime remote requests). Licensed under MIT ([LICENSE](LICENSE)).

## Quick Start

Serve `game/` locally and open the printed address:

```bash
node serve.ts --port 8080
```

Click **STEP ONTO THE ICE** (or press `Enter`) to drop straight into the default **Last-Rock Free Challenge** (`2–3 DOWN 1`, End 4/4, Red Hammer, prefilled `+1.17 m / 4.44 m/s / OUT-TURN ↺`):

- **No sweep**: curls short into Gold's guard line for a `2–4` loss.
- **Hold `Space` from step `277` and release at `420` (`2.30–3.50 s`)**: taps Gold back to score `+2` and win `4–3` by a **`5.32 cm`** second-point margin (`RED 0.816 m` vs `GOLD 0.869 m`).
- **Start at step `277` and hold `Space` continuously through the throw**: carries past the tap line and finishes tied `3–3` (not every release after `420` ties).

During delivery, live **world-linked callouts** (`RELEASE 4–3` vs `HOLD 3–3`) and the optional **Rock Cam** inset (`[K]`, desktop `HIGH` mode) show the fork directly on the ice without looking away from the moving stone.

## Game Modes

- **Last-Rock Free Challenge (`2–3 DOWN 1` / `2–2 TIED`)**: Fully editable final stone with live dual-branch `RELEASE` vs `HOLD` forecasts, deflection previews, optional Coach outcome strip (`[H]`), and precision end caliper (`LOCAL ZOOM` proportional gauge on `>= 1181×742`).
- **Last-Rock Sweep Drill**: Locked `-0.98 m / 4.29 m/s / IN-TURN ↻` short draw (`2–2` tied). Time `Space` between `2.30–3.50 s` to finish inside the button.
- **Read Their Line · Ice Memory (`A: Ease Off`, `B: Ride the Line`)**: Watch Gold Stone 11 carve a persistent polished lane (or skip straight to Red; skipping Gold does not create a Review clip, while **REPLAY GOLD** plays it through), then compare **Fresh** vs **Worn** ice under the same sweep window (`2.30–3.50 s`). In **Line B** (`+1.06 m / 4.41 m/s / OUT`), the `145.4 cm` **resting-point shift** (separate from scoring margin) turns `3–3` into `4–3` across both `ICE READ` overhead and `CLUB ANGLE` views.
- **Club Cup (3 Final Stones)**:
  - **1 · Thread the Pines**: Clean button draw inside `19.0 cm` with zero contact.
  - **2 · The Promotion**: Raise the marked Red guard into scoring position.
  - **3 · Double or Nothing**: Nudge from `+0.34 m` left to `+0.28 m / 6.85 m/s / OUT`, clear both inside Gold targets (contacts `264 = 5.32 m/s`, `285 = 3.25 m/s`, exits `359` & `368`), and stick the shooter for `+3`.
- **Film Room (Last-Delivery Review)**: Press `V` after any played delivery (skipping Gold in Read Their Line does not create a Review clip; **REPLAY GOLD** plays it through) to scrub the deterministic replay at `1×` or `¼×` (auto slow-motion around contacts) with locked numbered impact discs, fair directional arrowheads, pre-shot scoreboard context, honest `THROUGH / OUT OF PLAY` and `SIDE BOARD / OUT OF PLAY` exits, and explicit FGZ/hog rulings.
- **4- or 6-End Matches (`VS AI SKIP` / `2P LOCAL HOT-SEAT`)**: Full Hammer transfer, Free Guard Zone protection on the first 4 stones, hogged/through/board checks, order-invariant equal-distance scoring, `<0.01 cm` tiny-gap display, and shared persistent polished ice across deliveries.

## Controls

All aiming is intentional — **moving the mouse over the ice never alters a parked shot**.

| Action | Input |
| --- | --- |
| Adjust Aim | Press and drag on the ice, release to park · or `A` / `D` / `←` / `→` (`0.01 m`, `Shift` = `0.10 m`) |
| Adjust Weight | `1`–`5` presets (`GUARD 3.87`, `DRAW 4.36`, `TEE 4.45`, `BACK 4.61`, `TAKE-OUT 6.85 m/s`), slider, scroll wheel, or `W` / `S` / `↑` / `↓` (`0.01 m/s`, `Shift` = `0.05 m/s` wheel / `0.10 m/s` keys) |
| Curl Turn | `Q` (`OUT-TURN ↺`), `E` (`IN-TURN ↻`), or `Tab` to toggle |
| Deliver Stone | Clean click on the ice, `THROW` button, or `Enter` (guarded against focused buttons) |
| Sweep | Hold `Space` or hold left mouse button on the ice during delivery |
| View / Aids | `C` cycle 7 cameras (`BROADCAST`, `TACTICAL`, `ICE READ`, `CLUB ANGLE`, `HOUSE CLOSE`, `OVERHEAD`, `FOLLOW`) · `H` Coach preview · `G` Fresh-ice ghost · `K` live Rock Cam · `P` toggle runtime `HIGH` / `LITE` perf (not context MSAA) |
| Film Room (`V`) | `Space` play/pause · `S` / `Q` toggle `¼×` · `←` / `→` or `A` / `D` step (`Shift` = ±1) · `[` / `]` previous/next contact · `Esc` or `V` close |
| Utility | `N` mute/unmute WebAudio · `R` retry/reset |

## Local Routes & Performance Options

- **Normal play**: `http://localhost:8080/` (no query)
- **Lightweight WebGL mode**: Cold `http://localhost:8080/?perf=lite` or the in-game **LOW-SPEC RELOAD** button creates a fresh non-MSAA WebGL context (`DPR 0.6`, shadow map off, side lights off, Rock Cam off, and `scene.environment` off while retaining stone reflections). Pressing `P` toggles those runtime settings live without recreating the WebGL context or changing context MSAA.
- **Deterministic playback routes** (reproduce real gameplay sequences with zero synthetic state and zero storage writes; unknown `?shot=` values fall back cleanly to normal playable gameplay):
  - `?shot=play&seed=1` — Cover: default `2–3` delivery at step `420` (held sweep, live fork callouts, Rock Cam)
  - `?shot=aim&seed=1` — Ice Memory: Line B after Gold's delivery in `CLUB ANGLE` (`145.4 cm` shift, `WORN 4–3` / `FRESH 3–3`)
  - `?shot=takeout&seed=1` — Film Room: Club Cup Double replay paused at step `368 / 440` (`DOUBLE TAKEOUT`)
  - `?shot=end&seed=1` — Measure: default shot settled `4–3` (`5.32 cm` margin, `LOCAL ZOOM`, `RED 0.816 m` / `GOLD 0.869 m`)
  - `?shot=title&seed=1` — Title menu over Sheet B

## Storage & Runtime

- **Served root**: `game/` (static files only; Three.js r170 is vendored locally in `game/vendor/three.module.min.js`).
- **Network**: Zero remote runtime requests (audio, textures, clubhouse environment map, and physics all run offline in the browser).
- **Local storage**: Only `northwood_club_cup_v1` stores earned Club Cup pins and best metrics (versioned and sanitized). Playback routes (`?shot=...`) never write to `localStorage`.

## Determinism Check

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
