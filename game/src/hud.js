// Finals-night deep-pine & aged-brass broadcast HUD: 1924 Northwood crest scorebug,
// single high-contrast Hammer badge, team-tinted stakes card, hero dual-branch choice strip
// with separate PLAN cue, tidy grouped Aim dock, and large-scale boundary caliper card.

import { CLUB_CUP_CARDS, getClubCupCard, isClubCupMode } from './clubCup.js';
import { TEAMS, WEIGHT_BOUNDS, WEIGHT_PRESETS } from './config.js';
import { hasPolishedIce } from './iceMemory.js';
import { createIceReadCard } from './iceReadCard.js';
import { createReviewPanel } from './reviewPanel.js';
import { currentThrowTeam, evaluateHouseScore, formatMarginCm, isChallengeMode, isLaneChallengeMode, stonesRemainingForTeam } from './rules.js';

const HAMMER_SVG = `<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" style="vertical-align:-2px;flex-shrink:0;"><path d="M9.8 1.5l4.7 4.7-1.6 1.6-1.2-1.2-6.8 6.8-1.8-1.8 6.8-6.8-1.3-1.3 1.2-2zM2.2 6.2l3.1-3.1 2.2 2.2-1.4 1.4-1.7-1.7-1.1 1.1 1.7 1.7-1.1 1.1-1.7-2.7z"/></svg>`;

