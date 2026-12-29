// Restrained deep-pine and brass broadcast HUD:
// cached scoreboard, dual-phase bottom bar (aim controls vs read-only delivery telemetry),
// responsive 1024px layout, Last-Rock menu, and caliper measurement summary.

import { TEAMS, WEIGHT_BOUNDS, WEIGHT_PRESETS } from './config.js';
import { currentThrowTeam, evaluateHouseScore, isChallengeMode, stonesRemainingForTeam } from './rules.js';

const HAMMER_SVG = `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" style="vertical-align:-2px;flex-shrink:0;"><path d="M9.8 1.5l4.7 4.7-1.6 1.6-1.2-1.2-6.8 6.8-1.8-1.8 6.8-6.8-1.3-1.3 1.2-2zM2.2 6.2l3.1-3.1 2.2 2.2-1.4 1.4-1.7-1.7-1.1 1.1 1.7 1.7-1.1 1.1-1.7-2.7z"/></svg>`;

function injectStyles() {
  if (document.getElementById('northwood-hud-styles')) return;
  const style = document.createElement('style');
  style.id = 'northwood-hud-styles';
  style.textContent = `
    .nw-hud {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 12px 14px;
      pointer-events: none;
    }
    .nw-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    .nw-board {
      pointer-events: auto;
      background: linear-gradient(180deg, rgba(16, 42, 32, 0.94), rgba(11, 28, 21, 0.94));
      border: 1.5px solid #c9a452;
      border-radius: 10px;
      padding: 7px 13px;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .nw-club-badge {
      display: flex;
      flex-direction: column;
      border-right: 1px solid rgba(201, 164, 82, 0.35);
      padding-right: 13px;
    }
    .nw-club-title {
      font-size: 10px;
      letter-spacing: 1.4px;
      color: #d7b25f;
      font-weight: 700;
      white-space: nowrap;
    }
    .nw-end-readout {
      font-size: 20px;
      font-weight: 800;
      color: #f8f4e8;
      letter-spacing: 0.4px;
      line-height: 1.15;
      white-space: nowrap;
    }
    .nw-hammer-pill {
      margin-top: 3px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.6px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      color: #f6eed8;
      white-space: nowrap;
    }
    .nw-grid {
      border-collapse: collapse;
      font-size: 12px;
      text-align: center;
    }
    .nw-grid th {
      color: #aec2b6;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 7px 3px;
      border-bottom: 1px solid rgba(201, 164, 82, 0.25);
    }
    .nw-grid td {
      padding: 2px 7px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .nw-team-cell {
      display: flex;
      align-items: center;
      gap: 6px;
      text-align: left;
      min-width: 82px;
    }
    .nw-dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      border: 2px solid #f7f4eb;
      flex-shrink: 0;
    }
    .nw-tot {
      background: rgba(201, 164, 82, 0.2);
      color: #ffe399;
      font-size: 17px;
      font-weight: 900;
      border-radius: 4px;
      min-width: 28px;
    }
    .nw-pips {
      display: flex;
      gap: 3px;
      align-items: center;
      padding-left: 4px;
    }
    .nw-pip {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.48);
    }
    .nw-pip.empty { opacity: 0.2; }
    .nw-status-box {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
    }
    .nw-shot-card {
      background: linear-gradient(180deg, rgba(16, 42, 32, 0.94), rgba(10, 26, 20, 0.94));
      border: 1.5px solid #c9a452;
      border-radius: 9px;
      padding: 6px 14px;
      text-align: right;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.38);
    }
    .nw-shot-kicker {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1.1px;
      color: #d7b25f;
      white-space: nowrap;
    }
    .nw-shot-main {
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.4px;
      color: #f8f4e8;
      white-space: nowrap;
    }
    .nw-toast {
      background: rgba(168, 42, 36, 0.94);
      border: 1px solid #ffd88a;
      color: #fffaf0;
      padding: 4px 11px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.5px;
      display: none;
      max-width: 340px;
      text-align: right;
    }
    .nw-dock-wrap {
      display: flex;
      justify-content: center;
      width: 100%;
    }
    .nw-dock {
      pointer-events: auto;
      max-width: calc(100vw - 24px);
      background: linear-gradient(180deg, rgba(16, 42, 32, 0.94), rgba(10, 26, 20, 0.96));
      border: 1.5px solid rgba(201, 164, 82, 0.88);
      border-radius: 11px;
      padding: 7px 12px;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      align-items: center;
      gap: 7px 11px;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
    }
    .nw-dock.telemetry {
      flex-wrap: nowrap;
      padding: 8px 16px;
      gap: 0;
    }
    .nw-tel-cell {
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 0 15px;
      border-right: 1px solid rgba(201, 164, 82, 0.28);
      min-width: 132px;
    }
    .nw-tel-cell:first-child { padding-left: 4px; }
    .nw-tel-cell:last-child { border-right: none; padding-right: 4px; }
    .nw-tel-kicker {
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 1.1px;
      color: #c9a452;
      white-space: nowrap;
      margin-bottom: 2px;
    }
    .nw-tel-val {
      font-size: 13px;
      font-weight: 800;
      color: #f8f4e8;
      white-space: nowrap;
    }
    .nw-tel-val.cyan { color: #67dcff; }
    .nw-tel-val.gold { color: #ffe08a; }
    .nw-group {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .nw-label {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.8px;
      color: #d7b25f;
      white-space: nowrap;
    }
    .nw-speed-readout {
      font-size: 11px;
      font-weight: 800;
      color: #ffe399;
      min-width: 92px;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .nw-aim-readout {
      font-size: 11px;
      font-weight: 800;
      color: #9ce6ff;
      background: rgba(0, 0, 0, 0.28);
      border: 1px solid rgba(78, 198, 255, 0.35);
      border-radius: 5px;
      padding: 3px 6px;
      min-width: 78px;
      text-align: center;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .nw-drill-pill {
      background: rgba(201, 164, 82, 0.14);
      border: 1px solid rgba(201, 164, 82, 0.5);
      border-radius: 7px;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 700;
      color: #f7eed6;
      white-space: nowrap;
    }
    .nw-btn {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(215, 178, 95, 0.35);
      color: #f2ede0;
      padding: 5px 8px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.12s, border-color 0.12s;
    }
    .nw-btn:hover:not(:disabled) { background: rgba(215, 178, 95, 0.22); }
    .nw-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .nw-btn.active {
      background: #c9a452;
      color: #13251d;
      border-color: #f7df9d;
    }
    .nw-btn.throw {
      background: linear-gradient(180deg, #cf3f36, #a4241d);
      border-color: #ff9c8a;
      color: #fff;
      padding: 6px 12px;
      font-weight: 800;
      letter-spacing: 0.5px;
    }
    .nw-btn.throw.gold {
      background: linear-gradient(180deg, #e7ae2d, #b87e10);
      border-color: #ffe399;
      color: #1c1607;
    }
    .nw-sweep-bar {
      width: 96px;
      height: 8px;
      background: rgba(0, 0, 0, 0.45);
      border: 1px solid rgba(215, 178, 95, 0.45);
      border-radius: 999px;
      overflow: hidden;
    }
    .nw-sweep-bar.compact { width: 64px; }
    .nw-sweep-fill {
      height: 100%;
      width: 100%;
      background: linear-gradient(90deg, #3ec5ff, #c9f3ff);
      transition: width 0.05s linear;
    }
    .nw-sweep-fill.active {
      box-shadow: 0 0 8px #4ed2ff;
    }
    .nw-slider {
      width: 78px;
      accent-color: #d7b25f;
      cursor: pointer;
    }
    .nw-overlay {
      position: absolute;
      inset: 0;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(8, 19, 15, 0.58);
      pointer-events: auto;
    }
    .nw-overlay.open { display: flex; }
    .nw-card {
      background: linear-gradient(180deg, #143327, #0c2119);
      border: 2px solid #d7b25f;
      border-radius: 14px;
      padding: 22px 28px;
      max-width: 580px;
      width: 92%;
      text-align: center;
      box-shadow: 0 24px 58px rgba(0, 0, 0, 0.68);
    }
    .nw-card h1 {
      font-size: 27px;
      letter-spacing: 1px;
      color: #f8f2e1;
      margin-bottom: 3px;
    }
    .nw-card .sub {
      font-size: 11px;
      letter-spacing: 1.8px;
      color: #d7b25f;
      font-weight: 700;
      margin-bottom: 12px;
    }
    .nw-card p {
      font-size: 13px;
      line-height: 1.48;
      color: #dce6df;
      margin-bottom: 14px;
    }
    .nw-mode-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 9px;
      margin-bottom: 12px;
      text-align: left;
    }
    .nw-mode-tile {
      background: rgba(255, 255, 255, 0.05);
      border: 1.5px solid rgba(215, 178, 95, 0.35);
      border-radius: 9px;
      padding: 10px 12px;
      cursor: pointer;
      color: #f2ede0;
      transition: background 0.12s, border-color 0.12s;
    }
    .nw-mode-tile:hover { background: rgba(215, 178, 95, 0.14); }
    .nw-mode-tile.active {
      background: rgba(201, 164, 82, 0.2);
      border-color: #f5d882;
    }
    .nw-mode-title {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.4px;
      color: #ffe399;
      margin-bottom: 2px;
    }
    .nw-mode-desc {
      font-size: 11px;
      color: #c8dad0;
      line-height: 1.3;
    }
    .nw-row {
      display: flex;
      justify-content: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .nw-cta {
      background: linear-gradient(180deg, #dfc06f, #b58d34);
      color: #12241c;
      border: none;
      border-radius: 8px;
      padding: 9px 20px;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.6px;
      cursor: pointer;
    }
    .nw-cta:hover { filter: brightness(1.07); }
    .nw-caliper {
      position: absolute;
      right: 16px;
      top: 102px;
      background: linear-gradient(180deg, rgba(16, 42, 32, 0.96), rgba(10, 26, 20, 0.96));
      border: 1.5px solid #d7b25f;
      border-radius: 10px;
      padding: 13px 16px;
      pointer-events: auto;
      display: none;
      width: 286px;
      box-shadow: 0 14px 32px rgba(0,0,0,0.52);
    }
    .nw-caliper.open { display: block; }
    .nw-caliper-tier {
      display: inline-block;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 1px;
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(201, 164, 82, 0.22);
      border: 1px solid #d7b25f;
      color: #ffe399;
      margin-bottom: 6px;
    }
    .nw-caliper-margin {
      background: rgba(0, 0, 0, 0.28);
      border-left: 3px solid #f0c954;
      padding: 5px 8px;
      border-radius: 4px;
      font-size: 11px;
      color: #f6eed8;
      margin: 7px 0;
      font-variant-numeric: tabular-nums;
    }
    .nw-caliper-actions {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 9px;
    }
    .nw-caliper-subrow {
      display: flex;
      gap: 6px;
    }
    .nw-caliper-subrow .nw-btn { flex: 1; text-align: center; }

    @media (max-width: 1140px) {
      .nw-board { padding: 6px 10px; gap: 10px; }
      .nw-end-readout { font-size: 17px; }
      .nw-grid th, .nw-grid td { padding: 2px 5px; }
      .nw-dock { padding: 6px 10px; gap: 6px 8px; }
      .nw-tel-cell { padding: 0 10px; min-width: 112px; }
      .nw-tel-val { font-size: 12px; }
      .nw-caliper { width: 256px; right: 12px; top: 96px; }
    }
  `;
  document.head.appendChild(style);
}

