// Live delivery-tracking broadcast/tactical/ice-read/club cameras (zero delayed lerp during
// tracking, frozen first-contact origin blend), plus static aim/summary/house/overhead/follow.

import * as THREE from 'three';

export const CAMERA_MODES = [
  { id: 'broadcast', label: 'BROADCAST' },
  { id: 'tactical', label: 'TACTICAL' },
  { id: 'ice_read', label: 'ICE READ' },
  { id: 'club_angle', label: 'CLUB ANGLE' },
  { id: 'house', label: 'HOUSE CLOSE' },
  { id: 'overhead', label: 'OVERHEAD' },
  { id: 'follow', label: 'FOLLOW' },
];

export const TRACKING_MODES = new Set(['tactical', 'ice_read', 'club_angle', 'broadcast']);

export function smoothstep01(t) {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return u * u * (3 - 2 * u);
}

export function softPositive(d, e) {
  if (d <= -e) return 0;
  if (d >= e) return d;
  const t = d + e;
  return (t * t) / (4 * e);
}

export function computeDeliveryTrackingOffsets(mode, aspect, activeStone, deliveryTrack = null) {
  if (!TRACKING_MODES.has(mode)) return null;
  let x;
  let z;
  let q = 0;
  if (deliveryTrack?.firstContactPos != null && Number.isInteger(deliveryTrack?.firstContactStep)) {
    x = deliveryTrack.firstContactPos.x;
    z = deliveryTrack.firstContactPos.z;
    q = smoothstep01((deliveryTrack.stepCount - deliveryTrack.firstContactStep) / 60);
  } else if (activeStone?.active) {
    x = activeStone.x;
    z = activeStone.z;
  } else {
    return null;
  }

  const slim = smoothstep01((1.54 - aspect) / 0.54);
  const near = -0.63 * softPositive(-z - 0.52, 0.57);
  // Keep side softness at 0.20 so the +1.17 / 420-step cover sits on exact static framing.
  const side = softPositive(Math.abs(x) - 0.77, 0.20);
  const along = smoothstep01((z - 2.93) / 7.4);

  let dx = 0;
  let dz = 0;
  let fovBonus = 0;
  if (mode === 'tactical') {
    dx = (x < 0 ? -0.83 : 0.46) * side;
    dz = softPositive(z - 3.48, 0.55) * (1 - 0.23 * along) + near;
    fovBonus = 19 * along
      + 7 * smoothstep01((z - 7.5) / 7)
      + 7 * slim * (1 + 2 * along)
      + 10 * smoothstep01((Math.abs(x) - 0.6) / 1.5);
  } else if (mode === 'ice_read') {
    dx = (x < 0 ? -0.70 : 0.16) * side;
    dz = softPositive(z - 2.36, 1.1) * (0.689 + 0.09 * smoothstep01((z - 7) / 7.5))
      + near
      - 0.44 * smoothstep01((3 - z) / 2.5);
    fovBonus = 40 * smoothstep01((z - 1.05) / 9.5) + 4.8 * smoothstep01((z - 10) / 4.5);
  } else {
    const club = mode === 'club_angle';
    dx = Math.sign(x) * 0.78 * side;
    dz = softPositive(z - (club ? 2.28 : 3.15), 1.1) * (1 - (club ? 0.12 : 0.18) * along) + near;
    fovBonus = 22 * along + 3 * slim;
  }

  if (q > 0) {
    dx += ((mode === 'ice_read' ? -0.22 : 0) - dx) * q;
    dz *= 1 - 0.40 * q;
    fovBonus += 9.6 * q;
  }
  return { dx, dz, fovBonus, q, originX: x, originZ: z };
}