const EMBLEM_SVG = `<svg width="20" height="22" viewBox="0 0 40 44" fill="none" style="flex-shrink:0;"><path d="M20 2L36 8.5V25C36 33.2 28.8 39 20 42C11.2 39 4 33.2 4 25V8.5L20 2Z" fill="#0d261c" stroke="#d8b460" stroke-width="2.6"/><path d="M11 31L29 12M29 31L11 12" stroke="#d8b460" stroke-width="2.1" stroke-linecap="round"/><path d="M12 12L8.5 19H11L8 24H16L13 19H15.5L12 12Z" fill="#2a6f54"/><path d="M28 12L24.5 19H27L24 24H32L29 19H31.5L28 12Z" fill="#2a6f54"/><ellipse cx="20" cy="27.5" rx="6.2" ry="4" fill="#262d34" stroke="#f0e8d4" stroke-width="1.3"/><rect x="16.5" y="22.5" width="7" height="2.4" rx="1" fill="#c41e1d"/></svg>`;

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
          <div class="nw-club-line">${EMBLEM_SVG}<div class="nw-club-title">NORTHWOOD · 1924</div></div>
          <div class="nw-end-readout" id="nw-end-text">END 1 / 4</div>
          <div class="nw-hammer-pill" id="nw-hammer-pill"></div>
        </div>
        <table class="nw-grid" id="nw-score-table"></table>
      </div>
      <div class="nw-status-box">
        <div class="nw-shot-card turn-red" id="nw-shot-card">
          <div class="nw-shot-kicker" id="nw-shot-kicker">STONE 1 / 12</div>
          <div class="nw-shot-main" id="nw-shot-main">HOUSE OPEN</div>
          <div class="nw-shot-sub" id="nw-shot-sub" style="display:none;"></div>
        </div>
        <div class="nw-toast" id="nw-toast"></div>
        <div class="nw-slow-offer" id="nw-slow-offer" style="display:none;">
          <span class="nw-slow-text">SLOW RENDER · ROCK CAM AUTO-OFF</span>
          <button class="nw-btn active" id="nw-slow-lite-btn" title="Reload page with lightweight WebGL context">LOW-SPEC RELOAD</button>
          <button class="nw-btn nw-slow-dismiss" id="nw-slow-dismiss-btn" title="Dismiss notice">×</button>
        </div>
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
          <button class="nw-btn" id="nw-caliper-review-btn" style="display:none;">REVIEW [V]</button>
          <button class="nw-btn" id="nw-menu-end-btn">MENU</button>
        </div>
      </div>
    </div>
    <div class="nw-dock-wrap">
      <div class="nw-dock" id="nw-dock-aim">
        <div class="nw-cup-banner" id="nw-cup-banner" style="display:none;">
          <div class="nw-cup-copy">
            <span class="nw-cup-title" id="nw-cup-goal-title">—</span>
            <span class="nw-cup-goal" id="nw-cup-goal-text">—</span>
            <span class="nw-cup-hint" id="nw-cup-hint-text">—</span>
          </div>
          <div class="nw-cup-pills" id="nw-cup-pills"></div>
        </div>
        <div class="nw-dock-seg" id="nw-aim-controls">
          <span class="nw-label">WEIGHT</span>
          <div id="nw-preset-btns" class="nw-group"></div>
          <input id="nw-weight-slider" class="nw-slider" type="range" min="${WEIGHT_BOUNDS.MIN_SPEED}" max="${WEIGHT_BOUNDS.MAX_SPEED}" step="0.01" value="4.45" />
          <span id="nw-weight-val" class="nw-speed-readout">—</span>
          <span id="nw-aim-val" class="nw-aim-readout">—</span>
        </div>
        <div class="nw-dock-seg" id="nw-turn-controls">
          <span class="nw-label">CURL</span>
          <button class="nw-btn active" id="nw-turn-in">IN ↻</button>
          <button class="nw-btn" id="nw-turn-out">OUT ↺</button>
        </div>
        <div class="nw-drill-pill" id="nw-drill-info" style="display:none;"></div>
        <div class="nw-dock-seg" id="nw-aim-est-seg">
          <div class="nw-group" id="nw-aim-coach" style="display:none;">
            <span class="nw-coach-pill loss" id="nw-aim-no" title="No sweeping during delivery">NO SWEEP —</span>
            <span class="nw-coach-pill win" id="nw-aim-sw" title="Simulated sweep window 2.30–3.50 s after release (not a landmark or guarantee)">SWEEP 2.3–3.5s —</span>
          </div>
          <span class="nw-coach-pill fresh" id="nw-aim-fresh" style="display:none;" title="Same board and inputs with shared polished-ice effect disabled">FRESH (EST.) —</span>
          <div class="nw-group">
            <span class="nw-label">SWEEP</span>
            <div class="nw-sweep-bar compact"><div class="nw-sweep-fill" id="nw-aim-sweep-fill"></div></div>
          </div>
        </div>
        <div class="nw-dock-seg actions nw-actions-row">
          <button class="nw-btn throw" id="nw-throw-btn">THROW [ENTER]</button>
          <button class="nw-btn" id="nw-ice-btn" style="display:none;" title="Toggle fresh-ice ghost comparison [G]">GHOST: ON</button>
          <button class="nw-btn" id="nw-replay-gold-btn" style="display:none;" title="Replay Gold Stone 11">REPLAY GOLD</button>
          <button class="nw-btn" id="nw-aim-review-btn" style="display:none;" title="Review last delivery [V]">REVIEW [V]</button>
          <button class="nw-btn" id="nw-coach-btn" title="Outcome Preview [H]">COACH</button>
          <button class="nw-btn" id="nw-perf-btn" title="Performance Mode [P]">PERF</button>
          <button class="nw-btn" id="nw-rockcam-btn" title="Toggle live Rock Cam inset [K]">ROCK CAM</button>
          <button class="nw-btn" id="nw-retry-btn" title="Retry / Reset [R]">RETRY</button>
          <button class="nw-btn" id="nw-cam-btn" title="Cycle Camera [C]">CAM</button>
          <button class="nw-btn" id="nw-mute-btn" title="Mute [N]">AUDIO</button>
          <button class="nw-btn" id="nw-menu-btn" title="Main Menu">MENU</button>
        </div>
      </div>
      <div class="nw-dock telemetry" id="nw-dock-delivery" style="display:none;">
        <div class="nw-tel-cell meta">
          <div class="nw-tel-kicker" id="nw-tel-team">DELIVERY</div>
          <div class="nw-tel-val" id="nw-tel-launch">—</div>
        </div>
        <div class="nw-tel-cell sweep">
          <div class="nw-tel-sweep-head">
            <div class="nw-tel-kicker sweep-live" id="nw-tel-sweep-kicker">SWEEP · 100%</div>
            <span class="nw-cue-pill" id="nw-tel-cue" style="display:none;"></span>
          </div>
          <div class="nw-sweep-bar" style="margin-top:4px;"><div class="nw-sweep-fill" id="nw-del-sweep-fill"></div></div>
          <div class="nw-plan-wrap" id="nw-sweep-plan-wrap" style="display:none;">
            <span class="nw-plan-lbl">PLAN 2.30–3.50s</span>
            <div class="nw-plan-rail">
              <div class="nw-plan-band" id="nw-sweep-plan-band"></div>
              <div class="nw-plan-head" id="nw-sweep-plan-head"></div>
            </div>
          </div>
        </div>
        <div class="nw-tel-cell" id="nw-tel-c3">
          <div class="nw-tel-kicker" id="nw-tel-k3">NO SWEEP</div>
          <div class="nw-tel-val big gold" id="nw-tel-v3">—</div>
        </div>
        <div class="nw-tel-cell" id="nw-tel-c4">
          <div class="nw-tel-kicker" id="nw-tel-k4">PROJECTED FINISH</div>
          <div class="nw-tel-val big cyan" id="nw-tel-v4">—</div>
        </div>
        <div class="nw-sum-actions" id="nw-tel-skip-wrap" style="display:none;">
          <button class="nw-btn active" id="nw-skip-gold-btn">SKIP → RED</button>
        </div>
      </div>
      <div class="nw-dock telemetry" id="nw-dock-summary" style="display:none;">
        <div class="nw-tel-cell meta">
          <div class="nw-tel-kicker">FINAL SHOT</div>
          <div class="nw-tel-val" id="nw-sum-shot">—</div>
        </div>
        <div class="nw-tel-cell meta">
          <div class="nw-tel-kicker">AIM LINE</div>
          <div class="nw-tel-val cyan" id="nw-sum-aim">—</div>
        </div>
        <div class="nw-tel-cell meta">
          <div class="nw-tel-kicker">CALIPER RESULT</div>
          <div class="nw-tel-val gold" id="nw-sum-result">—</div>
        </div>
        <div class="nw-sum-actions">
          <button class="nw-btn active" id="nw-sum-retry-btn">RETRY [R]</button>
          <button class="nw-btn" id="nw-sum-review-btn" style="display:none;">REVIEW [V]</button>
          <button class="nw-btn" id="nw-sum-replay-btn" style="display:none;">REPLAY GOLD</button>
          <button class="nw-btn" id="nw-sum-cam-btn">CAM</button>
          <button class="nw-btn" id="nw-sum-menu-btn">MENU</button>
        </div>
      </div>
      <div class="nw-dock telemetry review" id="nw-dock-review" style="display:none;">
        <div class="nw-rev-controls">
          <button class="nw-btn active" id="nw-rev-play">PAUSE</button>
          <button class="nw-btn" id="nw-rev-slow" title="Slow motion ¼× [S]">¼×</button>
          <button class="nw-btn" id="nw-rev-prev" title="Previous contact [[]">◀ HIT</button>
          <button class="nw-btn" id="nw-rev-next" title="Next contact []]">HIT ▶</button>
        </div>
        <div class="nw-rev-scrub-wrap">
          <div class="nw-rev-track" id="nw-rev-track">
            <div class="nw-rev-bands" id="nw-rev-bands"></div>
            <div class="nw-rev-ticks" id="nw-rev-ticks"></div>
            <input id="nw-rev-scrub" class="nw-rev-scrub" type="range" min="0" max="100" step="1" value="0" aria-label="Shot review timeline" />
          </div>
          <div class="nw-rev-meta-line">
            <span id="nw-rev-step-lbl">STEP 0 / 0 · 0.00s</span>
            <span id="nw-rev-rate-lbl">1×</span>
          </div>
        </div>
        <div class="nw-rev-stats">
          <div class="nw-rev-stat">
            <div class="nw-rev-sk">DELIVERY</div>
            <div class="nw-rev-sv" id="nw-rev-del-spd">—</div>
          </div>
          <div class="nw-rev-stat">
            <div class="nw-rev-sk" id="nw-rev-imp-k">IMPACT</div>
            <div class="nw-rev-sv gold" id="nw-rev-imp-v">—</div>
          </div>
        </div>
        <button class="nw-btn" id="nw-rev-close">CLOSE [V]</button>
      </div>
    </div>
  </div>
  <div class="nw-overlay" id="nw-title-overlay">
    <div class="nw-card">
      <div class="nw-card-head">${EMBLEM_SVG}<div class="sub">EST. 1924 · NORDIC TIMBER RINK · SHEET B</div></div>
      <h1>NORTHWOOD ICE CLUB</h1>
      <p><strong>Granite &amp; Broom</strong> — Calibrated curling physics, shared polished lanes, real sweep timing, and Hammer endings on pebbled frost ice.</p>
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
          <div class="nw-mode-desc">4 or 6 ends with FGZ protection, Hammer transfer, and lane-aware AI.</div>
        </button>
        <button class="nw-mode-tile" data-mode="local2p" id="nw-tile-2p">
          <div class="nw-mode-title">2P LOCAL HOT-SEAT</div>
          <div class="nw-mode-desc">Play both Red &amp; Gold on one keyboard with full rules and shared polished ice.</div>
        </button>
        <button class="nw-mode-tile" data-mode="challenge_lane" id="nw-tile-lane">
          <div class="nw-mode-title">READ THEIR LINE · POLISHED ICE</div>
          <div class="nw-mode-desc">Watch Gold sweep Stone 11, then throw Red Hammer across the worn lane.</div>
        </button>
        <button class="nw-mode-tile" data-mode="club_cup" id="nw-tile-cup">
          <div class="nw-mode-title">CLUB CUP · 3 FINAL STONES <span class="nw-pin-count" id="nw-cup-pin-count">0/3 ★</span></div>
          <div class="nw-mode-desc">Thread the Pines, Promotion, and Double or Nothing — earn tactical pins.</div>
        </button>
      </div>
      <div class="nw-row" id="nw-subopt-challenge">
        <button class="nw-btn active" id="nw-var-down1">2–3 DOWN 1 (+1.17)</button>
        <button class="nw-btn" id="nw-var-tied">2–2 TIED</button>
      </div>
      <div class="nw-row" id="nw-subopt-lane" style="display:none;">
        <button class="nw-btn active" id="nw-lane-a">A: EASE OFF (+1.17 / 4.49)</button>
        <button class="nw-btn" id="nw-lane-b">B: RIDE THE LINE (+1.06 / 4.41)</button>
      </div>
      <div class="nw-row" id="nw-subopt-cup" style="display:none;">
        <button class="nw-btn active" id="nw-cup-card-1">1 · PINES</button>
        <button class="nw-btn" id="nw-cup-card-2">2 · PROMOTION</button>
        <button class="nw-btn" id="nw-cup-card-3">3 · DOUBLE</button>
      </div>
      <div class="nw-row" id="nw-subopt-match" style="display:none;">
        <button class="nw-btn active" id="nw-ends-4">4 ENDS</button>
        <button class="nw-btn" id="nw-ends-6">6 ENDS</button>
      </div>
      <div class="nw-row">
        <button class="nw-btn active" id="nw-menu-coach">COACH PREVIEW: ON [H]</button>
        <button class="nw-btn" id="nw-menu-perf">PERF: HIGH [P]</button>
        <button class="nw-btn" id="nw-menu-lowspec" title="Reload page with a lightweight WebGL context (no MSAA)">LOW-SPEC RELOAD</button>
      </div>
      <p class="nw-menu-hint">Drag Ice to Aim · Click/Enter Throw · A-D/W-S Fine Tune · Q/E Curl · Hold Space Sweep · G Ghost · V Review · K Rock Cam · C Cam · R Retry</p>
      <button class="nw-cta" id="nw-start-btn">STEP ONTO THE ICE</button>
    </div>
  </div>`;

  const hudMainEl = container.querySelector('.nw-hud');
  hudMainEl.inert = true;
  const iceReadCard = createIceReadCard(hudMainEl, { onToggleView: () => cb.onToggleIceReadView?.() });
  const reviewPanel = createReviewPanel(hudMainEl);

  const el = {};
  const ids = [
    'end-text', 'hammer-pill', 'score-table', 'shot-card', 'shot-kicker', 'shot-main', 'shot-sub', 'toast',
    'dock-aim', 'dock-delivery', 'dock-summary', 'dock-review', 'cup-banner', 'cup-goal-title', 'cup-goal-text', 'cup-hint-text', 'cup-pills',
    'aim-controls', 'turn-controls', 'drill-info', 'aim-est-seg',
    'aim-coach', 'aim-no', 'aim-sw', 'aim-fresh', 'preset-btns', 'weight-slider', 'weight-val', 'aim-val',
    'turn-in', 'turn-out', 'aim-sweep-fill', 'throw-btn', 'ice-btn', 'replay-gold-btn', 'aim-review-btn',
    'coach-btn', 'perf-btn', 'rockcam-btn', 'retry-btn', 'cam-btn', 'mute-btn', 'menu-btn',
    'tel-team', 'tel-launch', 'tel-sweep-kicker', 'tel-cue', 'del-sweep-fill', 'sweep-plan-wrap', 'sweep-plan-band', 'sweep-plan-head',
    'slow-offer', 'slow-lite-btn', 'slow-dismiss-btn',
    'tel-c3', 'tel-k3', 'tel-v3', 'tel-c4', 'tel-k4', 'tel-v4', 'tel-skip-wrap', 'skip-gold-btn',
    'sum-shot', 'sum-aim', 'sum-result', 'sum-retry-btn', 'sum-review-btn', 'sum-replay-btn', 'sum-cam-btn', 'sum-menu-btn',
    'rev-play', 'rev-slow', 'rev-prev', 'rev-next', 'rev-scrub', 'rev-bands', 'rev-ticks', 'rev-step-lbl', 'rev-rate-lbl', 'rev-del-spd', 'rev-imp-k', 'rev-imp-v', 'rev-close',
    'title-overlay', 'caliper', 'caliper-tier', 'caliper-bigscore', 'caliper-title', 'caliper-score',
    'caliper-margin', 'caliper-detail', 'primary-end-btn', 'secondary-end-btn', 'caliper-review-btn', 'menu-end-btn',
    'subopt-challenge', 'subopt-lane', 'subopt-cup', 'subopt-match', 'var-tied', 'var-down1',
    'lane-a', 'lane-b', 'cup-card-1', 'cup-card-2', 'cup-card-3', 'cup-pin-count', 'ends-4', 'ends-6', 'menu-coach', 'menu-perf', 'menu-lowspec', 'start-btn',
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
  on('ice-btn', () => cb.onToggleFreshGhost?.());
  on('replay-gold-btn', () => cb.onReplayGold?.());
  on('aim-review-btn', () => cb.onOpenReview?.());
  on('sum-review-btn', () => cb.onOpenReview?.());
  on('caliper-review-btn', () => cb.onOpenReview?.());
  on('sum-replay-btn', () => cb.onReplayGold?.());
  on('rev-play', () => cb.onReviewTogglePlay?.());
  on('rev-slow', () => cb.onReviewToggleSlow?.());
  on('rev-prev', () => cb.onReviewJumpContact?.(-1));
  on('rev-next', () => cb.onReviewJumpContact?.(1));
  on('rev-close', () => cb.onReviewClose?.());
  el['rev-scrub'].addEventListener('input', () => cb.onReviewSeek?.(Number(el['rev-scrub'].value)));
  on('skip-gold-btn', () => cb.onSkipGold?.());
  on('coach-btn', () => cb.onToggleCoach());
  on('perf-btn', () => cb.onTogglePerf());
  on('rockcam-btn', () => cb.onToggleRockCam?.());
  on('slow-lite-btn', () => cb.onRelaunchPerf?.('lite'));
  on('slow-dismiss-btn', () => cb.onDismissSlowOffer?.());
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
  let selLane = 'ease_off';
  let selCup = 'cup_pines';
  const tiles = Array.from(container.querySelectorAll('.nw-mode-tile'));
  const resolvedMode = () => {
    if (selMode === 'challenge_lane') return selLane === 'ride_line' ? 'challenge_lane_b' : 'challenge_lane_a';
    if (selMode === 'club_cup') return getClubCupCard(selCup).mode;
    return selMode;
  };
  const notifyMenu = () => cb.onMenuSelectionChange?.({ mode: resolvedMode(), totalEnds: selEnds, scoreVariant: selVar });
  const syncMenu = () => {
    for (const t of tiles) t.classList.toggle('active', t.dataset.mode === selMode);
    el['subopt-challenge'].style.display = selMode === 'challenge_free' ? 'flex' : 'none';
    el['subopt-lane'].style.display = selMode === 'challenge_lane' ? 'flex' : 'none';
    el['subopt-cup'].style.display = selMode === 'club_cup' ? 'flex' : 'none';
    el['subopt-match'].style.display = selMode === 'ai' || selMode === 'local2p' ? 'flex' : 'none';
    notifyMenu();
  };
  for (const t of tiles) {
    t.addEventListener('click', () => {
      selMode = t.dataset.mode;
      syncMenu();
    });
  }
  const cupCardBtns = [
    { id: 'cup_pines', el: el['cup-card-1'], base: '1 · PINES' },
    { id: 'cup_promotion', el: el['cup-card-2'], base: '2 · PROMOTION' },
    { id: 'cup_double', el: el['cup-card-3'], base: '3 · DOUBLE' },
  ];
  for (const item of cupCardBtns) {
    item.el.addEventListener('click', () => {
      selCup = item.id;
      for (const b of cupCardBtns) b.el.classList.toggle('active', b.id === selCup);
      notifyMenu();
    });
  }
  for (const card of CLUB_CUP_CARDS) {
    const pb = document.createElement('button');
    pb.className = 'nw-btn nw-cup-jump';
    pb.dataset.card = card.id;
    pb.textContent = `${card.order}`;
    pb.title = card.title;
    pb.addEventListener('click', () => cb.onSelectCupCard?.(card.id));
    el['cup-pills'].appendChild(pb);
  }
  const cupJumpBtns = Array.from(el['cup-pills'].querySelectorAll('button'));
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
  on('lane-a', () => {
    selLane = 'ease_off';
    el['lane-a'].classList.add('active');
    el['lane-b'].classList.remove('active');
    notifyMenu();
  });
  on('lane-b', () => {
    selLane = 'ride_line';
    el['lane-b'].classList.add('active');
    el['lane-a'].classList.remove('active');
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
  on('menu-lowspec', () => {
    const isLite = el['menu-perf'].textContent.includes('LITE');
    cb.onRelaunchPerf?.(isLite ? 'high' : 'lite');
  });
  on('start-btn', () => cb.onStartMode({ mode: resolvedMode(), totalEnds: selEnds, scoreVariant: selVar }));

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
    const showStones = match.phase !== 'delivery';
    const key = [
      match.end,
      match.totalEnds,
      match.hammer,
      +showH,
      +showStones,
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
    el['hammer-pill'].className = `nw-hammer-pill ${showH ? (match.hammer === 'gold' ? 'gold' : 'red') : 'final'}`;
    const head = `<th>TEAM</th>${Array.from({ length: match.totalEnds }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>TOT</th>${showStones ? '<th>STONES</th>' : ''}`;
    // Single unambiguous Hammer badge in the club column (no repeated row chip)
    const rows = ['red', 'gold'].map((tid) => {
      const t = TEAMS[tid];
      const cells = match.scores[tid]
        .map((v, i) => `<td class="${i + 1 === match.end && v === null ? 'nw-cur' : ''}">${v === null ? (i + 1 === match.end ? '·' : '–') : v}</td>`)
        .join('');
      return `<tr class="nw-row-${tid}${tid === match.hammer && showH ? ' has-hammer' : ''}"><td><div class="nw-team-cell"><span class="nw-team-bar" style="background:${t.primary};"></span><span class="nw-team-name">${t.short}</span></div></td>${cells}<td class="nw-tot">${match.totals[tid]}</td>${showStones ? `<td>${pips(stonesRemainingForTeam(match, tid), t.primary)}</td>` : ''}</tr>`;
    }).join('');
    el['score-table'].innerHTML = `<thead><tr>${head}</tr></thead><tbody>${rows}</tbody>`;
  }

  function update(match, aim, del, heat, sweeping, camLabel, muted, warn = '', lastShot = null, endSum = null, ui = {}) {
    const rev = ui.reviewState || null;
    if (rev && !rev.settled && rev.preBoard) {
      renderScoreboard({
        ...match,
        phase: 'delivery',
        hammer: rev.preBoard.hammer,
        scores: rev.preBoard.scores,
        totals: rev.preBoard.totals,
      });
    } else {
      renderScoreboard(match);
    }
    const coachOn = Boolean(ui.coachPreview);
    const perfLite = ui.perfMode === 'lite';
    const hasLanes = hasPolishedIce(match.iceSurface);
    const ghostOn = ui.compareFreshIce !== false;
    const hasReview = Boolean(ui.hasLastReview);
    const cupSnap = ui.cupProgress || null;
    if (cupSnap) {
      const ck = `${cupSnap.pinsEarned}|${CLUB_CUP_CARDS.map((c) => +Boolean(cupSnap.cards[c.id]?.pinEarned)).join('')}`;
      if (cache.cp !== ck) {
        cache.cp = ck;
        el['cup-pin-count'].textContent = `${cupSnap.pinsEarned}/${cupSnap.totalCards} ★`;
        for (const b of cupCardBtns) {
          const earned = Boolean(cupSnap.cards[b.id]?.pinEarned);
          b.el.textContent = earned ? `★ ${b.base}` : b.base;
        }
      }
    }
    if (cache.mp !== `${+coachOn}|${+perfLite}`) {
      cache.mp = `${+coachOn}|${+perfLite}`;
      el['menu-coach'].textContent = `COACH PREVIEW: ${coachOn ? 'ON' : 'OFF'} [H]`;
      el['menu-coach'].classList.toggle('active', coachOn);
      el['menu-perf'].textContent = `PERF: ${perfLite ? 'LITE' : 'HIGH'} [P]`;
      el['menu-perf'].classList.toggle('active', perfLite);
      el['menu-lowspec'].textContent = perfLite ? 'FULL QUALITY RELOAD' : 'LOW-SPEC RELOAD';
      el['menu-lowspec'].classList.toggle('active', perfLite);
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
    let turnCls = tt === 'gold' ? 'turn-gold' : 'turn-red';
    if (rev) {
      k = `SHOT REVIEW · STEP ${rev.currentStep} / ${rev.totalSteps}`;
      if (rev.settled && rev.fgzViolation) {
        m = 'GUARD VIOLATION';
        turnCls = 'turn-tie';
        sub = 'GUARD RESTORED (FGZ)';
      } else if (rev.settled && rev.hogged) {
        m = 'HOGGED SHORT';
        turnCls = 'turn-tie';
        sub = 'SHORT OF HOG LINE';
      } else if (rev.activeImpact) {
        m = `CONTACT #${rev.activeImpact.index} · ${rev.activeImpact.speed.toFixed(2)} m/s`;
        turnCls = 'turn-tie';
        sub = rev.visibleExits.length > 0 ? `${rev.visibleExits.length} OUT OF PLAY` : `${rev.deliverySpeed.toFixed(2)} m/s · ${rev.shotMeta.turn > 0 ? 'IN ↻' : 'OUT ↺'}`;
      } else if (rev.settled) {
        if (rev.validNoContactRest) {
          m = `REST · ${(rev.validNoContactRest.distMeters * 100).toFixed(1)} cm`;
          sub = rev.visibleExits.length > 0 ? `${rev.visibleExits.length} OUT OF PLAY` : `${rev.deliverySpeed.toFixed(2)} m/s · ${rev.shotMeta.turn > 0 ? 'IN ↻' : 'OUT ↺'}`;
        } else if (rev.visibleContacts.length === 0 && rev.shooterExit) {
          m = rev.shooterExit.type === 'through' ? 'THROUGH' : 'SIDE BOARD';
          sub = 'OUT OF PLAY';
        } else if (rev.visibleContacts.length === 0) {
          m = 'OUT OF PLAY';
          sub = `${rev.deliverySpeed.toFixed(2)} m/s · ${rev.shotMeta.turn > 0 ? 'IN ↻' : 'OUT ↺'}`;
        } else {
          m = 'DELIVERY SETTLED';
          sub = rev.visibleExits.length > 0 ? `${rev.visibleExits.length} OUT OF PLAY` : `${rev.deliverySpeed.toFixed(2)} m/s · ${rev.shotMeta.turn > 0 ? 'IN ↻' : 'OUT ↺'}`;
        }
        turnCls = 'turn-tie';
      } else if (rev.shooterExit) {
        m = rev.shooterExit.type === 'through' ? 'THROUGH' : 'SIDE BOARD';
        turnCls = 'turn-tie';
        sub = 'OUT OF PLAY';
      } else {
        m = rev.sweeping ? 'SWEEPING ACTIVE' : 'STONE IN PLAY';
        turnCls = rev.shotMeta.team === 'gold' ? 'turn-gold' : 'turn-red';
        sub = rev.visibleExits.length > 0 ? `${rev.visibleExits.length} OUT OF PLAY` : `${rev.deliverySpeed.toFixed(2)} m/s · ${rev.shotMeta.turn > 0 ? 'IN ↻' : 'OUT ↺'}`;
      }
    } else if (match.phase === 'match_over') {
      k = `FINAL · END ${match.end} / ${match.totalEnds}`;
      if (match.totals.red > match.totals.gold) {
        m = `RED WINS ${match.totals.red}–${match.totals.gold}`;
        turnCls = 'turn-red';
      } else if (match.totals.gold > match.totals.red) {
        m = `GOLD WINS ${match.totals.red}–${match.totals.gold}`;
        turnCls = 'turn-gold';
      } else {
        m = `MATCH TIED ${match.totals.red}–${match.totals.gold}`;
        turnCls = 'turn-tie';
      }
    } else if (match.phase === 'end_summary') {
      k = `END ${match.end} COMPLETE`;
      m = house.leader ? `${TEAMS[house.leader].short} SCORES +${house.points}` : 'BLANK END';
      turnCls = house.leader === 'gold' ? 'turn-gold' : house.leader === 'red' ? 'turn-red' : 'turn-tie';
    } else {
      const lieStr = house.leader
        ? `${TEAMS[house.leader].short} LIES ${house.points}`
        : house.tieClosest
          ? 'EXACT TIE ON BUTTON'
          : 'HOUSE OPEN';
      const iceTag = hasLanes ? ' · POLISHED ICE' : '';
      if (isLast && match.end === match.totalEnds) {
        const opp = tt === 'red' ? 'gold' : 'red';
        const diff = match.totals[opp] - match.totals[tt];
        k = `LAST ROCK · ${num} / ${maxS}`;
        m = diff === 1
          ? `${to.short} NEEDS TWO`
          : diff === 0
            ? `${to.short} FOR WIN`
            : diff > 1
              ? `${to.short} NEEDS ${diff + 1}`
              : `${to.short} TO SEAL`;
        sub = `${lieStr}${iceTag}`;
      } else if (isLaneChallengeMode(match.mode) && match.stonesThrownInEnd === 10) {
        k = `STONE ${num} / ${maxS} · GOLD LANE`;
        m = match.laneVariant === 'ride_line' ? 'READ LINE B · WATCH GOLD' : 'READ LINE A · WATCH GOLD';
        sub = lieStr;
        turnCls = 'turn-gold';
      } else {
        k = isLast ? `LAST ROCK · ${num} / ${maxS}` : `STONE ${num} / ${maxS} · ${to.short}`;
        m = lieStr;
        sub = hasLanes ? 'POLISHED ICE ACTIVE' : '';
      }
    }
    if (cache.st !== `${k}|${m}|${sub}|${turnCls}`) {
      cache.st = `${k}|${m}|${sub}|${turnCls}`;
      el['shot-card'].className = `nw-shot-card ${turnCls}`;
      el['shot-kicker'].textContent = k;
      el['shot-main'].textContent = m;
      el['shot-sub'].textContent = sub;
      el['shot-sub'].style.display = sub ? 'block' : 'none';
    }

    const toast = rev
      ? (rev.settled
          ? (rev.fgzViolation ? 'FREE GUARD ZONE VIOLATION — GUARD RESTORED' : rev.hogged ? 'HOGGED — STONE SHORT OF HOG LINE' : '')
          : '')
      : (match.lastNotice || (match.phase === 'aim' && warn ? warn : ''));
    if (cache.to !== toast) {
      cache.to = toast;
      el.toast.textContent = toast || '';
      el.toast.style.display = toast ? 'block' : 'none';
    }

    const showSlowOffer = Boolean(!rev && ui.slowReloadOffer);
    if (cache.so !== showSlowOffer) {
      cache.so = showSlowOffer;
      el['slow-offer'].style.display = showSlowOffer ? 'inline-flex' : 'none';
    }

    const tag = rev
      ? 'review'
      : match.phase === 'delivery' && del
        ? 'delivery'
        : (match.phase === 'end_summary' || match.phase === 'match_over')
          ? 'summary'
          : 'aim';
    if (cache.dm !== tag) {
      cache.dm = tag;
      el['dock-aim'].style.display = tag === 'aim' ? 'flex' : 'none';
      el['dock-delivery'].style.display = tag === 'delivery' ? 'flex' : 'none';
      el['dock-summary'].style.display = tag === 'summary' ? 'flex' : 'none';
      el['dock-review'].style.display = tag === 'review' ? 'flex' : 'none';
      hudMainEl.classList.toggle('in-review', tag === 'review');
    }

    const pct = Math.round(heat * 100);
    if (tag === 'review' && rev) {
      el['rev-scrub'].max = String(Math.max(1, rev.totalSteps));
      el['rev-scrub'].value = String(rev.currentStep);
      const reachedMask = rev.allContacts.map((c) => (c.step <= rev.currentStep ? '1' : '0')).join('');
      const rkMeta = `${rev.totalSteps}|${reachedMask}|${rev.allContacts.map((c) => c.step).join(',')}|${rev.sweepIntervals.map((i) => `${i.startStep}-${i.endStep}`).join(',')}`;
      if (cache.rkm !== rkMeta) {
        cache.rkm = rkMeta;
        const denom = Math.max(1, rev.totalSteps);
        el['rev-bands'].innerHTML = rev.sweepIntervals
          .map((iv) => `<span class="nw-rev-band" style="left:${(iv.startStep / denom) * 100}%;width:${((iv.endStep - iv.startStep) / denom) * 100}%;"></span>`)
          .join('');
        // Unreached ticks stay neutral grey with no future impact speed or count in tooltip
        el['rev-ticks'].innerHTML = rev.allContacts
          .map((c) => {
            const reached = c.step <= rev.currentStep;
            const title = reached ? `Contact #${c.index} (${c.speed.toFixed(2)} m/s)` : 'Event marker';
            return `<span class="nw-rev-tick${reached ? ' reached' : ''}" style="left:${(c.step / denom) * 100}%;" title="${title}"></span>`;
          })
          .join('');
      }
      const exitLabel = rev.shooterExit
        ? (rev.shooterExit.type === 'through' ? 'THROUGH' : 'SIDE BOARD')
        : '';
      const validRest = rev.validNoContactRest || null;
      const impK = rev.activeImpact
        ? `IMPACT #${rev.activeImpact.index}`
        : !rev.settled && !exitLabel
          ? 'IMPACT'
          : rev.settled && rev.fgzViolation
            ? 'RULING'
            : rev.settled && rev.hogged
              ? 'RULING'
              : validRest
                ? 'BUTTON DIST'
                : exitLabel
                  ? exitLabel
                  : 'STATUS';
      const impV = rev.activeImpact
        ? `${rev.activeImpact.speed.toFixed(2)} m/s`
        : !rev.settled && !exitLabel
          ? '—'
          : rev.settled && rev.fgzViolation
            ? 'GUARD RESTORED'
            : rev.settled && rev.hogged
              ? 'HOGGED SHORT'
              : validRest
                ? `${(validRest.distMeters * 100).toFixed(1)} cm`
                : 'OUT OF PLAY';
      const hasPrev = rev.allContacts.some((c) => c.step < rev.currentStep);
      const hasNext = rev.allContacts.some((c) => c.step > rev.currentStep);
      const rk = [rev.currentStep, rev.totalSteps, +rev.playing, +rev.slowMo, rev.effectiveRate, impK, impV, +hasPrev, +hasNext].join('|');
      if (cache.rk !== rk) {
        cache.rk = rk;
        el['rev-play'].textContent = rev.playing ? 'PAUSE' : (rev.settled ? 'REPLAY' : 'PLAY');
        el['rev-slow'].classList.toggle('active', rev.slowMo);
        el['rev-prev'].disabled = !hasPrev;
        el['rev-next'].disabled = !hasNext;
        el['rev-step-lbl'].textContent = `STEP ${rev.currentStep} / ${rev.totalSteps} · ${rev.t.toFixed(2)}s`;
        el['rev-rate-lbl'].textContent = rev.slowMo ? '¼× SLOW' : (rev.effectiveRate < 1 ? '¼× AUTO' : '1×');
        el['rev-del-spd'].textContent = `${rev.deliverySpeed.toFixed(2)} m/s`;
        el['rev-imp-k'].textContent = impK;
        el['rev-imp-v'].textContent = impV;
      }
    } else if (tag === 'delivery') {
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
      let k3Html = '';
      let k4Html = '';
      if (del.collided && del.firstHitSpeed != null) {
        k3 = 'CONTACT';
        v3 = `${del.firstHitSpeed.toFixed(2)} m/s`;
        c3 = 'nw-tel-cell box';
        const humanPostHitCoach = Boolean(coachOn && del.settledOutcome && del.isHuman && !del.shooterInactive);
        k4 = del.shooterInactive
          ? 'SETTLING (EST.)'
          : humanPostHitCoach
            ? (del.holdIntent ? 'IF HELD (EST.)' : 'NO SWEEP (EST.)')
            : 'AFTER HIT (EST.)';
        v4 = coachOn && del.settledOutcome ? del.settledOutcome.label : del.projectedLabel;
        c4 = coachOn && del.settledOutcome ? `nw-tel-cell box ${del.settledOutcome.kind}` : 'nw-tel-cell';
        v4cls = 'nw-tel-val big';
      } else if (coachOn && del.coachRelease && del.coachHold) {
        k3 = del.holdIntent ? (del.sweepInputSource === 'pointer' ? 'RELEASE NOW (EST.)' : 'RELEASE SPACE (EST.)') : 'NO SWEEP (EST.)';
        k3Html = `<span class="nw-branch-dot cyan"></span>${k3}`;
        v3 = del.coachRelease.label;
        c3 = `nw-tel-cell box branch-cyan ${del.coachRelease.kind}`;
        v3cls = 'nw-tel-val big';
        k4 = del.holdIntent ? 'KEEP SWEEPING (EST.)' : 'SWEEP NOW (EST.)';
        k4Html = `<span class="nw-branch-dot lilac"></span>${k4}`;
        v4 = del.coachHold.label;
        c4 = `nw-tel-cell box branch-lilac ${del.coachHold.kind}`;
        v4cls = 'nw-tel-val big';
      }
      const cue = del.coachCue || '';
      const pb = coachOn && del.planBand ? del.planBand : null;
      const pbPct = pb ? Math.max(0, Math.min(100, (pb.curT / pb.maxT) * 100)).toFixed(1) : '';
      const skipGold = Boolean(del.isScriptedLaneGold);
      const recovering = Boolean(del.holdIntent && del.heatRecovering);
      const dk = [k1, v1, pct, +sweeping, +recovering, k3, v3, c3, k4, v4, c4, cue, pb ? `${pb.startT}-${pb.endT}-${pbPct}` : '', +skipGold].join('|');
      if (cache.dk !== dk) {
        cache.dk = dk;
        el['tel-team'].textContent = k1;
        el['tel-launch'].textContent = v1;
        el['tel-sweep-kicker'].textContent = `${recovering ? 'RECOVERING' : sweeping ? 'SWEEPING' : 'SWEEP READY'} · ${pct}%`;
        el['tel-cue'].style.display = cue ? 'inline-flex' : 'none';
        if (cue) {
          el['tel-cue'].textContent = `PLAN: ${cue}`;
          el['tel-cue'].className = `nw-cue-pill ${cue.toLowerCase()}`;
        }
        el['del-sweep-fill'].style.width = `${pct}%`;
        el['del-sweep-fill'].classList.toggle('active', sweeping);
        el['del-sweep-fill'].classList.toggle('recovering', recovering);
        el['sweep-plan-wrap'].style.display = pb ? 'flex' : 'none';
        if (pb) {
          const leftPct = (pb.startT / pb.maxT) * 100;
          const widthPct = ((pb.endT - pb.startT) / pb.maxT) * 100;
          el['sweep-plan-band'].style.left = `${leftPct.toFixed(1)}%`;
          el['sweep-plan-band'].style.width = `${widthPct.toFixed(1)}%`;
          el['sweep-plan-head'].style.left = `${pbPct}%`;
        }
        el['tel-c3'].className = c3;
        if (k3Html) el['tel-k3'].innerHTML = k3Html;
        else el['tel-k3'].textContent = k3;
        el['tel-v3'].className = `${v3cls}${String(v3).length > 9 ? ' wide-val' : ''}`;
        el['tel-v3'].textContent = v3;
        el['tel-c4'].className = c4;
        if (k4Html) el['tel-k4'].innerHTML = k4Html;
        else el['tel-k4'].textContent = k4;
        el['tel-v4'].className = `${v4cls}${String(v4).length > 9 ? ' wide-val' : ''}`;
        el['tel-v4'].textContent = v4;
        el['tel-skip-wrap'].style.display = skipGold ? 'flex' : 'none';
      }
    } else if (tag === 'summary') {
      const sm = lastShot || aim;
      const ss = `${sm.speed.toFixed(2)} m/s · ${nearestPresetInfo(sm.speed, match.mode)} · ${sm.turn > 0 ? 'IN ↻' : 'OUT ↺'}`;
      const sa = fmtAim(sm.aimX);
      const ms = endSum?.boundaryPair
        ? formatMarginCm(endSum.boundaryPair.diffMeters)
        : `${match.totals.red}–${match.totals.gold}`;
      const rs = endSum?.winner
        ? `${TEAMS[endSum.winner].short} +${endSum.points} · ${ms}`
        : `BLANK · ${match.totals.red}–${match.totals.gold}`;
      const rl = isChallengeMode(match.mode)
        ? 'RETRY [R]'
        : match.phase === 'match_over'
          ? 'PLAY AGAIN'
          : 'NEXT END';
      const showReplay = isLaneChallengeMode(match.mode);
      const sk = `${ss}|${sa}|${rs}|${camLabel}|${rl}|${+showReplay}|${+hasReview}`;
      if (cache.sk !== sk) {
        cache.sk = sk;
        el['sum-shot'].textContent = ss;
        el['sum-aim'].textContent = sa;
        el['sum-result'].textContent = rs;
        el['sum-cam-btn'].textContent = `CAM: ${camLabel}`;
        el['sum-retry-btn'].textContent = rl;
        el['sum-review-btn'].style.display = hasReview ? 'inline-block' : 'none';
        el['sum-replay-btn'].style.display = showReplay ? 'inline-block' : 'none';
      }
    } else {
      const isD = match.mode === 'challenge_drill';
      const isCup = isClubCupMode(match.mode);
      const cupCard = isCup ? getClubCupCard(match.cupCardId || match.mode) : null;
      const laneWaiting = isLaneChallengeMode(match.mode) && match.stonesThrownInEnd === 10;
      const canT = match.phase === 'aim' && !laneWaiting && (match.mode !== 'ai' || tt === match.playerTeam);
      const ac = ui.aimCoach;
      const ic = ui.aimIceCompare;
      const freshText = ic
        ? (ic.fresh ? `FRESH (EST.) ${ic.fresh.aimText}` : (ic.deltaCm != null ? `Δ ICE ${ic.deltaCm.toFixed(1)} cm` : ''))
        : '';
      const showLaneReplay = isLaneChallengeMode(match.mode) && match.stonesThrownInEnd >= 11;
      const ak = [
        +isD,
        +isCup,
        cupCard?.id || '',
        +laneWaiting,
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
        ui.rockCamStatus || 'off',
        +hasLanes,
        +ghostOn,
        +showLaneReplay,
        +hasReview,
        ac ? `${ac.no.label}|${ac.no.kind}` : '',
        ac ? `${ac.sw.label}|${ac.sw.kind}` : '',
        freshText,
        match.mode,
        cupSnap?.pinsEarned ?? 0,
      ].join('|');
      if (cache.ak !== ak) {
        cache.ak = ak;
        el['cup-banner'].style.display = isCup ? 'flex' : 'none';
        if (isCup && cupCard) {
          el['cup-goal-title'].textContent = cupCard.title.toUpperCase();
          el['cup-goal-text'].textContent = cupCard.goal;
          el['cup-hint-text'].textContent = cupCard.hint;
          for (const pb of cupJumpBtns) {
            const cid = pb.dataset.card;
            const earned = Boolean(cupSnap?.cards[cid]?.pinEarned);
            const cObj = getClubCupCard(cid);
            pb.textContent = earned ? `★ ${cObj.order}` : `${cObj.order}`;
            pb.classList.toggle('active', cid === cupCard.id);
          }
        }
        el['aim-controls'].style.display = isD || laneWaiting ? 'none' : 'flex';
        el['turn-controls'].style.display = isD || laneWaiting ? 'none' : 'flex';
        el['drill-info'].style.display = isD || laneWaiting ? 'block' : 'none';
        if (isD) el['drill-info'].textContent = 'LOCKED DRILL: -0.98 m · 4.29 m/s · IN ↻ · Hold SPACE 2.3–3.5s';
        else if (laneWaiting) el['drill-info'].textContent = 'WATCH GOLD STONE 11 CARVE THE POLISHED LANE…';
        el['aim-coach'].style.display = coachOn && ac && !laneWaiting ? 'flex' : 'none';
        if (coachOn && ac && !laneWaiting) {
          el['aim-no'].textContent = `NO SWEEP ${ac.no.aimText}`;
          el['aim-no'].className = `nw-coach-pill ${ac.no.kind}`;
          el['aim-sw'].textContent = `SWEEP 2.3–3.5s ${ac.sw.aimText}`;
          el['aim-sw'].className = `nw-coach-pill ${ac.sw.kind}`;
        }
        el['aim-fresh'].style.display = hasLanes && ghostOn && coachOn && freshText && !laneWaiting ? 'inline-flex' : 'none';
        if (freshText) el['aim-fresh'].textContent = freshText;
        el['ice-btn'].style.display = hasLanes && !laneWaiting ? 'inline-block' : 'none';
        el['ice-btn'].textContent = ghostOn ? 'GHOST: ON' : 'GHOST: OFF';
        el['ice-btn'].classList.toggle('active', ghostOn);
        el['replay-gold-btn'].style.display = showLaneReplay ? 'inline-block' : 'none';
        el['aim-review-btn'].style.display = hasReview ? 'inline-block' : 'none';
        applyAimFields(aim, match.mode);
        el['aim-sweep-fill'].style.width = `${pct}%`;
        el['throw-btn'].classList.toggle('gold', tt === 'gold');
        el['throw-btn'].disabled = !canT;
        el['coach-btn'].textContent = coachOn ? 'COACH: ON' : 'COACH';
        el['coach-btn'].classList.toggle('active', coachOn);
        el['perf-btn'].textContent = perfLite ? 'LITE' : 'HIGH';
        el['perf-btn'].classList.toggle('active', perfLite);
        const rcSt = ui.rockCamStatus || 'off';
        el['rockcam-btn'].disabled = rcSt === 'lite' || rcSt === 'small';
        el['rockcam-btn'].classList.toggle('active', rcSt === 'on');
        el['rockcam-btn'].textContent = rcSt === 'on'
          ? 'ROCK CAM: ON'
          : rcSt === 'off'
            ? 'ROCK CAM: OFF'
            : rcSt === 'slow'
              ? 'ROCK CAM: AUTO-OFF'
              : 'ROCK CAM: N/A';
        el['rockcam-btn'].title = rcSt === 'slow'
          ? 'Auto-off after sustained slow rendering. Press [K] or click to re-enable.'
          : 'Toggle live Rock Cam inset [K]';
        el['cam-btn'].textContent = `CAM: ${camLabel}`;
        el['mute-btn'].textContent = muted ? 'MUTED' : 'AUDIO';
        el['retry-btn'].textContent = isChallengeMode(match.mode) ? 'RETRY' : 'RESET';
      }
    }

    const open = match.phase === 'title';
    if (cache.tp !== open) {
      setTitleOpen(open);
    }

    const showIceRead = Boolean(
      !rev &&
      match.phase === 'aim' &&
      hasLanes &&
      ghostOn &&
      coachOn &&
      ui.aimIceCompare &&
      !(isLaneChallengeMode(match.mode) && match.stonesThrownInEnd === 10)
    );
    hudMainEl.classList.toggle('has-ice-read', showIceRead);
    iceReadCard.update({ visible: showIceRead, compare: ui.aimIceCompare, cameraMode: ui.cameraMode || '' });
    reviewPanel.update(rev);
  }

  function showEndCaliper(sum, mode = 'ai', hasReview = false) {
    if (!sum) {
      el.caliper.classList.remove('open');
      hudMainEl.classList.remove('has-caliper');
      el['caliper-bigscore'].textContent = '—';
      el['caliper-title'].textContent = '—';
      el['caliper-score'].textContent = '';
      el['caliper-detail'].textContent = '';
      el['caliper-margin'].style.display = 'none';
      el['caliper-review-btn'].style.display = 'none';
      return;
    }
    el.caliper.classList.add('open');
    hudMainEl.classList.add('has-caliper');
    const bigTxt = `${sum.totals.red}–${sum.totals.gold}`;
    el['caliper-bigscore'].textContent = bigTxt;
    el['caliper-bigscore'].classList.toggle('wide', bigTxt.length > 4);
    el['caliper-review-btn'].style.display = hasReview ? 'inline-block' : 'none';
    if (sum.challengeOutcome) {
      const isCup = isClubCupMode(mode);
      el['caliper-tier'].textContent = isCup
        ? sum.challengeOutcome.tier
        : (sum.winner ? `FINAL · ${TEAMS[sum.winner].short} +${sum.points}` : sum.challengeOutcome.tier);
      el['caliper-title'].textContent = sum.challengeOutcome.headline;
      el['caliper-title'].style.color = sum.challengeOutcome.pinEarned
        ? '#ffe285'
        : (sum.winner ? TEAMS[sum.winner].accent : '#f4efe2');
      el['caliper-score'].textContent = isCup
        ? (sum.challengeOutcome.metricLabel ? `RESULT · ${sum.challengeOutcome.metricLabel}` : sum.challengeOutcome.tier)
        : sum.challengeOutcome.tier;
      el['caliper-detail'].textContent = sum.challengeOutcome.feedback;
      el['primary-end-btn'].textContent = mode === 'challenge_drill' ? 'RETRY DRILL [R]' : 'RETRY LAST ROCK [R]';
      el['secondary-end-btn'].textContent = isCup
        ? 'NEXT CARD →'
        : mode === 'challenge_lane_a'
          ? 'TRY LINE B'
          : mode === 'challenge_lane_b'
            ? 'TRY LINE A'
            : mode === 'challenge_drill'
              ? 'FREE CHALLENGE'
              : 'SWEEP DRILL';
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
      if (sum.isFinalEnd) {
        const { red, gold } = sum.totals;
        el['caliper-score'].textContent = red > gold
          ? `RED WINS ${red}–${gold}`
          : gold > red
            ? `GOLD WINS ${red}–${gold}`
            : `MATCH TIED ${red}–${gold}`;
      } else {
        el['caliper-score'].textContent = `TOTAL: RED ${sum.totals.red} – ${sum.totals.gold} GOLD`;
      }
      el['primary-end-btn'].textContent = sum.isFinalEnd ? 'PLAY AGAIN' : `START END ${sum.endNumber + 1} →`;
      el['secondary-end-btn'].style.display = 'none';
    }
    if (sum.boundaryPair) {
      const bp = sum.boundaryPair;
      const cm = formatMarginCm(bp.diffMeters);
      const ord = sum.points === 1 ? '1ST' : sum.points === 2 ? '2ND' : sum.points === 3 ? '3RD' : `${sum.points}TH`;
      const mBox = el['caliper-margin'];
      mBox.replaceChildren();
      mBox.style.display = 'block';

      const kEl = document.createElement('div');
      kEl.className = 'nw-caliper-mkicker';
      kEl.textContent = `${ord} POINT MARGIN`;
      const vEl = document.createElement('div');
      vEl.className = `nw-caliper-mval${cm.length > 7 ? ' wide' : ''}`;
      vEl.textContent = cm;
      mBox.append(kEl, vEl);

      // Local proportional radial zoom gauge (CSS shows only on desktop >=1181x742)
      const near = bp.lastCounting.dist;
      const far = bp.firstOpponent.dist;
      const gap = far - near;
      if (Number.isFinite(near) && Number.isFinite(far) && gap >= 0.001) {
        const range = Math.max(0.02, 1.55 * gap);
        const left = Math.max(0, (near + far - range) * 0.5);
        const right = left + range;
        const pct = (v) => Math.max(2, Math.min(98, ((v - left) / range) * 100));
        const nearPct = pct(near);
        const farPct = pct(far);
        if (farPct - nearPct >= 4) {
          const zWrap = document.createElement('div');
          zWrap.className = 'nw-caliper-zoom';
          const zHead = document.createElement('div');
          zHead.className = 'nw-cz-head';
          const zLbl = document.createElement('span');
          zLbl.textContent = 'LOCAL ZOOM';
          const zBounds = document.createElement('span');
          zBounds.textContent = `${left.toFixed(2)}–${right.toFixed(2)} m`;
          zHead.append(zLbl, zBounds);

          const zTrack = document.createElement('div');
          zTrack.className = 'nw-cz-track';
          const zBand = document.createElement('div');
          zBand.className = 'nw-cz-band';
          zBand.style.left = `${nearPct.toFixed(1)}%`;
          zBand.style.width = `${(farPct - nearPct).toFixed(1)}%`;
          const tA = document.createElement('div');
          tA.className = `nw-cz-tick ${bp.lastCounting.stone.team}`;
          tA.style.left = `${nearPct.toFixed(1)}%`;
          const tB = document.createElement('div');
          tB.className = `nw-cz-tick ${bp.firstOpponent.stone.team}`;
          tB.style.left = `${farPct.toFixed(1)}%`;
          zTrack.append(zBand, tA, tB);
          zWrap.append(zHead, zTrack);
          mBox.appendChild(zWrap);
        }
      }

      const sEl = document.createElement('div');
      sEl.className = 'nw-caliper-msub';
      sEl.textContent = `${TEAMS[bp.lastCounting.stone.team].short} ${bp.lastCounting.dist.toFixed(3)} m vs ${TEAMS[bp.firstOpponent.stone.team].short} ${bp.firstOpponent.dist.toFixed(3)} m`;
      mBox.appendChild(sEl);
    } else {
      el['caliper-margin'].style.display = 'none';
      el['caliper-margin'].replaceChildren();
    }
  }

  function setTitleOpen(open) {
    const isOpen = Boolean(open);
    cache.tp = isOpen;
    const active = document.activeElement;
    if (!isOpen && active && el['title-overlay'].contains(active)) {
      active.blur?.();
    }
    el['title-overlay'].classList.toggle('open', isOpen);
    hudMainEl.inert = isOpen;
  }

  function getScoreboardRect() {
    const sb = container.querySelector('#nw-scoreboard');
    return sb ? sb.getBoundingClientRect() : null;
  }

  function getActiveDockRect() {
    for (const id of ['dock-review', 'dock-delivery', 'dock-summary', 'dock-aim']) {
      const d = el[id];
      if (d && d.style.display !== 'none') return d.getBoundingClientRect();
    }
    return null;
  }

  function getVisibleHudRects() {
    const idsToCheck = [
      'nw-scoreboard', 'nw-shot-card', 'nw-toast', 'nw-slow-offer',
      'nw-caliper', 'nw-ice-read-card', 'nw-film-card', 'nw-rockcam-frame',
      'nw-dock-aim', 'nw-dock-delivery', 'nw-dock-summary', 'nw-dock-review',
    ];
    const rects = [];
    for (let i = 0; i < idsToCheck.length; i++) {
      const node = document.getElementById(idsToCheck[i]);
      if (!node) continue;
      const cs = getComputedStyle(node);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
      const r = node.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      rects.push({ id: idsToCheck[i], left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    return rects;
  }

  return { update, syncAimDisplay, setTitleOpen, showEndCaliper, resetCaches, getScoreboardRect, getActiveDockRect, getVisibleHudRects };
}
