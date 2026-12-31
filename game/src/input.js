// Keyboard & pointer controls: pointer move updates preview; click/tap throws the last
// displayed aim without re-raycasting; strict phase & drill locks; blur cleanup.

import { SHEET, WEIGHT_BOUNDS, WEIGHT_PRESETS } from './config.js';

const MOVE_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS']);
const HOLD_DELAY = 0.28;

export function createInputController(canvas, camera, handlers) {
  const keys = new Set();
  const keyHold = new Map();
  let sweeping = false;
  let pointerSweep = false;
  let lastPtr = null;
  let hasPtrPreview = false;

  function resetHeldState() {
    keys.clear();
    keyHold.clear();
    sweeping = false;
    pointerSweep = false;
    lastPtr = null;
    hasPtrPreview = false;
  }

  function updateAimFromPointer(clientX, clientY, targetHandler) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
    camera.updateMatrixWorld();
    const o = camera.position;
    const m = camera.matrixWorld.elements;
    const pInv = camera.projectionMatrixInverse.elements;
    const vw = pInv[3] * ndcX + pInv[7] * ndcY + pInv[11] * 0.5 + pInv[15];
    const cx = (pInv[0] * ndcX + pInv[4] * ndcY + pInv[8] * 0.5 + pInv[12]) / vw;
    const cy = (pInv[1] * ndcX + pInv[5] * ndcY + pInv[9] * 0.5 + pInv[13]) / vw;
    const cz = (pInv[2] * ndcX + pInv[6] * ndcY + pInv[10] * 0.5 + pInv[14]) / vw;
    const wx = m[0] * cx + m[4] * cy + m[8] * cz + m[12];
    const wy = m[1] * cx + m[5] * cy + m[9] * cz + m[13];
    const wz = m[2] * cx + m[6] * cy + m[10] * cz + m[14];
    const rdy = wy - o.y;
    if (Math.abs(rdy) < 1e-4) return;
    const t = -o.y / rdy;
    if (t <= 0) return;
    const hitX = o.x + (wx - o.x) * t;
    const hitZ = o.z + (wz - o.z) * t;
    const denom = SHEET.RELEASE_Z - hitZ;
    const aimX = denom > 1.2 ? hitX * ((SHEET.RELEASE_Z - SHEET.TEE_Z) / denom) : hitX;
    const clampedX = Math.max(-(SHEET.HALF_W - 0.15), Math.min(SHEET.HALF_W - 0.15, aimX));
    targetHandler(clampedX);
  }

  canvas.addEventListener('pointermove', (e) => {
    if (!handlers.canEditShotParams()) return;
    if (e.pointerType === 'touch' && e.buttons === 0) return;
    // Parked mouse (< 1.5 px jitter) must never overwrite keyboard fine-tuning
    if (lastPtr && Math.hypot(e.clientX - lastPtr.x, e.clientY - lastPtr.y) < 1.5) return;
    lastPtr = { x: e.clientX, y: e.clientY };
    hasPtrPreview = true;
    updateAimFromPointer(e.clientX, e.clientY, handlers.onPointerAimX || handlers.onAimX);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (handlers.canAim()) {
      // Touch: first tap sets preview at touched line, second tap confirms & throws
      if (e.pointerType === 'touch' && handlers.canEditShotParams()) {
        const moved = !lastPtr || Math.hypot(e.clientX - lastPtr.x, e.clientY - lastPtr.y) > 18;
        if (!hasPtrPreview || moved) {
          lastPtr = { x: e.clientX, y: e.clientY };
          hasPtrPreview = true;
          updateAimFromPointer(e.clientX, e.clientY, handlers.onTouchAimX || handlers.onAimX);
          return;
        }
      }
      // Mouse click & confirmed touch ALWAYS consume the last displayed aim without re-raycasting
      handlers.onThrow();
    } else if (handlers.canSweep()) {
      pointerSweep = true;
    }
  });

  window.addEventListener('pointerup', () => { pointerSweep = false; });
  window.addEventListener('pointercancel', resetHeldState);
  window.addEventListener('blur', resetHeldState);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetHeldState();
  });

  canvas.addEventListener('wheel', (e) => {
    if (!handlers.canEditShotParams()) return;
    e.preventDefault();
    const d = e.deltaY > 0 ? -0.01 : 0.01;
    handlers.onAdjustSpeed(e.shiftKey ? d * 5 : d);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      sweeping = true;
      return;
    }
    if (MOVE_KEYS.has(e.code) && handlers.canAim()) e.preventDefault();
    const fresh = !keys.has(e.code) && !e.repeat;
    keys.add(e.code);
    if (e.code === 'Enter') {
      if (handlers.canAim()) {
        e.preventDefault();
        if (!e.repeat) handlers.onThrow();
      }
      return;
    }
    if (e.code === 'KeyC') { handlers.onCycleCamera(); return; }
    if (e.code === 'KeyN') { handlers.onToggleMute(); return; }
    if (e.code === 'KeyR') { handlers.onRetry(); return; }
    if (e.code === 'KeyH') { handlers.onToggleCoach?.(); return; }
    if (e.code === 'KeyP') { handlers.onTogglePerf?.(); return; }
    if (!handlers.canEditShotParams()) return;
    if (MOVE_KEYS.has(e.code)) {
      if (fresh) {
        keyHold.set(e.code, 0);
        const step = e.shiftKey ? 0.1 : 0.01;
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') handlers.onNudgeAimX(-step);
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') handlers.onNudgeAimX(step);
        else if (e.code === 'ArrowUp' || e.code === 'KeyW') handlers.onAdjustSpeed(step);
        else if (e.code === 'ArrowDown' || e.code === 'KeyS') handlers.onAdjustSpeed(-step);
      }
      return;
    }
    if (e.code === 'KeyQ') handlers.onSetTurn(-1);
    else if (e.code === 'KeyE') handlers.onSetTurn(1);
    else if (e.code === 'Tab') {
      e.preventDefault();
      handlers.onToggleTurn();
    } else if (e.code >= 'Digit1' && e.code <= 'Digit5') {
      handlers.onSetSpeed(WEIGHT_PRESETS[Number(e.code[5]) - 1].speed);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    keyHold.delete(e.code);
    if (e.code === 'Space') sweeping = false;
  });

  function pollContinuous(dt) {
    if (!handlers.canEditShotParams()) return;
    for (const code of MOVE_KEYS) {
      if (keys.has(code)) keyHold.set(code, (keyHold.get(code) ?? 0) + dt);
    }
    const dx = ((keyHold.get('ArrowRight') ?? 0) > HOLD_DELAY || (keyHold.get('KeyD') ?? 0) > HOLD_DELAY ? 1 : 0)
      - ((keyHold.get('ArrowLeft') ?? 0) > HOLD_DELAY || (keyHold.get('KeyA') ?? 0) > HOLD_DELAY ? 1 : 0);
    if (dx) handlers.onNudgeAimX(dx * Math.max(0.01, Math.round(1.1 * dt * 100) / 100));
    const ds = ((keyHold.get('ArrowUp') ?? 0) > HOLD_DELAY || (keyHold.get('KeyW') ?? 0) > HOLD_DELAY ? 1 : 0)
      - ((keyHold.get('ArrowDown') ?? 0) > HOLD_DELAY || (keyHold.get('KeyS') ?? 0) > HOLD_DELAY ? 1 : 0);
    if (ds) {
      handlers.onAdjustSpeed(ds * Math.max(0.01, Math.round((WEIGHT_BOUNDS.MAX_SPEED - WEIGHT_BOUNDS.MIN_SPEED) * 0.25 * dt * 100) / 100));
    }
  }

  return {
    pollContinuous,
    isSweepingHeld: () => sweeping || pointerSweep,
    resetHeldState,
  };
}
