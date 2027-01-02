// Pure, Node-usable Shot Review camera framing and locked impact-marker placement.
// Zero DOM or Three.js dependencies; every result is cached once per (timeline, W, Hpx)
// and evaluated deterministically from the current integer replay step only.

const STONE_RADIUS_FALLBACK = 0.165;
const FIT_PAD_M = 0.230;
const FIT_HEIGHT_M = 0.10;
const MAX_FIT_ATTEMPTS = 42;
const FIT_GROW_FACTOR = 1.04;
const TAN_35 = Math.tan((35 * Math.PI) / 180);
const MARKER_RADII = [0.46, 0.56, 0.63];
const MARKER_DIRS = 16;
const MARKER_CLIP_ABS_X = 2.265;
const MARKER_CLIP_MIN_Z = -3.30;
const MARKER_Y = 0.025;
const MARKER_PROJ_RADIUS = 0.165;
const MARKER_ALLOC_ALLOWANCE = 0.022;
const MARKER_MIN_CLEARANCE_PENALTY = 0.345;
const MARKER_OMIT_CLEARANCE = 0.330;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep01(x) {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

function softExcess(x) {
  if (x <= -0.65) return 0;
  if (x >= 0.65) return x;
  const u = x + 0.65;
  return (u * u) / 2.6;
}

export function computeReviewHudReserve(width, height) {
  const W = Number.isFinite(width) && width > 0 ? Math.max(1, width) : 1280;
  const Hpx = Number.isFinite(height) && height > 0 ? Math.max(1, height) : 800;
  const compact = W <= 920 || Hpx <= 560;
  const narrow = W <= 1180;
  const rightReservePx = compact ? 0 : (narrow ? 240 : 272);
  const topPixels = compact ? (W <= 520 ? 127 : 73) : (narrow ? 102 : 130);
  const bottomPixels = compact ? (W <= 520 ? 110 : 82) : 68;
  const rawL = (W / 2 - 12) / Hpx;
  const rawR = rawL - rightReservePx / Hpx;
  let l = rawL;
  let r = rawR;
  if (rawL + rawR < 0.08) {
    l = Math.max(0.04, rawL);
    r = Math.max(0.08 - l, rawR);
  }
  const a = Math.max(0.10, 0.5 - (5 + topPixels) / Hpx);
  const b = Math.max(0.10, 0.5 - (6 + bottomPixels) / Hpx);
  const safeLeftPx = W * 0.5 - l * Hpx;
  const safeRightPx = W * 0.5 + r * Hpx;
  const safeTopPx = (0.5 - a) * Hpx;
  const safeBottomPx = (0.5 + b) * Hpx;
  return {
    W,
    Hpx,
    compact,
    narrow,
    rightReservePx,
    topPixels,
    bottomPixels,
    l,
    r,
    a,
    b,
    safeLeftPx,
    safeRightPx,
    safeTopPx,
    safeBottomPx,
  };
}

export function projectPointWithPose(pose, width, height, x, y, z, radiusMeters = 0) {
  const W = Number.isFinite(width) && width > 0 ? Math.max(1, width) : 1280;
  const Hpx = Number.isFinite(height) && height > 0 ? Math.max(1, height) : 800;
  if (!pose) return { valid: false, inFront: false, zDepth: NaN, sx: NaN, sy: NaN, radPx: NaN, pxPerMeter: NaN, ndcX: NaN, ndcY: NaN };
  const ty = Number.isFinite(pose.ty) ? pose.ty : 0;
  const ex = pose.px - pose.tx;
  const ey = pose.py - ty;
  const ez = pose.pz - pose.tz;
  const R = Math.hypot(ex, ey, ez);
  const H = Math.hypot(ex, ez);
  if (!Number.isFinite(R) || R < 1e-6 || !Number.isFinite(H) || H < 1e-6) {
    return { valid: false, inFront: false, zDepth: NaN, sx: NaN, sy: NaN, radPx: NaN, pxPerMeter: NaN, ndcX: NaN, ndcY: NaN };
  }
  const c = ez / H;
  const s = ex / H;
  const D = ey / R;
  const F = H / R;
  const fovDeg = Number.isFinite(pose.fov) && pose.fov > 0.1 && pose.fov < 179 ? pose.fov : 35;
  const T = Math.tan((fovDeg * Math.PI) / 360);
  const X = x - pose.tx;
  const Y = y - ty;
  const Z = z - pose.tz;
  const u = c * X - s * Z;
  const v = s * X + c * Z;
  const zDepth = R - D * Y - F * v;
  const yCam = F * Y - D * v;
  if (!Number.isFinite(zDepth) || zDepth <= 0.1 || !Number.isFinite(T) || T <= 1e-6) {
    return { valid: false, inFront: false, zDepth, sx: NaN, sy: NaN, radPx: NaN, pxPerMeter: NaN, ndcX: NaN, ndcY: NaN };
  }
  const pxPerMeter = (Hpx * 0.5) / (T * zDepth);
  const sx = W * 0.5 + u * pxPerMeter;
  const sy = Hpx * 0.5 - yCam * pxPerMeter;
  const radPx = radiusMeters * pxPerMeter;
  return {
    valid: Number.isFinite(sx) && Number.isFinite(sy) && Number.isFinite(radPx),
    inFront: true,
    zDepth,
    sx,
    sy,
    radPx,
    pxPerMeter,
    ndcX: (sx / W) * 2 - 1,
    ndcY: 1 - (sy / Hpx) * 2,
  };
}

export function computeLockedContactMarkers(plan, timeline) {
  if (!plan || !timeline) return [];
  const contacts = Array.isArray(timeline.contacts) ? timeline.contacts : [];
  const firstFour = contacts.slice(0, 4);
  if (firstFour.length === 0) return [];
  const frames = Array.isArray(timeline.frames) ? timeline.frames : [];
  const hud = plan.hud || computeReviewHudReserve(plan.W, plan.Hpx);
  const allocated = [];
  const out = [];

  for (let ci = 0; ci < firstFour.length; ci++) {
    const contact = firstFour[ci];
    const startStep = clamp(Math.round(contact.step || 0), 0, Math.max(0, frames.length - 1));
    const lastById = new Map();
    const stoneX = [];
    const stoneZ = [];

    for (let fIdx = startStep; fIdx < frames.length; fIdx++) {
      const fr = frames[fIdx];
      const sts = fr && Array.isArray(fr.stones) ? fr.stones : null;
      if (!sts) continue;
      for (let k = 0; k < sts.length; k++) {
        const st = sts[k];
        if (!st || !st.active) continue;
        const prev = lastById.get(st.id);
        if (prev && prev.x === st.x && prev.z === st.z) continue;
        lastById.set(st.id, { x: st.x, z: st.z });
        stoneX.push(st.x);
        stoneZ.push(st.z);
      }
    }

    let best = null;
    for (let ri = 0; ri < MARKER_RADII.length; ri++) {
      const r = MARKER_RADII[ri];
      for (let di = 0; di < MARKER_DIRS; di++) {
        const ang = (di * Math.PI * 2) / MARKER_DIRS;
        const bx = contact.x + Math.cos(ang) * r;
        const bz = contact.z + Math.sin(ang) * r;
        if (Math.abs(bx) > MARKER_CLIP_ABS_X || bz < MARKER_CLIP_MIN_Z) continue;

        let C = Infinity;
        for (let p = 0; p < stoneX.length; p++) {
          const dist = Math.hypot(bx - stoneX[p], bz - stoneZ[p]);
          if (dist < C) C = dist;
        }
        for (let j = 0; j < firstFour.length; j++) {
          if (j === ci) continue;
          const dist = Math.hypot(bx - firstFour[j].x, bz - firstFour[j].z);
          if (dist < C) C = dist;
        }
        for (let j = 0; j < allocated.length; j++) {
          const dist = Math.hypot(bx - allocated[j].x, bz - allocated[j].z) + MARKER_ALLOC_ALLOWANCE;
          if (dist < C) C = dist;
        }

        const proj = projectPointWithPose(plan.lockPose, plan.W, plan.Hpx, bx, MARKER_Y, bz, MARKER_PROJ_RADIUS);
        const radPx = proj.valid ? proj.radPx + 2 : Infinity;
        const hidden = !proj.valid
          || proj.sx - radPx < hud.safeLeftPx
          || proj.sx + radPx > hud.safeRightPx
          || proj.sy - radPx < hud.safeTopPx
          || proj.sy + radPx > hud.safeBottomPx;
        const score = Math.min(C, 0.55)
          - 0.62 * (r - 0.46)
          - (C < MARKER_MIN_CLEARANCE_PENALTY ? 20 : 0)
          - (hidden ? 40 : 0);

        if (!best || score > best.score) {
          best = { bx, bz, C, r, hidden, score };
        }
      }
    }

    if (!best || best.hidden || best.C < MARKER_OMIT_CLEARANCE) {
      out.push({
        index: contact.index,
        step: contact.step,
        contactX: contact.x,
        contactZ: contact.z,
        x: null,
        z: null,
        clearance: best ? best.C : 0,
        radius: best ? best.r : 0,
        hidden: best ? best.hidden : true,
        score: best ? best.score : -Infinity,
        omitted: true,
      });
    } else {
      allocated.push({ x: best.bx, z: best.bz });
      out.push({
        index: contact.index,
        step: contact.step,
        contactX: contact.x,
        contactZ: contact.z,
        x: best.bx,
        z: best.bz,
        clearance: best.C,
        radius: best.r,
        hidden: false,
        score: best.score,
        omitted: false,
      });
    }
  }

  return out;
}

export function computeLockedReviewPlan(timeline, width, height) {
  const hud = computeReviewHudReserve(width, height);
  const rawBase = timeline?.focusPose || { px: 0.18, py: 6.5, pz: 1.48, tx: 0.12, ty: 0.0, tz: 0.16, fov: 35.0 };
  const base = {
    px: Number.isFinite(rawBase.px) ? rawBase.px : 0.18,
    py: Number.isFinite(rawBase.py) ? rawBase.py : 6.5,
    pz: Number.isFinite(rawBase.pz) ? rawBase.pz : 1.48,
    tx: Number.isFinite(rawBase.tx) ? rawBase.tx : 0.12,
    ty: Number.isFinite(rawBase.ty) ? rawBase.ty : 0.0,
    tz: Number.isFinite(rawBase.tz) ? rawBase.tz : 0.16,
    fov: Number.isFinite(rawBase.fov) && rawBase.fov > 0.1 && rawBase.fov < 179 ? rawBase.fov : 35.0,
  };
  const contacts = Array.isArray(timeline?.contacts) ? timeline.contacts : [];
  const exits = Array.isArray(timeline?.exits) ? timeline.exits : [];
  const totalSteps = Math.max(0, Math.round(timeline?.totalSteps || 0));
  const L = contacts.length > 0
    ? clamp(Math.round(contacts[0].step), 0, totalSteps)
    : (exits.length > 0 ? clamp(Math.round(exits[0].step), 0, totalSteps) : totalSteps);

  const cx = base.px;
  const cy = base.py;
  const cz = base.pz;
  const tx = base.tx;
  const ty = base.ty;
  const tz = base.tz;
  const ex = cx - tx;
  const ey = cy - ty;
  const ez = cz - tz;
  const R = Math.hypot(ex, ey, ez);
  const H = Math.hypot(ex, ez);
  const baseT = Math.tan((base.fov * Math.PI) / 360);

  const fallbackPlan = (reason) => {
    const plan = {
      W: hud.W,
      Hpx: hud.Hpx,
      hud,
      L,
      fitted: false,
      fallbackReason: reason,
      c: 1,
      s: 0,
      D: 1,
      F: 0,
      R: Math.max(1e-3, R),
      H: Math.max(1e-3, H),
      d: Math.max(1e-3, R),
      baseFov: base.fov,
      lockT: baseT,
      lockFov: base.fov,
      lockVMax: 1.5,
      lockVMin: -1.5,
      side: 0,
      along: 0,
      lockPose: { ...base },
      bounds: null,
      contactMarkers: [],
    };
    plan.contactMarkers = computeLockedContactMarkers(plan, timeline);
    return plan;
  };

  if (!Number.isFinite(R) || R < 1e-6 || !Number.isFinite(H) || H < 1e-6 || cy <= 1e-6) {
    return fallbackPlan('degenerate_base');
  }

  const c = ez / H;
  const s = ex / H;
  const D = ey / R;
  const F = H / R;
  const minSampleStep = L - 20;

  let uLo = Infinity;
  let uHi = -Infinity;
  let vLo = Infinity;
  let vHi = -Infinity;
  let sampleCount = 0;

  const includePoint = (x, z) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const X = x - tx;
    const Z = z - tz;
    const u = c * X - s * Z;
    const v = s * X + c * Z;
    if (u < uLo) uLo = u;
    if (u > uHi) uHi = u;
    if (v < vLo) vLo = v;
    if (v > vHi) vHi = v;
    sampleCount += 1;
  };

  const trailsObj = timeline?.trails || {};
  for (const info of Object.values(trailsObj)) {
    const pts = info && Array.isArray(info.pts) ? info.pts : null;
    if (!pts) continue;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p && p.step >= minSampleStep) includePoint(p.x, p.z);
    }
  }

  const frames = Array.isArray(timeline?.frames) ? timeline.frames : [];
  const shooterId = timeline?.record?.shotMeta?.shooterId;
  if (frames.length > 0 && shooterId != null) {
    const lockFrame = frames[clamp(L, 0, frames.length - 1)];
    const sh = lockFrame && Array.isArray(lockFrame.stones)
      ? lockFrame.stones.find((st) => st.id === shooterId && st.active)
      : null;
    if (sh) includePoint(sh.x, sh.z);
  }

  if (sampleCount === 0 || !Number.isFinite(uLo) || !Number.isFinite(vLo)) {
    return fallbackPlan('no_samples');
  }

  const P = FIT_PAD_M;
  const h = FIT_HEIGHT_M;
  const d = R - D * h;
  if (!Number.isFinite(d) || d <= 0.25) {
    return fallbackPlan('degenerate_depth');
  }

  let T = baseT;
  let fitted = false;
  let side = 0;
  let along = 0;
  let lockT = baseT;
  let lockVMax = 1.5;
  let lockVMin = -1.5;

  for (let attempt = 0; attempt <= MAX_FIT_ATTEMPTS; attempt++) {
    const denomBot = D + 2 * T * hud.b * F;
    const denomTop = D - 2 * T * hud.a * F;
    if (denomBot > 1e-4 && denomTop > 1e-4) {
      const vMax = (2 * T * hud.b * d - P + F * h) / denomBot;
      const vMin = (-2 * T * hud.a * d + P + F * h) / denomTop;
      if (Number.isFinite(vMax) && Number.isFinite(vMin) && vMax > vMin) {
        const alongLo = vHi - vMax;
        const alongHi = vLo - vMin;
        if (alongLo <= alongHi) {
          const candAlong = clamp(0, alongLo, alongHi);
          const zFront = d - F * (vHi - candAlong);
          if (Number.isFinite(zFront) && zFront > 0.25) {
            const span = 2 * T * zFront;
            const sideLo = uHi + P - span * hud.r;
            const sideHi = uLo - P + span * hud.l;
            if (sideLo <= sideHi && Number.isFinite(sideLo) && Number.isFinite(sideHi)) {
              along = candAlong;
              side = clamp(0, sideLo, sideHi);
              lockT = T;
              lockVMax = vMax;
              lockVMin = vMin;
              fitted = true;
              break;
            }
          }
        }
      }
    }
    T *= FIT_GROW_FACTOR;
  }

  if (!fitted) {
    return fallbackPlan('fit_exceeded');
  }

  const dx = c * side + s * along;
  const dz = -s * side + c * along;
  const lockFov = (2 * Math.atan(lockT) * 180) / Math.PI;
  const lockPose = {
    px: cx + dx,
    py: cy,
    pz: cz + dz,
    tx: tx + dx,
    ty,
    tz: tz + dz,
    fov: lockFov,
  };

  if (
    !Number.isFinite(lockPose.px) || !Number.isFinite(lockPose.py) || !Number.isFinite(lockPose.pz)
    || !Number.isFinite(lockPose.tx) || !Number.isFinite(lockPose.tz)
    || !Number.isFinite(lockPose.fov) || lockPose.fov <= 1 || lockPose.fov >= 175
  ) {
    return fallbackPlan('non_finite_pose');
  }

  const plan = {
    W: hud.W,
    Hpx: hud.Hpx,
    hud,
    L,
    fitted: true,
    fallbackReason: null,
    c,
    s,
    D,
    F,
    R,
    H,
    d,
    baseFov: base.fov,
    lockT,
    lockFov,
    lockVMax,
    lockVMin,
    side,
    along,
    lockPose,
    bounds: { uLo, uHi, vLo, vHi, sampleCount },
    contactMarkers: [],
  };
  plan.contactMarkers = computeLockedContactMarkers(plan, timeline);
  return plan;
}

