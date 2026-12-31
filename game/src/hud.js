// High-readability deep-pine & brass broadcast HUD: scoreboard with Hammer chip,
// tactical Last-Rock card, optional Coach outcome previews, PERF toggle, and caliper card.

import { TEAMS, WEIGHT_BOUNDS, WEIGHT_PRESETS } from './config.js';
import { currentThrowTeam, evaluateHouseScore, isChallengeMode, stonesRemainingForTeam } from './rules.js';

const HAMMER_SVG = `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" style="vertical-align:-2px;flex-shrink:0;"><path d="M9.8 1.5l4.7 4.7-1.6 1.6-1.2-1.2-6.8 6.8-1.8-1.8 6.8-6.8-1.3-1.3 1.2-2zM2.2 6.2l3.1-3.1 2.2 2.2-1.4 1.4-1.7-1.7-1.1 1.1 1.7 1.7-1.1 1.1-1.7-2.7z"/></svg>`;

function nearestPresetInfo(speed, mode = '') {
  if (mode === 'challenge_drill') return 'LOCKED DRILL';
  let best = WEIGHT_PRESETS[0];
  let bd = Infinity;
  for (const p of WEIGHT_PRESETS) {
    const d = Math.abs(p.speed - speed);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (bd <= 0.04) return best.label;
  if (speed < WEIGHT_PRESETS[1].speed && speed > WEIGHT_PRESETS[0].speed + 0.15) return 'SHORT DRAW';
  if (speed > WEIGHT_PRESETS[3].speed + 0.06 && speed < 5.6) return 'TAP';
  return best.label;
}

const fmtAim = (x) => {
  const c = Math.abs(x) < 0.005 ? 0 : x;
  return `AIM ${c > 0 ? '+' : ''}${c.toFixed(2)} m`;
};

const fmtSigned = (x) => {
  const c = Math.abs(x) < 0.005 ? 0 : x;
  return `${c > 0 ? '+' : ''}${c.toFixed(2)} m`;
};

export function createHud(container, cb) {
  container.innerHTML = `<div class="nw-hud">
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
          <div class="nw-shot-sub" id="nw-shot-sub" style="display:none;"></div>
        </div>
        <div class="nw-toast" id="nw-toast"></div>
      </div>
    </div>
    <div class="nw-caliper" id="nw-caliper">
      <div class="nw-caliper-tier" id="nw-caliper-tier">END MEASUREMENT</div>
      <div class="nw-caliper-bigscore" id="nw-caliper-bigscore">—</div>
      <div class="nw-caliper-title" id="nw-caliper-title">—</div>
      <div class="nw-caliper-score" id="nw-caliper-score"></div>
      <div class="nw-caliper-margin" id="nw-caliper-margin" style="display:none;"></div>
      <div class="nw-caliper-detail" id="nw-caliper-detail"></div>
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
          <span id="nw-weight-val" class="nw-speed-readout">—</span>
          <span id="nw-aim-val" class="nw-aim-readout">—</span>
        </div>
        <div class="nw-group" id="nw-turn-controls">
          <span class="nw-label">CURL</span>
          <button class="nw-btn active" id="nw-turn-in">IN ↻</button>
          <button class="nw-btn" id="nw-turn-out">OUT ↺</button>
        </div>
        <div class="nw-drill-pill" id="nw-drill-info" style="display:none;"></div>
        <div class="nw-group" id="nw-aim-coach" style="display:none;">
          <span class="nw-coach-pill loss" id="nw-aim-no" title="No sweeping during delivery">NO SWEEP —</span>
          <span class="nw-coach-pill win" id="nw-aim-sw" title="Sweep window from Hog Line to Gold Guard (2.30–3.50 s)">SWEEP (HOG→GD) —</span>
        </div>
        <div class="nw-group">
          <span class="nw-label">SWEEP</span>
          <div class="nw-sweep-bar compact"><div class="nw-sweep-fill" id="nw-aim-sweep-fill"></div></div>
        </div>
        <div class="nw-group">
          <button class="nw-btn throw" id="nw-throw-btn">THROW [ENTER]</button>
          <button class="nw-btn" id="nw-coach-btn" title="Outcome Preview [H]">COACH</button>
          <button class="nw-btn" id="nw-perf-btn" title="Performance Mode [P]">PERF</button>
          <button class="nw-btn" id="nw-retry-btn" title="Retry / Reset [R]">RETRY</button>
          <button class="nw-btn" id="nw-cam-btn" title="Cycle Camera [C]">CAM</button>
          <button class="nw-btn" id="nw-mute-btn" title="Mute [N]">AUDIO</button>
          <button class="nw-btn" id="nw-menu-btn" title="Main Menu">MENU</button>
        </div>
      </div>
      <div class="nw-dock telemetry" id="nw-dock-delivery" style="display:none;">
        <div class="nw-tel-cell">
          <div class="nw-tel-kicker" id="nw-tel-team">DELIVERY</div>
          <div class="nw-tel-val big" id="nw-tel-launch">—</div>
        </div>
        <div class="nw-tel-cell">
          <div class="nw-tel-kicker" id="nw-tel-sweep-kicker">SWEEP · 100%</div>
          <div class="nw-sweep-bar" style="margin-top:3px;"><div class="nw-sweep-fill" id="nw-del-sweep-fill"></div></div>
        </div>
        <div class="nw-tel-cell" id="nw-tel-c3">
          <div class="nw-tel-kicker" id="nw-tel-k3">NO SWEEP</div>
          <div class="nw-tel-val big gold" id="nw-tel-v3">—</div>
        </div>
        <div class="nw-tel-cell" id="nw-tel-c4">
          <div class="nw-tel-kicker" id="nw-tel-k4">PROJECTED FINISH</div>
          <div class="nw-tel-val big cyan" id="nw-tel-v4">—</div>
        </div>
      </div>
      <div class="nw-dock telemetry" id="nw-dock-summary" style="display:none;">
        <div class="nw-tel-cell">
          <div class="nw-tel-kicker">FINAL SHOT</div>
          <div class="nw-tel-val" id="nw-sum-shot">—</div>
        </div>
        <div class="nw-tel-cell">
          <div class="nw-tel-kicker">AIM LINE</div>
          <div class="nw-tel-val cyan" id="nw-sum-aim">—</div>
        </div>
        <div class="nw-tel-cell">
          <div class="nw-tel-kicker">CALIPER RESULT</div>
          <div class="nw-tel-val gold" id="nw-sum-result">—</div>
        </div>
        <div class="nw-sum-actions">
          <button class="nw-btn active" id="nw-sum-retry-btn">RETRY [R]</button>
          <button class="nw-btn" id="nw-sum-cam-btn">CAM</button>
          <button class="nw-btn" id="nw-sum-menu-btn">MENU</button>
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
        <button class="nw-mode-tile active" data-mode="challenge_free" id="nw-tile-free">
          <div class="nw-mode-title">LAST-ROCK FREE CHALLENGE</div>
          <div class="nw-mode-desc">End 4/4, Hammer. Prefilled 2–3 comeback (+1.17 m, 4.44 m/s, OUT) — editable.</div>
        </button>
        <button class="nw-mode-tile" data-mode="challenge_drill" id="nw-tile-drill">
          <div class="nw-mode-title">LAST-ROCK SWEEP DRILL</div>
          <div class="nw-mode-desc">End 4/4, tied 2–2. Locked short draw — time SPACE to curl into the button.</div>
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
      <div class="nw-row" id="nw-subopt-challenge">
        <button class="nw-btn active" id="nw-var-down1">2–3 DOWN 1 (+1.17)</button>
        <button class="nw-btn" id="nw-var-tied">2–2 TIED</button>
      </div>
      <div class="nw-row" id="nw-subopt-match" style="display:none;">
        <button class="nw-btn active" id="nw-ends-4">4 ENDS</button>
        <button class="nw-btn" id="nw-ends-6">6 ENDS</button>
      </div>
      <div class="nw-row">
        <button class="nw-btn active" id="nw-menu-coach">COACH PREVIEW: ON [H]</button>
        <button class="nw-btn" id="nw-menu-perf">PERF: HIGH [P]</button>
      </div>
      <p style="font-size:11px;color:#b8ccc0;margin-bottom:11px;">Move Aim · Click/Enter Throw · A-D/W-S Fine Tune · Q/E Curl · Hold Space Sweep · C Cam · R Retry</p>
      <button class="nw-cta" id="nw-start-btn">STEP ONTO THE ICE</button>
    </div>
  </div>`;

  const hudMainEl = container.querySelector('.nw-hud');
  hudMainEl.inert = true;

  const el = {};
  const ids = [
    'end-text', 'hammer-pill', 'score-table', 'shot-kicker', 'shot-main', 'shot-sub', 'toast',
    'dock-aim', 'dock-delivery', 'dock-summary', 'aim-controls', 'turn-controls', 'drill-info',
    'aim-coach', 'aim-no', 'aim-sw', 'preset-btns', 'weight-slider', 'weight-val', 'aim-val',
    'turn-in', 'turn-out', 'aim-sweep-fill', 'throw-btn', 'coach-btn', 'perf-btn', 'retry-btn',
    'cam-btn', 'mute-btn', 'menu-btn', 'tel-team', 'tel-launch', 'tel-sweep-kicker',
    'del-sweep-fill', 'tel-c3', 'tel-k3', 'tel-v3', 'tel-c4', 'tel-k4', 'tel-v4', 'sum-shot',
    'sum-aim', 'sum-result', 'sum-retry-btn', 'sum-cam-btn', 'sum-menu-btn', 'title-overlay',
    'caliper', 'caliper-tier', 'caliper-bigscore', 'caliper-title', 'caliper-score',
    'caliper-margin', 'caliper-detail', 'primary-end-btn', 'secondary-end-btn', 'menu-end-btn',
    'subopt-challenge', 'subopt-match', 'var-tied', 'var-down1', 'ends-4', 'ends-6',
    'menu-coach', 'menu-perf', 'start-btn',
  ];
  for (const k of ids) el[k] = container.querySelector('#nw-' + k);

  const presetBtns = new Map();
  for (const p of WEIGHT_PRESETS) {
    const b = document.createElement('button');
    b.className = 'nw-btn';
    b.textContent = p.label === 'TAKE-OUT' ? 'HIT' : p.label;
    b.title = `${p.hint} (${p.speed.toFixed(2)} m/s)`;
    b.addEventListener('click', () => cb.onSetSpeed(p.speed));
    el['preset-btns'].appendChild(b);
    presetBtns.set(p.id, { btn: b, preset: p });
  }

  const on = (k, fn) => el[k].addEventListener('click', fn);
  el['weight-slider'].addEventListener('input', () => cb.onSetSpeed(parseFloat(el['weight-slider'].value)));
  on('turn-in', () => cb.onSetTurn(1));
  on('turn-out', () => cb.onSetTurn(-1));
  on('throw-btn', () => cb.onThrow());
  on('coach-btn', () => cb.onToggleCoach());
  on('perf-btn', () => cb.onTogglePerf());
  on('retry-btn', () => cb.onRetry());
  on('cam-btn', () => cb.onCycleCamera());
  on('mute-btn', () => cb.onToggleMute());
  on('menu-btn', () => cb.onOpenMenu());
  on('sum-retry-btn', () => cb.onPrimaryEndAction());
  on('sum-cam-btn', () => cb.onCycleCamera());
  on('sum-menu-btn', () => cb.onOpenMenu());
  on('primary-end-btn', () => cb.onPrimaryEndAction());
  on('secondary-end-btn', () => cb.onSecondaryEndAction());
  on('menu-end-btn', () => cb.onOpenMenu());

  let selMode = 'challenge_free';
  let selEnds = 4;
  let selVar = 'down1';
  const tiles = Array.from(container.querySelectorAll('.nw-mode-tile'));
  const notifyMenu = () => cb.onMenuSelectionChange?.({ mode: selMode, totalEnds: selEnds, scoreVariant: selVar });
  const syncMenu = () => {
    for (const t of tiles) t.classList.toggle('active', t.dataset.mode === selMode);
    el['subopt-challenge'].style.display = selMode === 'challenge_free' ? 'flex' : 'none';
    el['subopt-match'].style.display = selMode === 'ai' || selMode === 'local2p' ? 'flex' : 'none';
    notifyMenu();
  };
  for (const t of tiles) {
    t.addEventListener('click', () => {
      selMode = t.dataset.mode;
      syncMenu();
    });
  }
  on('var-down1', () => {
    selVar = 'down1';
    el['var-down1'].classList.add('active');
    el['var-tied'].classList.remove('active');
    notifyMenu();
  });
  on('var-tied', () => {
    selVar = 'tied';
    el['var-tied'].classList.add('active');
    el['var-down1'].classList.remove('active');
    notifyMenu();
  });
  on('ends-4', () => {
    selEnds = 4;
    el['ends-4'].classList.add('active');
    el['ends-6'].classList.remove('active');
    notifyMenu();
  });
  on('ends-6', () => {
    selEnds = 6;
    el['ends-6'].classList.add('active');
    el['ends-4'].classList.remove('active');
    notifyMenu();
  });
  on('menu-coach', () => cb.onToggleCoach());
  on('menu-perf', () => cb.onTogglePerf());
  on('start-btn', () => cb.onStartMode({ mode: selMode, totalEnds: selEnds, scoreVariant: selVar }));

  let cache = {};
  const resetCaches = () => { cache = {}; };
  const pips = (rem, hex) => `<div class="nw-pips">${Array.from({ length: 6 }, (_, i) => `<span class="nw-pip${i < rem ? '' : ' empty'}" style="background:${hex};"></span>`).join('')}</div>`;

  function applyAimFields(aim, mode) {
    el['weight-slider'].value = String(aim.speed);
    el['weight-val'].textContent = `${aim.speed.toFixed(2)} m/s · ${nearestPresetInfo(aim.speed, mode)}`;
    el['aim-val'].textContent = fmtAim(aim.aimX);
    let bid = null;
    let bd = Infinity;
    for (const { preset } of presetBtns.values()) {
      const d = Math.abs(preset.speed - aim.speed);
      if (d < bd) {
        bd = d;
        bid = preset.id;
      }
    }
    for (const [id, { btn }] of presetBtns.entries()) btn.classList.toggle('active', id === bid && bd <= 0.05);
    el['turn-in'].classList.toggle('active', aim.turn === 1);
    el['turn-out'].classList.toggle('active', aim.turn === -1);
  }

  function syncAimDisplay(aim, mode = '') {
    applyAimFields(aim, mode);
    cache.ak = '';
  }

  function renderScoreboard(match) {
    const showH = match.phase !== 'match_over';
    const key = [
      match.end,
      match.totalEnds,
      match.hammer,
      +showH,
      match.stonesThrownInEnd,
      match.totals.red,
      match.totals.gold,
      match.scores.red.join(','),
      match.scores.gold.join(','),
    ].join('|');
    if (cache.sc === key) return;
    cache.sc = key;
    el['end-text'].textContent = `END ${match.end} / ${match.totalEnds}`;
    const ht = TEAMS[match.hammer];
    el['hammer-pill'].innerHTML = showH ? `${HAMMER_SVG}<span>HAMMER: ${ht.short}</span>` : '<span>FINAL SCORE</span>';
    el['hammer-pill'].style.border = `1px solid ${showH ? ht.primary : '#d7b25f'}`;
    el['hammer-pill'].style.color = showH ? ht.accent : '#ffe6a1';
    const head = `<th>TEAM</th>${Array.from({ length: match.totalEnds }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>TOT</th>${match.phase === 'delivery' ? '' : '<th>STONES</th>'}`;
    const rows = ['red', 'gold'].map((tid) => {
      const t = TEAMS[tid];
      const chip = showH && match.hammer === tid ? `<span class="nw-hchip${tid === 'gold' ? ' gold' : ''}">HAMMER</span>` : '';
      const cells = match.scores[tid]
        .map((v, i) => `<td style="color:${i + 1 === match.end && v === null ? '#ffe399' : '#f2ede0'};">${v === null ? (i + 1 === match.end ? '·' : '–') : v}</td>`)
        .join('');
      return `<tr><td><div class="nw-team-cell"><span class="nw-dot" style="background:${t.primary};"></span><span style="color:${tid === match.hammer && showH ? '#fff' : '#e5e0d4'};">${t.short}</span>${chip}</div></td>${cells}<td class="nw-tot">${match.totals[tid]}</td>${match.phase === 'delivery' ? '' : `<td>${pips(stonesRemainingForTeam(match, tid), t.primary)}</td>`}</tr>`;
    }).join('');
    el['score-table'].innerHTML = `<thead><tr>${head}</tr></thead><tbody>${rows}</tbody>`;
  }

  function update(match, aim, del, heat, sweeping, camLabel, muted, warn = '', lastShot = null, endSum = null, ui = {}) {
    renderScoreboard(match);
    const coachOn = Boolean(ui.coachPreview);
    const perfLite = ui.perfMode === 'lite';
    if (cache.mp !== `${+coachOn}|${+perfLite}`) {
      cache.mp = `${+coachOn}|${+perfLite}`;
      el['menu-coach'].textContent = `COACH PREVIEW: ${coachOn ? 'ON' : 'OFF'} [H]`;
      el['menu-coach'].classList.toggle('active', coachOn);
      el['menu-perf'].textContent = `PERF: ${perfLite ? 'LITE' : 'HIGH'} [P]`;
      el['menu-perf'].classList.toggle('active', perfLite);
    }

    const house = evaluateHouseScore(match.stones);
    const tt = currentThrowTeam(match);
    const to = TEAMS[tt];
    const maxS = match.stonesPerTeam * 2;
    const num = Math.min(maxS, match.stonesThrownInEnd + 1);
    const isLast = match.stonesThrownInEnd >= maxS - 1;
    let k = '';
    let m = '';
    let sub = '';
    if (match.phase === 'match_over') {
      k = `FINAL · END ${match.end}/${match.totalEnds}`;
      m = match.totals.red > match.totals.gold
        ? `RED WINS ${match.totals.red}–${match.totals.gold}`
        : match.totals.gold > match.totals.red
          ? `GOLD WINS ${match.totals.gold}–${match.totals.red}`
          : `MATCH TIED ${match.totals.red}–${match.totals.gold}`;
    } else if (match.phase === 'end_summary') {
      k = `END ${match.end} COMPLETE`;
      m = house.leader ? `${TEAMS[house.leader].short} SCORES +${house.points}` : 'BLANK END';
    } else {
      const lieStr = house.leader
        ? `${TEAMS[house.leader].short} LIES ${house.points}`
        : house.tieClosest
          ? 'EXACT TIE ON BUTTON'
          : 'HOUSE OPEN';
      if (isLast && match.end === match.totalEnds) {
        const opp = tt === 'red' ? 'gold' : 'red';
        const diff = match.totals[opp] - match.totals[tt];
        k = `LAST ROCK · ${num} OF ${maxS}`;
        m = diff === 1
          ? `${to.short} NEEDS TWO`
          : diff === 0
            ? `${to.short} FOR WIN`
            : diff > 1
              ? `${to.short} NEEDS ${diff + 1}`
              : `${to.short} TO SEAL`;
        sub = lieStr;
      } else {
        k = isLast ? `LAST ROCK · ${num}/${maxS}` : `STONE ${num}/${maxS} · ${to.short}`;
        m = lieStr;
      }
    }
    if (cache.st !== `${k}|${m}|${sub}`) {
      cache.st = `${k}|${m}|${sub}`;
      el['shot-kicker'].textContent = k;
      el['shot-main'].textContent = m;
      el['shot-sub'].textContent = sub;
      el['shot-sub'].style.display = sub ? 'block' : 'none';
    }

    const toast = match.phase === 'aim' && warn ? warn : match.lastNotice;
    if (cache.to !== toast) {
      cache.to = toast;
      el.toast.textContent = toast || '';
      el.toast.style.display = toast ? 'block' : 'none';
    }

    const tag = match.phase === 'delivery' && del
      ? 'delivery'
      : (match.phase === 'end_summary' || match.phase === 'match_over')
        ? 'summary'
        : 'aim';
    if (cache.dm !== tag) {
      cache.dm = tag;
      el['dock-aim'].style.display = tag === 'aim' ? 'flex' : 'none';
      el['dock-delivery'].style.display = tag === 'delivery' ? 'flex' : 'none';
      el['dock-summary'].style.display = tag === 'summary' ? 'flex' : 'none';
    }

    const pct = Math.round(heat * 100);
    if (tag === 'delivery') {
      const k1 = `${del.turn > 0 ? 'IN-TURN ↻' : 'OUT-TURN ↺'} · ${fmtSigned(del.aimX)}`;
      const v1 = `${del.speed.toFixed(2)} m/s`;
      let k3 = 'NO SWEEP';
      let v3 = del.noSweepLabel;
      let c3 = 'nw-tel-cell';
      let k4 = del.projKicker || 'PROJECTED FINISH';
      let v4 = del.projectedLabel;
      let c4 = 'nw-tel-cell';
      let v3cls = 'nw-tel-val big gold';
      let v4cls = 'nw-tel-val big cyan';
      if (del.collided && del.firstHitSpeed != null) {
        k3 = 'CONTACT';
        v3 = `${del.firstHitSpeed.toFixed(2)} m/s`;
        c3 = 'nw-tel-cell box';
        k4 = del.shooterInactive ? 'SETTLING (EST.)' : 'AFTER HIT (EST.)';
        v4 = coachOn && del.settledOutcome ? del.settledOutcome.label : del.projectedLabel;
        c4 = coachOn && del.settledOutcome ? `nw-tel-cell box ${del.settledOutcome.kind}` : 'nw-tel-cell';
        v4cls = 'nw-tel-val big';
      } else if (coachOn && del.coachRelease && del.coachHold) {
        k3 = 'RELEASE SPACE (EST.)';
        v3 = del.coachRelease.label;
        c3 = `nw-tel-cell box ${del.coachRelease.kind}`;
        v3cls = 'nw-tel-val big';
        k4 = 'KEEP SWEEPING (EST.)';
        v4 = del.coachHold.label;
        c4 = `nw-tel-cell box ${del.coachHold.kind}`;
        v4cls = 'nw-tel-val big';
      }
      const dk = [k1, v1, pct, +sweeping, k3, v3, c3, k4, v4, c4].join('|');
      if (cache.dk !== dk) {
        cache.dk = dk;
        el['tel-team'].textContent = k1;
        el['tel-launch'].textContent = v1;
        el['tel-sweep-kicker'].textContent = `${sweeping ? 'SWEEPING' : 'SWEEP READY'} · ${pct}%`;
        el['del-sweep-fill'].style.width = `${pct}%`;
        el['del-sweep-fill'].classList.toggle('active', sweeping);
        el['tel-c3'].className = c3;
        el['tel-k3'].textContent = k3;
        el['tel-v3'].className = v3cls;
        el['tel-v3'].textContent = v3;
        el['tel-c4'].className = c4;
        el['tel-k4'].textContent = k4;
        el['tel-v4'].className = v4cls;
        el['tel-v4'].textContent = v4;
      }
    } else if (tag === 'summary') {
      const sm = lastShot || aim;
      const ss = `${sm.speed.toFixed(2)} m/s · ${nearestPresetInfo(sm.speed, match.mode)} · ${sm.turn > 0 ? 'IN ↻' : 'OUT ↺'}`;
      const sa = fmtAim(sm.aimX);
      const ms = endSum?.boundaryPair
        ? `${(endSum.boundaryPair.diffMeters * 100).toFixed(2)} cm`
        : `${match.totals.red}–${match.totals.gold}`;
      const rs = endSum?.winner
        ? `${TEAMS[endSum.winner].short} +${endSum.points} · ${ms}`
        : `BLANK · ${match.totals.red}–${match.totals.gold}`;
      const rl = isChallengeMode(match.mode)
        ? 'RETRY [R]'
        : match.phase === 'match_over'
          ? 'PLAY AGAIN'
          : 'NEXT END';
      const sk = `${ss}|${sa}|${rs}|${camLabel}|${rl}`;
      if (cache.sk !== sk) {
        cache.sk = sk;
        el['sum-shot'].textContent = ss;
        el['sum-aim'].textContent = sa;
        el['sum-result'].textContent = rs;
        el['sum-cam-btn'].textContent = `CAM: ${camLabel}`;
        el['sum-retry-btn'].textContent = rl;
      }
    } else {
      const isD = match.mode === 'challenge_drill';
      const canT = match.phase === 'aim' && (match.mode !== 'ai' || tt === match.playerTeam);
      const ac = ui.aimCoach;
      const ak = [
        +isD,
        aim.aimX.toFixed(2),
        aim.speed.toFixed(2),
        aim.turn,
        pct,
        +canT,
        tt,
        camLabel,
        +muted,
        +coachOn,
        +perfLite,
        ac ? ac.no.label : '',
        ac ? ac.sw.label : '',
        match.mode,
      ].join('|');
      if (cache.ak !== ak) {
        cache.ak = ak;
        el['aim-controls'].style.display = isD ? 'none' : 'flex';
        el['turn-controls'].style.display = isD ? 'none' : 'flex';
        el['drill-info'].style.display = isD ? 'block' : 'none';
        if (isD) el['drill-info'].textContent = 'LOCKED DRILL: -0.98 m · 4.29 m/s · IN ↻ · Hold SPACE Hog → Guard';
        el['aim-coach'].style.display = coachOn && ac ? 'flex' : 'none';
        if (coachOn && ac) {
          el['aim-no'].textContent = `NO SWEEP ${ac.no.short}`;
          el['aim-no'].className = `nw-coach-pill ${ac.no.kind === 'win' ? 'win' : 'loss'}`;
          el['aim-sw'].textContent = `SWEEP (HOG→GD) ${ac.sw.short}`;
          el['aim-sw'].className = `nw-coach-pill ${ac.sw.kind === 'win' ? 'win' : 'loss'}`;
        }
        applyAimFields(aim, match.mode);
        el['aim-sweep-fill'].style.width = `${pct}%`;
        el['throw-btn'].classList.toggle('gold', tt === 'gold');
        el['throw-btn'].disabled = !canT;
        el['coach-btn'].textContent = coachOn ? 'COACH: ON' : 'COACH';
        el['coach-btn'].classList.toggle('active', coachOn);
        el['perf-btn'].textContent = perfLite ? 'LITE' : 'HIGH';
        el['perf-btn'].classList.toggle('active', perfLite);
        el['cam-btn'].textContent = `CAM: ${camLabel}`;
        el['mute-btn'].textContent = muted ? 'MUTED' : 'AUDIO';
        el['retry-btn'].textContent = isChallengeMode(match.mode) ? 'RETRY' : 'RESET';
      }
    }

    const open = match.phase === 'title';
    if (cache.tp !== open) {
      cache.tp = open;
      el['title-overlay'].classList.toggle('open', open);
      hudMainEl.inert = open;
    }
  }

  function showEndCaliper(sum, mode = 'ai') {
    if (!sum) {
      el.caliper.classList.remove('open');
      return;
    }
    el.caliper.classList.add('open');
    el['caliper-bigscore'].textContent = `${sum.totals.red}–${sum.totals.gold}`;
    if (sum.challengeOutcome) {
      el['caliper-tier'].textContent = sum.winner ? `FINAL / ${TEAMS[sum.winner].short} +${sum.points}` : sum.challengeOutcome.tier;
      el['caliper-title'].textContent = sum.challengeOutcome.headline;
      el['caliper-title'].style.color = sum.winner ? TEAMS[sum.winner].accent : '#f4efe2';
      el['caliper-score'].textContent = sum.challengeOutcome.tier;
      el['caliper-detail'].textContent = sum.challengeOutcome.feedback;
      el['primary-end-btn'].textContent = mode === 'challenge_drill' ? 'RETRY DRILL [R]' : 'RETRY LAST ROCK [R]';
      el['secondary-end-btn'].textContent = mode === 'challenge_drill' ? 'FREE CHALLENGE' : 'SWEEP DRILL';
      el['secondary-end-btn'].style.display = 'inline-block';
    } else {
      el['caliper-tier'].textContent = sum.isFinalEnd ? 'MATCH FINAL' : 'END MEASUREMENT';
      el['caliper-title'].textContent = sum.winner
        ? `${TEAMS[sum.winner].short} SCORES +${sum.points}`
        : (sum.tieClosest ? 'EXACT TIE (0–0)' : 'BLANK END (0–0)');
      el['caliper-title'].style.color = sum.winner ? TEAMS[sum.winner].accent : '#f4efe2';
      el['caliper-detail'].textContent = sum.isFinalEnd
        ? 'Match complete.'
        : sum.winner
          ? `Hammer passes to ${TEAMS[sum.nextHammer].name}.`
          : `${TEAMS[sum.nextHammer].name} retains Hammer.`;
      el['caliper-score'].textContent = sum.isFinalEnd && sum.totals.red === sum.totals.gold
        ? 'MATCH TIED'
        : `TOTAL: RED ${sum.totals.red} – ${sum.totals.gold} GOLD`;
      el['primary-end-btn'].textContent = sum.isFinalEnd ? 'PLAY AGAIN' : `START END ${sum.endNumber + 1} →`;
      el['secondary-end-btn'].style.display = 'none';
    }
    if (sum.boundaryPair) {
      const bp = sum.boundaryPair;
      const cm = (bp.diffMeters * 100).toFixed(2);
      const ord = sum.points === 1 ? '1ST' : sum.points === 2 ? '2ND' : sum.points === 3 ? '3RD' : `${sum.points}TH`;
      el['caliper-margin'].style.display = 'block';
      el['caliper-margin'].innerHTML = `${ord} POINT · ${cm} cm<div style="font-size:11px;font-weight:700;color:#d6e4dc;margin-top:2px;">${TEAMS[bp.lastCounting.stone.team].short} ${bp.lastCounting.dist.toFixed(3)} m vs ${TEAMS[bp.firstOpponent.stone.team].short} ${bp.firstOpponent.dist.toFixed(3)} m</div>`;
    } else {
      el['caliper-margin'].style.display = 'none';
    }
  }

  function setTitleOpen(open) {
    const isOpen = Boolean(open);
    cache.tp = isOpen;
    el['title-overlay'].classList.toggle('open', isOpen);
    hudMainEl.inert = isOpen;
  }

  return { update, syncAimDisplay, setTitleOpen, showEndCaliper, resetCaches };
}