function nearestPresetInfo(speed) {
  let best = WEIGHT_PRESETS[0];
  let bestDiff = Infinity;
  for (const p of WEIGHT_PRESETS) {
    const d = Math.abs(p.speed - speed);
    if (d < bestDiff) {
      bestDiff = d;
      best = p;
    }
  }
  if (bestDiff <= 0.04) return best.label;
  if (speed < WEIGHT_PRESETS[1].speed && speed > WEIGHT_PRESETS[0].speed + 0.15) return 'SHORT';
  if (speed > WEIGHT_PRESETS[3].speed + 0.06 && speed < 5.6) return 'TAP';
  return best.label;
}

export function createHud(container, callbacks) {
  injectStyles();

  container.innerHTML = `
    <div class="nw-hud">
      <div class="nw-top">
        <div class="nw-board" id="nw-scoreboard">
          <div class="nw-club-badge">
            <div class="nw-club-title">NORTHWOOD · SHEET B</div>
            <div class="nw-end-readout" id="nw-end-text">END 1 / 4</div>
            <div class="nw-hammer-pill" id="nw-hammer-pill"></div>
          </div>
          <table class="nw-grid" id="nw-score-table"></table>
        </div>
        <div class="nw-status-box">
          <div class="nw-shot-card">
            <div class="nw-shot-kicker" id="nw-shot-kicker">STONE 1 / 12</div>
            <div class="nw-shot-main" id="nw-shot-main">HOUSE OPEN</div>
          </div>
          <div class="nw-toast" id="nw-toast"></div>
        </div>
      </div>

      <div class="nw-caliper" id="nw-caliper">
        <div class="nw-caliper-tier" id="nw-caliper-tier">END MEASUREMENT</div>
        <div id="nw-caliper-title" style="font-size:18px;font-weight:900;color:#fff;line-height:1.15;">RED SCORES +2</div>
        <div id="nw-caliper-score" style="font-size:12px;font-weight:700;color:#ffe399;margin-top:2px;"></div>
        <div class="nw-caliper-margin" id="nw-caliper-margin" style="display:none;"></div>
        <div id="nw-caliper-detail" style="font-size:12px;color:#d7e3dc;line-height:1.35;margin-top:4px;"></div>
        <div class="nw-caliper-actions">
          <button class="nw-cta" id="nw-primary-end-btn" style="width:100%;padding:8px 10px;font-size:13px;">NEXT END →</button>
          <div class="nw-caliper-subrow">
            <button class="nw-btn" id="nw-secondary-end-btn">FREE CHALLENGE</button>
            <button class="nw-btn" id="nw-menu-end-btn">MENU</button>
          </div>
        </div>
      </div>

      <div class="nw-dock-wrap">
        <div class="nw-dock" id="nw-dock-aim">
          <div class="nw-group" id="nw-aim-controls">
            <span class="nw-label">WEIGHT</span>
            <div id="nw-preset-btns" class="nw-group"></div>
            <input id="nw-weight-slider" class="nw-slider" type="range" min="${WEIGHT_BOUNDS.MIN_SPEED}" max="${WEIGHT_BOUNDS.MAX_SPEED}" step="0.01" value="4.45" />
            <span id="nw-weight-val" class="nw-speed-readout">4.45 m/s · TEE</span>
            <span id="nw-aim-val" class="nw-aim-readout">AIM -1.00 m</span>
          </div>
          <div class="nw-group" id="nw-turn-controls">
            <span class="nw-label">CURL</span>
            <button class="nw-btn active" id="nw-turn-in">IN-TURN ↻</button>
            <button class="nw-btn" id="nw-turn-out">OUT-TURN ↺</button>
          </div>
          <div class="nw-drill-pill" id="nw-drill-info" style="display:none;"></div>
          <div class="nw-group">
            <span class="nw-label">SWEEP</span>
            <div class="nw-sweep-bar compact"><div class="nw-sweep-fill" id="nw-aim-sweep-fill"></div></div>
          </div>
          <div class="nw-group">
            <button class="nw-btn throw" id="nw-throw-btn">THROW [ENTER]</button>
            <button class="nw-btn" id="nw-retry-btn" title="Retry / Reset [R]">RETRY</button>
            <button class="nw-btn" id="nw-cam-btn" title="Cycle Camera [C]">CAM</button>
            <button class="nw-btn" id="nw-mute-btn" title="Mute [N]">AUDIO</button>
            <button class="nw-btn" id="nw-menu-btn" title="Main Menu">MENU</button>
          </div>
        </div>

        <div class="nw-dock telemetry" id="nw-dock-delivery" style="display:none;">
          <div class="nw-tel-cell">
            <div class="nw-tel-kicker" id="nw-tel-team">RED DELIVERY</div>
            <div class="nw-tel-val" id="nw-tel-launch">4.29 m/s · IN-TURN</div>
          </div>
          <div class="nw-tel-cell">
            <div class="nw-tel-kicker" id="nw-tel-sweep-kicker">SWEEP · 100%</div>
            <div class="nw-sweep-bar" style="margin-top:3px;"><div class="nw-sweep-fill" id="nw-del-sweep-fill"></div></div>
          </div>
          <div class="nw-tel-cell">
            <div class="nw-tel-kicker">NO SWEEP</div>
            <div class="nw-tel-val gold" id="nw-tel-nosweep">—</div>
          </div>
          <div class="nw-tel-cell">
            <div class="nw-tel-kicker" id="nw-tel-proj-kicker">PROJECTED FINISH</div>
            <div class="nw-tel-val cyan" id="nw-tel-proj">—</div>
          </div>
          <div class="nw-tel-cell">
            <div class="nw-tel-kicker">SPACE</div>
            <div class="nw-tel-val" id="nw-tel-cue">Hold to sweep</div>
          </div>
        </div>
      </div>
    </div>

    <div class="nw-overlay" id="nw-title-overlay">
      <div class="nw-card">
        <div class="sub">EST. 1924 · NORDIC TIMBER RINK · SHEET B</div>
        <h1>NORTHWOOD ICE CLUB</h1>
        <p><strong>Granite &amp; Broom</strong> — Calibrated curling physics, real sweep timing, and tactical Hammer endings on pebbled frost ice.</p>
        <div class="nw-mode-grid">
          <button class="nw-mode-tile active" data-mode="challenge_drill" id="nw-tile-drill">
            <div class="nw-mode-title">LAST-ROCK SWEEP DRILL</div>
            <div class="nw-mode-desc">End 4/4, tied 2–2. Locked 4.29 m/s short draw — time SPACE to curl into the button.</div>
          </button>
          <button class="nw-mode-tile" data-mode="challenge_free" id="nw-tile-free">
            <div class="nw-mode-title">LAST-ROCK FREE CHALLENGE</div>
            <div class="nw-mode-desc">Full control on End 4/4. Find +1 draw, +2 raise takeout, or +3 controlled tap.</div>
          </button>
          <button class="nw-mode-tile" data-mode="ai" id="nw-tile-ai">
            <div class="nw-mode-title">MATCH VS AI SKIP</div>
            <div class="nw-mode-desc">4 or 6 ends with FGZ protection, Hammer transfer, and planned-sweep AI.</div>
          </button>
          <button class="nw-mode-tile" data-mode="local2p" id="nw-tile-2p">
            <div class="nw-mode-title">2P LOCAL HOT-SEAT</div>
            <div class="nw-mode-desc">Play both Red &amp; Gold on one keyboard with full rules and end measurement.</div>
          </button>
        </div>
        <div class="nw-row" id="nw-subopt-challenge" style="display:none;">
          <button class="nw-btn active" id="nw-var-tied">2–2 TIED</button>
          <button class="nw-btn" id="nw-var-down1">2–3 DOWN 1</button>
        </div>
        <div class="nw-row" id="nw-subopt-match" style="display:none;">
          <button class="nw-btn active" id="nw-ends-4">4 ENDS</button>
          <button class="nw-btn" id="nw-ends-6">6 ENDS</button>
        </div>
        <p style="font-size:11px;color:#b8ccc0;margin-bottom:12px;">Mouse / A-D Aim · Scroll / 1–5 Weight · Q/E Curl · Enter/Click Throw · Hold Space Sweep · C Camera · R Retry</p>
        <button class="nw-cta" id="nw-start-btn">STEP ONTO THE ICE</button>
      </div>
    </div>
  `;

  const endTextEl = container.querySelector('#nw-end-text');
  const hammerPillEl = container.querySelector('#nw-hammer-pill');
  const scoreTableEl = container.querySelector('#nw-score-table');
  const shotKickerEl = container.querySelector('#nw-shot-kicker');
  const shotMainEl = container.querySelector('#nw-shot-main');
  const toastEl = container.querySelector('#nw-toast');

  const dockAim = container.querySelector('#nw-dock-aim');
  const dockDelivery = container.querySelector('#nw-dock-delivery');
  const aimControls = container.querySelector('#nw-aim-controls');
  const turnControls = container.querySelector('#nw-turn-controls');
  const drillInfo = container.querySelector('#nw-drill-info');
  const presetWrap = container.querySelector('#nw-preset-btns');
  const weightSlider = container.querySelector('#nw-weight-slider');
  const weightVal = container.querySelector('#nw-weight-val');
  const aimVal = container.querySelector('#nw-aim-val');
  const turnInBtn = container.querySelector('#nw-turn-in');
  const turnOutBtn = container.querySelector('#nw-turn-out');
  const aimSweepFill = container.querySelector('#nw-aim-sweep-fill');
  const throwBtn = container.querySelector('#nw-throw-btn');
  const retryBtn = container.querySelector('#nw-retry-btn');
  const camBtn = container.querySelector('#nw-cam-btn');
  const muteBtn = container.querySelector('#nw-mute-btn');
  const menuBtn = container.querySelector('#nw-menu-btn');

  const telTeam = container.querySelector('#nw-tel-team');
  const telLaunch = container.querySelector('#nw-tel-launch');
  const telSweepKicker = container.querySelector('#nw-tel-sweep-kicker');
  const delSweepFill = container.querySelector('#nw-del-sweep-fill');
  const telNoSweep = container.querySelector('#nw-tel-nosweep');
  const telProjKicker = container.querySelector('#nw-tel-proj-kicker');
  const telProj = container.querySelector('#nw-tel-proj');
  const telCue = container.querySelector('#nw-tel-cue');

  const titleOverlay = container.querySelector('#nw-title-overlay');
  const caliperEl = container.querySelector('#nw-caliper');
  const caliperTier = container.querySelector('#nw-caliper-tier');
  const caliperTitle = container.querySelector('#nw-caliper-title');
  const caliperScore = container.querySelector('#nw-caliper-score');
  const caliperMargin = container.querySelector('#nw-caliper-margin');
  const caliperDetail = container.querySelector('#nw-caliper-detail');
  const primaryEndBtn = container.querySelector('#nw-primary-end-btn');
  const secondaryEndBtn = container.querySelector('#nw-secondary-end-btn');
  const menuEndBtn = container.querySelector('#nw-menu-end-btn');

  const presetButtons = new Map();
  for (const preset of WEIGHT_PRESETS) {
    const btn = document.createElement('button');
    btn.className = 'nw-btn';
    btn.textContent = preset.label;
    btn.title = `${preset.hint} (${preset.speed.toFixed(2)} m/s)`;
    btn.addEventListener('click', () => callbacks.onSetSpeed(preset.speed));
    presetWrap.appendChild(btn);
    presetButtons.set(preset.id, { btn, preset });
  }

  weightSlider.addEventListener('input', () => {
    callbacks.onSetSpeed(parseFloat(weightSlider.value));
  });
  turnInBtn.addEventListener('click', () => callbacks.onSetTurn(1));
  turnOutBtn.addEventListener('click', () => callbacks.onSetTurn(-1));
  throwBtn.addEventListener('click', () => callbacks.onThrow());
  retryBtn.addEventListener('click', () => callbacks.onRetry());
  camBtn.addEventListener('click', () => callbacks.onCycleCamera());
  muteBtn.addEventListener('click', () => callbacks.onToggleMute());
  menuBtn.addEventListener('click', () => callbacks.onOpenMenu());

  primaryEndBtn.addEventListener('click', () => callbacks.onPrimaryEndAction());
  secondaryEndBtn.addEventListener('click', () => callbacks.onSecondaryEndAction());
  menuEndBtn.addEventListener('click', () => callbacks.onOpenMenu());

  // Menu state
  let selectedMode = 'challenge_drill';
  let selectedEnds = 4;
  let selectedVariant = 'tied';
  const modeTiles = Array.from(container.querySelectorAll('.nw-mode-tile'));
  const suboptChallenge = container.querySelector('#nw-subopt-challenge');
  const suboptMatch = container.querySelector('#nw-subopt-match');
  const varTiedBtn = container.querySelector('#nw-var-tied');
  const varDown1Btn = container.querySelector('#nw-var-down1');
  const ends4Btn = container.querySelector('#nw-ends-4');
  const ends6Btn = container.querySelector('#nw-ends-6');
  const startBtn = container.querySelector('#nw-start-btn');

  function syncMenuSelection() {
    for (const tile of modeTiles) {
      tile.classList.toggle('active', tile.dataset.mode === selectedMode);
    }
    suboptChallenge.style.display = selectedMode === 'challenge_free' ? 'flex' : 'none';
    suboptMatch.style.display = selectedMode === 'ai' || selectedMode === 'local2p' ? 'flex' : 'none';
  }
  for (const tile of modeTiles) {
    tile.addEventListener('click', () => {
      selectedMode = tile.dataset.mode;
      syncMenuSelection();
    });
  }
  varTiedBtn.addEventListener('click', () => {
    selectedVariant = 'tied';
    varTiedBtn.classList.add('active');
    varDown1Btn.classList.remove('active');
  });
  varDown1Btn.addEventListener('click', () => {
    selectedVariant = 'down1';
    varDown1Btn.classList.add('active');
    varTiedBtn.classList.remove('active');
  });
  ends4Btn.addEventListener('click', () => {
    selectedEnds = 4;
    ends4Btn.classList.add('active');
    ends6Btn.classList.remove('active');
  });
  ends6Btn.addEventListener('click', () => {
    selectedEnds = 6;
    ends6Btn.classList.add('active');
    ends4Btn.classList.remove('active');
  });
  startBtn.addEventListener('click', () => {
    callbacks.onStartMode({
      mode: selectedMode,
      totalEnds: selectedEnds,
      scoreVariant: selectedVariant,
    });
  });

  // Render caches to eliminate per-frame DOM thrashing
  let cache = {
    scoreKey: '',
    statusKey: '',
    toastKey: '',
    dockMode: '',
    aimKey: '',
    delKey: '',
    titleOpen: null,
  };

  function renderPips(remaining, colorHex) {
    let html = '<div class="nw-pips">';
    for (let i = 0; i < 6; i++) {
      const filled = i < remaining;
      html += `<span class="nw-pip${filled ? '' : ' empty'}" style="background:${colorHex};"></span>`;
    }
    html += '</div>';
    return html;
  }

  function renderScoreboardIfNeeded(match) {
    const showHammer = match.phase !== 'match_over';
    const scoreKey = [
      match.end,
      match.totalEnds,
      match.hammer,
      showHammer ? 1 : 0,
      match.stonesThrownInEnd,
      match.totals.red,
      match.totals.gold,
      match.scores.red.join(','),
      match.scores.gold.join(','),
    ].join('|');

    if (cache.scoreKey === scoreKey) return;
    cache.scoreKey = scoreKey;

    endTextEl.textContent = `END ${match.end} / ${match.totalEnds}`;
    const hammerTeam = TEAMS[match.hammer];
    if (showHammer) {
      hammerPillEl.innerHTML = `${HAMMER_SVG}<span>HAMMER: ${hammerTeam.short}</span>`;
      hammerPillEl.style.border = `1px solid ${hammerTeam.primary}`;
      hammerPillEl.style.color = hammerTeam.accent;
    } else {
      hammerPillEl.innerHTML = `<span>FINAL SCORE</span>`;
      hammerPillEl.style.border = `1px solid #c9a452`;
      hammerPillEl.style.color = `#ffe399`;
    }

    let headCells = '<th>TEAM</th>';
    for (let e = 1; e <= match.totalEnds; e++) headCells += `<th>${e}</th>`;
    headCells += '<th>TOT</th><th>STONES</th>';

    const rows = ['red', 'gold']
      .map((tid) => {
        const team = TEAMS[tid];
        const rem = stonesRemainingForTeam(match, tid);
        const hBadge =
          showHammer && match.hammer === tid
            ? ` <span title="Hammer" style="color:${team.accent};">${HAMMER_SVG}</span>`
            : '';
        const endCells = match.scores[tid]
          .map((val, idx) => {
            const isCurr = idx + 1 === match.end && val === null;
            return `<td style="color:${isCurr ? '#ffe399' : '#f2ede0'};">${val === null ? (isCurr ? '·' : '–') : val}</td>`;
          })
          .join('');
        return `<tr>
          <td><div class="nw-team-cell"><span class="nw-dot" style="background:${team.primary};"></span><span>${team.short}${hBadge}</span></div></td>
          ${endCells}
          <td class="nw-tot">${match.totals[tid]}</td>
          <td>${renderPips(rem, team.primary)}</td>
        </tr>`;
      })
      .join('');

    scoreTableEl.innerHTML = `<thead><tr>${headCells}</tr></thead><tbody>${rows}</tbody>`;
  }

  function update(match, aimState, activeDelivery, sweepHeat, sweepingNow, cameraLabel, muted, previewWarning = '') {
    renderScoreboardIfNeeded(match);

    const house = evaluateHouseScore(match.stones);
    const turnTeam = currentThrowTeam(match);
    const teamObj = TEAMS[turnTeam];
    const isLastRock = match.stonesThrownInEnd >= match.stonesPerTeam * 2 - 1;
    const stoneNum = Math.min(match.stonesPerTeam * 2, match.stonesThrownInEnd + 1);

    let kicker = '';
    let mainLine = '';
    if (match.phase === 'match_over') {
      kicker = `FINAL · END ${match.end}/${match.totalEnds}`;
      mainLine =
        match.totals.red > match.totals.gold
          ? `RED WINS ${match.totals.red}–${match.totals.gold}`
          : match.totals.gold > match.totals.red
          ? `GOLD WINS ${match.totals.gold}–${match.totals.red}`
          : `TIED ${match.totals.red}–${match.totals.gold}`;
    } else if (match.phase === 'end_summary') {
      kicker = `END ${match.end} COMPLETE`;
      mainLine = house.leader ? `${TEAMS[house.leader].short} SCORES +${house.points}` : 'BLANK END';
    } else {
      kicker = isLastRock
        ? `LAST ROCK · ${stoneNum}/${match.stonesPerTeam * 2}`
        : `STONE ${stoneNum}/${match.stonesPerTeam * 2} · ${teamObj.short}`;
      mainLine = house.leader
        ? `${TEAMS[house.leader].short} LIES ${house.points}`
        : house.tieClosest
        ? 'EXACT TIE ON BUTTON'
        : 'HOUSE OPEN';
    }

    const statusKey = `${kicker}|${mainLine}`;
    if (cache.statusKey !== statusKey) {
      cache.statusKey = statusKey;
      shotKickerEl.textContent = kicker;
      shotMainEl.textContent = mainLine;
    }

    const toastText = match.phase === 'aim' && previewWarning ? previewWarning : match.lastNotice;
    if (cache.toastKey !== toastText) {
      cache.toastKey = toastText;
      if (toastText) {
        toastEl.textContent = toastText;
        toastEl.style.display = 'block';
      } else {
        toastEl.style.display = 'none';
      }
    }

    const isDeliveryBar = match.phase === 'delivery' && Boolean(activeDelivery);
    const modeTag = isDeliveryBar ? 'delivery' : 'aim';
    if (cache.dockMode !== modeTag) {
      cache.dockMode = modeTag;
      dockAim.style.display = isDeliveryBar ? 'none' : 'flex';
      dockDelivery.style.display = isDeliveryBar ? 'flex' : 'none';
    }

    if (isDeliveryBar) {
      const pct = Math.round(sweepHeat * 100);
      const delKey = [
        activeDelivery.team,
        activeDelivery.speed.toFixed(2),
        activeDelivery.turn,
        pct,
        sweepingNow ? 1 : 0,
        activeDelivery.noSweepLabel,
        activeDelivery.projKicker,
        activeDelivery.projectedLabel,
        activeDelivery.cueText,
      ].join('|');

      if (cache.delKey !== delKey) {
        cache.delKey = delKey;
        telTeam.textContent = `${TEAMS[activeDelivery.team].short} DELIVERY`;
        telLaunch.textContent = `${activeDelivery.speed.toFixed(2)} m/s · ${activeDelivery.turn > 0 ? 'IN-TURN ↻' : 'OUT-TURN ↺'}`;
        telSweepKicker.textContent = `${sweepingNow ? 'SWEEPING' : 'SWEEP READY'} · ${pct}%`;
        delSweepFill.style.width = `${pct}%`;
        delSweepFill.classList.toggle('active', sweepingNow);
        telNoSweep.textContent = activeDelivery.noSweepLabel;
        telProjKicker.textContent = activeDelivery.projKicker || 'PROJECTED FINISH';
        telProj.textContent = activeDelivery.projectedLabel;
        telCue.textContent = activeDelivery.cueText;
      }
    } else {
      const isDrill = match.mode === 'challenge_drill';
      const heatPct = Math.round(sweepHeat * 100);
      const canThrow = match.phase === 'aim' && (match.mode !== 'ai' || turnTeam === match.playerTeam);
      const aimKey = [
        isDrill ? 1 : 0,
        aimState.aimX.toFixed(2),
        aimState.speed.toFixed(2),
        aimState.turn,
        heatPct,
        canThrow ? 1 : 0,
        turnTeam,
        cameraLabel,
        muted ? 1 : 0,
        match.mode,
      ].join('|');

      if (cache.aimKey !== aimKey) {
        cache.aimKey = aimKey;
        aimControls.style.display = isDrill ? 'none' : 'flex';
        turnControls.style.display = isDrill ? 'none' : 'flex';
        drillInfo.style.display = isDrill ? 'block' : 'none';
        if (isDrill) {
          drillInfo.textContent = 'DRILL LOCKED: AIM -0.98 m · 4.29 m/s · IN-TURN ↻ · Hold SPACE from Hog Line → Gold Guard';
        }

        weightSlider.value = String(aimState.speed);
        weightVal.textContent = `${aimState.speed.toFixed(2)} m/s · ${nearestPresetInfo(aimState.speed)}`;
        const cleanedAim = Math.abs(aimState.aimX) < 0.005 ? 0 : aimState.aimX;
        aimVal.textContent = `AIM ${cleanedAim > 0 ? '+' : ''}${cleanedAim.toFixed(2)} m`;

        let bestPresetId = null;
        let bestPresetDiff = Infinity;
        for (const { preset } of presetButtons.values()) {
          const diff = Math.abs(preset.speed - aimState.speed);
          if (diff < bestPresetDiff) {
            bestPresetDiff = diff;
            bestPresetId = preset.id;
          }
        }
        for (const [id, { btn }] of presetButtons.entries()) {
          btn.classList.toggle('active', id === bestPresetId && bestPresetDiff <= 0.05);
        }

        turnInBtn.classList.toggle('active', aimState.turn === 1);
        turnOutBtn.classList.toggle('active', aimState.turn === -1);
        aimSweepFill.style.width = `${heatPct}%`;
        throwBtn.classList.toggle('gold', turnTeam === 'gold');
        throwBtn.disabled = !canThrow;
        camBtn.textContent = `CAM: ${cameraLabel}`;
        muteBtn.textContent = muted ? 'MUTED' : 'AUDIO';
        retryBtn.textContent = isChallengeMode(match.mode) ? 'RETRY' : 'RESET';
      }
    }

    const titleOpen = match.phase === 'title';
    if (cache.titleOpen !== titleOpen) {
      cache.titleOpen = titleOpen;
      titleOverlay.classList.toggle('open', titleOpen);
    }
  }

  function showEndCaliper(summary, mode = 'ai') {
    if (!summary) {
      caliperEl.classList.remove('open');
      return;
    }
    caliperEl.classList.add('open');

    if (summary.challengeOutcome) {
      caliperTier.textContent = summary.challengeOutcome.tier;
      caliperTitle.textContent = summary.challengeOutcome.headline;
      caliperTitle.style.color = summary.winner ? TEAMS[summary.winner].accent : '#f4efe2';
      caliperScore.textContent = `FINAL: RED ${summary.totals.red} – ${summary.totals.gold} GOLD`;
      caliperDetail.textContent = summary.challengeOutcome.feedback;

      if (mode === 'challenge_drill') {
        primaryEndBtn.textContent = 'RETRY DRILL [R]';
        secondaryEndBtn.textContent = 'FREE CHALLENGE';
        secondaryEndBtn.style.display = 'inline-block';
      } else {
        primaryEndBtn.textContent = 'RETRY LAST ROCK [R]';
        secondaryEndBtn.textContent = 'SWEEP DRILL';
        secondaryEndBtn.style.display = 'inline-block';
      }
    } else {
      caliperTier.textContent = summary.isFinalEnd ? 'MATCH FINAL' : 'END MEASUREMENT';
      if (summary.winner) {
        caliperTitle.textContent = `${TEAMS[summary.winner].short} SCORES +${summary.points}`;
        caliperTitle.style.color = TEAMS[summary.winner].accent;
        caliperDetail.textContent = summary.isFinalEnd
          ? 'Final end settled — no further hammer transfer.'
          : `Hammer passes to ${TEAMS[summary.nextHammer].name}.`;
      } else {
        caliperTitle.textContent = summary.tieClosest ? 'EXACT TIE (0 – 0)' : 'BLANK END (0 – 0)';
        caliperTitle.style.color = '#f4efe2';
        caliperDetail.textContent = summary.isFinalEnd
          ? 'Final end settled.'
          : `${TEAMS[summary.nextHammer].name} retains Hammer.`;
      }
      caliperScore.textContent = `TOTAL: RED ${summary.totals.red} – ${summary.totals.gold} GOLD`;
      primaryEndBtn.textContent = summary.isFinalEnd ? 'PLAY AGAIN' : `START END ${summary.endNumber + 1} →`;
      secondaryEndBtn.style.display = 'none';
    }

    if (summary.boundaryPair) {
      const bp = summary.boundaryPair;
      const cm = (bp.diffMeters * 100).toFixed(2);
      const aTeam = TEAMS[bp.lastCounting.stone.team].short;
      const bTeam = TEAMS[bp.firstOpponent.stone.team].short;
      const ordinal =
        summary.points === 1 ? '1st' : summary.points === 2 ? '2nd' : summary.points === 3 ? '3rd' : `${summary.points}th`;
      caliperMargin.style.display = 'block';
      caliperMargin.textContent = `${ordinal} point margin: ${cm} cm (${aTeam} ${bp.lastCounting.dist.toFixed(3)} m vs ${bTeam} ${bp.firstOpponent.dist.toFixed(3)} m)`;
    } else {
      caliperMargin.style.display = 'none';
    }
  }

  function resetCaches() {
    cache = {
      scoreKey: '',
      statusKey: '',
      toastKey: '',
      dockMode: '',
      aimKey: '',
      delKey: '',
      titleOpen: null,
    };
  }

  return { update, showEndCaliper, resetCaches };
}