export function computeReviewCameraPose(plan, timeline, step) {
  if (!plan || !plan.lockPose) return null;
  const lp = plan.lockPose;
  const totalSteps = Math.max(0, Math.round(timeline?.totalSteps || 0));
  const sInt = clamp(Math.round(Number.isFinite(step) ? step : 0), 0, totalSteps);
  if (!plan.fitted || sInt >= plan.L) {
    return { ...lp };
  }
  const frames = Array.isArray(timeline?.frames) ? timeline.frames : [];
  const fr = frames[sInt];
  const shooterId = timeline?.record?.shotMeta?.shooterId;
  const sh = fr && Array.isArray(fr.stones) && shooterId != null
    ? fr.stones.find((st) => st.id === shooterId && st.active)
    : null;
  if (!sh) return { ...lp };

  const { c, s, F, d, lockT, lockVMax, lockVMin, hud } = plan;
  const P = FIT_PAD_M;
  const X = sh.x - lp.tx;
  const Z = sh.z - lp.tz;
  const u = c * X - s * Z;
  const v = s * X + c * Z;
  const gap = plan.L - sInt;
  const q = smoothstep01(gap / 20);
  const g = smoothstep01(gap / 155);

  const shift = softExcess(v - lockVMax) - softExcess(lockVMin - v);
  const width = 2 * lockT * Math.max(0.25, d - F * (v - shift));
  const sideMin = softExcess(u + P - width * hud.r) - softExcess(P - u - width * hud.l);
  const lead = softExcess(v - Math.min(0.53 * lockVMax, 1.3)) - softExcess(0.62 * lockVMin - v);
  const pan = softExcess(u + P - 0.68 * width * hud.r) - softExcess(P - u - 0.62 * width * hud.l);

  const interpSide = sideMin + (pan - sideMin) * g;
  const interpAlong = shift + (lead - shift) * g;
  const M = Math.hypot(interpSide, interpAlong);
  const extraSide = q * interpSide;
  const extraAlong = q * interpAlong;
  const stepT = lockT * (1 + clamp(TAN_35 / lockT - 1, 0, 0.28) * smoothstep01(M / 8) * q);
  const stepFov = (2 * Math.atan(stepT) * 180) / Math.PI;
  const dx = c * extraSide + s * extraAlong;
  const dz = -s * extraSide + c * extraAlong;
  const out = {
    px: lp.px + dx,
    py: lp.py,
    pz: lp.pz + dz,
    tx: lp.tx + dx,
    ty: lp.ty,
    tz: lp.tz + dz,
    fov: stepFov,
  };
  if (
    !Number.isFinite(out.px) || !Number.isFinite(out.py) || !Number.isFinite(out.pz)
    || !Number.isFinite(out.tx) || !Number.isFinite(out.tz)
    || !Number.isFinite(out.fov) || out.fov <= 1 || out.fov >= 175
  ) {
    return { ...lp };
  }
  return out;
}

export { STONE_RADIUS_FALLBACK };
