// Main bootstrap: WebGL renderer, selectable HIGH/LITE perf mode & low-spec reload,
// shared persistent polished ice, adaptive live coaching, F7-F11 prediction parity,
// displayed-aim fidelity, 3D curlers, Read Their Line A/B, and AI Skip loop.

import * as THREE from 'three';
import { chooseAiShot } from './ai.js';
import { createAudioEngine } from './audio.js';
import { createCameraRig } from './camera.js';
import { createClubCupMatchState, createClubCupStore, getClubCupCard, getNextClubCupCard, isClubCupMode } from './clubCup.js';
import { CHALLENGE_SCENARIO, LANE_CHALLENGES, PHYSICS, SHEET, STONE, WEIGHT_BOUNDS } from './config.js';
import { createCurlersRig } from './curlers.js';
import { buildForkVisualData } from './forecastFork.js';
import { createHud } from './hud.js';
import { createIceCallouts } from './iceCallouts.js';
import { commitLanesToSurface, createEmptyIceSurface, createLaneRecorder, hasPolishedIce } from './iceMemory.js';
import { createInputController } from './input.js';
import { buildOverlayVisuals } from './overlays.js';
import { cloneStones, createStoneBody, isAnyStoneMoving, isSweepPlanActive, launchVelocity, predictRemainingPath, simulateShot, stepPhysics } from './physics.js';
import { buildCurlingRink } from './rink.js';
import { createRng } from './rng.js';
import { createRockCam } from './rockCam.js';
import { advanceToNextEnd, completeCurrentEnd, createChallengeMatchState, createLaneChallengeMatchState, createMatchState, currentThrowTeam, distanceToButton, evaluateHouseScore, finalizeSettledShot, isChallengeMode, isLaneChallengeMode, snapshotPreShotGuards } from './rules.js';
import { buildShotReviewRecord, createShotReviewController } from './shotReview.js';
import { isKnownShot, parseShotQuery, runShotPlayback } from './shots.js';
import { createStoneManager } from './stones.js';
import { createSweeperEffects } from './sweeper.js';
import { createClubEnvTexture } from './textures.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r2 = (v) => Math.round(v * 100) / 100;
const defaultCoachFor = (mode, scoreVariant = 'down1') =>
  (mode === 'challenge_free' && scoreVariant === 'down1') || isLaneChallengeMode(mode);

const laneCfgForMode = (mode) =>
  mode === 'challenge_lane_b' ? LANE_CHALLENGES.ride_line : LANE_CHALLENGES.ease_off;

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

