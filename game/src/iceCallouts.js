// World-linked broadcast callouts: two reusable SVG groups anchored on fixed outer
// rails with leader lines pointing to exact simulation/caliper world coordinates.
// Strictly pointer-events:none, zero focusable elements, zero per-frame allocations,
// and conservative suppression over stones, players, HUD panels, or crossing leaders.

import { SHEET, STONE } from './config.js';
import { projectPointWithPose } from './reviewFraming.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BOX_W = 162;
const BOX_H = 48;
const MIN_VIEW_W = 1100;
const MIN_VIEW_H = 670;
const MIN_ANCHOR_SEP_PX = 65;
const HUD_PANEL_GAP_PX = 9;
const HUD_LEADER_GAP_PX = 6;
const STONE_PANEL_GAP_PX = 35;
const STONE_LEADER_GAP_PX = 26;
const PLAYER_PANEL_GAP_PX = 34;
const PLAYER_LEADER_GAP_PX = 26;
const LEADER_CROSS_GAP_PX = 8;
const MAX_LEADER_RATIO_W = 0.40;
const MIN_LEADER_PX = 14;
const PLAYER_SAMPLE_YS = [0.0, 0.5, 1.0, 1.5];

const THEME_HEX = {
  cyan: '#55eaff',
  lilac: '#e7baff',
  red: '#ff7869',
  gold: '#ffcf53',
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function pointToSegDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function pointToRectDist(px, py, r) {
  const cx = clamp(px, r.left, r.right);
  const cy = clamp(py, r.top, r.bottom);
  return Math.hypot(px - cx, py - cy);
}

function rectToRectDist(a, b) {
  const dx = Math.max(a.left - b.right, b.left - a.right, 0);
  const dy = Math.max(a.top - b.bottom, b.top - a.bottom, 0);
  return Math.hypot(dx, dy);
}

function segCrossesOrNear(a, b) {
  const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const onSeg = (ax, ay, bx, by, cx, cy) =>
    Math.min(ax, bx) - 1e-6 <= cx && cx <= Math.max(ax, bx) + 1e-6
    && Math.min(ay, by) - 1e-6 <= cy && cy <= Math.max(ay, by) + 1e-6;
  const o1 = orient(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
  const o2 = orient(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  const o3 = orient(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
  const o4 = orient(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) {
    return 0;
  }
  if (Math.abs(o1) < 1e-6 && onSeg(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1)) return 0;
  if (Math.abs(o2) < 1e-6 && onSeg(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2)) return 0;
  if (Math.abs(o3) < 1e-6 && onSeg(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1)) return 0;
  if (Math.abs(o4) < 1e-6 && onSeg(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2)) return 0;
  return Math.min(
    pointToSegDist(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2),
    pointToSegDist(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2),
    pointToSegDist(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2),
    pointToSegDist(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2)
  );
}

function segIntersectsRect(s, r) {
  if (s.x1 >= r.left && s.x1 <= r.right && s.y1 >= r.top && s.y1 <= r.bottom) return true;
  if (s.x2 >= r.left && s.x2 <= r.right && s.y2 >= r.top && s.y2 <= r.bottom) return true;
  const edges = [
    { x1: r.left, y1: r.top, x2: r.right, y2: r.top },
    { x1: r.right, y1: r.top, x2: r.right, y2: r.bottom },
    { x1: r.right, y1: r.bottom, x2: r.left, y2: r.bottom },
    { x1: r.left, y1: r.bottom, x2: r.left, y2: r.top },
  ];
  for (let i = 0; i < edges.length; i++) {
    if (segCrossesOrNear(s, edges[i]) === 0) return true;
  }
  return false;
}

function segToRectDist(s, r) {
  if (segIntersectsRect(s, r)) return 0;
  const corners = [
    [r.left, r.top],
    [r.right, r.top],
    [r.right, r.bottom],
    [r.left, r.bottom],
  ];
  let best = Math.min(pointToRectDist(s.x1, s.y1, r), pointToRectDist(s.x2, s.y2, r));
  for (let i = 0; i < 4; i++) {
    const d = pointToSegDist(corners[i][0], corners[i][1], s.x1, s.y1, s.x2, s.y2);
    if (d < best) best = d;
  }
  return best;
}

function pickCaptionSize(txt) {
  const n = (txt || '').length;
  if (n > 8) return 12.5;
  if (n > 6) return 14.5;
  return 15.5;
}

function pickValueSize(txt, isDistance) {
  const n = (txt || '').length;
  if (isDistance) return n <= 7 ? 21.5 : 17;
  if (n <= 4) return 28.5;
  if (n <= 6) return 24;
  return 18;
}

export function solveIceCallouts({
  kind,
  items,
  viewport,
  cameraMode = '',
  pose = null,
  project = null,
  stones = [],
  players = [],
  hudRects = [],
}) {
  const fail = (reason) => ({ visible: false, reason, kind: kind || null, slots: [] });
  if (!kind || !Array.isArray(items) || items.length !== 2) return fail('invalid_input');
  const W = viewport?.width;
  const H = viewport?.height;
  if (!Number.isFinite(W) || !Number.isFinite(H) || W < MIN_VIEW_W || H < MIN_VIEW_H) {
    return fail('small_viewport');
  }
  const projectFn = typeof project === 'function'
    ? project
    : (pose ? (x, y, z, rad = 0) => projectPointWithPose(pose, W, H, x, y, z, rad) : null);
  if (!projectFn) return fail('no_projector');

  const projItems = [];
  for (let i = 0; i < 2; i++) {
    const it = items[i];
    const wa = it?.worldAnchor;
    if (!wa || !Number.isFinite(wa.x) || !Number.isFinite(wa.z)) return fail('invalid_anchor');
    if (Math.abs(wa.x) > SHEET.HALF_W + 0.15 || wa.z < SHEET.BACKBOARD_Z || wa.z > SHEET.RELEASE_Z + 0.5) {
      return fail('anchor_out_of_sheet');
    }
    const ay = Number.isFinite(wa.y) ? wa.y : 0.018;
    const p = projectFn(wa.x, ay, wa.z, STONE.RADIUS);
    if (!p || !p.valid || !p.inFront) return fail('anchor_off_camera');
    if (p.sx < 12 || p.sx > W - 12 || p.sy < 12 || p.sy > H - 12) return fail('anchor_near_edge');
    projItems.push({ item: it, anchor: { x: wa.x, y: ay, z: wa.z }, proj: p });
  }

  const sep = Math.hypot(projItems[0].proj.sx - projItems[1].proj.sx, projItems[0].proj.sy - projItems[1].proj.sy);
  if (sep < MIN_ANCHOR_SEP_PX) return fail('too_close');

  // Fixed outer rail geometry (zero per-frame free-placement searching)
  let railCx = 0;
  let railCys = [0, 0];
  if (kind === 'fork') {
    railCx = 0.854 * W;
    railCys = [0.448 * H, 0.662 * H];
  } else if (kind === 'ice_read') {
    if (cameraMode === 'ice_read') railCx = Math.min(0.699 * W, W - 358);
    else if (cameraMode === 'club_angle') railCx = 0.845 * W;
    else return fail('unsupported_camera');
    // Assign higher anchor (smaller sy) to upper rail slot so leaders never cross
    railCys = projItems[0].proj.sy <= projItems[1].proj.sy
      ? [0.235 * H, 0.640 * H]
      : [0.640 * H, 0.235 * H];
  } else if (kind === 'caliper') {
    railCx = 0.205 * W;
    railCys = projItems[0].proj.sy <= projItems[1].proj.sy
      ? [0.244 * H, 0.447 * H]
      : [0.447 * H, 0.244 * H];
  } else {
    return fail('unknown_kind');
  }

  const slots = [];
  for (let i = 0; i < 2; i++) {
    const { item, anchor, proj } = projItems[i];
    const cy = railCys[i];
    const panel = {
      left: railCx - BOX_W * 0.5,
      right: railCx + BOX_W * 0.5,
      top: cy - BOX_H * 0.5,
      bottom: cy + BOX_H * 0.5,
      cx: railCx,
      cy,
      width: BOX_W,
      height: BOX_H,
    };
    if (panel.left < 10 || panel.right > W - 10 || panel.top < 10 || panel.bottom > H - 10) {
      return fail('panel_off_viewport');
    }

    const isRightRail = railCx > proj.sx;
    let attachX;
    if (isRightRail) {
      if (panel.left <= proj.sx + 10) return fail('wrong_facing');
      attachX = panel.left;
    } else {
      if (panel.right >= proj.sx - 10) return fail('wrong_facing');
      attachX = panel.right;
    }
    const attachY = cy;
    const rawDx = attachX - proj.sx;
    const rawDy = attachY - proj.sy;
    const rawLen = Math.hypot(rawDx, rawDy);
    if (rawLen <= 1e-4) return fail('zero_leader');
    const ux = rawDx / rawLen;
    const uy = rawDy / rawLen;
    const insetPx = clamp(proj.radPx * 1.08, 16, 36);
    const startX = proj.sx + ux * insetPx;
    const startY = proj.sy + uy * insetPx;
    const leaderLen = Math.hypot(attachX - startX, attachY - startY);
    if ((attachX - startX) * ux + (attachY - startY) * uy <= 0) return fail('wrong_facing');
    if (leaderLen < MIN_LEADER_PX) return fail('leader_too_short');
    if (leaderLen > MAX_LEADER_RATIO_W * W) return fail('leader_too_long');

    const leader = { x1: startX, y1: startY, x2: attachX, y2: attachY, len: leaderLen };
    slots.push({
      caption: String(item.caption || ''),
      value: String(item.value || ''),
      theme: THEME_HEX[item.theme] ? item.theme : 'cyan',
      accentHex: THEME_HEX[item.theme] || THEME_HEX.cyan,
      dashed: Boolean(item.dashed),
      isDistance: Boolean(item.isDistance),
      captionFontSize: pickCaptionSize(item.caption),
      valueFontSize: pickValueSize(item.value, Boolean(item.isDistance)),
      anchor,
      anchorPx: { sx: proj.sx, sy: proj.sy, radPx: proj.radPx },
      panel,
      leader,
    });
  }

  // Reject crossing or near-touching leader lines
  if (segCrossesOrNear(slots[0].leader, slots[1].leader) < LEADER_CROSS_GAP_PX) {
    return fail('leaders_cross');
  }

  // Obstacle checks: HUD panels, stones & opposing anchor, visible players (0..1.5m)
  const cleanHud = Array.isArray(hudRects) ? hudRects : [];
  for (let i = 0; i < 2; i++) {
    const sl = slots[i];
    for (let h = 0; h < cleanHud.length; h++) {
      const hr = cleanHud[h];
      if (!hr || hr.right <= hr.left || hr.bottom <= hr.top) continue;
      if (rectToRectDist(sl.panel, hr) < HUD_PANEL_GAP_PX) return fail('hud_panel_overlap');
      if (segToRectDist(sl.leader, hr) < HUD_LEADER_GAP_PX) return fail('hud_leader_overlap');
    }
  }

  const activeStones = Array.isArray(stones) ? stones : [];
  for (let i = 0; i < 2; i++) {
    const sl = slots[i];
    const other = slots[1 - i];
    // Opposing anchor obstacle check
    if (pointToRectDist(other.anchorPx.sx, other.anchorPx.sy, sl.panel) < Math.max(STONE_PANEL_GAP_PX, other.anchorPx.radPx + 8)) {
      return fail('anchor_panel_overlap');
    }
    if (pointToSegDist(other.anchorPx.sx, other.anchorPx.sy, sl.leader.x1, sl.leader.y1, sl.leader.x2, sl.leader.y2) < Math.max(STONE_LEADER_GAP_PX, other.anchorPx.radPx + 4)) {
      return fail('anchor_leader_overlap');
    }
    for (let s = 0; s < activeStones.length; s++) {
      const st = activeStones[s];
      if (!st || st.active === false) continue;
      const sp = projectFn(st.x, 0.06, st.z, STONE.RADIUS);
      if (!sp || !sp.valid || !sp.inFront) continue;
      if (pointToRectDist(sp.sx, sp.sy, sl.panel) < Math.max(STONE_PANEL_GAP_PX, sp.radPx + 8)) {
        return fail('stone_panel_overlap');
      }
      const isOwnAnchor = Math.hypot(st.x - sl.anchor.x, st.z - sl.anchor.z) < 0.05;
      if (!isOwnAnchor) {
        if (pointToSegDist(sp.sx, sp.sy, sl.leader.x1, sl.leader.y1, sl.leader.x2, sl.leader.y2) < Math.max(STONE_LEADER_GAP_PX, sp.radPx + 4)) {
          return fail('stone_leader_overlap');
        }
      }
    }
  }

  const visPlayers = Array.isArray(players) ? players : [];
  for (let pIdx = 0; pIdx < visPlayers.length; pIdx++) {
    const pl = visPlayers[pIdx];
    if (!pl || !Number.isFinite(pl.x) || !Number.isFinite(pl.z)) continue;
    for (let yIdx = 0; yIdx < PLAYER_SAMPLE_YS.length; yIdx++) {
      const pp = projectFn(pl.x, PLAYER_SAMPLE_YS[yIdx], pl.z, 0.14);
      if (!pp || !pp.valid || !pp.inFront) continue;
      for (let i = 0; i < 2; i++) {
        const sl = slots[i];
        if (pointToRectDist(pp.sx, pp.sy, sl.panel) < PLAYER_PANEL_GAP_PX) return fail('player_panel_overlap');
        if (pointToSegDist(pp.sx, pp.sy, sl.leader.x1, sl.leader.y1, sl.leader.x2, sl.leader.y2) < PLAYER_LEADER_GAP_PX) {
          return fail('player_leader_overlap');
        }
      }
    }
  }

  return { visible: true, reason: 'ok', kind, slots };
}

function makeSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

export function createIceCallouts(hostRoot) {
  const svg = makeSvgEl('svg', {
    id: 'nw-ice-callouts',
    class: 'nw-ice-callouts',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  svg.style.display = 'none';
  const hudEl = hostRoot.querySelector('#hud');
  if (hudEl) hostRoot.insertBefore(svg, hudEl);
  else hostRoot.appendChild(svg);

  const slotNodes = [0, 1].map(() => {
    const g = makeSvgEl('g');
    const leaderOutline = makeSvgEl('line', {
      stroke: '#071417',
      'stroke-width': '4.5',
      'stroke-linecap': 'round',
      opacity: '0.88',
    });
    const leaderCore = makeSvgEl('line', {
      'stroke-width': '2',
      'stroke-linecap': 'round',
    });
    const dotOutline = makeSvgEl('circle', { r: '5.5', fill: '#071417', opacity: '0.9' });
    const dotCore = makeSvgEl('circle', { r: '4' });
    const outerKey = makeSvgEl('rect', {
      rx: '11',
      ry: '11',
      fill: '#071417',
      opacity: '0.9',
    });
    const innerBox = makeSvgEl('rect', {
      rx: '11',
      ry: '11',
      fill: '#11272a',
      'stroke-width': '2',
      opacity: '0.97',
    });
    const captionEl = makeSvgEl('text', {
      'font-weight': '800',
      'letter-spacing': '0.5',
      'dominant-baseline': 'central',
      'font-family': '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
    });
    const valueEl = makeSvgEl('text', {
      fill: '#ffffff',
      'font-weight': '900',
      'text-anchor': 'end',
      'dominant-baseline': 'central',
      'font-family': '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
    });
    g.append(leaderOutline, leaderCore, dotOutline, dotCore, outerKey, innerBox, captionEl, valueEl);
    svg.appendChild(g);
    return { g, leaderOutline, leaderCore, dotOutline, dotCore, outerKey, innerBox, captionEl, valueEl };
  });

  let lastState = { visible: false, reason: 'init', kind: null, slots: [] };
  let lastKey = 'HIDDEN';

  function hide(reason = 'hidden') {
    lastState = { visible: false, reason, kind: null, slots: [] };
    if (lastKey !== 'HIDDEN') {
      lastKey = 'HIDDEN';
      svg.style.display = 'none';
    }
  }

  function update(input) {
    const res = solveIceCallouts(input);
    if (!res.visible) {
      hide(res.reason);
      return res;
    }
    const { width: W, height: H } = input.viewport;
    const key = [
      res.kind,
      Math.round(W),
      Math.round(H),
      ...res.slots.map((s) => [
        s.caption,
        s.value,
        s.theme,
        +s.dashed,
        s.panel.left.toFixed(1),
        s.panel.top.toFixed(1),
        s.leader.x1.toFixed(1),
        s.leader.y1.toFixed(1),
        s.leader.x2.toFixed(1),
        s.leader.y2.toFixed(1),
      ].join(',')),
    ].join('|');
    lastState = res;
    if (key === lastKey) return res;
    lastKey = key;

    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.display = 'block';
    for (let i = 0; i < 2; i++) {
      const s = res.slots[i];
      const n = slotNodes[i];
      const dash = s.dashed ? '6 5' : '';
      n.leaderOutline.setAttribute('x1', s.leader.x1.toFixed(1));
      n.leaderOutline.setAttribute('y1', s.leader.y1.toFixed(1));
      n.leaderOutline.setAttribute('x2', s.leader.x2.toFixed(1));
      n.leaderOutline.setAttribute('y2', s.leader.y2.toFixed(1));
      n.leaderCore.setAttribute('x1', s.leader.x1.toFixed(1));
      n.leaderCore.setAttribute('y1', s.leader.y1.toFixed(1));
      n.leaderCore.setAttribute('x2', s.leader.x2.toFixed(1));
      n.leaderCore.setAttribute('y2', s.leader.y2.toFixed(1));
      n.leaderCore.setAttribute('stroke', s.accentHex);
      if (dash) {
        n.leaderOutline.setAttribute('stroke-dasharray', dash);
        n.leaderCore.setAttribute('stroke-dasharray', dash);
      } else {
        n.leaderOutline.removeAttribute('stroke-dasharray');
        n.leaderCore.removeAttribute('stroke-dasharray');
      }

      n.dotOutline.setAttribute('cx', s.leader.x1.toFixed(1));
      n.dotOutline.setAttribute('cy', s.leader.y1.toFixed(1));
      n.dotCore.setAttribute('cx', s.leader.x1.toFixed(1));
      n.dotCore.setAttribute('cy', s.leader.y1.toFixed(1));
      n.dotCore.setAttribute('fill', s.accentHex);

      n.outerKey.setAttribute('x', (s.panel.left - 1.5).toFixed(1));
      n.outerKey.setAttribute('y', (s.panel.top - 1.5).toFixed(1));
      n.outerKey.setAttribute('width', (s.panel.width + 3).toFixed(1));
      n.outerKey.setAttribute('height', (s.panel.height + 3).toFixed(1));

      n.innerBox.setAttribute('x', s.panel.left.toFixed(1));
      n.innerBox.setAttribute('y', s.panel.top.toFixed(1));
      n.innerBox.setAttribute('width', s.panel.width.toFixed(1));
      n.innerBox.setAttribute('height', s.panel.height.toFixed(1));
      n.innerBox.setAttribute('stroke', s.accentHex);
      if (dash) n.innerBox.setAttribute('stroke-dasharray', '6 5');
      else n.innerBox.removeAttribute('stroke-dasharray');

      n.captionEl.setAttribute('x', (s.panel.left + 12).toFixed(1));
      n.captionEl.setAttribute('y', s.panel.cy.toFixed(1));
      n.captionEl.setAttribute('font-size', String(s.captionFontSize));
      n.captionEl.setAttribute('fill', s.accentHex);
      n.captionEl.textContent = s.caption;

      n.valueEl.setAttribute('x', (s.panel.right - 12).toFixed(1));
      n.valueEl.setAttribute('y', (s.panel.cy + 0.5).toFixed(1));
      n.valueEl.setAttribute('font-size', String(s.valueFontSize));
      n.valueEl.textContent = s.value;
    }
    return res;
  }

  return {
    hide,
    update,
    element: svg,
    getState: () => ({
      visible: lastState.visible,
      reason: lastState.reason,
      kind: lastState.kind,
      slots: lastState.slots.map((s) => ({
        caption: s.caption,
        value: s.value,
        theme: s.theme,
        accentHex: s.accentHex,
        dashed: s.dashed,
        isDistance: s.isDistance,
        panel: { ...s.panel },
        leader: { ...s.leader },
        anchor: { ...s.anchor },
        anchorPx: { ...s.anchorPx },
      })),
    }),
  };
}
