// Virtual Shake Pad: 4th-order critically damped C1-continuous 3D camera-aligned acceleration easing (720 Hz substep)
const shakePad = document.getElementById('shake-pad');
const shakePuck = document.getElementById('shake-puck');
let padActive = false, padBox = null;
const _camR = new Float64Array([1, 0, 0]);
const _camU = new Float64Array([0, 1, 0]);

function getCameraRightUp(outR, outU) {
  if (typeof camera !== 'undefined' && camera && camera.matrixWorld && camera.matrixWorld.elements) {
    if (camera.updateMatrixWorld) camera.updateMatrixWorld();
    const m = camera.matrixWorld.elements;
    const rl = Math.hypot(m[0], m[1], m[2]) || 1.0;
    const ul = Math.hypot(m[4], m[5], m[6]) || 1.0;
    outR[0] = m[0] / rl; outR[1] = m[1] / rl; outR[2] = m[2] / rl;
    outU[0] = m[4] / ul; outU[1] = m[5] / ul; outU[2] = m[6] / ul;
  } else {
    outR[0] = 1; outR[1] = 0; outR[2] = 0;
    outU[0] = 0; outU[1] = 1; outU[2] = 0;
  }
}

function setPadTargetFromEvent(e) {
  if (!padBox) return;
  const nx = clamp((e.clientX - padBox.cx) / padBox.rw, -1, 1);
  const ny = clamp(-(e.clientY - padBox.cy) / padBox.rh, -1, 1); // screen up = +cameraUp
  const sx = nx * state.pad.maxDisp;
  const sy = ny * state.pad.maxDisp;
  getCameraRightUp(_camR, _camU);
  state.pad.target[0] = _camR[0] * sx + _camU[0] * sy;
  state.pad.target[1] = _camR[1] * sx + _camU[1] * sy;
  state.pad.target[2] = _camR[2] * sx + _camU[2] * sy;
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
  for (let k = 0; k < 3; k++) {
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
  }
  // 4) Isotropic 3D soft tanh saturation (rotationally invariant across all camera orientations)
  const rx = -pd.a[0] * sens, ry = -pd.a[1] * sens, rz = -pd.a[2] * sens;
  const rMag = Math.hypot(rx, ry, rz);
  if (rMag > 1e-9) {
    const sc = (cap * Math.tanh(rMag / cap)) / rMag;
    state.padAcc[0] = rx * sc;
    state.padAcc[1] = ry * sc;
    state.padAcc[2] = rz * sc;
  } else {
    state.padAcc[0] = 0; state.padAcc[1] = 0; state.padAcc[2] = 0;
  }
}

