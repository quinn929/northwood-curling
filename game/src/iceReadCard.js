// Live ICE READ instrument: compares identical sweep forecast on fresh vs polished worn ice,
// surfaces honest resting-point shift without conflating with counting margin, and toggles
// between top-down Ice Read and Club Angle cameras without altering parked aim.

export function createIceReadCard(hudRoot, { onToggleView } = {}) {
  const card = document.createElement('div');
  card.id = 'nw-ice-read-card';
  card.className = 'nw-ice-read';
  card.style.display = 'none';
  card.innerHTML = `
    <div class="nw-ir-head">
      <span class="nw-ir-title">ICE MEMORY</span>
      <span class="nw-ir-tag">SAME SWEEP · 2.3–3.5 s</span>
    </div>
    <div class="nw-ir-rows">
      <div class="nw-ir-row">
        <span class="nw-ir-swatch fresh" aria-hidden="true"></span>
        <span class="nw-ir-lbl fresh">FRESH</span>
        <span class="nw-ir-val" id="nw-ir-fresh-val">—</span>
      </div>
      <div class="nw-ir-row">
        <span class="nw-ir-swatch worn" aria-hidden="true"></span>
        <span class="nw-ir-lbl worn">WORN</span>
        <span class="nw-ir-val" id="nw-ir-worn-val">—</span>
      </div>
    </div>
    <div class="nw-ir-shift">
      <div class="nw-ir-cm" id="nw-ir-shift-val">—</div>
      <div class="nw-ir-sub">RESTING POINT SHIFT</div>
    </div>
    <button class="nw-btn nw-ir-view-btn" id="nw-ice-read-view-btn" type="button">VIEW: ICE READ</button>
  `;
  hudRoot.appendChild(card);

  const elFresh = card.querySelector('#nw-ir-fresh-val');
  const elWorn = card.querySelector('#nw-ir-worn-val');
  const elShift = card.querySelector('#nw-ir-shift-val');
  const elBtn = card.querySelector('#nw-ice-read-view-btn');
  elBtn.addEventListener('click', () => onToggleView?.());

  let lastKey = '';

  function formatBranch(outcome, fallbackFinish) {
    if (outcome?.label) return { text: outcome.short || outcome.label, kind: outcome.kind || 'tie', hasScore: Boolean(outcome.short) };
    return { text: fallbackFinish || '—', kind: 'tie', hasScore: false };
  }

  function sizeClass(text, bothShortScores) {
    if (bothShortScores) return 'short';
    if ((text || '').length <= 10) return 'med';
    return 'wide';
  }

  function update(data) {
    if (!data || !data.visible || !data.compare) {
      if (lastKey !== 'HIDDEN') {
        lastKey = 'HIDDEN';
        card.style.display = 'none';
      }
      return;
    }
    const cmp = data.compare;
    const f = formatBranch(cmp.fresh, cmp.freshFinish);
    const w = formatBranch(cmp.worn, cmp.wornFinish);
    const bothShortScores = f.hasScore && w.hasScore && f.text.length <= 5 && w.text.length <= 5;
    const fSize = sizeClass(f.text, bothShortScores);
    const wSize = sizeClass(w.text, bothShortScores);
    const shiftText = cmp.deltaCm != null && Number.isFinite(cmp.deltaCm)
      ? `${cmp.deltaCm.toFixed(1)} cm`
      : 'OUT / NO REST';
    const isClub = data.cameraMode === 'club_angle';
    const isTop = data.cameraMode === 'ice_read';
    const btnText = isClub ? 'VIEW: TOP-DOWN' : isTop ? 'VIEW: CLUB ANGLE' : 'VIEW: ICE READ';
    const key = [f.text, f.kind, fSize, w.text, w.kind, wSize, shiftText, +isClub, btnText].join('|');
    if (key === lastKey) return;
    lastKey = key;
    card.style.display = 'flex';
    card.classList.toggle('side-left', isClub);
    elFresh.textContent = f.text;
    elFresh.className = `nw-ir-val ${f.kind} ${fSize}`;
    elWorn.textContent = w.text;
    elWorn.className = `nw-ir-val ${w.kind} ${wSize}`;
    elShift.textContent = shiftText;
    elShift.classList.toggle('none', cmp.deltaCm == null);
    elShift.classList.toggle('long', cmp.deltaCm != null && shiftText.length > 8);
    elBtn.textContent = btnText;
  }

  return { update, element: card };
}
