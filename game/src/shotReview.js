// Bounded last-delivery Shot Review: reconstructs the exact played shot on a private
// clone using pre-delivery ice & integer sweep intervals, verifies parity against live
// stones, and exposes scrub/play/slow-mo/contact-jump state with zero live mutation.

import { PHYSICS, SHEET } from './config.js';
import { createEmptyIceSurface } from './iceMemory.js';
import { cloneStones, createStoneBody, isAnyStoneMoving, launchVelocity, stepPhysics, stepTime } from './physics.js';
import { computeLockedReviewPlan, computeReviewCameraPose } from './reviewFraming.js';

const MAX_REVIEW_STEPS = 120 * 14;

export function buildShotReviewRecord({
  preStones,
  iceSurface,
  shotMeta,
  sweepIntervals = [],
  liveContacts = [],
  liveExits = [],
  liveFinalStones = [],
  totalSteps = 0,
  hogged = false,
  fgzViolation = false,
  mode = '',
  endNumber = 0,
  totalsAfter = null,
  preBoard = null,
}) {
  const clampedSteps = Math.max(0, Math.min(MAX_REVIEW_STEPS, Math.round(totalSteps)));
  const cleanIntervals = [];
  for (const iv of sweepIntervals) {
    if (!iv) continue;
    const s0 = Math.max(0, Math.min(MAX_REVIEW_STEPS, Math.round(iv.startStep)));
    const s1 = Math.max(s0, Math.min(MAX_REVIEW_STEPS, Math.round(iv.endStep)));
    if (s1 > s0) cleanIntervals.push({ startStep: s0, endStep: s1 });
  }
  return {
    mode,
    endNumber,
    preStones: cloneStones(preStones || []),
    iceSurface: iceSurface || createEmptyIceSurface(),
    shotMeta: {
      shooterId: shotMeta.shooterId,
      team: shotMeta.team,
      aimX: shotMeta.aimX,
      speed: shotMeta.speed,
      turn: shotMeta.turn,
      isScriptedLaneGold: Boolean(shotMeta.isScriptedLaneGold),
    },
    sweepIntervals: cleanIntervals,
    liveContacts: liveContacts.map((c) => ({ ...c })),
    liveExits: liveExits.map((e) => ({ ...e })),
    liveFinalStones: cloneStones(liveFinalStones || []),
    totalSteps: clampedSteps,
    hogged: Boolean(hogged),
    fgzViolation: Boolean(fgzViolation),
    totalsAfter: totalsAfter ? { ...totalsAfter } : null,
    preBoard: preBoard ? {
      hammer: preBoard.hammer,
      totals: { ...preBoard.totals },
      scores: { red: [...preBoard.scores.red], gold: [...preBoard.scores.gold] },
    } : null,
  };
}

function isStepInIntervals(step, intervals) {
  for (const iv of intervals) {
    if (step >= iv.startStep && step < iv.endStep) return true;
  }
  return false;
}

