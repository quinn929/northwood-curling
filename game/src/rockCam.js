// Optional live ROCK CAM inset (HIGH desktop only): renders the exact same moving stone
// and brushes from a low, deterministic per-delivery inboard angle without a second shadow
// pass, safely saving and restoring all WebGL renderer viewport/scissor/clear/shadow flags.

import * as THREE from 'three';
import { SHEET } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SLOW_WINDOW_SIZE = 12;
const SLOW_HIT_THRESHOLD = 9;
const SLOW_FRAME_MS = 165;
const MAX_VALID_FRAME_MS = 1200;

export function pickDeliverySideSign(aimX, turn) {
  if (aimX > 0.08) return -1;
  if (aimX < -0.08) return 1;
  return turn < 0 ? 1 : -1;
}

export function createRockCam(hudRoot) {
  const frame = document.createElement('div');
  frame.id = 'nw-rockcam-frame';
  frame.className = 'nw-rockcam-frame';
  frame.style.display = 'none';
  frame.innerHTML = `<div class="nw-rockcam-badge"><span class="nw-rockcam-dot"></span>ROCK CAM · LIVE [K]</div>`;
  hudRoot.appendChild(frame);

  const insetCam = new THREE.PerspectiveCamera(40, 351 / 181, 0.08, 42);
  const savedViewport = new THREE.Vector4();
  const savedScissor = new THREE.Vector4();

  let enabled = true;
  let autoSlowOff = false;
  let slowDetected = false;
  let slowOfferDismissed = false;
  let slowSamples = [];
  let skipNextSample = true;
  let currentShotId = null;
  let sideSign = -1;
  let activeRect = null;
  let visible = false;
  let lastCamPos = null;
  let lastLookAt = null;

  function clearSlowWindow() {
    slowSamples = [];
    skipNextSample = true;
  }

  function hide() {
    if (visible) {
      visible = false;
      activeRect = null;
      frame.style.display = 'none';
    }
    clearSlowWindow();
  }

  function resetShot() {
    currentShotId = null;
    hide();
  }

  function markResume() {
    clearSlowWindow();
  }

  function computeRect(vw, vh, sbRect, dockRect) {
    if (!sbRect || !dockRect) return null;
    if (vw < 1120 || vh < 640) return null;
    const width = vw >= 1260 ? 351 : 296;
    const height = Math.round(width * (181 / 351));
    const left = 14;
    const top = Math.round(sbRect.bottom + 10);
    const bottom = top + height;
    if (bottom > dockRect.top - 12 || left + width > vw - 14) return null;
    return { left, top, width, height, bottom };
  }

  function getStatus(perfMode, vw, vh, sbRect, dockRect) {
    if (perfMode === 'lite') return 'lite';
    if (!computeRect(vw, vh, sbRect, dockRect)) return 'small';
    if (autoSlowOff) return 'slow';
    return enabled ? 'on' : 'off';
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    if (enabled) {
      autoSlowOff = false;
      slowOfferDismissed = true;
      clearSlowWindow();
    } else {
      hide();
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled || autoSlowOff);
  }

  function recordActiveFrameMs(ms) {
    if (!visible || !enabled || autoSlowOff || (typeof document !== 'undefined' && document.hidden)) {
      return false;
    }
    if (skipNextSample) {
      skipNextSample = false;
      return false;
    }
    if (!(ms > 0 && ms < MAX_VALID_FRAME_MS)) {
      slowSamples = [];
      return false;
    }
    slowSamples.push(ms > SLOW_FRAME_MS ? 1 : 0);
    if (slowSamples.length > SLOW_WINDOW_SIZE) slowSamples.shift();
    if (slowSamples.length === SLOW_WINDOW_SIZE) {
      let hits = 0;
      for (let i = 0; i < slowSamples.length; i++) hits += slowSamples[i];
      if (hits >= SLOW_HIT_THRESHOLD) {
        autoSlowOff = true;
        slowDetected = true;
        slowOfferDismissed = false;
        hide();
        return true;
      }
    }
    return false;
  }

  function dismissSlowOffer() {
    slowOfferDismissed = true;
  }

  function shouldShowSlowOffer(perfMode, phase, reviewOpen) {
    return Boolean(
      slowDetected &&
      !slowOfferDismissed &&
      perfMode !== 'lite' &&
      !reviewOpen &&
      (phase === 'aim' || phase === 'end_summary' || phase === 'match_over')
    );
  }

  function renderInset(renderer, scene, {
    shotId = null,
    aimX = 0,
    turn = 1,
    activeStone,
    phase,
    isHuman,
    collided,
    reviewOpen,
    perfMode,
    vw,
    vh,
    sbRect,
    dockRect,
  }) {
    if (
      !enabled ||
      autoSlowOff ||
      perfMode !== 'high' ||
      phase !== 'delivery' ||
      !isHuman ||
      collided ||
      reviewOpen ||
      !activeStone?.active ||
      Math.hypot(activeStone.vx, activeStone.vz) <= 0.08
    ) {
      hide();
      return false;
    }

    const rect = computeRect(vw, vh, sbRect, dockRect);
    if (!rect) {
      hide();
      return false;
    }

    // Deterministic side locked per delivery (never flips mid-flight or leaks from prior shot).
    if (shotId !== currentShotId) {
      currentShotId = shotId;
      sideSign = pickDeliverySideSign(aimX, turn);
      clearSlowWindow();
    }

    const spd = Math.hypot(activeStone.vx, activeStone.vz);
    const ux = activeStone.vx / spd;
    const uz = activeStone.vz / spd;
    const px = -uz;
    const pz = ux;

    const rawX = activeStone.x - ux * 0.853 + px * (sideSign * 0.5);
    const rawZ = activeStone.z - uz * 0.853 + pz * (sideSign * 0.5);
    const maxAbsX = SHEET.HALF_W - 0.36;
    const clampedX = clamp(rawX, -maxAbsX, maxAbsX);
    const edgeShift = Math.abs(rawX - clampedX);
    const camY = clamp(0.464 + edgeShift * 0.36, 0.464, 0.65);
    const camZ = Math.max(SHEET.BACK_Z - 0.1, Math.min(SHEET.RELEASE_Z + 1.0, rawZ));
    const lookX = activeStone.x + ux * 0.45;
    const lookY = 0.195;
    const lookZ = activeStone.z + uz * 0.45;

    insetCam.aspect = rect.width / rect.height;
    insetCam.fov = 40;
    insetCam.updateProjectionMatrix();
    insetCam.position.set(clampedX, camY, camZ);
    insetCam.lookAt(lookX, lookY, lookZ);
    lastCamPos = { x: clampedX, y: camY, z: camZ };
    lastLookAt = { x: lookX, y: lookY, z: lookZ };

    const savedAutoClear = renderer.autoClear;
    const savedShadowAuto = renderer.shadowMap.autoUpdate;
    const savedScissorTest = renderer.getScissorTest();
    renderer.getViewport(savedViewport);
    renderer.getScissor(savedScissor);

    try {
      renderer.shadowMap.autoUpdate = false;
      renderer.autoClear = false;
      renderer.setScissorTest(true);
      const yBottom = vh - rect.bottom;
      renderer.setViewport(rect.left, yBottom, rect.width, rect.height);
      renderer.setScissor(rect.left, yBottom, rect.width, rect.height);
      renderer.clearDepth();
      renderer.render(scene, insetCam);
    } finally {
      renderer.setScissor(savedScissor);
      renderer.setViewport(savedViewport);
      renderer.setScissorTest(savedScissorTest);
      renderer.autoClear = savedAutoClear;
      renderer.shadowMap.autoUpdate = savedShadowAuto;
    }

    if (
      !visible ||
      !activeRect ||
      activeRect.left !== rect.left ||
      activeRect.top !== rect.top ||
      activeRect.width !== rect.width ||
      activeRect.height !== rect.height
    ) {
      activeRect = rect;
      visible = true;
      frame.style.left = `${rect.left}px`;
      frame.style.top = `${rect.top}px`;
      frame.style.width = `${rect.width}px`;
      frame.style.height = `${rect.height}px`;
      frame.style.display = 'block';
      skipNextSample = true;
    }
    return true;
  }

  function getDebugInfo() {
    let slowHits = 0;
    for (let i = 0; i < slowSamples.length; i++) slowHits += slowSamples[i];
    return {
      sideSign,
      shotId: currentShotId,
      fov: insetCam.fov,
      camPos: lastCamPos ? { ...lastCamPos } : null,
      lookAt: lastLookAt ? { ...lastLookAt } : null,
      autoSlowOff,
      slowDetected,
      slowWindowLen: slowSamples.length,
      slowHits,
    };
  }

  return {
    renderInset,
    hide,
    resetShot,
    markResume,
    setEnabled,
    toggle,
    isEnabled: () => enabled && !autoSlowOff,
    isVisible: () => visible,
    getStatus,
    recordActiveFrameMs,
    dismissSlowOffer,
    shouldShowSlowOffer,
    getDebugInfo,
    getRect: () => (activeRect ? { ...activeRect } : null),
  };
}
