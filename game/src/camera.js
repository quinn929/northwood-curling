// Smoothly damped broadcast, tactical house-angle, overhead, and follow-delivery camera modes.

import * as THREE from 'three';

export const CAMERA_MODES = [
  { id: 'broadcast', label: 'BROADCAST' },
  { id: 'tactical', label: 'TACTICAL' },
  { id: 'overhead', label: 'OVERHEAD' },
  { id: 'follow', label: 'FOLLOW' },
];

export function createCameraRig(camera) {
  let modeIndex = 0;
  const pos = new THREE.Vector3(1.45, 11.4, 11.6);
  const target = new THREE.Vector3(0, 0, 2.15);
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

  function cycleMode() {
    return setMode(modeIndex + 1);
  }

  function currentMode() {
    return CAMERA_MODES[modeIndex];
  }

  function computeGoal(phase, activeStone) {
    const mode = CAMERA_MODES[modeIndex].id;

    if (mode === 'overhead' || phase === 'end_summary' || phase === 'match_over') {
      desiredPos.set(0.0, 8.9, 2.1);
      desiredTarget.set(0.0, 0.0, 0.25);
      return 36;
    }

    if (mode === 'tactical') {
      desiredPos.set(3.65, 10.35, 3.07);
      desiredTarget.set(0.0, 0.0, 2.22);
      return 33;
    }

    if (mode === 'follow' && phase === 'delivery' && activeStone && activeStone.active) {
      const z = Math.max(1.2, activeStone.z);
      desiredPos.set(activeStone.x * 0.4 + 0.65, 4.9, z + 4.8);
      desiredTarget.set(activeStone.x * 0.35, 0.05, Math.max(-0.5, z - 3.6));
      return 40;
    }

    // Default longitudinal broadcast sheet view ideal for left/right aiming
    desiredPos.set(1.45, 11.4, 11.6);
    desiredTarget.set(0.0, 0.0, 2.15);
    return 40;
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

  return { setMode, cycleMode, currentMode, update, setCustomPose };
}