function computeFocusPose(contacts, closestApproach, exits = [], trails = null) {
  let minZ = -1.35;
  let maxZ = 1.65;
  let maxAbsX = 0;
  let maxContactAbsX = 0;
  let maxContactZ = -Infinity;
  let minContactZ = Infinity;
  for (const c of contacts) {
    if (c.z < minZ) minZ = c.z;
    if (c.z > maxZ) maxZ = c.z;
    if (c.z < minContactZ) minContactZ = c.z;
    if (c.z > maxContactZ) maxContactZ = c.z;
    maxContactAbsX = Math.max(maxContactAbsX, Math.abs(c.x));
    maxAbsX = Math.max(maxAbsX, Math.abs(c.x));
  }
  for (const ex of exits) {
    if (Math.abs(ex.x) > maxAbsX) maxAbsX = Math.abs(ex.x);
  }
  if (contacts.length >= 2 && minContactZ >= -1.5 && maxContactZ <= 1.4 && maxContactAbsX <= 1.6) {
    // Diagonal broadcast film-room pose framing double-takeout separations clearly on left/center
    return { px: 3.2, py: 8.3, pz: 2.55, tx: 0.53, ty: 0.0, tz: -0.34, fov: 27.8 };
  }
  if (contacts.length === 0 && closestApproach && closestApproach.active) {
    minZ = Math.min(minZ, closestApproach.z - 0.9);
    maxZ = Math.max(maxZ, closestApproach.z + 0.9);
  }
  if (maxContactZ > 1.6 || maxAbsX > 1.6 || maxZ > 1.9) {
    // Frame high guards or wide rail collisions steadily without clipping active motion
    const midZ = (minZ + maxZ) * 0.5 + 0.12;
    const span = Math.max(3.8, maxZ - minZ + 1.2, maxAbsX * 2.2 + 0.8);
    return { px: 0.28, py: Math.min(11.6, span * 1.92), pz: midZ + 1.75, tx: 0.14, ty: 0.0, tz: midZ, fov: 35.5 };
  }
  // Tight close overhead view for clean button draws and single house contacts
  return { px: 0.18, py: 6.5, pz: 1.48, tx: 0.12, ty: 0.0, tz: 0.16, fov: 35.0 };
}

