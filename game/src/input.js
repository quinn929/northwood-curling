// Keyboard and pointer controls for aiming, weight adjustment, curl turn, throwing, and sweeping.

import { SHEET, WEIGHT_BOUNDS, WEIGHT_PRESETS } from './config.js';

export function createInputController(canvas, camera, handlers) {
  const keys = new Set();
  let sweeping = false;
  let pointerSweep = false;

  function updateAimFromPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

    // Intersect camera ray with ice plane y = 0
    const origin = camera.position.clone();
    const dir = camera.getWorldDirection(origin.clone());
    // Use unproject via Three vector math on camera matrix
    const pt = origin.clone();
    const vec = { x: ndcX, y: ndcY, z: 0.5 };
    // Manual NDC unprojection using camera.projectionMatrixInverse & matrixWorld
    const m = camera.matrixWorld.elements;
    const pInv = camera.projectionMatrixInverse.elements;
    const vx = vec.x;
    const vy = vec.y;
    const vz = vec.z;
    const vw = pInv[3] * vx + pInv[7] * vy + pInv[11] * vz + pInv[15];
    const cx = (pInv[0] * vx + pInv[4] * vy + pInv[8] * vz + pInv[12]) / vw;
    const cy = (pInv[1] * vx + pInv[5] * vy + pInv[9] * vz + pInv[13]) / vw;
    const cz = (pInv[2] * vx + pInv[6] * vy + pInv[10] * vz + pInv[14]) / vw;

    const wx = m[0] * cx + m[4] * cy + m[8] * cz + m[12];
    const wy = m[1] * cx + m[5] * cy + m[9] * cz + m[13];
    const wz = m[2] * cx + m[6] * cy + m[10] * cz + m[14];

    const rdx = wx - origin.x;
    const rdy = wy - origin.y;
    const rdz = wz - origin.z;
    if (Math.abs(rdy) < 1e-4) return;
    const t = -origin.y / rdy;
    if (t <= 0) return;

    const hitX = origin.x + rdx * t;
    const clampedX = Math.max(-(SHEET.HALF_W - 0.15), Math.min(SHEET.HALF_W - 0.15, hitX));
    handlers.onAimX(clampedX);
    void dir;
    void pt;
  }

  canvas.addEventListener('pointermove', (e) => {
    if (handlers.canAim()) {
      updateAimFromPointer(e.clientX, e.clientY);
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (handlers.canAim()) {
      updateAimFromPointer(e.clientX, e.clientY);
      handlers.onThrow();
    } else {
      pointerSweep = true;
    }
  });

  window.addEventListener('pointerup', () => {
    pointerSweep = false;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!handlers.canAim()) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      handlers.onAdjustSpeed(delta);
    },
    { passive: false }
  );

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      sweeping = true;
      return;
    }
    if (e.code === 'Enter') {
      handlers.onThrow();
    } else if (e.code === 'KeyQ') {
      handlers.onSetTurn(-1);
    } else if (e.code === 'KeyE') {
      handlers.onSetTurn(1);
    } else if (e.code === 'Tab') {
      e.preventDefault();
      handlers.onToggleTurn();
    } else if (e.code === 'KeyC') {
      handlers.onCycleCamera();
    } else if (e.code === 'KeyN') {
      handlers.onToggleMute();
    } else if (e.code === 'KeyR') {
      handlers.onRestart();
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
    if (e.code === 'Space') {
      sweeping = false;
    }
  });

  function pollContinuous(dt) {
    if (handlers.canAim()) {
      let dx = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
      if (dx !== 0) handlers.onNudgeAimX(dx * 1.45 * dt);

      let ds = 0;
      if (keys.has('ArrowUp') || keys.has('KeyW')) ds += 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) ds -= 1;
      if (ds !== 0) {
        handlers.onAdjustSpeed(ds * (WEIGHT_BOUNDS.MAX_SPEED - WEIGHT_BOUNDS.MIN_SPEED) * 0.45 * dt);
      }
    }
  }

  function isSweepingHeld() {
    return sweeping || pointerSweep;
  }

  return { pollContinuous, isSweepingHeld };
}
