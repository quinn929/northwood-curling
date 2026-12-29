// Club-style HUD: top pine-and-brass scoreboard (END, HAMMER, per-end grid, stone pips, SHOT status),
// bottom weight/turn/sweep dock, title/end-summary overlays, and brass caliper measurement visual.

import { TEAMS, WEIGHT_BOUNDS, WEIGHT_PRESETS } from './config.js';
import { currentThrowTeam, evaluateHouseScore, stonesRemainingForTeam } from './rules.js';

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
      padding: 12px 16px;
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
      background: linear-gradient(180deg, rgba(16, 42, 32, 0.94), rgba(11, 29, 22, 0.94));
      border: 2px solid #c9a452;
      border-radius: 10px;
      padding: 8px 14px;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .nw-club-badge {
      display: flex;
      flex-direction: column;
      border-right: 1px solid rgba(201, 164, 82, 0.35);
      padding-right: 14px;
    }
    .nw-club-title {
      font-size: 11px;
      letter-spacing: 1.5px;
      color: #d7b25f;
      font-weight: 700;
    }
    .nw-end-readout {
      font-size: 21px;
      font-weight: 800;
      color: #f8f4e8;
      letter-spacing: 0.5px;
      line-height: 1.1;
    }
    .nw-hammer-pill {
      margin-top: 3px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.7px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      color: #f6eed8;
    }
    .nw-grid {
      border-collapse: collapse;
      font-size: 13px;
      text-align: center;
    }
    .nw-grid th {
      color: #b7c9be;
      font-size: 11px;
      font-weight: 700;
      padding: 1px 8px 3px;
      border-bottom: 1px solid rgba(201, 164, 82, 0.25);
    }
    .nw-grid td {
      padding: 3px 8px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .nw-team-cell {
      display: flex;
      align-items: center;
      gap: 7px;
      text-align: left;
      min-width: 116px;
    }
    .nw-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 2px solid #f7f4eb;
      flex-shrink: 0;
    }
    .nw-tot {
      background: rgba(201, 164, 82, 0.16);
      color: #ffe399;
      font-size: 15px;
      border-radius: 4px;
    }
    .nw-pips {
      display: flex;
      gap: 4px;
      align-items: center;
      padding-left: 6px;
    }
    .nw-pip {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.5);
    }
    .nw-pip.empty {
      opacity: 0.22;
    }
    .nw-status-box {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
    }
    .nw-shot-pill {
      background: rgba(14, 34, 27, 0.92);
      border: 1.5px solid #c9a452;
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.6px;
      color: #f8f4e8;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
    }
    .nw-toast {
      background: rgba(176, 48, 42, 0.94);
      border: 1px solid #ffd88a;
      color: #fffaf0;
      padding: 5px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.5px;
      display: none;
    }
    .nw-dock {
      pointer-events: auto;
      align-self: center;
      max-width: calc(100vw - 24px);
      background: linear-gradient(180deg, rgba(16, 42, 32, 0.93), rgba(10, 26, 20, 0.95));
      border: 1.5px solid rgba(201, 164, 82, 0.85);
      border-radius: 12px;
      padding: 7px 12px;
      display: flex;
      align-items: center;
      gap: 10px;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
    }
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
      margin-right: 2px;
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
    .nw-btn:hover { background: rgba(215, 178, 95, 0.22); }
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
      width: 76px;
      height: 10px;
      background: rgba(0, 0, 0, 0.45);
      border: 1px solid rgba(215, 178, 95, 0.45);
      border-radius: 999px;
      overflow: hidden;
    }
    .nw-sweep-fill {
      height: 100%;
      width: 100%;
      background: linear-gradient(90deg, #4ec6ff, #ffffff);
      transition: width 0.05s linear;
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
      background: rgba(8, 19, 15, 0.52);
      pointer-events: auto;
    }
    .nw-overlay.open { display: flex; }
    .nw-card {
      background: linear-gradient(180deg, #143327, #0d221a);
      border: 2px solid #d7b25f;
      border-radius: 14px;
      padding: 24px 30px;
      max-width: 520px;
      width: 92%;
      text-align: center;
      box-shadow: 0 22px 54px rgba(0, 0, 0, 0.65);
    }
    .nw-card h1 {
      font-size: 28px;
      letter-spacing: 1px;
      color: #f8f2e1;
      margin-bottom: 4px;
    }
    .nw-card .sub {
      font-size: 13px;
      letter-spacing: 1.8px;
      color: #d7b25f;
      font-weight: 700;
      margin-bottom: 16px;
    }
    .nw-card p {
      font-size: 14px;
      line-height: 1.5;
      color: #dce6df;
      margin-bottom: 16px;
    }
    .nw-row {
      display: flex;
      justify-content: center;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 14px;
    }
    .nw-cta {
      background: linear-gradient(180deg, #dfc06f, #b58d34);
      color: #12241c;
      border: none;
      border-radius: 8px;
      padding: 10px 22px;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.7px;
      cursor: pointer;
    }
    .nw-cta:hover { filter: brightness(1.07); }
    .nw-caliper {
      position: absolute;
      right: 18px;
      top: 112px;
      background: rgba(16, 42, 32, 0.94);
      border: 2px solid #d7b25f;
      border-radius: 10px;
      padding: 12px 16px;
      pointer-events: auto;
      display: none;
      min-width: 245px;
      box-shadow: 0 12px 28px rgba(0,0,0,0.45);
    }
    .nw-caliper.open { display: block; }
  `;
  document.head.appendChild(style);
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
            <div class="nw-hammer-pill" id="nw-hammer-pill">HAMMER: RED</div>
          </div>
          <table class="nw-grid" id="nw-score-table"></table>
        </div>
        <div class="nw-status-box">
          <div class="nw-shot-pill" id="nw-shot-status">TURN: NORTHWOOD RED · HOUSE OPEN</div>
          <div class="nw-toast" id="nw-toast"></div>
        </div>
      </div>

      <div class="nw-caliper" id="nw-caliper">
        <div style="font-size:11px;letter-spacing:1.2px;color:#d7b25f;font-weight:800;">END MEASUREMENT</div>
        <div id="nw-caliper-title" style="font-size:18px;font-weight:800;margin:4px 0;color:#fff;">RED SCORES +2</div>
        <div id="nw-caliper-detail" style="font-size:12px;color:#d7e3dc;margin-bottom:10px;">Hammer passes to Highland Gold</div>
        <button class="nw-cta" id="nw-next-end-btn" style="width:100%;padding:8px 12px;font-size:13px;">NEXT END →</button>
      </div>

      <div class="nw-dock" id="nw-dock">
        <div class="nw-group">
          <span class="nw-label">WEIGHT</span>
          <div id="nw-preset-btns" class="nw-group"></div>
          <input id="nw-weight-slider" class="nw-slider" type="range" min="${WEIGHT_BOUNDS.MIN_SPEED}" max="${WEIGHT_BOUNDS.MAX_SPEED}" step="0.02" value="4.61" />
          <span id="nw-weight-val" style="font-size:12px;font-weight:800;min-width:44px;color:#ffe399;">TEE</span>
        </div>
        <div class="nw-group">
          <span class="nw-label">CURL</span>
          <button class="nw-btn active" id="nw-turn-in">IN-TURN ↻</button>
          <button class="nw-btn" id="nw-turn-out">OUT-TURN ↺</button>
        </div>
        <div class="nw-group">
          <span class="nw-label">SWEEP [SPACE]</span>
          <div class="nw-sweep-bar"><div class="nw-sweep-fill" id="nw-sweep-fill"></div></div>
        </div>
        <div class="nw-group">
          <button class="nw-btn throw" id="nw-throw-btn">THROW [ENTER]</button>
          <button class="nw-btn" id="nw-cam-btn" title="Cycle Camera [C]">CAM</button>
          <button class="nw-btn" id="nw-mute-btn" title="Mute [N]">AUDIO</button>
        </div>
      </div>
    </div>

    <div class="nw-overlay" id="nw-title-overlay">
      <div class="nw-card">
        <div class="sub">EST. 1924 · NORDIC TIMBER RINK · SHEET B</div>
        <h1>NORTHWOOD ICE CLUB</h1>
        <p><strong>Granite &amp; Broom</strong> — Aim your skip target across pebbled frost ice, set weight and curl, sweep with <strong>SPACE</strong> to bend the line, and control the House with Hammer strategy.</p>
        <div class="nw-row">
          <button class="nw-btn active" id="nw-mode-ai">VS AI SKIP</button>
          <button class="nw-btn" id="nw-mode-2p">2P LOCAL</button>
          <button class="nw-btn active" id="nw-ends-4">4 ENDS</button>
          <button class="nw-btn" id="nw-ends-6">6 ENDS</button>
        </div>
        <p style="font-size:12px;color:#b8ccc0;">Move mouse to aim · Scroll / 1–5 for Weight · Q/E Curl Turn · Click / Enter Throw · Hold Space Sweep · C Camera</p>
        <button class="nw-cta" id="nw-start-btn">STEP ONTO THE ICE</button>
      </div>
    </div>
  `;

  const endTextEl = container.querySelector('#nw-end-text');
  const hammerPillEl = container.querySelector('#nw-hammer-pill');
  const scoreTableEl = container.querySelector('#nw-score-table');
  const shotStatusEl = container.querySelector('#nw-shot-status');
  const toastEl = container.querySelector('#nw-toast');
  const presetWrap = container.querySelector('#nw-preset-btns');
  const weightSlider = container.querySelector('#nw-weight-slider');
  const weightVal = container.querySelector('#nw-weight-val');
  const turnInBtn = container.querySelector('#nw-turn-in');
  const turnOutBtn = container.querySelector('#nw-turn-out');
  const sweepFill = container.querySelector('#nw-sweep-fill');
  const throwBtn = container.querySelector('#nw-throw-btn');
  const camBtn = container.querySelector('#nw-cam-btn');
  const muteBtn = container.querySelector('#nw-mute-btn');
  const titleOverlay = container.querySelector('#nw-title-overlay');
  const caliperEl = container.querySelector('#nw-caliper');
  const caliperTitle = container.querySelector('#nw-caliper-title');
  const caliperDetail = container.querySelector('#nw-caliper-detail');
  const nextEndBtn = container.querySelector('#nw-next-end-btn');

  let selectedEnds = 4;
  let selectedMode = 'ai';

  // Weight preset buttons
  const presetButtons = new Map();
  for (const preset of WEIGHT_PRESETS) {
    const btn = document.createElement('button');
    btn.className = 'nw-btn';
    btn.textContent = preset.label;
    btn.title = preset.hint;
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
  camBtn.addEventListener('click', () => callbacks.onCycleCamera());
  muteBtn.addEventListener('click', () => callbacks.onToggleMute());
  nextEndBtn.addEventListener('click', () => callbacks.onNextEnd());

  const modeAiBtn = container.querySelector('#nw-mode-ai');
  const mode2pBtn = container.querySelector('#nw-mode-2p');
  const ends4Btn = container.querySelector('#nw-ends-4');
  const ends6Btn = container.querySelector('#nw-ends-6');
  const startBtn = container.querySelector('#nw-start-btn');

  modeAiBtn.addEventListener('click', () => {
    selectedMode = 'ai';
    modeAiBtn.classList.add('active');
    mode2pBtn.classList.remove('active');
  });
  mode2pBtn.addEventListener('click', () => {
    selectedMode = 'local2p';
    mode2pBtn.classList.add('active');
    modeAiBtn.classList.remove('active');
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
    callbacks.onStartMatch({ mode: selectedMode, totalEnds: selectedEnds });
  });

  function renderPips(remaining, colorHex) {
    let html = '<div class="nw-pips">';
    for (let i = 0; i < 6; i++) {
      const filled = i < remaining;
      html += `<span class="nw-pip${filled ? '' : ' empty'}" style="background:${colorHex};"></span>`;
    }
    html += '</div>';
    return html;
  }

  const HAMMER_SVG = `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" style="vertical-align:-2px;flex-shrink:0;"><path d="M9.8 1.5l4.7 4.7-1.6 1.6-1.2-1.2-6.8 6.8-1.8-1.8 6.8-6.8-1.3-1.3 1.2-2zM2.2 6.2l3.1-3.1 2.2 2.2-1.4 1.4-1.7-1.7-1.1 1.1 1.7 1.7-1.1 1.1-1.7-2.7z"/></svg>`;

  function renderScoreboard(match) {
    endTextEl.textContent = `END ${match.end} / ${match.totalEnds}`;
    const hammerTeam = TEAMS[match.hammer];
    hammerPillEl.innerHTML = `${HAMMER_SVG}<span>HAMMER: ${hammerTeam.short}</span>`;
    hammerPillEl.style.border = `1px solid ${hammerTeam.primary}`;
    hammerPillEl.style.color = hammerTeam.accent;

    let headCells = '<th>TEAM</th>';
    for (let e = 1; e <= match.totalEnds; e++) {
      headCells += `<th>${e}</th>`;
    }
    headCells += '<th>TOT</th><th>STONES</th>';

    const rows = ['red', 'gold']
      .map((tid) => {
        const team = TEAMS[tid];
        const rem = stonesRemainingForTeam(match, tid);
        const hBadge = match.hammer === tid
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

  function nearestPresetLabel(speed) {
    let best = WEIGHT_PRESETS[0];
    let bestDiff = Infinity;
    for (const p of WEIGHT_PRESETS) {
      const d = Math.abs(p.speed - speed);
      if (d < bestDiff) {
        bestDiff = d;
        best = p;
      }
    }
    return bestDiff < 0.25 ? best.label : `${speed.toFixed(2)} m/s`;
  }

  function update(match, aimState, sweepHeat, cameraLabel, muted) {
    renderScoreboard(match);

    const house = evaluateHouseScore(match.stones);
    const turnTeam = currentThrowTeam(match);
    const teamObj = TEAMS[turnTeam];
    const houseLabel = house.leader
      ? `SHOT: ${TEAMS[house.leader].short} (+${house.points})`
      : 'HOUSE OPEN';

    if (match.phase === 'delivery') {
      shotStatusEl.textContent = `IN PLAY · ${houseLabel}`;
    } else if (match.phase === 'end_summary') {
      shotStatusEl.textContent = `END ${match.end} COMPLETE · ${houseLabel}`;
    } else if (match.phase === 'match_over') {
      const champ =
        match.totals.red > match.totals.gold
          ? 'NORTHWOOD RED WINS'
          : match.totals.gold > match.totals.red
          ? 'HIGHLAND GOLD WINS'
          : 'DRAW MATCH';
      shotStatusEl.textContent = `FINAL · ${champ} (${match.totals.red}–${match.totals.gold})`;
    } else {
      const aiNote = match.mode === 'ai' && turnTeam !== match.playerTeam ? ' (AI SKIP)' : '';
      shotStatusEl.textContent = `THROWING: ${teamObj.short}${aiNote} · ${houseLabel}`;
    }

    if (match.lastNotice) {
      toastEl.textContent = match.lastNotice;
      toastEl.style.display = 'block';
    } else {
      toastEl.style.display = 'none';
    }

    // Update controls
    weightSlider.value = String(aimState.speed);
    weightVal.textContent = nearestPresetLabel(aimState.speed);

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
      btn.classList.toggle('active', id === bestPresetId && bestPresetDiff < 0.14);
    }

    turnInBtn.classList.toggle('active', aimState.turn === 1);
    turnOutBtn.classList.toggle('active', aimState.turn === -1);

    sweepFill.style.width = `${Math.round(sweepHeat * 100)}%`;

    throwBtn.classList.toggle('gold', turnTeam === 'gold');
    throwBtn.disabled = match.phase !== 'aim' || (match.mode === 'ai' && turnTeam !== match.playerTeam);
    camBtn.textContent = `CAM: ${cameraLabel.split(' ')[0]}`;
    muteBtn.textContent = muted ? 'MUTED' : 'AUDIO';

    titleOverlay.classList.toggle('open', match.phase === 'title');
  }

  function showEndCaliper(summary) {
    if (!summary) {
      caliperEl.classList.remove('open');
      return;
    }
    caliperEl.classList.add('open');
    if (summary.winner) {
      const wName = TEAMS[summary.winner].short;
      const nextH = TEAMS[summary.nextHammer].name;
      caliperTitle.textContent = `${wName} SCORES +${summary.points}`;
      caliperTitle.style.color = TEAMS[summary.winner].accent;
      caliperDetail.textContent = summary.isFinalEnd
        ? 'Final End Complete — Match Finished'
        : `Hammer passes to ${nextH}`;
    } else {
      caliperTitle.textContent = 'BLANK END (0 – 0)';
      caliperTitle.style.color = '#f4efe2';
      caliperDetail.textContent = `${TEAMS[summary.nextHammer].name} retains Hammer`;
    }
    nextEndBtn.textContent = summary.isFinalEnd ? 'PLAY AGAIN' : `START END ${summary.endNumber + 1} →`;
  }

  return { update, showEndCaliper };
}