export function reconstructReviewTimeline(record) {
  if (!record || !record.shotMeta) return null;
  const { shooterId, team, aimX, speed, turn } = record.shotMeta;
  const stones = cloneStones(record.preStones);
  const teamMap = new Map(stones.map((s) => [s.id, s.team]));
  teamMap.set(shooterId, team);
  const { vx, vz } = launchVelocity(aimX, speed);
  const shooter = createStoneBody({ id: shooterId, team, x: 0, z: SHEET.RELEASE_Z, vx, vz, turn });
  stones.push(shooter);

  const initPos = new Map(stones.map((s) => [s.id, { x: s.x, z: s.z }]));
  const prevPos = new Map(stones.map((s) => [s.id, { x: s.x, z: s.z, active: s.active }]));
  const trails = new Map();
  const movedFlags = new Set([shooterId]);
  trails.set(shooterId, [{ step: 0, x: shooter.x, z: shooter.z, sweeping: false }]);

  const snapshotFrame = (step, sweeping) => ({
    step,
    t: stepTime(step),
    sweeping,
    stones: stones
      .filter((s) => s.active)
      .map((s) => ({
        id: s.id,
        team: s.team,
        x: s.x,
        z: s.z,
        angle: s.angle,
        speed: s.vx === 0 && s.vz === 0 ? 0 : Math.hypot(s.vx, s.vz),
        active: true,
      })),
  });

  const frames = [snapshotFrame(0, false)];
  const contacts = [];
  const exits = [];
  let closest = { step: 0, distMeters: Math.hypot(shooter.x, shooter.z - SHEET.TEE_Z), active: true, x: shooter.x, z: shooter.z };
  let heat = PHYSICS.SWEEP_MAX_HEAT;
  let steps = 0;

  while (steps < MAX_REVIEW_STEPS && isAnyStoneMoving(stones)) {
    const want = isStepInIntervals(steps, record.sweepIntervals);
    const sweeping = Boolean(want && heat > 1e-4 && shooter.active);
    heat = sweeping
      ? Math.max(0, heat - PHYSICS.SWEEP_DRAIN_PER_SEC * PHYSICS.FIXED_DT)
      : Math.min(PHYSICS.SWEEP_MAX_HEAT, heat + PHYSICS.SWEEP_RECOVER_PER_SEC * PHYSICS.FIXED_DT);

    for (const st of stones) {
      const slot = prevPos.get(st.id);
      if (slot) { slot.x = st.x; slot.z = st.z; slot.active = st.active; }
    }

    const evs = stepPhysics(stones, PHYSICS.FIXED_DT, {
      sweeping,
      activeStoneId: shooterId,
      iceSurface: record.iceSurface,
    });
    steps += 1;

    let collidedIds = null;
    for (const ev of evs) {
      if (ev.type === 'collision') {
        if (!collidedIds) collidedIds = new Set();
        collidedIds.add(ev.aId);
        collidedIds.add(ev.bId);
        contacts.push({
          index: contacts.length + 1,
          step: steps,
          t: stepTime(steps),
          x: ev.x,
          z: ev.z,
          speed: ev.speed,
          aId: ev.aId,
          bId: ev.bId,
          aTeam: teamMap.get(ev.aId) || 'red',
          bTeam: teamMap.get(ev.bId) || 'gold',
        });
      } else if (ev.type === 'through' || ev.type === 'board') {
        exits.push({ step: steps, t: stepTime(steps), type: ev.type, x: ev.x, z: ev.z, stoneId: ev.stoneId });
      }
    }

    for (const st of stones) {
      const prev = prevPos.get(st.id);
      const justExited = Boolean(prev && prev.active && !st.active);
      if (!st.active && !justExited) continue;
      const struck = Boolean(collidedIds && collidedIds.has(st.id));
      if (!movedFlags.has(st.id)) {
        const ip = initPos.get(st.id);
        const disp = ip ? Math.hypot(st.x - ip.x, st.z - ip.z) : 0;
        const spd = st.active ? Math.hypot(st.vx, st.vz) : 0;
        if ((struck && (disp > 1e-5 || spd > PHYSICS.STOP_SPEED)) || disp > 0.005) {
          movedFlags.add(st.id);
          const px = struck && prev ? prev.x : ip.x;
          const pz = struck && prev ? prev.z : ip.z;
          trails.set(st.id, [
            { step: Math.max(0, steps - 1), x: px, z: pz, sweeping: false },
            { step: steps, x: st.x, z: st.z, sweeping: false },
          ]);
        }
      } else {
        const arr = trails.get(st.id);
        const last = arr[arr.length - 1];
        const isSh = st.id === shooterId;
        if (isSh && !sweeping && last.sweeping && prev && last.step < steps - 1) {
          arr.push({ step: steps - 1, x: prev.x, z: prev.z, sweeping: true });
        } else if (struck && prev && last.step < steps - 1) {
          arr.push({ step: steps - 1, x: prev.x, z: prev.z, sweeping: isSh ? last.sweeping : false });
        }
        const curLast = arr[arr.length - 1];
        if (
          curLast.step < steps &&
          (struck || justExited || Math.hypot(st.x - curLast.x, st.z - curLast.z) > 0.008 || (isSh && (sweeping || sweeping !== curLast.sweeping)))
        ) {
          arr.push({ step: steps, x: st.x, z: st.z, sweeping: isSh ? sweeping : false });
        }
      }
    }

    if (shooter.active) {
      const d = Math.hypot(shooter.x, shooter.z - SHEET.TEE_Z);
      if (d < closest.distMeters) {
        closest = { step: steps, distMeters: d, active: true, x: shooter.x, z: shooter.z };
      }
    }
    frames.push(snapshotFrame(steps, sweeping));
  }

  // Ensure every moved stone trail includes its final active position
  for (const st of stones) {
    if (!st.active || !movedFlags.has(st.id)) continue;
    const arr = trails.get(st.id);
    const last = arr[arr.length - 1];
    if (!last || Math.hypot(st.x - last.x, st.z - last.z) > 0.001) {
      arr.push({ step: steps, x: st.x, z: st.z, sweeping: false });
    }
  }

  const finalShooter = stones.find((s) => s.id === shooterId);
  if (finalShooter?.active) {
    closest = {
      step: steps,
      distMeters: Math.hypot(finalShooter.x, finalShooter.z - SHEET.TEE_Z),
      active: true,
      x: finalShooter.x,
      z: finalShooter.z,
      finalRest: true,
    };
  } else {
    closest = { ...closest, finalRest: false };
  }

  // Parity check against live settled stones before finalizeSettledShot stripped exited rocks
  const liveMap = new Map(record.liveFinalStones.map((s) => [s.id, s]));
  let maxPosErr = 0;
  let idMismatch = false;
  if (liveMap.size > 0) {
    if (liveMap.size !== stones.length) idMismatch = true;
    for (const s of stones) {
      const ls = liveMap.get(s.id);
      if (!ls || ls.active !== s.active) {
        idMismatch = true;
        continue;
      }
      if (s.active) {
        maxPosErr = Math.max(maxPosErr, Math.hypot(s.x - ls.x, s.z - ls.z));
      }
    }
  }
  const contactCountMatch = contacts.length === record.liveContacts.length;
  const stepsMatch = steps === record.totalSteps;
  const pairKey = (a, b) => (String(a) < String(b) ? `${a}|${b}` : `${b}|${a}`);
  let contactsMatch = contactCountMatch;
  if (contactsMatch) {
    for (let i = 0; i < contacts.length; i++) {
      const c = contacts[i];
      const lc = record.liveContacts[i];
      if (!lc || c.step !== lc.step || pairKey(c.aId, c.bId) !== pairKey(lc.aId, lc.bId) || Math.abs(c.speed - lc.speed) > 1e-6) {
        contactsMatch = false;
        break;
      }
    }
  }
  let exitsMatch = true;
  if (Array.isArray(record.liveExits)) {
    if (exits.length !== record.liveExits.length) {
      exitsMatch = false;
    } else {
      for (let i = 0; i < exits.length; i++) {
        const e = exits[i];
        const le = record.liveExits[i];
        if (!le || e.step !== le.step || e.type !== le.type || e.stoneId !== le.stoneId) {
          exitsMatch = false;
          break;
        }
      }
    }
  }
  const parity = {
    ok: !idMismatch && stepsMatch && contactCountMatch && contactsMatch && exitsMatch && maxPosErr < 1e-6,
    idMismatch,
    stepsMatch,
    contactCountMatch,
    contactsMatch,
    exitsMatch,
    maxPosErr,
    stepsDelta: steps - record.totalSteps,
  };

  return {
    record,
    teamMap,
    totalSteps: steps,
    frames,
    trails: Object.fromEntries([...trails.entries()].map(([id, pts]) => [id, { team: teamMap.get(id) || 'red', pts }])),
    contacts,
    exits,
    closestApproach: closest,
    parity,
    focusPose: computeFocusPose(contacts, closest, exits, trails),
  };
}

