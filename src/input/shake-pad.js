// Virtual Shake Pad: 4th-order critically damped C1-continuous acceleration easing (720 Hz substep)
const shakePad = document.getElementById('shake-pad');
const shakePuck = document.getElementById('shake-puck');
let padActive = false, padBox = null;

function setPadTargetFromEvent(e) {
  if (!padBox) return;
  const nx = clamp((e.clientX - padBox.cx) / padBox.rw, -1, 1);
  const ny = clamp(-(e.clientY - padBox.cy) / padBox.rh, -1, 1); // screen up = +Y
  state.pad.target[0] = nx * state.pad.maxDisp;
  state.pad.target[1] = ny * state.pad.maxDisp;
}
function releasePad() {
  padActive = false;
}
shakePad.addEventListener('pointerdown', e => {
  shakePad.setPointerCapture(e.pointerId);
  padActive = true;
  const r = shakePad.getBoundingClientRect();
  const rw = Math.max(20, r.width * 0.42), rh = Math.max(14, r.height * 0.38);
  padBox = { cx: r.left + r.width * 0.5, cy: r.top + r.height * 0.5, rw, rh };
  state.pad.rw = rw; state.pad.rh = rh;
  setPadTargetFromEvent(e);
});
shakePad.addEventListener('pointermove', e => {
  if (!padActive) return;
  setPadTargetFromEvent(e);
});
shakePad.addEventListener('pointerup', releasePad);
shakePad.addEventListener('pointercancel', releasePad);

function stepPadEasing(dt) {
  const pd = state.pad;
  const wn = pd.wn, wn2 = wn * wn, twoWn = 2.0 * wn;
  const relDecay = Math.exp(-pd.kRel * dt);
  const sens = state.sensorSens, cap = pd.accCap;
  for (let k = 0; k < 2; k++) {
    // 1) Evaluate acceleration from current continuous states FIRST (strict C1 continuity at tap/release)
    const ak = wn2 * (pd.u1[k] - pd.p[k]) - twoWn * pd.v[k];
    pd.a[k] = ak;
    pd.v[k] += ak * dt;
    pd.p[k] += pd.v[k] * dt;

    // 2) Smooth target command: direct finger target while held, smooth exponential return on release
    if (padActive) {
      pd.cmd[k] = pd.target[k];
    } else {
      pd.cmd[k] *= relDecay;
    }

    // 3) Pre-filter stage (critically damped 2nd-order -> u1 is C1, so ak is C1 with continuous jerk!)
    const a1 = wn2 * (pd.cmd[k] - pd.u1[k]) - twoWn * pd.v1[k];
    pd.v1[k] += a1 * dt;
    pd.u1[k] += pd.v1[k] * dt;

    // 4) Soft tanh saturation eliminates derivative kink at peak acceleration
    const rawIn = -ak * sens;
    state.padAcc[k] = cap * Math.tanh(rawIn / cap);
  }
}

const _animOut = {
  gL: new Float64Array(3),
  gR: new Float64Array(3),
  visPos: new Float64Array(3),
  visRot: new Float64Array(3)
};
