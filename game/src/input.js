// Keyboard and pointer controls with strict phase gating, locked-drill support,
// tap fine-tuning (0.01 m / 0.01 m/s), camera-plane ray projection, and blur cleanup.

import { SHEET, WEIGHT_BOUNDS, WEIGHT_PRESETS } from './config.js';

const MOVE_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS']);
const HOLD_REPEAT_DELAY = 0.28;

export function createInputController(canvas, camera, handlers) {
  const keys = new Set();
  const keyHoldSec = new Map();
  let sweeping = false;
  let pointerSweep = false;

  function resetHeldState() {
    keys.clear();
    keyHoldSec.clear();
    sweeping = false;
    pointerSweep = false;
  }

  function updateAimFromPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

    camera.updateMatrixWorld();
    const origin = camera.position;
    const m = camera.matrixWorld.elements;
    const pInv = camera.projectionMatrixInverse.elements;
    const vw = pInv[3] * ndcX + pInv[7] * ndcY + pInv[11] * 0.5 + pInv[15];
    const cx = (pInv[0] * ndcX + pInv[4] * ndcY + pInv[8] * 0.5 + pInv[12]) / vw;
    const cy = (pInv[1] * ndcX + pInv[5] * ndcY + pInv[9] * 0.5 + pInv[13]) / vw;
    const cz = (pInv[2] * ndcX + pInv[6] * ndcY + pInv[10] * 0.5 + pInv[14]) / vw;

    const wx = m[0] * cx + m[4] * cy + m[8] * cz + m[12];
    const wy = m[1] * cx + m[5] * cy + m[9] * cz + m[13];
    const wz = m[2] * cx + m[6] * cy + m[10] * cz + m[14];

    const rdy = wy - origin.y;
    if (Math.abs(rdy) < 1e-4) return;
    const t = -origin.y / rdy;
    if (t <= 0) return;

    const rdx = wx - origin.x;
    const rdz = wz - origin.z;
    const hitX = origin.x + rdx * t;
    const hitZ = origin.z + rdz * t;

    // Project along release-to-target line so clicking at any z matches the true aimX at the Tee
    const denom = SHEET.RELEASE_Z - hitZ;
    let aimX = hitX;
    if (denom > 1.2) {
      aimX = hitX * ((SHEET.RELEASE_Z - SHEET.TEE_Z) / denom);
    }
    const clampedX = Math.max(-(SHEET.HALF_W - 0.15), Math.min(SHEET.HALF_W - 0.15, aimX));
    handlers.onAimX(clampedX);
  }

  canvas.addEventListener('pointermove', (e) => {
    if (handlers.canEditShotParams()) {
      updateAimFromPointer(e.clientX, e.clientY);
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (handlers.canAim()) {
      if (handlers.canEditShotParams()) {
        updateAimFromPointer(e.clientX, e.clientY);
      }
      handlers.onThrow();
    } else if (handlers.canSweep()) {
      pointerSweep = true;
    }
  });

  window.addEventListener('pointerup', () => {
    pointerSweep = false;
  });
  window.addEventListener('pointercancel', resetHeldState);
  window.addEventListener('blur', resetHeldState);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetHeldState();
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!handlers.canEditShotParams()) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.01 : 0.01;
      handlers.onAdjustSpeed(e.shiftKey ? delta * 5 : delta);
    },
    { passive: false }
  );

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      sweeping = true;
      return;
    }

    if (MOVE_KEYS.has(e.code) && handlers.canAim()) {
      e.preventDefault();
    }

    const isFresh = !keys.has(e.code) && !e.repeat;
    keys.add(e.code);

    if (e.code === 'Enter') {
      if (handlers.canAim()) handlers.onThrow();
      return;
    }
    if (e.code === 'KeyC') {
      handlers.onCycleCamera();
      return;
    }
    if (e.code === 'KeyN') {
      handlers.onToggleMute();
      return;
    }
    if (e.code === 'KeyR') {
      handlers.onRetry();
      return;
    }

    // All delivery-parameter edits strictly locked during flight and in Sweep Drill
    if (!handlers.canEditShotParams()) return;

    if (MOVE_KEYS.has(e.code)) {
      if (isFresh) {
        keyHoldSec.set(e.code, 0);
        const step = e.shiftKey ? 0.10 : 0.01;
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') handlers.onNudgeAimX(-step);
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') handlers.onNudgeAimX(step);
        else if (e.code === 'ArrowUp' || e.code === 'KeyW') handlers.onAdjustSpeed(step);
        else if (e.code === 'ArrowDown' || e.code === 'KeyS') handlers.onAdjustSpeed(-step);
      }
      return;
    }

    if (e.code === 'KeyQ') {
      handlers.onSetTurn(-1);
    } else if (e.code === 'KeyE') {
      handlers.onSetTurn(1);
    } else if (e.code === 'Tab') {
      e.preventDefault();
      handlers.onToggleTurn();
    } else if (e.code === 'Digit1') {
      handlers.onSetSpeed(WEIGHT_PRESETS[0].speed);
    } else if (e.code === 'Digit2') {
      handlers.onSetSpeed(WEIGHT_PRESETS[1].speed);
    } else if (e.code === 'Digit3') {
      handlers.onSetSpeed(WEIGHT_PRESETS[2].speed);
    } else if (e.code === 'Digit4') {
      handlers.onSetSpeed(WEIGHT_PRESETS[3].speed);
    } else if (e.code === 'Digit5') {
      handlers.onSetSpeed(WEIGHT_PRESETS[4].speed);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    keyHoldSec.delete(e.code);
    if (e.code === 'Space') {
      sweeping = false;
    }
  });

  function pollContinuous(dt) {
    if (!handlers.canEditShotParams()) return;

    for (const code of MOVE_KEYS) {
      if (keys.has(code)) {
        keyHoldSec.set(code, (keyHoldSec.get(code) ?? 0) + dt);
      }
    }

    let dx = 0;
    if ((keyHoldSec.get('ArrowLeft') ?? 0) > HOLD_REPEAT_DELAY || (keyHoldSec.get('KeyA') ?? 0) > HOLD_REPEAT_DELAY) {
      dx -= 1;
    }
    if ((keyHoldSec.get('ArrowRight') ?? 0) > HOLD_REPEAT_DELAY || (keyHoldSec.get('KeyD') ?? 0) > HOLD_REPEAT_DELAY) {
      dx += 1;
    }
    if (dx !== 0) {
      handlers.onNudgeAimX(dx * Math.max(0.01, Math.round(1.1 * dt * 100) / 100));
    }

    let ds = 0;
    if ((keyHoldSec.get('ArrowUp') ?? 0) > HOLD_REPEAT_DELAY || (keyHoldSec.get('KeyW') ?? 0) > HOLD_REPEAT_DELAY) {
      ds += 1;
    }
    if ((keyHoldSec.get('ArrowDown') ?? 0) > HOLD_REPEAT_DELAY || (keyHoldSec.get('KeyS') ?? 0) > HOLD_REPEAT_DELAY) {
      ds -= 1;
    }
    if (ds !== 0) {
      const mag = Math.max(0.01, Math.round((WEIGHT_BOUNDS.MAX_SPEED - WEIGHT_BOUNDS.MIN_SPEED) * 0.25 * dt * 100) / 100);
      handlers.onAdjustSpeed(ds * mag);
    }
  }

  function isSweepingHeld() {
    return sweeping || pointerSweep;
  }

  return { pollContinuous, isSweepingHeld, resetHeldState };
}