export function createCameraRig(camera) {
  let modeIndex = 0;
  let reviewPose = null;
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

  function computeGoal(phase, activeStone, deliveryTrack = null) {
    if (reviewPose) {
      desiredPos.set(reviewPose.px, reviewPose.py, reviewPose.pz);
      desiredTarget.set(reviewPose.tx, reviewPose.ty, reviewPose.tz);
      return { fov: reviewPose.fov, trackImmediate: true };
    }
    const mode = CAMERA_MODES[modeIndex].id;
    let baseFov = 39;
    if (mode === 'overhead' || phase === 'end_summary' || phase === 'match_over') {
      // Zoomed measured-end framing leaves clear room on right for the caliper card
      desiredPos.set(0.58, 7.65, 1.35);
      desiredTarget.set(0.58, 0.0, 0.04);
      baseFov = 35.5;
    } else if (mode === 'ice_read') {
      desiredPos.set(0.68, 9.6, 4.5);
      desiredTarget.set(0.68, 0.0, 0.92);
      baseFov = 35.1;
    } else if (mode === 'club_angle') {
      desiredPos.set(-1.55, 6.6, 8.4);
      desiredTarget.set(-0.48, 0.13, 0.77);
      baseFov = 34.4;
    } else if (mode === 'house') {
      desiredPos.set(1.65, 5.4, 2.35);
      desiredTarget.set(0.28, 0.0, 0.1);
      baseFov = 35;
    } else if (mode === 'tactical') {
      // Diagonal finals-night framing fitting full house, sweepers, brush work, and contesting rocks
      desiredPos.set(4.0, 9.95, 3.25);
      desiredTarget.set(0.06, 0.0, 1.43);
      baseFov = 30.6;
    } else if (mode === 'follow' && phase === 'delivery' && activeStone?.active) {
      const z = Math.max(1.2, activeStone.z);
      desiredPos.set(activeStone.x * 0.4 + 0.65, 4.9, z + 4.8);
      desiredTarget.set(activeStone.x * 0.35, 0.05, Math.max(-0.5, z - 3.6));
      baseFov = 40;
    } else {
      desiredPos.set(0.2, 9.6, 10.4);
      desiredTarget.set(0.0, 0.25, 0.85);
      baseFov = 39;
    }

    if (phase === 'delivery' && TRACKING_MODES.has(mode)) {
      const tr = computeDeliveryTrackingOffsets(mode, camera.aspect || (1280 / 800), activeStone, deliveryTrack);
      if (tr) {
        desiredPos.x += tr.dx;
        desiredPos.z += tr.dz;
        desiredTarget.x += tr.dx;
        desiredTarget.z += tr.dz;
        return { fov: baseFov + tr.fovBonus, trackImmediate: true };
      }
    }
    return { fov: baseFov, trackImmediate: false };
  }

  function update(dt, phase, activeStone, immediate = false, deliveryTrack = null) {
    const { fov: targetFov, trackImmediate } = computeGoal(phase, activeStone, deliveryTrack);
    if (immediate || trackImmediate) {
      pos.copy(desiredPos);
      target.copy(desiredTarget);
      if (Math.abs(camera.fov - targetFov) > 1e-6) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
    } else {
      const alpha = 1 - Math.exp(-5.5 * dt);
      pos.lerp(desiredPos, alpha);
      target.lerp(desiredTarget, alpha);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * alpha;
        camera.updateProjectionMatrix();
      } else if (Math.abs(camera.fov - targetFov) > 1e-6) {
        camera.fov = targetFov;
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

  function setReviewPose(pose) {
    if (!pose) { reviewPose = null; return; }
    reviewPose = { ...pose };
    setCustomPose(pose.px, pose.py, pose.pz, pose.tx, pose.ty, pose.tz, pose.fov ?? 35);
  }

  function clearReviewPose() {
    reviewPose = null;
  }

  function getPose() {
    return {
      mode: CAMERA_MODES[modeIndex].id,
      px: camera.position.x,
      py: camera.position.y,
      pz: camera.position.z,
      tx: target.x,
      ty: target.y,
      tz: target.z,
      fov: camera.fov,
      aspect: camera.aspect,
    };
  }

  return { setMode, cycleMode: () => setMode(modeIndex + 1), currentMode: () => CAMERA_MODES[modeIndex], update, setCustomPose, setReviewPose, clearReviewPose, getPose };
}