export function evalCoachOutcome(matchState, settledStones, viewerTeam = null) {
  const live = settledStones.filter((s) => s.active);
  const res = evaluateHouseScore(live);
  let r = matchState.totals.red;
  let g = matchState.totals.gold;
  if (res.leader === 'red') r += res.points;
  else if (res.leader === 'gold') g += res.points;
  const winner = r > g ? 'red' : g > r ? 'gold' : null;
  const score = `${r}–${g}`;
  if (matchState.mode === 'local2p') {
    const activeTeam = viewerTeam || currentThrowTeam(matchState);
    const label = winner === 'red' ? `${score} RED WINS` : winner === 'gold' ? `${score} GOLD WINS` : `${score} TIE`;
    const kind = !winner ? 'tie' : winner === activeTeam ? 'win' : 'loss';
    return { red: r, gold: g, short: score, aimText: label, label, winner, kind };
  }
  const pTeam = matchState.playerTeam || 'red';
  const tag = !winner ? 'TIE' : winner === pTeam ? 'WIN' : 'LOSS';
  const kind = !winner ? 'tie' : winner === pTeam ? 'win' : 'loss';
  return { red: r, gold: g, short: score, aimText: score, label: `${score} ${tag}`, winner, kind };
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

export function computeCoachCue(match, del, coachPreview, isFinal, activeStone = null) {
  if (!del || !del.isHuman || !coachPreview || !isFinal || del.shooterInactive) {
    return null;
  }
  const st = del.stepCount;
  const startStep = CHALLENGE_SCENARIO.down1Sweep.startStep;
  const endStep = CHALLENGE_SCENARIO.down1Sweep.endStep;

  // Classic Read Line B through-contact timing plan (remains honest across step-412 graze).
  if (match.mode === 'challenge_lane_b') {
    const def = LANE_CHALLENGES.ride_line.redDefault;
    if (
      !hasPolishedIce(del.iceSurface) ||
      Math.abs(del.aimX - def.aimX) > 1e-4 ||
      Math.abs(del.speed - def.speed) > 1e-4 ||
      del.turn !== def.turn ||
      (activeStone && (!activeStone.active || Math.hypot(activeStone.vx, activeStone.vz) <= 0.12)) ||
      (st < 267 && del.totalSweepTime > 0.12) ||
      (del.firstSweepTime !== null && del.firstSweepTime < 2.15 && del.totalSweepTime > 0.12) ||
      (st > 305 && !del.everSwept) ||
      st > 450
    ) {
      return null;
    }
    if (st < startStep) {
      if (!del.holdIntent) return 'WAIT';
      return st < 267 ? 'RELEASE' : 'SWEEP';
    }
    if (st < endStep) return 'SWEEP';
    return del.holdIntent ? 'RELEASE' : (del.everSwept && del.totalSweepTime >= 0.65 ? 'COAST' : null);
  }

  if (
    match.mode !== 'challenge_free' ||
    match.scoreVariant !== 'down1' ||
    del.collided ||
    Math.abs(del.aimX - CHALLENGE_SCENARIO.down1Default.aimX) > 1e-4 ||
    Math.abs(del.speed - CHALLENGE_SCENARIO.down1Default.speed) > 1e-4 ||
    del.turn !== CHALLENGE_SCENARIO.down1Default.turn ||
    !del.coachRelease ||
    !del.coachHold
  ) {
    return null;
  }
  const relWins = del.coachRelease.kind === 'win';
  const holdWins = del.coachHold.kind === 'win';
  if (st < startStep) {
    if (!del.holdIntent) return 'WAIT';
    return relWins && !holdWins ? 'RELEASE' : 'WAIT';
  }
  if (st < endStep) {
    if (!del.holdIntent) return del.everSwept && relWins ? 'COAST' : 'SWEEP';
    return 'SWEEP';
  }
  if (!relWins && !holdWins) return null;
  if (!del.holdIntent) {
    return relWins ? 'COAST' : (holdWins ? 'SWEEP' : null);
  }
  return relWins ? 'RELEASE' : (holdWins ? 'SWEEP' : null);
}

export function computePlanBand(match, del, coachPreview, isFinal, activeStone = null) {
  if (match.mode !== 'challenge_lane_b') return null;
  const cue = computeCoachCue(match, del, coachPreview, isFinal, activeStone);
  if (!cue) return null;
  return {
    startT: CHALLENGE_SCENARIO.down1Sweep.startT,
    endT: CHALLENGE_SCENARIO.down1Sweep.endT,
    maxT: 4.5,
    curT: del.stepCount * PHYSICS.FIXED_DT,
    cue,
  };
}

function boot() {
  const canvas = document.getElementById('scene');
  const hudRoot = document.getElementById('hud');
  const query = parseShotQuery();
  const isKnownShotQuery = isKnownShot(query.shot);
  const rng = createRng(query.seed);
  const urlPerf = new URLSearchParams(window.location.search).get('perf');
  let perfMode = urlPerf === 'lite' ? 'lite' : 'high';
  let menuSelection = { mode: 'challenge_free', totalEnds: 4, scoreVariant: 'down1' };
  let coachOverride = null; // null = follow mode default, boolean = explicit user choice
  let coachPreview = defaultCoachFor(menuSelection.mode, menuSelection.scoreVariant);
  let compareFreshIce = true;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: perfMode !== 'lite',
    powerPreference: perfMode === 'lite' ? 'low-power' : 'high-performance',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;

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
  const cupStore = createClubCupStore();
  const shotReview = createShotReviewController();
  shotReview.setViewport(window.innerWidth, window.innerHeight);
  const iceCallouts = createIceCallouts(document.getElementById('app'));
  const appEl = document.getElementById('app');
  const _projVec = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  let shotPlaybackActive = false;
  let rockCam = null;

  function projectLive(x, y, z, radM = 0) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    camera.getWorldDirection(_camFwd);
    const depth = (x - camera.position.x) * _camFwd.x + (y - camera.position.y) * _camFwd.y + (z - camera.position.z) * _camFwd.z;
    if (!Number.isFinite(depth) || depth <= 0.1) {
      return { valid: false, inFront: false, zDepth: depth, sx: NaN, sy: NaN, radPx: NaN };
    }
    _projVec.set(x, y, z).project(camera);
    const sx = (_projVec.x * 0.5 + 0.5) * W;
    const sy = (-_projVec.y * 0.5 + 0.5) * H;
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    const radPx = radM * ((H * 0.5) / (tanHalf * depth));
    return {
      valid: Number.isFinite(sx) && Number.isFinite(sy) && Number.isFinite(radPx),
      inFront: true,
      zDepth: depth,
      sx,
      sy,
      radPx,
    };
  }

  function updateIceCallouts() {
    if (shotReview.isOpen()) {
      iceCallouts.hide('review');
      return;
    }
    if (match.phase === 'title') {
      iceCallouts.hide('title');
      return;
    }
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    if (viewport.width < 1100 || viewport.height < 670) {
      iceCallouts.hide('small_viewport');
      return;
    }
    const cameraMode = cameraRig.currentMode().id;

    if (
      match.phase === 'delivery' &&
      activeDel &&
      activeDel.isHuman &&
      coachPreview &&
      isFinalRock() &&
      activeDel.holdIntent &&
      !activeDel.collided &&
      !activeDel.shooterInactive &&
      activeDel.forkVisible &&
      activeDel.forkRelEnd?.active &&
      activeDel.forkHoldEnd?.active &&
      activeDel.coachRelease?.short &&
      activeDel.coachHold?.short &&
      activeDel.coachRelease.short !== activeDel.coachHold.short
    ) {
      camera.updateMatrixWorld();
      iceCallouts.update({
        kind: 'fork',
        items: [
          {
            caption: 'RELEASE',
            value: activeDel.coachRelease.short,
            theme: 'cyan',
            dashed: false,
            worldAnchor: { x: activeDel.forkRelEnd.x, y: 0.018, z: activeDel.forkRelEnd.z },
          },
          {
            caption: 'HOLD',
            value: activeDel.coachHold.short,
            theme: 'lilac',
            dashed: true,
            worldAnchor: { x: activeDel.forkHoldEnd.x, y: 0.018, z: activeDel.forkHoldEnd.z },
          },
        ],
        viewport,
        cameraMode,
        project: projectLive,
        stones: match.stones,
        players: curlers.getVisiblePlayerPositions(),
        hudRects: hud.getVisibleHudRects(),
      });
      return;
    }

    if (
      match.phase === 'aim' &&
      !isLaneGoldTurn() &&
      hasPolishedIce(match.iceSurface) &&
      compareFreshIce &&
      coachPreview &&
      isFinalRock() &&
      aimIceCompare?.wornEnd?.active &&
      aimIceCompare?.freshEnd?.active &&
      aimIceCompare?.worn?.short &&
      aimIceCompare?.fresh?.short &&
      aimIceCompare.worn.short !== aimIceCompare.fresh.short &&
      Math.hypot(aimIceCompare.wornEnd.x - aimIceCompare.freshEnd.x, aimIceCompare.wornEnd.z - aimIceCompare.freshEnd.z) > 0.01 &&
      (cameraMode === 'ice_read' || cameraMode === 'club_angle')
    ) {
      const irCard = document.getElementById('nw-ice-read-card');
      if (irCard && getComputedStyle(irCard).display !== 'none') {
        camera.updateMatrixWorld();
        iceCallouts.update({
          kind: 'ice_read',
          items: [
            {
              caption: 'WORN',
              value: aimIceCompare.worn.short,
              theme: 'cyan',
              dashed: false,
              worldAnchor: { x: aimIceCompare.wornEnd.x, y: 0.018, z: aimIceCompare.wornEnd.z },
            },
            {
              caption: 'FRESH',
              value: aimIceCompare.fresh.short,
              theme: 'lilac',
              dashed: true,
              worldAnchor: { x: aimIceCompare.freshEnd.x, y: 0.018, z: aimIceCompare.freshEnd.z },
            },
          ],
          viewport,
          cameraMode,
          project: projectLive,
          stones: match.stones,
          players: curlers.getVisiblePlayerPositions(),
          hudRects: hud.getVisibleHudRects(),
        });
        return;
      }
    }

    if ((match.phase === 'end_summary' || match.phase === 'match_over') && lastEndSum?.boundaryPair) {
      const bp = lastEndSum.boundaryPair;
      const sA = bp.lastCounting?.stone;
      const sB = bp.firstOpponent?.stone;
      const rA = bp.lastCounting?.dist;
      const rB = bp.firstOpponent?.dist;
      if (sA && sB && sA.active !== false && sB.active !== false && Number.isFinite(rA) && Number.isFinite(rB)) {
        const dA = rA.toFixed(3);
        const dB = rB.toFixed(3);
        if (dA !== dB) {
          camera.updateMatrixWorld();
          iceCallouts.update({
            kind: 'caliper',
            items: [
              {
                caption: sA.team === 'red' ? 'RED' : 'GOLD',
                value: `${dA} m`,
                theme: sA.team,
                dashed: false,
                isDistance: true,
                worldAnchor: { x: sA.x, y: 0.02, z: sA.z },
              },
              {
                caption: sB.team === 'red' ? 'RED' : 'GOLD',
                value: `${dB} m`,
                theme: sB.team,
                dashed: false,
                isDistance: true,
                worldAnchor: { x: sB.x, y: 0.02, z: sB.z },
              },
            ],
            viewport,
            cameraMode,
            project: projectLive,
            stones: match.stones,
            players: curlers.getVisiblePlayerPositions(),
            hudRects: hud.getVisibleHudRects(),
          });
          return;
        }
      }
    }

    iceCallouts.hide('inactive');
  }

  function applyPerfMode(mode) {
    perfMode = mode === 'lite' ? 'lite' : 'high';
    const isLite = perfMode === 'lite';
    renderer.setPixelRatio(isLite ? 0.6 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = !isLite;
    rink.keyLight.castShadow = !isLite;
    if (!isLite) {
      if (rink.keyLight.shadow.mapSize.x !== 2048) {
        rink.keyLight.shadow.mapSize.set(2048, 2048);
        rink.keyLight.shadow.map?.dispose();
        rink.keyLight.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = true;
    } else {
      rockCam?.hide();
    }
    scene.environment = isLite ? null : envTex;
    stones.setEnvMap(isLite ? envTex : null);
    for (const l of rink.sideLights) l.visible = !isLite;
    hud?.resetCaches();
  }

  function relaunchPerfMode(targetMode) {
    const url = new URL(window.location.href);
    if (targetMode === 'lite') url.searchParams.set('perf', 'lite');
    else url.searchParams.delete('perf');
    window.location.assign(url.toString());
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
  let predDirty = false;
  let lastPredStep = -999;
  let lastPredSw = null;
  let simCount = 0;
  let predCalls = 0;
  let lastEndSum = null;
  let lastShot = null;
  let aimCoach = null;
  let aimIceCompare = null;
  let liveMovedLast = new Map();

  const isLaneGoldTurn = () => isLaneChallengeMode(match.mode) && match.stonesThrownInEnd === 10;
  const canAim = () => match.phase === 'aim' && !isLaneGoldTurn() && (match.mode !== 'ai' || currentThrowTeam(match) === match.playerTeam);
  const canEdit = () => canAim() && match.mode !== 'challenge_drill';
  const canSweep = () => match.phase === 'delivery' && Boolean(activeDel?.isHuman);
  const isFinalRock = () => match.end === match.totalEnds && match.stonesThrownInEnd >= match.stonesPerTeam * 2 - 1;
  const aimParams = () => match.mode === 'challenge_drill'
    ? { aimX: CHALLENGE_SCENARIO.drill.aimX, speed: CHALLENGE_SCENARIO.drill.speed, turn: CHALLENGE_SCENARIO.drill.turn }
    : humanAim;

  function computePreview() {
    const team = currentThrowTeam(match);
    const p = aimParams();
    const iceSurface = match.iceSurface || createEmptyIceSurface();
    displayedAim = { aimX: p.aimX, speed: p.speed, turn: p.turn };
    // Keep stopOnCollision: true only for locked Drill; all editable human modes match live human sweep rules.
    const plan = match.mode === 'challenge_drill'
      ? { type: 'window', startT: CHALLENGE_SCENARIO.drill.sweepStart, endT: CHALLENGE_SCENARIO.drill.sweepEnd, stopOnCollision: true }
      : { type: 'window', startT: CHALLENGE_SCENARIO.down1Sweep.startT, endT: CHALLENGE_SCENARIO.down1Sweep.endT, stopOnCollision: false };
    const nat = simulateShot(match.stones, { team, aimX: p.aimX, speed: p.speed, turn: p.turn, sweepPlan: { type: 'none' }, iceSurface });
    const sw = simulateShot(match.stones, { team, aimX: p.aimX, speed: p.speed, turn: p.turn, sweepPlan: plan, trackMoved: true, iceSurface });
    simCount += 2;
    previewWarn = '';
    aimCoach = isFinalRock() && coachPreview
      ? { no: evalCoachOutcome(match, nat.stones, team), sw: evalCoachOutcome(match, sw.stones, team) }
      : null;

    let freshPath = null;
    let freshEnd = null;
    if (hasPolishedIce(iceSurface) && compareFreshIce && coachPreview) {
      const freshSw = simulateShot(match.stones, { team, aimX: p.aimX, speed: p.speed, turn: p.turn, sweepPlan: plan, iceSurface: null, recordPath: true, trackMoved: false });
      simCount += 1;
      freshPath = freshSw.path;
      freshEnd = freshSw.shooter;
      const deltaCm = freshSw.shooter?.active && sw.shooter?.active
        ? Math.hypot(sw.shooter.x - freshSw.shooter.x, sw.shooter.z - freshSw.shooter.z) * 100
        : null;
      const freshFinish = formatCompactNoSweep(freshSw);
      const wornFinish = formatCompactNoSweep(sw);
      const wornEnd = sw.shooter?.active ? { x: sw.shooter.x, z: sw.shooter.z, active: true } : null;
      const freshEndSnap = freshSw.shooter?.active ? { x: freshSw.shooter.x, z: freshSw.shooter.z, active: true } : null;
      aimIceCompare = isFinalRock()
        ? {
            fresh: evalCoachOutcome(match, freshSw.stones, team),
            worn: evalCoachOutcome(match, sw.stones, team),
            deltaCm,
            freshFinish,
            wornFinish,
            freshEndActive: Boolean(freshSw.shooter?.active),
            wornEndActive: Boolean(sw.shooter?.active),
            wornEnd,
            freshEnd: freshEndSnap,
          }
        : {
            fresh: null,
            worn: null,
            deltaCm,
            freshFinish,
            wornFinish,
            freshEndActive: Boolean(freshSw.shooter?.active),
            wornEndActive: Boolean(sw.shooter?.active),
            wornEnd,
            freshEnd: freshEndSnap,
          };
    } else {
      aimIceCompare = null;
    }

    // Check FGZ protected-guard violation BEFORE shooter hog/exit warnings
    const fgz = snapshotPreShotGuards(match.stones, match.stonesThrownInEnd, team);
    if (fgz) {
      for (const gid of fgz.protectedIds) {
        const post = nat.stones.find((s) => s.id === gid);
        if (!post?.active) {
          previewWarn = 'NO SWEEP · PROTECTED GUARD (FGZ)';
          break;
        }
      }
    }
    if (!previewWarn) {
      if (nat.shooter.hogged) previewWarn = 'NO SWEEP · SHORT OF HOG LINE';
      else if (nat.shooter.outOfBounds) {
        previewWarn = nat.shooter.z < SHEET.BACK_Z - STONE.RADIUS ? 'NO SWEEP · THROUGH BACK LINE' : 'NO SWEEP · OUT OF BOUNDS';
      }
    }
    overlays.setPolishedLanes(iceSurface);
    overlays.setAimPaths({
      aimX: p.aimX,
      naturalPath: nat.path,
      naturalEnd: nat.shooter,
      sweptPath: sw.path,
      sweptEnd: sw.shooter,
      deflectedPath: pickDeflectedPath(sw.movedPaths, 'sim-shooter'),
      freshPath,
      freshEnd,
      visible: true,
    });
  }

  function updatePred(sweepingNow, holdIntent, { stepped = true, collisionThisFrame = false, heatEdgeThisFrame = false, forceFull = false, sweepSourceOverride = undefined } = {}) {
    if (!activeDel) {
      overlays.setDeliveryPrediction(null, null, false);
      return;
    }
    const st = activeDel.stepCount;
    const t = st * PHYSICS.FIXED_DT;
    const activeSt = match.stones.find((s) => s.id === activeDel.shotStoneId) || null;
    activeDel.shooterInactive = Boolean(!activeSt || !activeSt.active);
    activeDel.holdIntent = Boolean(holdIntent);
    activeDel.sweepInputSource = holdIntent
      ? (sweepSourceOverride !== undefined ? sweepSourceOverride : input.getSweepInputSource())
      : null;
    const iceSurface = activeDel.iceSurface || createEmptyIceSurface();
    const isFinal = isFinalRock();
    const wantDual = Boolean(coachPreview && isFinal && activeDel.isHuman && !activeDel.collided && !activeDel.shooterInactive);

    if (wantDual) {
      const canReuse = Boolean(
        activeDel.predCache &&
        !forceFull &&
        !collisionThisFrame &&
        !heatEdgeThisFrame &&
        activeDel.predCache.holdIntent === activeDel.holdIntent &&
        stepped
      );
      let relOutcome;
      let holdOutcome;
      let relPath;
      let relFinalStone;
      let relDeflected;
      let holdPath = null;
      let holdFinalStone = null;
      let cachedRel = null;
      let cachedHold = null;

      if (activeDel.holdIntent) {
        if (canReuse && activeDel.predCache.hold) {
          cachedHold = activeDel.predCache.hold;
          holdOutcome = cachedHold.outcome;
          holdPath = [{ x: activeSt.x, z: activeSt.z, step: st, t }, ...cachedHold.path.filter((pt) => pt.step > st)];
          holdFinalStone = cachedHold.finalStone;
        } else {
          const holdPred = predictRemainingPath(match.stones, activeDel.shotStoneId, {
            startStep: st,
            sweepHeat,
            sweepPlan: { type: 'hold', active: true, stopOnCollision: false },
            alreadyCollided: false,
            trackMoved: false,
            recordPath: true,
            iceSurface,
          });
          simCount += 1;
          predCalls += 1;
          holdOutcome = evalCoachOutcome(match, holdPred.stones, activeDel.team);
          holdPath = holdPred.path;
          holdFinalStone = holdPred.finalStone;
          cachedHold = { outcome: holdOutcome, path: holdPred.path, finalStone: holdFinalStone };
        }
        const relPred = predictRemainingPath(match.stones, activeDel.shotStoneId, {
          startStep: st,
          sweepHeat,
          sweepPlan: { type: 'none' },
          alreadyCollided: false,
          trackMoved: true,
          recordPath: true,
          iceSurface,
        });
        simCount += 1;
        predCalls += 1;
        relOutcome = evalCoachOutcome(match, relPred.stones, activeDel.team);
        relPath = relPred.path;
        relFinalStone = relPred.finalStone;
        relDeflected = pickDeflectedPath(relPred.movedPaths, activeDel.shotStoneId);
        cachedRel = null;
      } else {
        if (canReuse && activeDel.predCache.rel) {
          cachedRel = activeDel.predCache.rel;
          relOutcome = cachedRel.outcome;
          relPath = [{ x: activeSt.x, z: activeSt.z, step: st, t }, ...cachedRel.path.filter((pt) => pt.step > st)];
          relFinalStone = cachedRel.finalStone;
          relDeflected = cachedRel.deflectedPath;
        } else {
          const relPred = predictRemainingPath(match.stones, activeDel.shotStoneId, {
            startStep: st,
            sweepHeat,
            sweepPlan: { type: 'none' },
            alreadyCollided: false,
            trackMoved: true,
            recordPath: true,
            iceSurface,
          });
          simCount += 1;
          predCalls += 1;
          relOutcome = evalCoachOutcome(match, relPred.stones, activeDel.team);
          relPath = relPred.path;
          relFinalStone = relPred.finalStone;
          relDeflected = pickDeflectedPath(relPred.movedPaths, activeDel.shotStoneId);
          cachedRel = { outcome: relOutcome, path: relPred.path, finalStone: relFinalStone, deflectedPath: relDeflected };
        }
        const holdPred = predictRemainingPath(match.stones, activeDel.shotStoneId, {
          startStep: st,
          sweepHeat,
          sweepPlan: { type: 'hold', active: true, stopOnCollision: false },
          alreadyCollided: false,
          trackMoved: false,
          recordPath: true,
          iceSurface,
        });
        simCount += 1;
        predCalls += 1;
        holdOutcome = evalCoachOutcome(match, holdPred.stones, activeDel.team);
        holdPath = holdPred.path;
        holdFinalStone = holdPred.finalStone;
      }

      const fork = buildForkVisualData({
        enabled: coachPreview,
        isFinal,
        isHuman: activeDel.isHuman,
        collided: activeDel.collided,
        shooterInactive: activeDel.shooterInactive,
        relPath,
        relEnd: relFinalStone,
        holdPath,
        holdEnd: holdFinalStone,
      });
      activeDel.coachRelease = relOutcome;
      activeDel.coachHold = holdOutcome;
      activeDel.settledOutcome = relOutcome;
      activeDel.coachCue = computeCoachCue(match, activeDel, coachPreview, isFinal, activeSt);
      activeDel.planBand = computePlanBand(match, activeDel, coachPreview, isFinal, activeSt);
      activeDel.forkSepMeters = fork.sepMeters;
      activeDel.forkVisible = fork.showAlt;
      activeDel.forkRelEnd = fork.showAlt && relFinalStone?.active ? { x: relFinalStone.x, z: relFinalStone.z, active: true } : null;
      activeDel.forkHoldEnd = fork.showAlt && fork.altEnd?.active ? { x: fork.altEnd.x, z: fork.altEnd.z, active: true } : null;
      activeDel.predCache = {
        holdIntent: activeDel.holdIntent,
        hold: activeDel.holdIntent ? cachedHold : null,
        rel: activeDel.holdIntent ? null : cachedRel,
      };
      overlays.setDeliveryPrediction(relPath, relFinalStone, true, relDeflected, fork.altPath, fork.altEnd);
      lastPredStep = st;
      lastPredSw = sweepingNow;
      return;
    }

    // Non-dual-branch path: clear all stale fork flags and cached branches
    activeDel.predCache = null;
    activeDel.coachRelease = null;
    activeDel.coachHold = null;
    activeDel.coachCue = match.mode === 'challenge_lane_b'
      ? computeCoachCue(match, activeDel, coachPreview, isFinal, activeSt)
      : null;
    activeDel.planBand = match.mode === 'challenge_lane_b'
      ? computePlanBand(match, activeDel, coachPreview, isFinal, activeSt)
      : null;
    activeDel.forkVisible = false;
    activeDel.forkSepMeters = 0;
    activeDel.forkRelEnd = null;
    activeDel.forkHoldEnd = null;

    const shouldCompute =
      forceFull ||
      collisionThisFrame ||
      heatEdgeThisFrame ||
      swNowChanged(sweepingNow) ||
      (coachPreview && isFinal) ||
      st - lastPredStep >= 8;
    if (!shouldCompute) return;

    const isDW = match.mode === 'challenge_drill' && !activeDel.collided && t < CHALLENGE_SCENARIO.drill.sweepEnd;
    const plan = isDW
      ? { type: 'window', startT: CHALLENGE_SCENARIO.drill.sweepStart, endT: CHALLENGE_SCENARIO.drill.sweepEnd, stopOnCollision: true }
      : activeDel.isHuman
        ? { type: 'hold', active: activeDel.holdIntent, stopOnCollision: false }
        : activeDel.sweepPlan;
    const pred = predictRemainingPath(match.stones, activeDel.shotStoneId, {
      startStep: st,
      sweepHeat,
      sweepPlan: plan,
      alreadyCollided: activeDel.collided,
      trackMoved: true,
      recordPath: true,
      iceSurface,
    });
    simCount += 1;
    predCalls += 1;
    activeDel.settledOutcome = coachPreview && isFinal
      ? evalCoachOutcome(match, pred.stones, activeDel.team)
      : null;
    activeDel.projKicker = isDW ? 'PLAN: 2.3–3.5s SWEEP' : 'PROJECTED FINISH';
    activeDel.projectedLabel = formatFinish(pred.finalStone, pred.hogged, pred.through, pred.board);
    overlays.setDeliveryPrediction(pred.path, pred.finalStone, true, pickDeflectedPath(pred.movedPaths, activeDel.shotStoneId));
    lastPredStep = st;
    lastPredSw = sweepingNow;
  }

  function swNowChanged(sweepingNow) {
    return sweepingNow !== lastPredSw;
  }

  function launch(plan, isHuman) {
    const team = currentThrowTeam(match);
    const frozenIce = match.iceSurface || createEmptyIceSurface();
    const preStones = cloneStones(match.stones);
    const preBoard = {
      hammer: match.hammer,
      totals: { ...match.totals },
      scores: { red: [...match.scores.red], gold: [...match.scores.gold] },
    };
    guardInfo = snapshotPreShotGuards(match.stones, match.stonesThrownInEnd, team);
    const { vx, vz } = launchVelocity(plan.aimX, plan.speed);
    const id = `stone-${match.end}-${stoneSeq++}`;
    match.stones.push(createStoneBody({ id, team, x: 0, z: SHEET.RELEASE_Z, vx, vz, turn: plan.turn }));
    const ns = simulateShot(match.stones.slice(0, -1), {
      team,
      aimX: plan.aimX,
      speed: plan.speed,
      turn: plan.turn,
      sweepPlan: { type: 'none' },
      iceSurface: frozenIce,
      recordPath: false,
    });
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
      isScriptedLaneGold: Boolean(plan.isScriptedLaneGold),
      iceSurface: frozenIce,
      laneRecorder: createLaneRecorder(team, id),
      stepCount: 0,
      collided: false,
      firstHitSpeed: null,
      firstContactStep: null,
      firstContactPos: null,
      shooterInactive: false,
      effectiveSweeping: false,
      holdIntent: false,
      heatRecovering: false,
      everSwept: false,
      firstSweepTime: null,
      totalSweepTime: 0,
      noSweepLabel: formatCompactNoSweep(ns),
      projKicker: 'PROJECTED FINISH',
      projectedLabel: formatCompactNoSweep(ns),
      coachRelease: null,
      coachHold: null,
      coachCue: null,
      planBand: null,
      forkSepMeters: 0,
      forkVisible: false,
      forkRelEnd: null,
      forkHoldEnd: null,
      sweepInputSource: null,
      settledOutcome: null,
      predCache: null,
      collisionEvents: [],
      exitEvents: [],
      preStones,
      preBoard,
      sweepIntervals: [],
      curSweepStart: null,
    };
    match.phase = 'delivery';
    match.lastNotice = '';
    aimCoach = null;
    aimIceCompare = null;
    sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
    acc = 0;
    predDirty = false;
    lastPredStep = -999;
    lastPredSw = null;
    sweeper.beginNewShot();
    curlers.hideSweepers();
    rockCam?.resetShot();
    iceCallouts.hide('launch');
    overlays.setPolishedLanes(frozenIce);
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    updatePred(false, false, { stepped: false, forceFull: true });
    if (!shotPlaybackActive) audio.unlock();
  }

  // Always launch the exact last displayed aim parameters (zero re-raycast on click!)
  const doThrow = () => {
    if (!canAim()) return;
    const p = displayedAim || aimParams();
    launch({ aimX: p.aimX, speed: p.speed, turn: p.turn, sweepPlan: { type: 'none' } }, true);
  };

  function syncReviewView() {
    shotReview.setViewport(window.innerWidth, window.innerHeight);
    const rs = shotReview.getRenderState();
    if (!rs) return null;
    cameraRig.setReviewPose(rs.cameraPose);
    stones.sync(rs.frameStones);
    overlays.setPolishedLanes(rs.iceSurface);
    overlays.setReviewOverlay(rs);
    overlays.setCupTargets([], [], false);
    return rs;
  }

  function pushReviewHud(rs) {
    hud.update(match, displayedAim, null, sweepHeat, false, cameraRig.currentMode().label, audio.isMuted(), '', lastShot, lastEndSum, {
      coachPreview,
      perfMode,
      aimCoach,
      compareFreshIce,
      aimIceCompare,
      cameraMode: cameraRig.currentMode().id,
      reviewState: rs,
      hasLastReview: shotReview.hasRecord(),
      cupProgress: cupStore.getSnapshot(),
      rockCamStatus: rockCam.getStatus(perfMode, window.innerWidth, window.innerHeight, hud.getScoreboardRect(), hud.getActiveDockRect()),
    });
  }

  function openReview() {
    if (!shotReview.hasRecord()) return false;
    if (match.phase === 'delivery' || match.phase === 'title') return false;
    shotReview.setViewport(window.innerWidth, window.innerHeight);
    if (!shotReview.open()) return false;
    iceCallouts.hide('review');
    appEl?.classList.add('in-review');
    input.resetHeldState();
    rockCam.hide();
    aimCoach = null;
    aimIceCompare = null;
    sweeper.setVisible(false);
    curlers.hideSweepers();
    curlers.updateSkip(false, 'red', 0, 'aim');
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setDeliveryPrediction(null, null, false);
    overlays.setCaliper([], null);
    overlays.setCupTargets([], [], false);
    overlays.setShotRockMarker([], 'end_summary');
    hud.showEndCaliper(null, match.mode, false);
    const rs = syncReviewView();
    hud.resetCaches();
    if (rs) pushReviewHud(rs);
    renderer.render(scene, camera);
    document.activeElement?.blur?.();
    return true;
  }

  function closeReview({ restoreLive = true } = {}) {
    if (!shotReview.isOpen()) return;
    shotReview.close();
    appEl?.classList.remove('in-review');
    overlays.setReviewOverlay(null);
    cameraRig.clearReviewPose();
    sweeper.setVisible(true);
    if (restoreLive) {
      stones.sync(match.stones);
      overlays.setPolishedLanes(match.iceSurface);
      overlays.setCaliper(match.stones, lastEndSum);
      overlays.setShotRockMarker(match.stones, match.phase);
      overlays.setCupTargets(
        match.stones,
        isClubCupMode(match.mode) ? getClubCupCard(match.cupCardId || match.mode).targets : [],
        isClubCupMode(match.mode) && (match.phase === 'aim' || match.phase === 'delivery')
      );
      hud.showEndCaliper(lastEndSum, match.mode, shotReview.hasRecord());
      cameraRig.update(0.016, match.phase, null, true);
      curlers.updateSkip(match.phase === 'aim' || match.phase === 'title', currentThrowTeam(match), displayedAim.aimX, 'aim');
      if (canAim()) {
        computePreview();
        previewDirty = false;
      } else if (match.phase === 'aim') {
        previewDirty = true;
      }
      hud.resetCaches();
      const rcStatus = rockCam.getStatus(perfMode, window.innerWidth, window.innerHeight, hud.getScoreboardRect(), hud.getActiveDockRect());
      hud.update(match, canAim() ? displayedAim : aimParams(), activeDel, sweepHeat, false, cameraRig.currentMode().label, audio.isMuted(), previewWarn, lastShot, lastEndSum, { coachPreview, perfMode, aimCoach, compareFreshIce, aimIceCompare, cameraMode: cameraRig.currentMode().id, hasLastReview: shotReview.hasRecord(), cupProgress: cupStore.getSnapshot(), rockCamStatus: rcStatus });
      renderer.render(scene, camera);
      updateIceCallouts();
      document.activeElement?.blur?.();
    } else {
      iceCallouts.hide('close_no_restore');
    }
  }

  function startMode(mode, { totalEnds = 4, scoreVariant = 'down1', preserveCoach = false, skipGold = false } = {}) {
    closeReview({ restoreLive: false });
    iceCallouts.hide('start_mode');
    shotReview.setLastRecord(null);
    lastEndSum = null;
    lastShot = null;
    activeDel = null;
    guardInfo = null;
    aiTimer = 0;
    acc = 0;
    sweepHeat = PHYSICS.SWEEP_MAX_HEAT;
    previewWarn = '';
    predDirty = false;
    aimCoach = null;
    aimIceCompare = null;
    liveMovedLast = new Map();
    input.resetHeldState();
    rockCam?.resetShot();
    sweeper.setVisible(true);
    sweeper.resetTrail();
    curlers.hideSweepers();
    overlays.setReviewOverlay(null);
    overlays.setDeliveryPrediction(null, null, false);
    overlays.setCaliper([], null);
    hud.showEndCaliper(null, mode, false);
    hud.resetCaches();

    if (mode === 'challenge_drill') {
      match = createChallengeMatchState('challenge_drill', { scoreVariant: 'tied' });
    } else if (mode === 'challenge_free') {
      match = createChallengeMatchState('challenge_free', { scoreVariant });
      Object.assign(humanAim, scoreVariant === 'down1' ? CHALLENGE_SCENARIO.down1Default : CHALLENGE_SCENARIO.freeDefault);
    } else if (isClubCupMode(mode)) {
      const card = getClubCupCard(mode);
      match = createClubCupMatchState(card.id);
      Object.assign(humanAim, card.startAim);
    } else if (isLaneChallengeMode(mode)) {
      const cfg = laneCfgForMode(mode);
      match = createLaneChallengeMatchState(cfg.id);
      compareFreshIce = true;
      Object.assign(humanAim, cfg.redDefault);
      if (skipGold) {
        const gs = cfg.goldShot;
        const sim = simulateShot(match.stones, {
          team: 'gold',
          aimX: gs.aimX,
          speed: gs.speed,
          turn: gs.turn,
          sweepPlan: { type: 'window', startT: gs.sweepStart, endT: gs.sweepEnd, stopOnCollision: false },
          shooterId: 'gold-lane-11',
          iceSurface: match.iceSurface,
          recordLane: true,
          recordPath: false,
        });
        match.stones = sim.stones;
        finalizeSettledShot(match, 'gold-lane-11', null);
        match.iceSurface = commitLanesToSurface(match.iceSurface, sim.recordedLanes);
        match.phase = 'aim';
        lastShot = { aimX: gs.aimX, speed: gs.speed, turn: gs.turn, team: 'gold' };
      } else {
        aiTimer = 0.35;
      }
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
    overlays.setPolishedLanes(match.iceSurface);
    overlays.setCupTargets(match.stones, isClubCupMode(match.mode) ? getClubCupCard(match.cupCardId).targets : [], isClubCupMode(match.mode));
    hud.syncAimDisplay(displayedAim, match.mode);
    hud.setTitleOpen(false);
    const openCam = mode === 'challenge_free' && scoreVariant === 'down1'
      ? 'tactical'
      : isLaneChallengeMode(mode)
        ? (skipGold ? 'ice_read' : 'tactical')
        : 'broadcast';
    cameraRig.setMode(openCam);
    previewDirty = true;
    cameraRig.update(0.016, match.phase, null, true);
    if (canAim()) {
      computePreview();
      previewDirty = false;
      stones.sync(match.stones);
      curlers.updateSkip(true, currentThrowTeam(match), displayedAim.aimX, 'aim');
      hud.resetCaches();
      const rcSt = rockCam.getStatus(perfMode, window.innerWidth, window.innerHeight, hud.getScoreboardRect(), hud.getActiveDockRect());
      hud.update(match, displayedAim, null, sweepHeat, false, cameraRig.currentMode().label, audio.isMuted(), previewWarn, lastShot, lastEndSum, { coachPreview, perfMode, aimCoach, compareFreshIce, aimIceCompare, cameraMode: cameraRig.currentMode().id, hasLastReview: shotReview.hasRecord(), cupProgress: cupStore.getSnapshot(), rockCamStatus: rcSt });
      renderer.render(scene, camera);
      updateIceCallouts();
    }
  }

  function skipGoldDelivery() {
    if (!isLaneChallengeMode(match.mode)) return;
    if (match.stonesThrownInEnd <= 10) {
      startMode(match.mode, { preserveCoach: true, skipGold: true });
    }
  }

  function replayGold() {
    if (!isLaneChallengeMode(match.mode)) return;
    startMode(match.mode, { preserveCoach: true, skipGold: false });
  }

  const retry = () => {
    if (match.phase === 'title') return;
    iceCallouts.hide('retry');
    if (isLaneChallengeMode(match.mode)) {
      startMode(match.mode, { preserveCoach: true, skipGold: true });
      return;
    }
    startMode(match.mode, { totalEnds: match.totalEnds, scoreVariant: match.scoreVariant, preserveCoach: true });
  };

  function openMenu() {
    closeReview({ restoreLive: false });
    iceCallouts.hide('menu');
    shotReview.setLastRecord(null);
    activeDel = null;
    guardInfo = null;
    aiTimer = 0;
    acc = 0;
    aimCoach = null;
    aimIceCompare = null;
    input.resetHeldState();
    rockCam?.resetShot();
    sweeper.setVisible(true);
    sweeper.resetTrail();
    curlers.hideSweepers();
    curlers.updateSkip(false, 'red', 0, 'aim');
    overlays.setReviewOverlay(null);
    overlays.setCupTargets([], [], false);
    overlays.setPolishedLanes(createEmptyIceSurface());
    overlays.setAimPaths({ aimX: 0, naturalPath: [], sweptPath: [], visible: false });
    overlays.setDeliveryPrediction(null, null, false);
    overlays.setCaliper([], null);
    hud.showEndCaliper(null, match.mode, false);
    match.phase = 'title';
    if (coachOverride === null) {
      coachPreview = defaultCoachFor(menuSelection.mode, menuSelection.scoreVariant);
    }
    hud.resetCaches();
    hud.setTitleOpen(true);
  }

  function primaryEnd() {
    closeReview({ restoreLive: false });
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
      shotReview.setLastRecord(null);
      lastEndSum = null;
      lastShot = null;
      activeDel = null;
      sweeper.setVisible(true);
      sweeper.resetTrail();
      curlers.hideSweepers();
      overlays.setPolishedLanes(match.iceSurface);
      hud.showEndCaliper(null, match.mode, false);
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
      if (canAim()) computePreview();
      if (activeDel) {
        predDirty = true;
        updatePred(Boolean(activeDel.effectiveSweeping), Boolean(activeDel.isHuman && input.isSweepingHeld()), { stepped: false, forceFull: true });
        predDirty = false;
      }
      hud.resetCaches();
    };
  const toggleFreshGhost = () => {
    if (!hasPolishedIce(match.iceSurface)) return;
    compareFreshIce = !compareFreshIce;
    previewDirty = true;
    hud.resetCaches();
  };
  const togglePerf = () => applyPerfMode(perfMode === 'lite' ? 'high' : 'lite');
  function toggleIceReadView() {
    const cur = cameraRig.currentMode().id;
    const next = cur === 'ice_read' ? 'club_angle' : 'ice_read';
    iceCallouts.hide('view_switch');
    cameraRig.setMode(next);
    cameraRig.update(0.016, match.phase, null, true);
    hud.resetCaches();
  }
  const toggleRockCam = () => {
    rockCam.toggle();
    hud.resetCaches();
  };
  const commitDraggedAim = () => {
    displayedAim.aimX = humanAim.aimX;
    previewDirty = true;
    hud.syncAimDisplay(displayedAim, match.mode);
    if (canAim()) {
      computePreview();
      previewDirty = false;
    }
  };

  const hud = createHud(hudRoot, {
    onStartMode: (o) => {
      if (!shotPlaybackActive) audio.unlock();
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
    onToggleFreshGhost: toggleFreshGhost,
    onTogglePerf: togglePerf,
    onToggleRockCam: toggleRockCam,
    onDismissSlowOffer: () => {
      rockCam.dismissSlowOffer();
      hud.resetCaches();
    },
    onRelaunchPerf: relaunchPerfMode,
    onSkipGold: skipGoldDelivery,
    onReplayGold: replayGold,
    onToggleIceReadView: toggleIceReadView,
    onSelectCupCard: (cardId) => startMode(getClubCupCard(cardId).mode),
    onOpenReview: openReview,
    onReviewClose: () => closeReview({ restoreLive: true }),
    onReviewTogglePlay: () => { shotReview.togglePlay(); const rs = syncReviewView(); if (rs) pushReviewHud(rs); },
    onReviewToggleSlow: () => { shotReview.toggleSlowMo(); const rs = syncReviewView(); if (rs) pushReviewHud(rs); },
    onReviewSeek: (step) => { shotReview.seekStep(step); const rs = syncReviewView(); if (rs) pushReviewHud(rs); },
    onReviewJumpContact: (dir) => { if (dir < 0) shotReview.jumpPrevContact(); else shotReview.jumpNextContact(); const rs = syncReviewView(); if (rs) pushReviewHud(rs); },
    onRetry: retry,
    onCycleCamera: () => { iceCallouts.hide('cycle_camera'); cameraRig.cycleMode(); },
    onToggleMute: () => audio.setMuted(!audio.isMuted()),
    onOpenMenu: openMenu,
    onPrimaryEndAction: primaryEnd,
    onSecondaryEndAction: () => {
      if (isClubCupMode(match.mode)) startMode(getNextClubCupCard(match.cupCardId || match.mode).mode);
      else if (match.mode === 'challenge_lane_a') startMode('challenge_lane_b');
      else if (match.mode === 'challenge_lane_b') startMode('challenge_lane_a');
      else if (match.mode === 'challenge_drill') startMode('challenge_free', { scoreVariant: 'down1' });
      else startMode('challenge_drill');
    },
  });
  rockCam = createRockCam(hudRoot);
  applyPerfMode(perfMode);

  const input = createInputController(canvas, camera, {
    canAim,
    canEditShotParams: canEdit,
    canSweep,
    isReviewOpen: () => shotReview.isOpen(),
    isTitleOpen: () => match.phase === 'title',
    onStartFromTitle: () => {
      if (!shotPlaybackActive) audio.unlock();
      startMode(menuSelection.mode, menuSelection);
    },
    onCommitAim: commitDraggedAim,
    onToggleReview: () => { if (shotReview.isOpen()) closeReview({ restoreLive: true }); else openReview(); },
    onReviewClose: () => closeReview({ restoreLive: true }),
    onReviewTogglePlay: () => { shotReview.togglePlay(); const rs = syncReviewView(); if (rs) pushReviewHud(rs); },
    onReviewStep: (d) => { shotReview.stepDelta(d); const rs = syncReviewView(); if (rs) pushReviewHud(rs); },
    onReviewToggleSlow: () => { shotReview.toggleSlowMo(); const rs = syncReviewView(); if (rs) pushReviewHud(rs); },
    onReviewJumpContact: (dir) => { if (dir < 0) shotReview.jumpPrevContact(); else shotReview.jumpNextContact(); const rs = syncReviewView(); if (rs) pushReviewHud(rs); },
    onBlur: () => {
      rockCam.markResume();
      iceCallouts.hide('blur');
      if (shotReview.isOpen()) {
        shotReview.setPlaying(false);
        const rs = syncReviewView();
        if (rs) pushReviewHud(rs);
      }
    },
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
    onToggleFreshGhost: toggleFreshGhost,
    onTogglePerf: togglePerf,
    onToggleRockCam: toggleRockCam,
    onCycleCamera: () => { iceCallouts.hide('cycle_camera'); cameraRig.cycleMode(); },
    onToggleMute: () => audio.setMuted(!audio.isMuted()),
    onRetry: retry,
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    rockCam.hide();
    iceCallouts.hide('resize');
    shotReview.setViewport(window.innerWidth, window.innerHeight);
    if (shotReview.isOpen()) {
      const rs = syncReviewView();
      hud.resetCaches();
      if (rs) pushReviewHud(rs);
      renderer.render(scene, camera);
    } else {
      hud.resetCaches();
      updateIceCallouts();
    }
  });

  window.__CURLING_DEBUG__ = {
    getState: () => ({
      phase: match.phase,
      mode: match.mode,
      cupCardId: match.cupCardId || null,
      scoreVariant: match.scoreVariant,
      laneVariant: match.laneVariant || null,
      reviewOpen: shotReview.isOpen(),
      hasLastReview: shotReview.hasRecord(),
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
      webglAntialias: Boolean(renderer.getContextAttributes()?.antialias),
      iceLanes: match.iceSurface?.lanes?.length || 0,
      iceSegments: (match.iceSurface?.lanes || []).reduce((n, g) => n + (Array.isArray(g.segments) ? g.segments.length : 1), 0),
      iceSamples: (match.iceSurface?.lanes || []).reduce((n, g) => n + (Number.isFinite(g.sampleCount) ? g.sampleCount : (g.points?.length || 0)), 0),
      iceVersion: match.iceSurface?.version || 0,
      compareFreshIce,
      aimIceCompare,
      coachCue: activeDel?.coachCue || null,
      planBand: activeDel?.planBand || null,
      sweepHeat,
      simCount,
      predCalls,
      lastNotice: match.lastNotice,
      endSummary: lastEndSum,
    }),
    getActiveDelivery: () => activeDel ? {
      shotStoneId: activeDel.shotStoneId,
      team: activeDel.team,
      aimX: activeDel.aimX,
      speed: activeDel.speed,
      turn: activeDel.turn,
      isHuman: activeDel.isHuman,
      isScriptedLaneGold: activeDel.isScriptedLaneGold,
      stepCount: activeDel.stepCount,
      collided: activeDel.collided,
      firstHitSpeed: activeDel.firstHitSpeed,
      firstContactStep: activeDel.firstContactStep,
      firstContactPos: activeDel.firstContactPos ? { ...activeDel.firstContactPos } : null,
      shooterInactive: activeDel.shooterInactive,
      effectiveSweeping: activeDel.effectiveSweeping,
      holdIntent: activeDel.holdIntent,
      heatRecovering: Boolean(activeDel.heatRecovering),
      everSwept: activeDel.everSwept,
      coachRelease: activeDel.coachRelease,
      coachHold: activeDel.coachHold,
      coachCue: activeDel.coachCue,
      planBand: activeDel.planBand || null,
      forkSepMeters: activeDel.forkSepMeters ?? 0,
      forkVisible: Boolean(activeDel.forkVisible),
      settledOutcome: activeDel.settledOutcome,
      noSweepLabel: activeDel.noSweepLabel,
      projectedLabel: activeDel.projectedLabel,
      projKicker: activeDel.projKicker,
    } : null,
    getPredDashStats: () => overlays.getPredDashStats(),
    getForkOverlayStats: () => overlays.getForkOverlayStats(),
    getPolishedLaneRenderStats: () => overlays.getPolishedLaneRenderStats(),
    getReviewOverlayStats: () => overlays.getReviewOverlayStats(),
    getCaliperOverlayStats: () => overlays.getCaliperStats(),
    getIceCalloutsState: () => iceCallouts.getState(),
    getCameraState: () => cameraRig.getPose(),
    getSweepersState: () => curlers.getSweepersState(),
    projectPoint: (x, y, z) => {
      camera.updateMatrixWorld();
      const v = new THREE.Vector3(x, y, z).project(camera);
      return { ndcX: v.x, ndcY: v.y, ndcZ: v.z, inView: v.z >= -1 && v.z <= 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
    },
    getRockCamState: () => ({
      enabled: rockCam.isEnabled(),
      visible: rockCam.isVisible(),
      status: rockCam.getStatus(perfMode, window.innerWidth, window.innerHeight, hud.getScoreboardRect(), hud.getActiveDockRect()),
      rect: rockCam.getRect(),
      shadowMapEnabled: renderer.shadowMap.enabled,
      castShadow: rink.keyLight.castShadow,
      pixelRatio: renderer.getPixelRatio(),
      ...rockCam.getDebugInfo(),
    }),
    getCupProgress: () => cupStore.getSnapshot(),
    getReviewState: () => shotReview.getRenderState(),
    openReview,
    closeReview: () => closeReview({ restoreLive: true }),
    seekReview: (step) => {
      shotReview.seekStep(step);
      const rs = syncReviewView();
      if (rs) pushReviewHud(rs);
      renderer.render(scene, camera);
      return rs;
    },
    stepReview: (d) => {
      shotReview.stepDelta(d);
      const rs = syncReviewView();
      if (rs) pushReviewHud(rs);
      renderer.render(scene, camera);
      return rs;
    },
    setReviewPlaying: (v) => {
      shotReview.setPlaying(v);
      const rs = syncReviewView();
      if (rs) pushReviewHud(rs);
      return rs;
    },
    setReviewSlowMo: (v) => {
      shotReview.setSlowMo(v);
      const rs = syncReviewView();
      if (rs) pushReviewHud(rs);
      return rs;
    },
    jumpReviewContact: (dir) => {
      const moved = dir < 0 ? shotReview.jumpPrevContact() : shotReview.jumpNextContact();
      const rs = syncReviewView();
      if (rs) pushReviewHud(rs);
      renderer.render(scene, camera);
      return moved;
    },
    setCustomCameraPose: (px, py, pz, tx, ty, tz, fov = 38) => {
      cameraRig.setCustomPose(px, py, pz, tx, ty, tz, fov);
      renderer.render(scene, camera);
    },
    startMode,
    retry,
    openMenu,
    forceThrow: doThrow,
    setCameraMode: (m) => cameraRig.setMode(m),
    nextEnd: primaryEnd,
    replayGold,
    skipGold: skipGoldDelivery,
    setCompareFreshIce: (v) => {
      compareFreshIce = Boolean(v);
      previewDirty = true;
      hud.resetCaches();
    },
    setCoachPreview: (v) => {
      coachOverride = Boolean(v);
      coachPreview = coachOverride;
      previewDirty = true;
      if (activeDel) {
        updatePred(Boolean(activeDel.effectiveSweeping), Boolean(activeDel.isHuman && input.isSweepingHeld()), { stepped: false, forceFull: true });
      }
      hud.resetCaches();
    },
    setPerfMode: (m) => applyPerfMode(m),
    relaunchPerfMode,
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
      return runShotScene(name);
    },
  };

  function runShotScene(name) {
    if (!isKnownShot(name)) return false;
    shotPlaybackActive = true;
    try {
      const ok = runShotPlayback(name, {
        startMode,
        openMenu,
        nudgeAimX: (dx) => setDiscreteAim(displayedAim.aimX + dx),
        doThrow,
        toggleIceReadView,
        openReview,
        seekReview: (step) => {
          shotReview.seekStep(step);
          const rs = syncReviewView();
          if (rs) pushReviewHud(rs);
          renderer.render(scene, camera);
          return rs;
        },
        advanceFrame,
        getState: () => ({
          phase: match.phase,
          mode: match.mode,
          isLaneGoldTurn: isLaneGoldTurn(),
          cameraMode: cameraRig.currentMode().id,
        }),
        getActiveDelivery: () => activeDel,
      });
      if (ok) {
        window.__CURLING_SHOT_READY__ = Object.freeze({
          shot: name,
          ready: true,
          phase: match.phase,
          mode: match.mode,
          stepCount: activeDel?.stepCount ?? null,
          reviewStep: shotReview.isOpen() ? (shotReview.getRenderState()?.currentStep ?? null) : null,
        });
      }
      return ok;
    } finally {
      shotPlaybackActive = false;
    }
  }

  function advanceFrame(dt, { render = true, rawFrameMs = dt * 1000, sweepOverride = null, suppressAudio = false } = {}) {
    const quietAudio = suppressAudio || shotPlaybackActive;
    elapsed += dt;

    if (shotReview.isOpen()) {
      iceCallouts.hide('review');
      shotReview.advance(dt);
      if (!quietAudio) audio.updateMotion(0, false, elapsed);
      if (render) {
        const rs = syncReviewView();
        rockCam.hide();
        if (rs) pushReviewHud(rs);
        renderer.render(scene, camera);
      }
      return;
    }

    if (sweepOverride === null) input.pollContinuous(dt);

    if (match.phase === 'aim' && isLaneGoldTurn()) {
      aiTimer -= dt;
      if (aiTimer <= 0) {
        const gs = laneCfgForMode(match.mode).goldShot;
        launch({
          aimX: gs.aimX,
          speed: gs.speed,
          turn: gs.turn,
          sweepPlan: { type: 'window', startT: gs.sweepStart, endT: gs.sweepEnd, stopOnCollision: false },
          isScriptedLaneGold: true,
        }, false);
      }
    } else if (match.phase === 'aim' && match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) {
      aiTimer -= dt;
      if (aiTimer <= 0) launch(chooseAiShot(match, currentThrowTeam(match), rng), false);
    }

    let activeSt = activeDel ? match.stones.find((s) => s.id === activeDel.shotStoneId) || null : null;
    let swNow = false;
    const holdIntent = sweepOverride !== null
      ? Boolean(activeDel?.isHuman && sweepOverride.active)
      : Boolean(activeDel?.isHuman && input.isSweepingHeld());
    const sweepSrc = sweepOverride !== null ? sweepOverride.source : undefined;

    if (match.phase === 'delivery' && activeDel) {
      acc += dt;
      let stepsRan = 0;
      let collisionThisFrame = false;
      let heatEdgeThisFrame = false;
      let lastStepSwNow = false;
      const prevHoldIntent = activeDel.holdIntent;

      for (let steps = 0; acc >= PHYSICS.FIXED_DT && steps < PHYSICS.MAX_SUBSTEPS; steps++) {
        activeSt = match.stones.find((s) => s.id === activeDel.shotStoneId) || null;
        const t = activeDel.stepCount * PHYSICS.FIXED_DT;
        const want = activeDel.isHuman
          ? holdIntent
          : isSweepPlanActive(activeDel.sweepPlan, activeSt, t, activeDel.collided);
        const prevHeat = sweepHeat;
        lastStepSwNow = Boolean(want && sweepHeat > 1e-4 && activeSt?.active);
        if (lastStepSwNow) {
          if (activeDel.firstSweepTime === null) activeDel.firstSweepTime = t;
          activeDel.totalSweepTime += PHYSICS.FIXED_DT;
          activeDel.everSwept = true;
          sweepHeat = Math.max(0, sweepHeat - PHYSICS.SWEEP_DRAIN_PER_SEC * PHYSICS.FIXED_DT);
        } else {
          sweepHeat = Math.min(PHYSICS.SWEEP_MAX_HEAT, sweepHeat + PHYSICS.SWEEP_RECOVER_PER_SEC * PHYSICS.FIXED_DT);
        }
        if ((prevHeat <= 1e-4) !== (sweepHeat <= 1e-4)) heatEdgeThisFrame = true;
        if (!holdIntent || !activeDel.isHuman) {
          activeDel.heatRecovering = false;
        } else if (sweepHeat <= 0.006) {
          activeDel.heatRecovering = true;
        } else if (sweepHeat >= 0.06) {
          activeDel.heatRecovering = false;
        }
        activeDel.effectiveSweeping = lastStepSwNow;
        if (lastStepSwNow && activeDel.curSweepStart === null) {
          activeDel.curSweepStart = activeDel.stepCount;
        } else if (!lastStepSwNow && activeDel.curSweepStart !== null) {
          activeDel.sweepIntervals.push({ startStep: activeDel.curSweepStart, endStep: activeDel.stepCount });
          activeDel.curSweepStart = null;
        }

        const evs = stepPhysics(match.stones, PHYSICS.FIXED_DT, {
          sweeping: lastStepSwNow,
          activeStoneId: activeDel.shotStoneId,
          iceSurface: activeDel.iceSurface,
        });
        activeDel.stepCount += 1;
        stepsRan += 1;
        for (const ev of evs) {
          if (ev.type === 'collision') {
            activeDel.collided = true;
            collisionThisFrame = true;
            if (activeDel.firstHitSpeed == null) activeDel.firstHitSpeed = ev.speed;
            if (activeDel.firstContactStep === null) {
              const shooterPost = match.stones.find((s) => s.id === activeDel.shotStoneId);
              activeDel.firstContactStep = activeDel.stepCount;
              activeDel.firstContactPos = shooterPost
                ? { x: shooterPost.x, z: shooterPost.z }
                : { x: ev.x, z: ev.z };
            }
            activeDel.collisionEvents.push({ step: activeDel.stepCount, ...ev });
            if (!quietAudio) audio.playCollision(ev.speed);
            sweeper.emitImpactBurst(ev.x, ev.z, ev.speed * 0.45);
          } else if (ev.type === 'through' || ev.type === 'board') {
            activeDel.exitEvents.push({ step: activeDel.stepCount, ...ev });
          }
        }
        activeSt = match.stones.find((s) => s.id === activeDel.shotStoneId) || null;
        activeDel.laneRecorder.recordStep(activeSt, lastStepSwNow, activeDel.collided);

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
      // F11: On zero-physics render frames (144/165/240 Hz), preserve effective sweeping state unless intent/heat dropped.
      if (stepsRan === 0) {
        swNow = activeDel.isHuman
          ? Boolean(activeDel.effectiveSweeping && holdIntent && sweepHeat > 1e-4 && activeSt?.active)
          : Boolean(activeDel.effectiveSweeping && activeSt?.active);
      } else {
        swNow = lastStepSwNow;
      }
      sweeper.recordMotion(activeSt, swNow, dt);
      curlers.updateSweepers(activeSt, swNow, activeDel.team, dt, match.stones);
      curlers.updateSkip(true, activeDel.team, activeDel.aimX, 'delivery');

      if (stepsRan > 0 || holdIntent !== prevHoldIntent || predDirty) {
        updatePred(swNow, holdIntent, {
          stepped: stepsRan > 0,
          collisionThisFrame,
          heatEdgeThisFrame,
          forceFull: predDirty || holdIntent !== prevHoldIntent,
          sweepSourceOverride: sweepSrc,
        });
        predDirty = false;
      }
      if (!quietAudio) audio.updateMotion(activeSt?.active ? Math.hypot(activeSt.vx, activeSt.vz) : 0, swNow, elapsed);

      if (!isAnyStoneMoving(match.stones)) {
        if (!quietAudio) audio.updateMotion(0, false, elapsed);
        curlers.hideSweepers();
        if (activeDel.curSweepStart !== null) {
          activeDel.sweepIntervals.push({ startStep: activeDel.curSweepStart, endStep: activeDel.stepCount });
          activeDel.curSweepStart = null;
        }
        const liveFinalStones = cloneStones(match.stones);
        const meta = {
          shooterId: activeDel.shotStoneId,
          collisionEvents: activeDel.collisionEvents,
          shooterFinalDist: activeSt?.active ? distanceToButton(activeSt) : null,
          shooterOvershot: Boolean(activeSt && (activeSt.z < -0.5 || (activeSt.outOfBounds && activeSt.z < SHEET.BACK_Z - STONE.RADIUS))),
          shooterCollided: activeDel.collided,
          firstSweepTime: activeDel.firstSweepTime,
          totalSweepTime: activeDel.totalSweepTime,
        };
        const completedLanes = activeDel.laneRecorder.finish();
        const settled = finalizeSettledShot(match, activeDel.shotStoneId, guardInfo);
        shotReview.setLastRecord(buildShotReviewRecord({
          preStones: activeDel.preStones,
          iceSurface: activeDel.iceSurface,
          shotMeta: {
            shooterId: activeDel.shotStoneId,
            team: activeDel.team,
            aimX: activeDel.aimX,
            speed: activeDel.speed,
            turn: activeDel.turn,
            isScriptedLaneGold: activeDel.isScriptedLaneGold,
          },
          sweepIntervals: activeDel.sweepIntervals,
          liveContacts: activeDel.collisionEvents,
          liveExits: activeDel.exitEvents,
          liveFinalStones,
          totalSteps: activeDel.stepCount,
          hogged: settled.hogged,
          fgzViolation: settled.fgzViolation,
          mode: match.mode,
          endNumber: match.end,
          totalsAfter: match.totals,
          preBoard: activeDel.preBoard,
        }));
        if (!settled.fgzViolation) {
          match.iceSurface = commitLanesToSurface(match.iceSurface, completedLanes);
        } else {
          sweeper.resetTrail();
        }
        overlays.setPolishedLanes(match.iceSurface);
        const wasLaneGold = activeDel.isScriptedLaneGold;
        activeDel = null;
        guardInfo = null;
        overlays.setDeliveryPrediction(null, null, false);
        if (settled.endFinished) {
          lastEndSum = completeCurrentEnd(match, meta);
          if (isClubCupMode(match.mode) && lastEndSum.challengeOutcome && !isKnownShotQuery && !shotPlaybackActive) {
            cupStore.recordResult(match.cupCardId || match.mode, lastEndSum.challengeOutcome);
          }
          if (!quietAudio) audio.playEndBell();
          hud.showEndCaliper(lastEndSum, match.mode, shotReview.hasRecord());
          overlays.setCaliper(match.stones, lastEndSum);
          curlers.updateSkip(false, 'red', 0, 'end_summary');
        } else {
          match.phase = 'aim';
          if (wasLaneGold && isLaneChallengeMode(match.mode)) {
            const cfg = laneCfgForMode(match.mode);
            Object.assign(humanAim, cfg.redDefault);
            displayedAim = { ...humanAim };
            compareFreshIce = true;
            hud.syncAimDisplay(displayedAim, match.mode);
            cameraRig.setMode('ice_read');
            cameraRig.update(0.016, match.phase, null, true);
          }
          previewDirty = true;
          if (match.mode === 'ai' && currentThrowTeam(match) !== match.playerTeam) aiTimer = 0.65;
        }
      }
    } else {
      curlers.hideSweepers();
      curlers.updateSkip(match.phase === 'aim' || match.phase === 'title', currentThrowTeam(match), displayedAim.aimX, 'aim');
      if (!quietAudio) audio.updateMotion(0, false, elapsed);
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
    cameraRig.update(
      dt,
      match.phase,
      activeSt,
      false,
      activeDel
        ? {
            stepCount: activeDel.stepCount,
            firstContactStep: activeDel.firstContactStep,
            firstContactPos: activeDel.firstContactPos,
          }
        : null
    );
    if (!render) return;

    stones.sync(match.stones);
    overlays.setCupTargets(match.stones, isClubCupMode(match.mode) ? getClubCupCard(match.cupCardId || match.mode).targets : [], isClubCupMode(match.mode) && (match.phase === 'aim' || match.phase === 'delivery'));
    overlays.setShotRockMarker(match.stones, match.phase);
    const rcStatusPre = rockCam.getStatus(perfMode, window.innerWidth, window.innerHeight, hud.getScoreboardRect(), hud.getActiveDockRect());
    const slowOfferPre = rockCam.shouldShowSlowOffer(perfMode, match.phase, shotReview.isOpen());
    hud.update(match, canAim() ? displayedAim : aimParams(), activeDel, sweepHeat, swNow, cameraRig.currentMode().label, audio.isMuted(), previewWarn, lastShot, lastEndSum, { coachPreview, perfMode, aimCoach, compareFreshIce, aimIceCompare, cameraMode: cameraRig.currentMode().id, hasLastReview: shotReview.hasRecord(), cupProgress: cupStore.getSnapshot(), rockCamStatus: rcStatusPre, slowReloadOffer: slowOfferPre });
    renderer.render(scene, camera);
    if (!shotPlaybackActive && rockCam.isVisible() && match.phase === 'delivery' && !document.hidden) {
      if (rockCam.recordActiveFrameMs(rawFrameMs)) {
        match.lastNotice = 'ROCK CAM AUTO-OFF (SLOW RENDER) · PRESS [K] TO RE-ENABLE';
        hud.resetCaches();
      }
    }
    rockCam.renderInset(renderer, scene, {
      shotId: activeDel?.shotStoneId || null,
      aimX: activeDel?.aimX ?? 0,
      turn: activeDel?.turn ?? 1,
      activeStone: activeSt,
      phase: match.phase,
      isHuman: Boolean(activeDel?.isHuman),
      collided: Boolean(activeDel?.collided),
      reviewOpen: shotReview.isOpen(),
      perfMode,
      vw: window.innerWidth,
      vh: window.innerHeight,
      sbRect: hud.getScoreboardRect(),
      dockRect: hud.getActiveDockRect(),
    });
    updateIceCallouts();
  }

  if (isKnownShotQuery) {
    runShotScene(query.shot);
    return;
  }

  let lastTime = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const rawFrameMs = now - lastTime;
    const dt = Math.min(0.09, rawFrameMs / 1000);
    lastTime = now;
    advanceFrame(dt, { render: true, rawFrameMs });
  }
  requestAnimationFrame(frame);
}

boot();
