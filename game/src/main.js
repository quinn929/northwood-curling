// Main bootstrap: WebGL renderer, selectable HIGH/LITE perf mode, PMREM reflections,
// displayed-aim fidelity, physics-derived Coach outcomes, 3D curlers, and AI Skip loop.

import * as THREE from 'three';
import { chooseAiShot } from './ai.js';
import { createAudioEngine } from './audio.js';
import { createCameraRig } from './camera.js';
import { CHALLENGE_SCENARIO, PHYSICS, SHEET, STONE, WEIGHT_BOUNDS } from './config.js';
import { createCurlersRig } from './curlers.js';
import { createHud } from './hud.js';
import { createInputController } from './input.js';
import { buildOverlayVisuals } from './overlays.js';
import { createStoneBody, isAnyStoneMoving, isSweepPlanActive, launchVelocity, predictRemainingPath, simulateShot, stepPhysics } from './physics.js';
import { buildCurlingRink } from './rink.js';
import { createRng } from './rng.js';
import { advanceToNextEnd, completeCurrentEnd, createChallengeMatchState, createMatchState, currentThrowTeam, distanceToButton, evaluateHouseScore, finalizeSettledShot, isChallengeMode, snapshotPreShotGuards } from './rules.js';
import { applyShotPreset, parseShotQuery } from './shots.js';
import { createStoneManager } from './stones.js';
import { createSweeperEffects } from './sweeper.js';
import { createClubEnvTexture } from './textures.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r2 = (v) => Math.round(v * 100) / 100;
const defaultCoachFor = (mode, scoreVariant = 'down1') => mode === 'challenge_free' && scoreVariant === 'down1';

function formatFinish(s, hogged, through, board) {
  if (hogged) return 'Hogged';
  if (through) return 'Through back';
  if (board) return 'Out of bounds';
  if (!s?.active) return 'Out of play';
  const d = distanceToButton(s);
  if (d < 0.25) return `${(d * 100).toFixed(1)} cm pin`;
  if (s.z > SHEET.R_12FT) return `${(s.z - SHEET.R_12FT).toFixed(2)} m short`;
  return d <= SHEET.R_12FT + STONE.RADIUS ? `${d.toFixed(2)} m center` : `${d.toFixed(2)} m out`;
}

function formatCompactNoSweep(sim) {
  const s = sim?.shooter;
  if (!s) return '—';
  if (s.hogged) return 'Hogged';
  if (s.outOfBounds) return s.z < SHEET.BACK_Z - STONE.RADIUS ? 'Through back' : 'Out of bounds';
  const d = distanceToButton(s);
  if (s.z > 0.3 && d > 0.65) return `${d.toFixed(2)} m short`;
  return d < 0.25 ? `${(d * 100).toFixed(1)} cm pin` : `${d.toFixed(2)} m center`;
}

export function evalCoachOutcome(matchState, settledStones) {
  const live = settledStones.filter((s) => s.active);
  const res = evaluateHouseScore(live);
  let r = matchState.totals.red;
  let g = matchState.totals.gold;
  if (res.leader === 'red') r += res.points;
  else if (res.leader === 'gold') g += res.points;
  const tag = r > g ? 'WIN' : r === g ? 'TIE' : 'LOSS';
  const kind = r > g ? 'win' : r === g ? 'tie' : 'loss';
  return { red: r, gold: g, short: `${r}–${g}`, label: `${r}–${g} ${tag}`, kind };
}

function pickDeflectedPath(movedPaths, excludeId = null) {
  if (!movedPaths) return null;
  let best = null;
  let bestDist = 0.015;
  for (const [id, pts] of Object.entries(movedPaths)) {
    if (id === excludeId || pts.length < 2) continue;
    const d = Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].z - pts[0].z);
    if (d > bestDist) {
      bestDist = d;
      best = pts;
    }
  }
  return best;
}

