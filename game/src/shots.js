// Deterministic shot playback (?shot=play|aim|takeout|end|title&seed=1):
// drives the REAL live game loop via ordinary actions (startMode, nudgeAimX, doThrow,
// toggleIceReadView, openReview, seekReview) and ordinary frame intervals — zero hand-posed
// stones, zero synthetic overlays, zero screenshot-only state or storage writes.

import { PHYSICS } from './config.js';

export const KNOWN_SHOTS = new Set(['play', 'aim', 'takeout', 'end', 'title']);

export function isKnownShot(name) {
  return typeof name === 'string' && KNOWN_SHOTS.has(name);
}

export function parseShotQuery() {
  const params = new URLSearchParams(window.location.search);
  return { shot: params.get('shot'), seed: Number(params.get('seed') || 1) || 1 };
}

function advanceUntilStep(ctx, targetStep, sweepActive, { renderLast = 0, maxFrames = 320 } = {}) {
  const sweepOverride = { active: Boolean(sweepActive), source: sweepActive ? 'key' : null };
  for (let i = 0; i < maxFrames; i++) {
    const del = ctx.getActiveDelivery();
    if (!del) throw new Error(`Delivery ended before reaching step ${targetStep}`);
    const rem = targetStep - del.stepCount;
    if (rem <= 0) break;
    const steps = rem >= 10 ? 8 : rem >= 2 ? rem - 1 : 1;
    const render = renderLast > 0 && rem <= renderLast;
    ctx.advanceFrame(steps * PHYSICS.FIXED_DT, { render, sweepOverride, suppressAudio: true });
  }
  const endDel = ctx.getActiveDelivery();
  if (!endDel || endDel.stepCount !== targetStep) {
    throw new Error(`Expected step ${targetStep}, got ${endDel ? endDel.stepCount : 'none'}`);
  }
  if (renderLast > 0) {
    // Ensure a rendered warm frame sits on the exact target step with zero extra physics
    ctx.advanceFrame(0, { render: true, sweepOverride, suppressAudio: true });
  }
}

function advanceUntilSettled(ctx, sweepActive = false, maxFrames = 300) {
  const sweepOverride = { active: Boolean(sweepActive), source: sweepActive ? 'key' : null };
  const dt = 9 * PHYSICS.FIXED_DT;
  for (let i = 0; i < maxFrames; i++) {
    if (ctx.getState().phase !== 'delivery') return i;
    ctx.advanceFrame(dt, { render: false, sweepOverride, suppressAudio: true });
  }
  throw new Error(`Delivery did not settle within ${maxFrames} frames`);
}

function advanceFrames(ctx, count, { renderLast = 1 } = {}) {
  const dt = 9 * PHYSICS.FIXED_DT;
  for (let i = 0; i < count; i++) {
    const render = renderLast > 0 && i >= count - renderLast;
    ctx.advanceFrame(dt, { render, suppressAudio: true });
  }
}

export function runShotPlayback(shotName, ctx) {
  if (!isKnownShot(shotName)) return false;

  if (shotName === 'title') {
    ctx.openMenu();
    advanceFrames(ctx, 1, { renderLast: 1 });
    return true;
  }

  if (shotName === 'play') {
    // Cover: default 2–3 comeback (+1.17 / 4.44 / OUT), held sweep 277 -> exact 420 before release
    ctx.startMode('challenge_free', { scoreVariant: 'down1' });
    ctx.doThrow();
    advanceUntilStep(ctx, 277, false);
    advanceUntilStep(ctx, 420, true, { renderLast: 2 });
    return true;
  }

  if (shotName === 'aim') {
    // Read Their Line B: watch genuine Gold Stone 11 carve the lane, then toggle to CLUB ANGLE
    ctx.startMode('challenge_lane_b', { skipGold: false });
    let ready = false;
    for (let i = 0; i < 320; i++) {
      const st = ctx.getState();
      if (st.phase === 'aim' && !st.isLaneGoldTurn) {
        ready = true;
        break;
      }
      ctx.advanceFrame(9 * PHYSICS.FIXED_DT, { render: false, suppressAudio: true });
    }
    if (!ready) throw new Error('Lane B Gold delivery did not complete');
    ctx.advanceFrame(0, { render: false, suppressAudio: true });
    ctx.toggleIceReadView();
    advanceFrames(ctx, 40, { renderLast: 2 });
    return true;
  }

  if (shotName === 'takeout') {
    // Film Room: Club Cup Double (+0.34 -> 6× -0.01 = +0.28 / 6.85 / OUT), no sweep, seek 368 / 440
    ctx.startMode('club_cup_double');
    for (let i = 0; i < 6; i++) ctx.nudgeAimX(-0.01);
    ctx.doThrow();
    advanceUntilSettled(ctx, false);
    ctx.openReview();
    ctx.seekReview(368);
    ctx.advanceFrame(0, { render: true, suppressAudio: true });
    return true;
  }

  if (shotName === 'end') {
    // Same delivery as cover: release at exact step 420, coast to natural settle (4–3, 5.32 cm)
    ctx.startMode('challenge_free', { scoreVariant: 'down1' });
    ctx.doThrow();
    advanceUntilStep(ctx, 277, false);
    advanceUntilStep(ctx, 420, true);
    advanceUntilSettled(ctx, false);
    advanceFrames(ctx, 40, { renderLast: 2 });
    return true;
  }

  return false;
}
