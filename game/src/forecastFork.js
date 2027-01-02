// Forecast fork helper: trims overlapping stems so the alternate brushing branch only
// draws after meaningful divergence, and gates visibility honestly on active last-rock play.

export const FORK_MIN_SEPARATION_M = 0.17;
export const FORK_DIVERGE_M = 0.045;

function nearestDistOnPath(primaryPath, pt, stepIdxHint) {
  if (!primaryPath || !primaryPath.length) return Infinity;
  if (Number.isFinite(pt.step)) {
    const start = Math.max(0, Math.min(primaryPath.length - 1, stepIdxHint));
    for (let i = start; i < primaryPath.length; i++) {
      const p = primaryPath[i];
      if (p.step === pt.step) return Math.hypot(pt.x - p.x, pt.z - p.z);
      if (p.step > pt.step) break;
    }
  }
  let best = Infinity;
  for (let i = 0; i < primaryPath.length; i++) {
    const p = primaryPath[i];
    const d = Math.hypot(pt.x - p.x, pt.z - p.z);
    if (d < best) best = d;
  }
  return best;
}

export function trimDivergentTail(primaryPath, altPath, minSep = FORK_DIVERGE_M) {
  if (!primaryPath || primaryPath.length < 2 || !altPath || altPath.length < 2) return null;
  let divIdx = -1;
  let hint = 0;
  for (let i = 0; i < altPath.length; i++) {
    const pt = altPath[i];
    if (Number.isFinite(pt.step)) {
      while (hint < primaryPath.length - 1 && primaryPath[hint].step < pt.step) hint++;
    }
    const d = nearestDistOnPath(primaryPath, pt, hint);
    if (d >= minSep) {
      divIdx = i;
      break;
    }
  }
  if (divIdx < 0) return null;
  // Step back one sample to anchor cleanly onto the primary trunk without doubling the stem.
  const anchorIdx = Math.max(0, divIdx - 1);
  const tail = altPath.slice(anchorIdx);
  return tail.length >= 2 ? tail : null;
}

export function buildForkVisualData({
  enabled,
  isFinal,
  isHuman,
  collided,
  shooterInactive,
  relPath,
  relEnd,
  holdPath,
  holdEnd,
}) {
  if (
    !enabled ||
    !isFinal ||
    !isHuman ||
    collided ||
    shooterInactive ||
    !relEnd?.active ||
    !holdEnd?.active ||
    !relPath ||
    relPath.length < 2 ||
    !holdPath ||
    holdPath.length < 2
  ) {
    return { showAlt: false, altPath: null, altEnd: null, sepMeters: 0 };
  }
  const sepMeters = Math.hypot(holdEnd.x - relEnd.x, holdEnd.z - relEnd.z);
  if (sepMeters < FORK_MIN_SEPARATION_M) {
    return { showAlt: false, altPath: null, altEnd: null, sepMeters };
  }
  const altPath = trimDivergentTail(relPath, holdPath, FORK_DIVERGE_M);
  return {
    showAlt: Boolean(altPath && altPath.length >= 2),
    altPath,
    altEnd: holdEnd,
    sepMeters,
  };
}
