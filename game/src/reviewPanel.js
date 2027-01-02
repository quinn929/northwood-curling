// Film-room Shot Review side panel: desktop-only vertical card displaying strictly verified
// evidence up to the current replay step (delivery vs keyed normal impact speeds, slow-mo
// rate, and no future hits or premature victory claims). Hidden on small screens cleanly.

export function createReviewPanel(hudRoot) {
  const card = document.createElement('div');
  card.id = 'nw-film-card';
  card.className = 'nw-film-card';
  card.style.display = 'none';
  card.innerHTML = `
    <div class="nw-film-top">
      <span class="nw-film-kicker" id="nw-film-kicker">SHOT REVIEW</span>
      <span class="nw-film-rate" id="nw-film-rate" style="display:none;">¼×</span>
    </div>
    <div class="nw-film-heading" id="nw-film-heading">SHOT REVIEW</div>
    <div class="nw-film-del">
      <span class="nw-film-dl">DELIVERY</span>
      <span class="nw-film-dv" id="nw-film-del">—</span>
    </div>
    <div class="nw-film-hits" id="nw-film-hits"></div>
    <div class="nw-film-foot" id="nw-film-foot"></div>
  `;
  hudRoot.appendChild(card);

  const elKicker = card.querySelector('#nw-film-kicker');
  const elRate = card.querySelector('#nw-film-rate');
  const elHeading = card.querySelector('#nw-film-heading');
  const elDel = card.querySelector('#nw-film-del');
  const elHits = card.querySelector('#nw-film-hits');
  const elFoot = card.querySelector('#nw-film-foot');

  let lastKey = '';

  function update(rs) {
    if (!rs || !rs.open) {
      if (lastKey !== 'HIDDEN') {
        lastKey = 'HIDDEN';
        card.style.display = 'none';
      }
      return;
    }
    const vis = rs.visibleContacts || [];
    const shownHits = vis;
    const rateTxt = rs.slowMo ? '¼×' : rs.effectiveRate < 1 ? '¼× AUTO' : '';
    const hitsKey = shownHits.map((c) => `${c.index}:${c.step}:${c.speed.toFixed(2)}`).join(',');
    const exitLabel = rs.shooterExit
      ? (rs.shooterExit.type === 'through' ? 'THROUGH' : 'SIDE BOARD')
      : '';
    const validRest = rs.validNoContactRest || null;
    const footTxt = shownHits.length > 0
      ? (!rs.settled
          ? (rs.visibleExits.length > 0 ? `${rs.visibleExits.length} OUT OF PLAY` : `t = ${rs.t.toFixed(2)} s`)
          : rs.fgzViolation
            ? 'GUARD RESTORED (FGZ)'
            : rs.hogged
              ? 'SHORT OF HOG LINE'
              : 'SETTLED')
      : (!rs.settled
          ? (exitLabel ? 'OUT OF PLAY' : `t = ${rs.t.toFixed(2)} s`)
          : rs.fgzViolation
            ? 'GUARD RESTORED (FGZ)'
            : rs.hogged
              ? 'SHORT OF HOG LINE'
              : validRest
                ? `BUTTON DIST · ${(validRest.distMeters * 100).toFixed(1)} cm`
                : exitLabel
                  ? `${exitLabel} · OUT OF PLAY`
                  : 'OUT OF PLAY');
    const restKey = validRest ? validRest.distMeters.toFixed(4) : '';
    const key = [rs.currentStep, rs.totalSteps, +rs.settled, +rs.fgzViolation, +rs.hogged, rateTxt, rs.headline || 'SHOT REVIEW', rs.deliverySpeed.toFixed(2), rs.shotMeta.turn, vis.length, hitsKey, exitLabel, restKey, footTxt].join('|');
    if (key === lastKey) return;
    lastKey = key;

    card.style.display = 'flex';
    card.classList.toggle('many', shownHits.length >= 3);
    const headTxt = rs.headline || 'SHOT REVIEW';
    elKicker.textContent = `STEP ${rs.currentStep} / ${rs.totalSteps}`;
    elRate.style.display = rateTxt ? 'inline-flex' : 'none';
    elRate.textContent = rateTxt;
    elHeading.textContent = headTxt;
    elHeading.classList.toggle('long', headTxt.length >= 15);
    elDel.textContent = `${rs.deliverySpeed.toFixed(2)} m/s · ${rs.shotMeta.turn > 0 ? 'IN ↻' : 'OUT ↺'}`;
    if (shownHits.length > 0) {
      elHits.innerHTML = shownHits.map((c) => `
        <div class="nw-film-hit-row">
          <div class="nw-film-hit-meta">
            <span class="nw-film-badge">${c.index}</span>
            <span class="nw-film-hit-step">STEP ${c.step}</span>
          </div>
          <div class="nw-film-hit-spd">${c.speed.toFixed(2)} m/s</div>
        </div>
      `).join('');
    } else if (!rs.settled) {
      elHits.innerHTML = `<div class="nw-film-empty">${exitLabel ? `${exitLabel} / OUT OF PLAY` : 'STONE IN PLAY'}</div>`;
    } else if (rs.fgzViolation) {
      elHits.innerHTML = `<div class="nw-film-empty">GUARD RESTORED</div>`;
    } else if (rs.hogged) {
      elHits.innerHTML = `<div class="nw-film-empty">HOGGED SHORT</div>`;
    } else if (validRest) {
      elHits.innerHTML = `<div class="nw-film-empty">REST ${(validRest.distMeters * 100).toFixed(1)} cm</div>`;
    } else if (exitLabel) {
      elHits.innerHTML = `<div class="nw-film-empty">${exitLabel} / OUT OF PLAY</div>`;
    } else {
      elHits.innerHTML = `<div class="nw-film-empty">OUT OF PLAY</div>`;
    }
    elFoot.textContent = footTxt;
  }

  return { update, element: card };
}