export function createShotReviewController() {
  let lastRecord = null;
  let timeline = null;
  let cachedPlan = null;
  let viewportW = 1280;
  let viewportH = 800;
  let timelineBuildCount = 0;
  let planComputeCount = 0;
  let open = false;
  let stepFloat = 0;
  let playing = false;
  let slowMo = false;

  function ensureTimeline() {
    if (!timeline && lastRecord) {
      timeline = reconstructReviewTimeline(lastRecord);
      cachedPlan = null;
      if (timeline) timelineBuildCount += 1;
    }
    return timeline;
  }

  function ensurePlan(tl) {
    if (!tl) return null;
    if (!cachedPlan || cachedPlan.W !== viewportW || cachedPlan.Hpx !== viewportH) {
      cachedPlan = computeLockedReviewPlan(tl, viewportW, viewportH);
      planComputeCount += 1;
    }
    return cachedPlan;
  }

  function setViewport(w, h) {
    const nw = Number.isFinite(w) && w > 0 ? Math.max(1, Math.round(w)) : viewportW;
    const nh = Number.isFinite(h) && h > 0 ? Math.max(1, Math.round(h)) : viewportH;
    if (nw !== viewportW || nh !== viewportH) {
      viewportW = nw;
      viewportH = nh;
      cachedPlan = null;
      return true;
    }
    return false;
  }

  function setLastRecord(rec) {
    lastRecord = rec || null;
    timeline = null;
    cachedPlan = null;
    open = false;
    playing = false;
    stepFloat = 0;
  }

  function getEntryStep(tl) {
    if (!tl) return 0;
    if (tl.contacts.length > 0) return Math.max(0, tl.contacts[0].step - 30);
    return Math.max(0, Math.min(tl.totalSteps, Math.round(tl.totalSteps * 0.42)));
  }

  function openReview() {
    const tl = ensureTimeline();
    if (!tl) return false;
    open = true;
    slowMo = false;
    stepFloat = getEntryStep(tl);
    playing = true;
    return true;
  }

  function closeReview() {
    open = false;
    playing = false;
  }

  function seekStep(step) {
    const tl = ensureTimeline();
    if (!tl) return 0;
    stepFloat = Math.max(0, Math.min(tl.totalSteps, Math.round(step)));
    playing = false;
    return stepFloat;
  }

  function stepDelta(delta) {
    const tl = ensureTimeline();
    if (!tl) return 0;
    return seekStep(Math.round(stepFloat) + delta);
  }

  function jumpToContact(index) {
    const tl = ensureTimeline();
    if (!tl || !tl.contacts.length) return false;
    const clamped = Math.max(0, Math.min(tl.contacts.length - 1, index));
    stepFloat = tl.contacts[clamped].step;
    playing = false;
    return true;
  }

  function jumpPrevContact() {
    const tl = ensureTimeline();
    if (!tl || !tl.contacts.length) return false;
    const cur = Math.round(stepFloat);
    for (let i = tl.contacts.length - 1; i >= 0; i--) {
      if (tl.contacts[i].step < cur) {
        stepFloat = tl.contacts[i].step;
        playing = false;
        return true;
      }
    }
    playing = false;
    return false;
  }

  function jumpNextContact() {
    const tl = ensureTimeline();
    if (!tl || !tl.contacts.length) return false;
    const cur = Math.round(stepFloat);
    for (let i = 0; i < tl.contacts.length; i++) {
      if (tl.contacts[i].step > cur) {
        stepFloat = tl.contacts[i].step;
        playing = false;
        return true;
      }
    }
    playing = false;
    return false;
  }

  function effectivePlaybackRate(curStep) {
    if (slowMo) return 0.25;
    if (!timeline) return 1.0;
    for (const c of timeline.contacts) {
      if (curStep >= c.step - 12 && curStep <= c.step + 36) return 0.25;
    }
    return 1.0;
  }

  function advance(dt) {
    if (!open || !playing || !timeline) return;
    const rate = effectivePlaybackRate(Math.round(stepFloat));
    stepFloat += dt * 120 * rate;
    if (stepFloat >= timeline.totalSteps) {
      stepFloat = timeline.totalSteps;
      playing = false;
    }
  }

  function getRenderState() {
    if (!open || !timeline) return null;
    const currentStep = Math.max(0, Math.min(timeline.totalSteps, Math.round(stepFloat)));
    const frame = timeline.frames[currentStep] || timeline.frames[timeline.frames.length - 1];
    const trailsUpToStep = [];
    for (const [id, info] of Object.entries(timeline.trails)) {
      const sliced = info.pts.filter((p) => p.step <= currentStep);
      if (sliced.length >= 2) {
        trailsUpToStep.push({ id, team: info.team, pts: sliced, isShooter: id === timeline.record.shotMeta.shooterId });
      }
    }
    const visibleContacts = timeline.contacts.filter((c) => c.step <= currentStep);
    const activeImpact = visibleContacts.length > 0 ? visibleContacts[visibleContacts.length - 1] : null;
    const shooterFrame = frame.stones.find((s) => s.id === timeline.record.shotMeta.shooterId) || null;
    let anchorStone = shooterFrame;
    if (!anchorStone && frame.stones.length > 0) {
      let bestSpd = 0.05;
      for (const s of frame.stones) {
        if (s.speed > bestSpd) {
          bestSpd = s.speed;
          anchorStone = s;
        }
      }
    }
    const visibleExits = timeline.exits.filter((e) => e.step <= currentStep);
    const shooterExit = visibleExits.find((e) => e.stoneId === timeline.record.shotMeta.shooterId) || null;
    const oppTeam = timeline.record.shotMeta.team === 'red' ? 'gold' : 'red';
    const oppExitedIds = new Set(visibleExits.filter((e) => timeline.teamMap.get(e.stoneId) === oppTeam).map((e) => e.stoneId));
    const oppExitedCount = oppExitedIds.size;
    const settled = currentStep >= timeline.totalSteps;
    const validNoContactRest = (
      settled &&
      Boolean(shooterFrame?.active) &&
      timeline.closestApproach?.finalRest === true &&
      timeline.closestApproach?.active === true &&
      Number.isFinite(timeline.closestApproach?.distMeters) &&
      visibleContacts.length === 0 &&
      !timeline.record.hogged &&
      !timeline.record.fgzViolation
    )
      ? {
          distMeters: timeline.closestApproach.distMeters,
          x: timeline.closestApproach.x,
          z: timeline.closestApproach.z,
          step: timeline.closestApproach.step,
        }
      : null;
    const headline = settled && timeline.record.fgzViolation
      ? 'GUARD VIOLATION'
      : settled && timeline.record.hogged
        ? 'HOGGED SHORT'
        : oppExitedCount >= 2
          ? 'DOUBLE TAKEOUT'
          : visibleContacts.length >= 2
            ? 'TWO HITS'
            : oppExitedCount === 1
              ? 'TAKEOUT'
              : visibleContacts.length === 1
                ? 'CONTACT'
                : (visibleContacts.length === 0 && shooterExit)
                  ? (shooterExit.type === 'through' ? 'THROUGH' : 'SIDE BOARD')
                  : 'SHOT REVIEW';
    const plan = ensurePlan(timeline);
    const cameraPose = computeReviewCameraPose(plan, timeline, currentStep);
    const visibleContactMarkers = (plan?.contactMarkers || [])
      .filter((m) => m.step <= currentStep)
      .map((m) => ({
        index: m.index,
        step: m.step,
        contactX: m.contactX,
        contactZ: m.contactZ,
        x: m.x,
        z: m.z,
        omitted: m.omitted,
        clearance: m.clearance,
      }));
    return {
      open: true,
      currentStep,
      totalSteps: timeline.totalSteps,
      t: frame.t,
      playing,
      slowMo,
      effectiveRate: effectivePlaybackRate(currentStep),
      headline,
      oppExitedCount,
      sweeping: frame.sweeping,
      frameStones: frame.stones,
      trailsUpToStep,
      visibleContacts,
      allContacts: timeline.contacts,
      visibleExits,
      allExits: timeline.exits,
      shooterExit,
      validNoContactRest,
      sweepIntervals: timeline.record.sweepIntervals,
      deliverySpeed: timeline.record.shotMeta.speed,
      shotMeta: timeline.record.shotMeta,
      activeImpact,
      shooterSpeedNow: shooterFrame ? shooterFrame.speed : 0,
      anchorStone,
      closestApproach: timeline.closestApproach,
      parity: timeline.parity,
      focusPose: timeline.focusPose,
      cameraPose,
      lockedPose: plan ? { ...plan.lockPose } : null,
      lockStep: plan ? plan.L : timeline.totalSteps,
      viewport: plan ? { width: plan.W, height: plan.Hpx } : { width: viewportW, height: viewportH },
      visibleContactMarkers,
      cacheStats: { timelineBuildCount, planComputeCount },
      iceSurface: timeline.record.iceSurface,
      settled,
      hogged: timeline.record.hogged,
      fgzViolation: timeline.record.fgzViolation,
      preBoard: timeline.record.preBoard,
    };
  }

  return {
    setLastRecord,
    setViewport,
    hasRecord: () => Boolean(lastRecord),
    open: openReview,
    close: closeReview,
    isOpen: () => open,
    togglePlay: () => {
      if (!open || !timeline) return false;
      if (Math.round(stepFloat) >= timeline.totalSteps) stepFloat = 0;
      playing = !playing;
      return playing;
    },
    setPlaying: (v) => { playing = Boolean(v) && open && Boolean(timeline); },
    toggleSlowMo: () => { slowMo = !slowMo; return slowMo; },
    setSlowMo: (v) => { slowMo = Boolean(v); return slowMo; },
    seekStep,
    stepDelta,
    jumpToContact,
    jumpPrevContact,
    jumpNextContact,
    advance,
    getRenderState,
  };
}
