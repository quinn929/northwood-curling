// Smoothly damped broadcast, tactical house-angle, house close-up, overhead, and follow cameras.

import * as THREE from 'three';

export const CAMERA_MODES = [
  { id: 'broadcast', label: 'BROADCAST' },
  { id: 'tactical', label: 'TACTICAL' },
  { id: 'house', label: 'HOUSE CLOSE' },
  { id: 'overhead', label: 'OVERHEAD' },
  { id: 'follow', label: 'FOLLOW' },
];

export function createCameraRig(camera) {
  let modeIndex = 0;
  const pos = new THREE.Vector3(0.2, 9.6, 10.4);
  const target = new THREE.Vector3(0.0, 0.25, 0.85);
  const desiredPos = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  camera.position.copy(pos);
  camera.lookAt(target);

  function setMode(idOrIndex) {
    if (typeof idOrIndex === 'number') {
      modeIndex = ((idOrIndex % CAMERA_MODES.length) + CAMERA_MODES.length) % CAMERA_MODES.length;
    } else {
      const idx = CAMERA_MODES.findIndex((m) => m.id === idOrIndex);
      if (idx !== -1) modeIndex = idx;
    }
    return CAMERA_MODES[modeIndex];
  }

  function computeGoal(phase, activeStone) {
    const mode = CAMERA_MODES[modeIndex].id;
    if (mode === 'overhead' || phase === 'end_summary' || phase === 'match_over') {
      desiredPos.set(0.28, 9.8, 1.9);
      desiredTarget.set(0.28, 0.0, 0.15);
      return 38;
    }
    if (mode === 'house') {
      desiredPos.set(1.65, 5.4, 2.35);
      desiredTarget.set(0.28, 0.0, 0.1);
      return 35;
    }
    if (mode === 'tactical') {
      // Framed diagonal view: larger House (~245x222 px at 768x480), unoccluded guard & sweepers
      desiredPos.set(4.13, 10.45, 3.25);
      desiredTarget.set(0.0, 0.0, 1.49);
      return 34.3;
    }
    if (mode === 'follow' && phase === 'delivery' && activeStone?.active) {
      const z = Math.max(1.2, activeStone.z);
      desiredPos.set(activeStone.x * 0.4 + 0.65, 4.9, z + 4.8);
      desiredTarget.set(activeStone.x * 0.35, 0.05, Math.max(-0.5, z - 3.6));
      return 40;
    }
    desiredPos.set(0.2, 9.6, 10.4);
    desiredTarget.set(0.0, 0.25, 0.85);
    return 39;
  }

  function update(dt, phase, activeStone, immediate = false) {
    const targetFov = computeGoal(phase, activeStone);
    if (immediate) {
      pos.copy(desiredPos);
      target.copy(desiredTarget);
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    } else {
      const alpha = 1 - Math.exp(-5.5 * dt);
      pos.lerp(desiredPos, alpha);
      target.lerp(desiredTarget, alpha);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * alpha;
        camera.updateProjectionMatrix();
      }
    }
    camera.position.copy(pos);
    camera.lookAt(target);
  }

  function setCustomPose(px, py, pz, tx, ty, tz, fov = 38) {
    pos.set(px, py, pz);
    target.set(tx, ty, tz);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.copy(pos);
    camera.lookAt(target);
  }

  return { setMode, cycleMode: () => setMode(modeIndex + 1), currentMode: () => CAMERA_MODES[modeIndex], update, setCustomPose };
}