function boot() {
  const canvas = document.getElementById('scene');
  const hudRoot = document.getElementById('hud');
  const query = parseShotQuery();
  const rng = createRng(query.seed);
  const urlPerf = new URLSearchParams(window.location.search).get('perf');
  let perfMode = urlPerf === 'lite' ? 'lite' : 'high';
  let menuSelection = { mode: 'challenge_free', totalEnds: 4, scoreVariant: 'down1' };
  let coachOverride = null; // null = follow mode default, boolean = explicit user choice
  let coachPreview = defaultCoachFor(menuSelection.mode, menuSelection.scoreVariant);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: perfMode !== 'lite', powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x131d19);
  scene.fog = new THREE.Fog(0x131d19, 24, 46);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envSrc = createClubEnvTexture();
  const envTex = pmrem.fromEquirectangular(envSrc).texture;
  envSrc.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(39, window.innerWidth / window.innerHeight, 0.1, 72);
  const cameraRig = createCameraRig(camera);
  const rink = buildCurlingRink(scene);
  const stones = createStoneManager(scene);
  const curlers = createCurlersRig(scene);
  const sweeper = createSweeperEffects(scene);
  const audio = createAudioEngine();
  const overlays = buildOverlayVisuals(scene);

  function applyPerfMode(mode) {
    perfMode = mode === 'lite' ? 'lite' : 'high';
    const isLite = perfMode === 'lite';
    renderer.setPixelRatio(isLite ? 0.6875 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    scene.environment = isLite ? null : envTex;
    stones.setEnvMap(isLite ? envTex : null);
    const sz = isLite ? 1024 : 2048;
    if (rink.keyLight.shadow.mapSize.x !== sz) {
      rink.keyLight.shadow.mapSize.set(sz, sz);
      rink.keyLight.shadow.map?.dispose();
      rink.keyLight.shadow.map = null;
    }
    for (const l of rink.sideLights) l.visible = !isLite;
    hud?.resetCaches();
  }

  let match = createMatchState({ totalEnds: 4, mode: 'challenge_free', playerTeam: 'red' });
  const humanAim = { ...CHALLENGE_SCENARIO.down1Default };
  let displayedAim = { ...humanAim };
  let activeDel = null;
  let guardInfo = null;
  let sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
  let aiTimer = 0;
  let stoneSeq = 1;
  let acc = 0;
  let elapsed = 0;
  let previewDirty = true;
  let previewWarn = '';
  let lastPredStep = -999;
  let lastPredSw = null;
  let simCount = 0;
  let lastEndSum = null;
  let lastShot = null;
  let aimCoach = null;
  let liveMovedLast = new Map();

  const canAim = () => match.phase === 'aim' && (match.mode !== 'ai' || currentThrowTeam(match) === match.playerTeam);
  const canEdit = () => canAim() && match.mode !== 'challenge_drill';
  const canSweep = () => match.phase === 'delivery' && Boolean(activeDel?.isHuman);
  const isFinalRock = () => match.end === match.totalEnds && match.stonesThrownInEnd >= match.stonesPerTeam * 2 - 1;
  const aimParams = () => match.mode === 'challenge_drill'
    ? { aimX: CHALLENGE_SCENARIO.drill.aimX, speed: CHALLENGE_SCENARIO.drill.speed, turn: CHALLENGE_SCENARIO.drill.turn }
    : humanAim;

  function computePreview() {
    const team = currentThrowTeam(match);
    const p = aimParams();
    displayedAim = { aimX: p.aimX, speed: p.speed, turn: p.turn };
    // Keep stopOnCollision: true only for locked Drill; all editable human modes match live human sweep rules.
    const plan = match.mode === 'challenge_drill'
      ? { type: 'window', startT: CHALLENGE_SCENARIO.drill.sweepStart, endT: CHALLENGE_SCENARIO.drill.sweepEnd, stopOnCollision: true }
      : { type: 'window', startT: CHALLENGE_SCENARIO.down1Sweep.startT, endT: CHALLENGE_SCENARIO.down1Sweep.endT, stopOnCollision: false };
    const nat = simulateShot(match.stones, { team, aimX: p.aimX, speed: p.speed, turn: p.turn, sweepPlan: { type: 'none' } });
    const sw = simulateShot(match.stones, { team, aimX: p.aimX, speed: p.speed, turn: p.turn, sweepPlan: plan, trackMoved: true });
    simCount += 2;
    previewWarn = '';
    aimCoach = isFinalRock() && coachPreview
      ? { no: evalCoachOutcome(match, nat.stones), sw: evalCoachOutcome(match, sw.stones) }
      : null;
    if (nat.shooter.hogged) previewWarn = 'PREVIEW: SHORT OF HOG LINE';
    else if (nat.shooter.outOfBounds) {
      previewWarn = nat.shooter.z < SHEET.BACK_Z - STONE.RADIUS ? 'PREVIEW: THROUGH BACK LINE' : 'PREVIEW: OUT OF BOUNDS';
    } else {
      const fgz = snapshotPreShotGuards(match.stones, match.stonesThrownInEnd, team);
      if (fgz) {
        for (const gid of fgz.protectedIds) {
          const post = nat.stones.find((s) => s.id === gid);
          if (!post?.active) {
            previewWarn = 'PREVIEW: FREE GUARD ZONE VIOLATION';
            break;
          }
        }
      }
    }
    overlays.setAimPaths({
      aimX: p.aimX,
      naturalPath: nat.path,
      naturalEnd: nat.shooter,
      sweptPath: sw.path,
      sweptEnd: sw.shooter,
      deflectedPath: pickDeflectedPath(sw.movedPaths, 'sim-shooter'),
      visible: true,
    });
  }

  function updatePred(sweepingNow, holdIntent) {
    if (!activeDel) {
      overlays.setDeliveryPrediction(null, null, false);
      return;
    }
    const st = activeDel.stepCount;
    const t = st * PHYSICS.FIXED_DT;
    const isDW = match.mode === 'challenge_drill' && !activeDel.collided && t < CHALLENGE_SCENARIO.drill.sweepEnd;
    const activeSt = match.stones.find((s) => s.id === activeDel.shotStoneId) || null;
    activeDel.shooterInactive = Boolean(!activeSt || !activeSt.active);
    // Human hold prediction ALWAYS preserves real rule (stopOnCollision: false) & uses key intent, never depleted heat
    const plan = isDW
      ? { type: 'window', startT: CHALLENGE_SCENARIO.drill.sweepStart, endT: CHALLENGE_SCENARIO.drill.sweepEnd, stopOnCollision: true }
      : activeDel.isHuman
        ? { type: 'hold', active: Boolean(holdIntent), stopOnCollision: false }
        : activeDel.sweepPlan;
    const pred = predictRemainingPath(match.stones, activeDel.shotStoneId, {
      startStep: st,
      sweepHeat,
      sweepPlan: plan,
      alreadyCollided: activeDel.collided,
      trackMoved: true,
    });
    simCount += 1;
    if (coachPreview && isFinalRock()) {
      if (!activeDel.collided && !activeDel.shooterInactive && activeDel.isHuman) {
        const relPred = predictRemainingPath(match.stones, activeDel.shotStoneId, {
          startStep: st,
          sweepHeat,
          sweepPlan: { type: 'none' },
          alreadyCollided: false,
          trackMoved: true,
        });
        const holdPred = predictRemainingPath(match.stones, activeDel.shotStoneId, {
          startStep: st,
          sweepHeat,
          sweepPlan: { type: 'hold', active: true, stopOnCollision: false },
          alreadyCollided: false,
          trackMoved: true,
        });
        simCount += 2;
        activeDel.coachRelease = evalCoachOutcome(match, relPred.stones);
        activeDel.coachHold = evalCoachOutcome(match, holdPred.stones);
        activeDel.settledOutcome = activeDel.coachRelease;
        overlays.setDeliveryPrediction(relPred.path, relPred.finalStone, true, pickDeflectedPath(relPred.movedPaths, activeDel.shotStoneId));
        lastPredStep = st;
        lastPredSw = sweepingNow;
        return;
      }
      activeDel.coachRelease = null;
      activeDel.coachHold = null;
      activeDel.settledOutcome = evalCoachOutcome(match, pred.stones);
    } else {
      activeDel.coachRelease = null;
      activeDel.coachHold = null;
      activeDel.settledOutcome = null;
    }
    activeDel.projKicker = isDW ? 'PLAN: HOG → GUARD' : 'PROJECTED FINISH';
    activeDel.projectedLabel = formatFinish(pred.finalStone, pred.hogged, pred.through, pred.board);
    overlays.setDeliveryPrediction(pred.path, pred.finalStone, true, pickDeflectedPath(pred.movedPaths, activeDel.shotStoneId));
    lastPredStep = st;
    lastPredSw = sweepingNow;
  }

  function launch(plan, isHuman) {
    const team = currentThrowTeam(match);
    guardInfo = snapshotPreShotGuards(match.stones, match.stonesThrownInEnd, team);
    const { vx, vz } = launchVelocity(plan.aimX, plan.speed);
    const id = `stone-${match.end}-${stoneSeq++}`;
    match.stones.push(createStoneBody({ id, team, x: 0, z: SHEET.RELEASE_Z, vx, vz, turn: plan.turn }));
    const ns = simulateShot(match.stones.slice(0, -1), { team, aimX: plan.aimX, speed: plan.speed, turn: plan.turn, sweepPlan: { type: 'none' } });
    simCount += 1;
    lastShot = { aimX: plan.aimX, speed: plan.speed, turn: plan.turn, team };
    liveMovedLast = new Map();
    activeDel = {
      shotStoneId: id,
      team,
      aimX: plan.aimX,
      speed: plan.speed,
      turn: plan.turn,
      sweepPlan: plan.sweepPlan || { type: 'none' },
      isHuman,
      stepCount: 0,
      collided: false,
      firstHitSpeed: null,
      shooterInactive: false,
      firstSweepTime: null,
      totalSweepTime: 0,
      noSweepLabel: formatCompactNoSweep(ns),
      projKicker: 'PROJECTED FINISH',
      projectedLabel: formatCompactNoSweep(ns),
      coachRelease: null,
      coachHold: null,
      settledOutcome: null,
      collisionEvents: [],
    };
    match.phase = 'delivery';
    match.lastNotice = '';
    sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
    acc = 0;
    lastPredStep = -999;
    lastPredSw = null;
    sweeper.beginNewShot();
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    updatePred(false, false);
    audio.unlock();
  }

  // Always launch the exact last displayed aim parameters (zero re-raycast on click!)
  const doThrow = () => {
    if (!canAim()) return;
    const p = displayedAim || aimParams();
    launch({ aimX: p.aimX, speed: p.speed, turn: p.turn, sweepPlan: { type: 'none' } }, true);
  };

  function startMode(mode, { totalEnds = 4, scoreVariant = 'down1', preserveCoach = false } = {}) {
    lastEndSum = null;
    lastShot = null;
    activeDel = null;
    guardInfo = null;
    aiTimer = 0;
    acc = 0;
    sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
    previewWarn = '';
    aimCoach = null;
    liveMovedLast = new Map();
    input.resetHeldState();
    sweeper.resetTrail();
    curlers.hideSweepers();
    overlays.setDeliveryPrediction(null, null, false);
    overlays.setCaliper([], null);
    hud.showEndCaliper(null, mode);
    hud.resetCaches();
    if (mode === 'challenge_drill') {
      match = createChallengeMatchState('challenge_drill', { scoreVariant: 'tied' });
    } else if (mode === 'challenge_free') {
      match = createChallengeMatchState('challenge_free', { scoreVariant });
      Object.assign(humanAim, scoreVariant === 'down1' ? CHALLENGE_SCENARIO.down1Default : CHALLENGE_SCENARIO.freeDefault);
    } else {
      match = createMatchState({ totalEnds, mode, playerTeam: 'red' });
      match.phase = 'aim';
      Object.assign(humanAim, { aimX: -1, speed: 4.45, turn: 1 });
      if (mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) aiTimer = 0.6;
    }
    if (!preserveCoach) {
      coachPreview = coachOverride !== null ? coachOverride : defaultCoachFor(mode, scoreVariant);
    }
    displayedAim = { ...aimParams() };
    hud.syncAimDisplay(displayedAim, match.mode);
    hud.setTitleOpen(false);
    cameraRig.setMode('broadcast');
    previewDirty = true;
    cameraRig.update(0.016, match.phase, null, true);
  }

  const retry = () => {
    if (match.phase !== 'title') {
      startMode(match.mode, { totalEnds: match.totalEnds, scoreVariant: match.scoreVariant, preserveCoach: true });
    }
  };

  function openMenu() {
    activeDel = null;
    guardInfo = null;
    aiTimer = 0;
    acc = 0;
    aimCoach = null;
    input.resetHeldState();
    sweeper.resetTrail();
    curlers.hideSweepers();
    curlers.updateSkip(false, 'red', 0, 'aim');
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setDeliveryPrediction(null, null, false);
    overlays.setCaliper([], null);
    hud.showEndCaliper(null, match.mode);
    match.phase = 'title';
    if (coachOverride === null) {
      coachPreview = defaultCoachFor(menuSelection.mode, menuSelection.scoreVariant);
    }
    hud.resetCaches();
    hud.setTitleOpen(true);
  }

  function primaryEnd() {
    if (isChallengeMode(match.mode)) {
      retry();
      return;
    }
    if (match.phase === 'match_over') {
      startMode(match.mode, { totalEnds: match.totalEnds, preserveCoach: true });
      return;
    }
    if (match.phase === 'end_summary') {
      advanceToNextEnd(match);
      lastEndSum = null;
      lastShot = null;
      activeDel = null;
      sweeper.resetTrail();
      curlers.hideSweepers();
      hud.showEndCaliper(null, match.mode);
      overlays.setCaliper([], null);
      previewDirty = true;
      if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) aiTimer = 0.65;
    }
  }

  const setPointerAim = (v) => {
    humanAim.aimX = clamp(r2(v), -(SHEET.HALF_W - 0.15), SHEET.HALF_W - 0.15);
    // Defer displayedAim commit until frame() runs computePreview() + hud.update().
    previewDirty = true;
  };
  const setDiscreteAim = (v) => {
    humanAim.aimX = clamp(r2(v), -(SHEET.HALF_W - 0.15), SHEET.HALF_W - 0.15);
    displayedAim.aimX = humanAim.aimX;
    previewDirty = true;
    hud.syncAimDisplay(displayedAim, match.mode);
  };
  const setSpd = (v) => {
    humanAim.speed = clamp(r2(v), WEIGHT_BOUNDS.MIN_SPEED, WEIGHT_BOUNDS.MAX_SPEED);
    displayedAim.speed = humanAim.speed;
    previewDirty = true;
    hud.syncAimDisplay(displayedAim, match.mode);
  };
  const setTurn = (t) => {
    humanAim.turn = t >= 0 ? 1 : -1;
    displayedAim.turn = humanAim.turn;
    previewDirty = true;
    hud.syncAimDisplay(displayedAim, match.mode);
  };
  const toggleCoach = () => {
    coachOverride = !coachPreview;
    coachPreview = coachOverride;
    previewDirty = true;
    if (activeDel) updatePred(Boolean(input.isSweepingHeld()), Boolean(input.isSweepingHeld()));
    hud.resetCaches();
  };
  const togglePerf = () => applyPerfMode(perfMode === 'lite' ? 'high' : 'lite');

  const hud = createHud(hudRoot, {
    onStartMode: (o) => {
      audio.unlock();
      menuSelection = { mode: o.mode, totalEnds: o.totalEnds, scoreVariant: o.scoreVariant };
      startMode(o.mode, o);
    },
    onMenuSelectionChange: (sel) => {
      menuSelection = { ...sel };
      if (match.phase === 'title' && coachOverride === null) {
        coachPreview = defaultCoachFor(menuSelection.mode, menuSelection.scoreVariant);
        hud.resetCaches();
      }
    },
    onSetSpeed: (s) => canEdit() && setSpd(s),
    onSetTurn: (t) => { if (canEdit()) setTurn(t); },
    onThrow: doThrow,
    onToggleCoach: toggleCoach,
    onTogglePerf: togglePerf,
    onRetry: retry,
    onCycleCamera: () => cameraRig.cycleMode(),
    onToggleMute: () => audio.setMuted(!audio.isMuted()),
    onOpenMenu: openMenu,
    onPrimaryEndAction: primaryEnd,
    onSecondaryEndAction: () => match.mode === 'challenge_drill'
      ? startMode('challenge_free', { scoreVariant: 'down1' })
      : startMode('challenge_drill'),
  });
  applyPerfMode(perfMode);

  const input = createInputController(canvas, camera, {
    canAim,
    canEditShotParams: canEdit,
    canSweep,
    onPointerAimX: setPointerAim,
    onTouchAimX: setDiscreteAim,
    onAimX: setDiscreteAim,
    onNudgeAimX: (dx) => setDiscreteAim(displayedAim.aimX + dx),
    onAdjustSpeed: (ds) => setSpd(displayedAim.speed + ds),
    onSetSpeed: setSpd,
    onSetTurn: setTurn,
    onToggleTurn: () => setTurn(-displayedAim.turn),
    onThrow: doThrow,
    onToggleCoach: toggleCoach,
    onTogglePerf: togglePerf,
    onCycleCamera: () => cameraRig.cycleMode(),
    onToggleMute: () => audio.setMuted(!audio.isMuted()),
    onRetry: retry,
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.__CURLING_DEBUG__ = {
    getState: () => ({
      phase: match.phase,
      mode: match.mode,
      scoreVariant: match.scoreVariant,
      end: match.end,
      totalEnds: match.totalEnds,
      hammer: match.hammer,
      totals: { ...match.totals },
      scores: { red: [...match.scores.red], gold: [...match.scores.gold] },
      stonesThrownInEnd: match.stonesThrownInEnd,
      activeStones: match.stones.length,
      cameraMode: cameraRig.currentMode().id,
      aimState: { ...aimParams() },
      displayedAim: { ...displayedAim },
      humanAimState: { ...humanAim },
      coachPreview,
      perfMode,
      sweepHeat,
      simCount,
      lastNotice: match.lastNotice,
      endSummary: lastEndSum,
    }),
    getActiveDelivery: () => activeDel ? { ...activeDel } : null,
    getPredDashStats: () => overlays.getPredDashStats(),
    startMode,
    retry,
    openMenu,
    forceThrow: doThrow,
    setCameraMode: (m) => cameraRig.setMode(m),
    nextEnd: primaryEnd,
    setCoachPreview: (v) => {
      coachOverride = Boolean(v);
      coachPreview = coachOverride;
      previewDirty = true;
      hud.resetCaches();
    },
    setPerfMode: (m) => applyPerfMode(m),
    forceAim: (x, s, t) => {
      if (!canEdit()) return false;
      humanAim.aimX = clamp(x, -(SHEET.HALF_W - 0.15), SHEET.HALF_W - 0.15);
      humanAim.speed = clamp(s, WEIGHT_BOUNDS.MIN_SPEED, WEIGHT_BOUNDS.MAX_SPEED);
      humanAim.turn = t >= 0 ? 1 : -1;
      displayedAim = { ...humanAim };
      previewDirty = true;
      hud.syncAimDisplay(displayedAim, match.mode);
      return true;
    },
    applyShot(name) {
      applyShotPreset(name, {
        get match() { return match; },
        set match(m) { match = m; },
        humanAimState: humanAim,
        curlers,
        sweeper,
        cameraRig,
        hud,
        overlays,
        evalCoachOutcome,
        pickDeflectedPath,
        setActiveDelivery: (d) => { activeDel = d; },
        setSweepHeat: (h) => { sweepHeat = h; },
        setLastEndSummary: (s) => { lastEndSum = s; },
        setLastShotMeta: (m) => { lastShot = m; },
        setCoachPreview: (v) => { coachPreview = Boolean(v); },
        setAimCoach: (c) => { aimCoach = c; },
        computeAimPreview: computePreview,
      });
      displayedAim = { ...aimParams() };
      stones.sync(match.stones);
      overlays.setShotRockMarker(match.stones, match.phase);
      hud.resetCaches();
      hud.update(match, aimParams(), activeDel, sweepHeat, Boolean(activeDel?.sweepingNow), cameraRig.currentMode().label, audio.isMuted(), previewWarn, lastShot, lastEndSum, { coachPreview, perfMode, aimCoach });
      renderer.render(scene, camera);
    },
  };

  if (query.shot) {
    window.__CURLING_DEBUG__.applyShot(query.shot);
    return;
  }

  let lastTime = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.09, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;
    input.pollContinuous(dt);
    if (match.phase === 'aim' && match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) {
      aiTimer -= dt;
      if (aiTimer <= 0) launch(chooseAiShot(match, currentThrowTeam(match), rng), false);
    }
    let activeSt = activeDel ? match.stones.find((s) => s.id === activeDel.shotStoneId) || null : null;
    let swNow = false;
    const holdIntent = Boolean(activeDel?.isHuman && input.isSweepingHeld());
    if (match.phase === 'delivery' && activeDel) {
      acc += dt;
      for (let steps = 0; acc >= PHYSICS.FIXED_DT && steps < PHYSICS.MAX_SUBSTEPS; steps++) {
        activeSt = match.stones.find((s) => s.id === activeDel.shotStoneId) || null;
        const t = activeDel.stepCount * PHYSICS.FIXED_DT;
        const want = activeDel.isHuman
          ? input.isSweepingHeld()
          : isSweepPlanActive(activeDel.sweepPlan, activeSt, t, activeDel.collided);
        swNow = Boolean(want && sweepHeat > 1e-4 && activeSt?.active);
        if (swNow) {
          if (activeDel.firstSweepTime === null) activeDel.firstSweepTime = t;
          activeDel.totalSweepTime += PHYSICS.FIXED_DT;
          sweepHeat = Math.max(0, sweepHeat - PHYSICS.SWEEP_DRAIN_PER_SEC * PHYSICS.FIXED_DT);
        } else {
          sweepHeat = Math.min(PHYSICS.SWEEP_MAX_HEAT, sweepHeat + PHYSICS.SWEEP_RECOVER_PER_SEC * PHYSICS.FIXED_DT);
        }
        const evs = stepPhysics(match.stones, PHYSICS.FIXED_DT, { sweeping: swNow, activeStoneId: activeDel.shotStoneId });
        activeDel.stepCount += 1;
        for (const ev of evs) {
          if (ev.type === 'collision') {
            activeDel.collided = true;
            if (activeDel.firstHitSpeed == null) activeDel.firstHitSpeed = ev.speed;
            activeDel.collisionEvents.push({ step: activeDel.stepCount, ...ev });
            audio.playCollision(ev.speed);
            sweeper.emitImpactBurst(ev.x, ev.z, ev.speed * 0.45);
          }
        }
        if (activeDel.collided) {
          for (const st of match.stones) {
            if (!st.active || st.id === activeDel.shotStoneId) continue;
            const prev = liveMovedLast.get(st.id);
            if (!prev) {
              liveMovedLast.set(st.id, { x: st.x, z: st.z });
            } else if (Math.hypot(st.x - prev.x, st.z - prev.z) > 0.025) {
              sweeper.paintStoneTrail([prev, { x: st.x, z: st.z }], st.team === 'gold' ? 'rgba(242,198,86,0.52)' : 'rgba(235,108,96,0.48)', 6.5);
              liveMovedLast.set(st.id, { x: st.x, z: st.z });
            }
          }
        }
        acc -= PHYSICS.FIXED_DT;
        if (!isAnyStoneMoving(match.stones)) break;
      }
      activeSt = match.stones.find((s) => s.id === activeDel.shotStoneId) || null;
      sweeper.recordMotion(activeSt, swNow, dt);
      curlers.updateSweepers(activeSt, swNow, activeDel.team, dt, match.stones);
      curlers.updateSkip(true, activeDel.team, activeDel.aimX, 'delivery');
      if (swNow !== lastPredSw || activeDel.stepCount - lastPredStep >= 8) updatePred(swNow, holdIntent);
      audio.updateMotion(activeSt?.active ? Math.hypot(activeSt.vx, activeSt.vz) : 0, swNow, elapsed);
      if (!isAnyStoneMoving(match.stones)) {
        audio.updateMotion(0, false, elapsed);
        curlers.hideSweepers();
        const meta = {
          shooterFinalDist: activeSt?.active ? distanceToButton(activeSt) : null,
          shooterOvershot: Boolean(activeSt && (activeSt.z < -0.5 || (activeSt.outOfBounds && activeSt.z < SHEET.BACK_Z - STONE.RADIUS))),
          shooterCollided: activeDel.collided,
          firstSweepTime: activeDel.firstSweepTime,
          totalSweepTime: activeDel.totalSweepTime,
        };
        const settled = finalizeSettledShot(match, activeDel.shotStoneId, guardInfo);
        activeDel = null;
        guardInfo = null;
        overlays.setDeliveryPrediction(null, null, false);
        if (settled.endFinished) {
          lastEndSum = completeCurrentEnd(match, meta);
          audio.playEndBell();
          hud.showEndCaliper(lastEndSum, match.mode);
          overlays.setCaliper(match.stones, lastEndSum);
          curlers.updateSkip(false, 'red', 0, 'end_summary');
        } else {
          match.phase = 'aim';
          previewDirty = true;
          if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) aiTimer = 0.65;
        }
      }
    } else {
      curlers.hideSweepers();
      curlers.updateSkip(match.phase === 'aim' || match.phase === 'title', currentThrowTeam(match), displayedAim.aimX, 'aim');
      audio.updateMotion(0, false, elapsed);
    }
    if (canAim()) {
      if (previewDirty) {
        computePreview();
        previewDirty = false;
      }
    } else if (match.phase !== 'aim') {
      overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    }
    sweeper.updateParticles(dt);
    stones.sync(match.stones);
    overlays.setShotRockMarker(match.stones, match.phase);
    cameraRig.update(dt, match.phase, activeSt, false);
    hud.update(match, canAim() ? displayedAim : aimParams(), activeDel, sweepHeat, swNow, cameraRig.currentMode().label, audio.isMuted(), previewWarn, lastShot, lastEndSum, { coachPreview, perfMode, aimCoach });
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}

boot();
