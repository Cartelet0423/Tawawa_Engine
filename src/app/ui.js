// UI Bindings
function setView(v) {
  state.view = v;
  document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('active', x.dataset.view === v));
  document.getElementById('btn-xray').classList.toggle('active', v === 'xray');
  anatomyGroup.visible = (v === 'xray');
  bodyMesh.material = v === 'skin' ? matSkin : v === 'xray' ? matXray : v === 'checker' ? matChecker : matWire;
  capMesh.material = v === 'skin' ? matCapSkin : v === 'xray' ? matCapXray : v === 'wire' ? matWire : matCapNeutral;
  BRA.setMaterialMode(v, state.braAlpha, state.braColor);
}
function setCooperState(stPct, ctPct) {
  state.stretch = stPct / 100;
  state.cut = ctPct / 100;
  document.getElementById('rng-stretch').value = stPct;
  document.getElementById('val-stretch').textContent = stPct + '%';
  document.getElementById('rng-cut').value = ctPct;
  document.getElementById('val-cut').textContent = ctPct + '%';
}

document.getElementById('btn-panel').onclick = () => panelEl.classList.toggle('hidden');
document.getElementById('btn-xray').onclick = () => setView(state.view === 'xray' ? 'skin' : 'xray');
document.getElementById('btn-sensor').onclick = toggleSensor;
document.getElementById('btn-sensor-top').onclick = toggleSensor;
document.getElementById('btn-sensor-cal').onclick = resetSensorFilter;
document.getElementById('chk-sensor-tilt').onchange = e => { state.sensorTilt = e.target.checked; };
document.getElementById('rng-sens').oninput = e => {
  state.sensorSens = parseFloat(e.target.value);
  document.getElementById('val-sens').textContent = state.sensorSens.toFixed(1) + 'x';
};
document.getElementById('rng-speed').oninput = e => {
  state.animSpeed = parseFloat(e.target.value);
  document.getElementById('val-speed').textContent = state.animSpeed.toFixed(2) + 'x';
};



function updateLights() {
  const az = state.lightAz * Math.PI / 180;
  const el = state.lightEl * Math.PI / 180;
  const R = 2.0, ce = Math.cos(el);
  keyLight.position.set(R * ce * Math.sin(az), R * Math.sin(el), R * ce * Math.cos(az));
  fillLight.position.set(-1.3 * Math.cos(az) - 0.5 * Math.sin(az), 0.25, 1.0 * Math.cos(az) - 0.5 * Math.sin(az));
  rimLight.position.set(-1.2 * Math.sin(az + 0.5), 0.65, -1.2 * Math.cos(az + 0.5));
}
updateLights();
document.getElementById('rng-light-az').oninput = e => {
  state.lightAz = parseFloat(e.target.value);
  document.getElementById('val-laz').textContent = state.lightAz + '°';
  updateLights();
};
document.getElementById('rng-light-el').oninput = e => {
  state.lightEl = parseFloat(e.target.value);
  document.getElementById('val-lel').textContent = state.lightEl + '°';
  updateLights();
};

// Direct 3D Touch / Drag Interaction on Breasts
const touchRay = new THREE.Raycaster();
const touchNDC = new THREE.Vector2();
const tmpVecA = new THREE.Vector3();
const tmpVecB = new THREE.Vector3();
const tmpCamDir = new THREE.Vector3();
const tmpNrmMat = new THREE.Matrix3();

function setPointerNDC(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  touchNDC.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
  touchNDC.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
}

function computeRodZRange(sizeScale) {
  const sLinNow = Math.cbrt(sizeScale);
  const zMax = 0.195 + Math.max(0, (sLinNow - 1.0) * 0.150);
  const zMin = 0.088;
  return [zMin, zMax];
}

function updateRodDirFromAngles() {
  const rr = state.rod.rollDeg * Math.PI / 180;
  const pp = state.rod.pitchDeg * Math.PI / 180;
  const cp = Math.cos(pp);
  state.rod.dir[0] = cp * Math.cos(rr);
  state.rod.dir[1] = cp * Math.sin(rr);
  state.rod.dir[2] = Math.sin(pp);
}

function syncRodDepthSliderFromPos() {
  const [zMin, zMax] = computeRodZRange(state.sizeScale);
  const pct = clamp(Math.round(((zMax - state.rod.pos[2]) / Math.max(1e-4, zMax - zMin)) * 100), 0, 100);
  state.rod.depthPct = pct;
  const rng = document.getElementById('rng-rod-depth');
  const val = document.getElementById('val-rod-depth');
  if (rng) rng.value = pct;
  if (val) val.textContent = pct + '%';
}

function resetRodPose(keepPreset = true) {
  const [zMin, zMax] = computeRodZRange(state.sizeScale);
  const z = zMax - (state.rod.depthPct / 100) * (zMax - zMin);
  state.rod.pos[0] = 0.0;
  state.rod.pos[1] = -0.02;
  state.rod.pos[2] = z;
  state.rod.prevPos[0] = state.rod.pos[0];
  state.rod.prevPos[1] = state.rod.pos[1];
  state.rod.prevPos[2] = state.rod.pos[2];
  if (!keepPreset) {
    state.rod.preset = 'horiz'; state.rod.rollDeg = 0; state.rod.pitchDeg = 0;
  }
  updateRodDirFromAngles();
  state.rod.prevDir[0] = state.rod.dir[0];
  state.rod.prevDir[1] = state.rod.dir[1];
  state.rod.prevDir[2] = state.rod.dir[2];
  state.rod.prevRadius = state.rod.radius;
  state.rod.prevPitchRad = state.rod.pitchDeg * Math.PI / 180;
  _prevBodyRod.valid = false;
}

function setRodActive(on) {
  state.rod.active = !!on;
  state.rod.dragging = false;
  if (state.rod.active) {
    state.touch.active = false;
    touchMarker.visible = false;
    resetRodPose(true);
  } else {
    _prevBodyRod.valid = false;
    rodMesh.visible = false;
  }
  const b1 = document.getElementById('btn-rod');
  const b2 = document.getElementById('btn-rod-top');
  if (b1) { setUIMessage(b1, state.rod.active ? 'rod.on' : 'rod.off'); b1.classList.toggle('active', state.rod.active); }
  if (b2) b2.classList.toggle('active', state.rod.active);
}

function setRodPreset(preset) {
  state.rod.preset = preset;
  if (preset === 'horiz') { state.rod.rollDeg = 0; state.rod.pitchDeg = 0; }
  else if (preset === 'vert') { state.rod.rollDeg = 90; state.rod.pitchDeg = 0; }
  else if (preset === 'diag') { state.rod.rollDeg = 35; state.rod.pitchDeg = 0; }
  else if (preset === 'poke') { state.rod.rollDeg = 0; state.rod.pitchDeg = 76; }
  updateRodDirFromAngles();
  const rRoll = document.getElementById('rng-rod-roll');
  const rPitch = document.getElementById('rng-rod-pitch');
  if (rRoll) rRoll.value = state.rod.rollDeg;
  if (rPitch) rPitch.value = state.rod.pitchDeg;
  document.getElementById('val-rod-roll').textContent = Math.round(state.rod.rollDeg) + '°';
  document.getElementById('val-rod-pitch').textContent = Math.round(state.rod.pitchDeg) + '°';
  document.querySelectorAll('[data-rod-preset]').forEach(x => x.classList.toggle('active', x.dataset.rodPreset === preset));
}

document.getElementById('btn-rod').onclick = () => setRodActive(!state.rod.active);
document.getElementById('btn-rod-top').onclick = () => setRodActive(!state.rod.active);
document.getElementById('btn-rod-reset').onclick = () => {
  state.rod.depthPct = 35;
  document.getElementById('rng-rod-depth').value = 35;
  document.getElementById('val-rod-depth').textContent = '35%';
  resetRodPose(true);
};
document.querySelectorAll('[data-rod-preset]').forEach(b => b.onclick = () => setRodPreset(b.dataset.rodPreset));
document.getElementById('rng-rod-depth').oninput = e => {
  state.rod.depthPct = parseFloat(e.target.value);
  document.getElementById('val-rod-depth').textContent = Math.round(state.rod.depthPct) + '%';
  const [zMin, zMax] = computeRodZRange(state.sizeScale);
  state.rod.pos[2] = zMax - (state.rod.depthPct / 100) * (zMax - zMin);
};
document.getElementById('rng-rod-diam').oninput = e => {
  const diamMm = parseFloat(e.target.value);
  state.rod.radius = (diamMm * 0.5) / 1000.0;
  document.getElementById('val-rod-diam').textContent = Math.round(diamMm) + ' mm';
};
document.getElementById('rng-rod-roll').oninput = e => {
  state.rod.rollDeg = parseFloat(e.target.value);
  document.getElementById('val-rod-roll').textContent = Math.round(state.rod.rollDeg) + '°';
  document.querySelectorAll('[data-rod-preset]').forEach(x => x.classList.remove('active'));
  updateRodDirFromAngles();
};
document.getElementById('rng-rod-pitch').oninput = e => {
  state.rod.pitchDeg = parseFloat(e.target.value);
  document.getElementById('val-rod-pitch').textContent = Math.round(state.rod.pitchDeg) + '°';
  document.querySelectorAll('[data-rod-preset]').forEach(x => x.classList.remove('active'));
  updateRodDirFromAngles();
};
document.getElementById('rng-rod-fric').oninput = e => {
  const v = parseFloat(e.target.value);
  state.rod.fric = v / 100;
  document.getElementById('val-rod-fric').textContent = Math.round(v) + '%';
};

orbit.onTouchStart = e => {
  setPointerNDC(e);
  worldGroup.updateMatrixWorld(true);
  fixtureGroup.updateMatrixWorld(true);
  touchRay.setFromCamera(touchNDC, camera);

  // Interactive Rod Mode: drag the rod directly in 3D (or click a breast to move the rod there)
  if (state.rod.active) {
    camera.getWorldDirection(tmpCamDir);
    const rodHits = touchRay.intersectObject(rodHitMesh, false);
    if (rodHits.length) {
      const hitPt = rodHits[0].point;
      state.rod.dragPlane.setFromNormalAndCoplanarPoint(tmpCamDir, hitPt);
      tmpVecA.copy(hitPt);
      fixtureGroup.worldToLocal(tmpVecA);
      state.rod.dragOffset.set(
        state.rod.pos[0] - tmpVecA.x,
        state.rod.pos[1] - tmpVecA.y,
        state.rod.pos[2] - tmpVecA.z
      );
      state.rod.dragging = true;
      return true;
    }
    const bodyHits = touchRay.intersectObject(bodyMesh, false);
    if (bodyHits.length) {
      const hitPt = bodyHits[0].point;
      const pBody = worldGroup.worldToLocal(hitPt.clone());
      let nearBreast = false;
      for (const p of [patchL, patchR]) {
        for (let i = 0; i < p.nIn; i++) {
          const vi = p.inner3[i];
          const dx = X[vi] - pBody.x, dy = X[vi + 1] - pBody.y, dz = X[vi + 2] - pBody.z;
          if (dx * dx + dy * dy + dz * dz < 0.08 * 0.08) { nearBreast = true; break; }
        }
        if (nearBreast) break;
      }
      if (nearBreast) {
        tmpVecA.copy(hitPt);
        fixtureGroup.worldToLocal(tmpVecA);
        state.rod.pos[0] = clamp(tmpVecA.x, -0.26, 0.26);
        state.rod.pos[1] = clamp(tmpVecA.y, -0.26, 0.22);
        // Never snap rod behind skin surface on click; place cleanly outside skin so dragging presses inward smoothly
        const safeFrontZ = clamp(tmpVecA.z + state.rod.radius + 0.012, 0.095, 0.34);
        if (state.rod.pos[2] < safeFrontZ) state.rod.pos[2] = safeFrontZ;
        syncRodDepthSliderFromPos();
        state.rod.dragPlane.setFromNormalAndCoplanarPoint(tmpCamDir, hitPt);
        state.rod.dragOffset.set(0, 0, state.rod.pos[2] - tmpVecA.z);
        state.rod.dragging = true;
        return true;
      }
    }
    return false;
  }

  const hits = touchRay.intersectObject(bodyMesh, false);
  if (!hits.length) return false;
  const hit = hits[0];
  const pLocal = worldGroup.worldToLocal(hit.point.clone());

  // Find closest breast inner vertex across patchL & patchR
  let bestPatch = null, bestD2 = Infinity;
  for (const p of [patchL, patchR]) {
    for (let i = 0; i < p.nIn; i++) {
      const vi = p.inner[i]*3;
      const dx = X[vi]-pLocal.x, dy = X[vi+1]-pLocal.y, dz = X[vi+2]-pLocal.z;
      const d2 = dx*dx + dy*dy + dz*dz;
      if (d2 < bestD2) { bestD2 = d2; bestPatch = p; }
    }
  }
  if (!bestPatch || bestD2 > 0.065 * 0.065) return false;

  // Compute local outward surface normal at hit
  const nLocal = hit.face ? hit.face.normal.clone().normalize() : new THREE.Vector3(0, 0, 1);

  // Build world-space drag plane perpendicular to camera view direction
  camera.getWorldDirection(tmpCamDir);
  state.touch.dragPlane.setFromNormalAndCoplanarPoint(tmpCamDir, hit.point);

  const ax = pLocal.x, ay = pLocal.y, az = pLocal.z;
  const sLin = Math.cbrt(state.sizeScale);
  const rT = 0.036 * Math.max(0.75, sLin);
  const inv2r2 = 1.0 / (2 * rT * rT);

  const nIn = bestPatch.nIn;
  const tw = new Float64Array(nIn);
  const toff = new Float64Array(nIn * 3);
  for (let i = 0; i < nIn; i++) {
    const vi = bestPatch.inner[i]*3;
    const dx = X[vi]-ax, dy = X[vi+1]-ay, dz = X[vi+2]-az;
    tw[i] = Math.exp(-(dx*dx + dy*dy + dz*dz) * inv2r2) * bestPatch.wIn[i];
    toff[i*3] = dx; toff[i*3+1] = dy; toff[i*3+2] = dz;
  }
  const lw = new Float64Array(6);
  const loff = new Float64Array(18);
  const inv2rL2 = 1.0 / (2 * (rT * 1.45) * (rT * 1.45));
  for (let li = 0; li < 6; li++) {
    const o = li*3;
    const dx = bestPatch.lp[o]-ax, dy = bestPatch.lp[o+1]-ay, dz = bestPatch.lp[o+2]-az;
    lw[li] = Math.exp(-(dx*dx + dy*dy + dz*dz) * inv2rL2);
    loff[o] = dx; loff[o+1] = dy; loff[o+2] = dz;
  }

  // Slight inward poke (1.2 cm) immediately on press so tapping/pressing dents naturally
  const poke = 0.012 * Math.max(0.65, Math.min(1.4, sLin));
  state.touch.active = true;
  state.touch.side = bestPatch.side;
  state.touch.anchor = [ax, ay, az];
  state.touch.normal = [nLocal.x, nLocal.y, nLocal.z];
  state.touch.target = [ax - nLocal.x * poke, ay - nLocal.y * poke, az - nLocal.z * poke];
  state.touch.weights = tw;
  state.touch.offsets = toff;
  state.touch.lobeWeights = lw;
  state.touch.lobeOffsets = loff;
  touchMarker.position.set(state.touch.target[0], state.touch.target[1], state.touch.target[2]);
  touchMarker.visible = true;
  return true;
};

orbit.onTouchMove = e => {
  if (state.rod.active && state.rod.dragging) {
    setPointerNDC(e);
    touchRay.setFromCamera(touchNDC, camera);
    if (touchRay.ray.intersectPlane(state.rod.dragPlane, tmpVecA)) {
      fixtureGroup.updateMatrixWorld(true);
      tmpVecB.copy(tmpVecA);
      fixtureGroup.worldToLocal(tmpVecB);
      state.rod.pos[0] = clamp(tmpVecB.x + state.rod.dragOffset.x, -0.26, 0.26);
      state.rod.pos[1] = clamp(tmpVecB.y + state.rod.dragOffset.y, -0.26, 0.22);
      state.rod.pos[2] = clamp(tmpVecB.z + state.rod.dragOffset.z,  0.075, 0.34);
      syncRodDepthSliderFromPos();
    }
    return;
  }
  if (!state.touch.active) return;
  setPointerNDC(e);
  touchRay.setFromCamera(touchNDC, camera);
  if (touchRay.ray.intersectPlane(state.touch.dragPlane, tmpVecA)) {
    worldGroup.updateMatrixWorld(true);
    tmpVecB.copy(tmpVecA);
    worldGroup.worldToLocal(tmpVecB);
    const anc = state.touch.anchor, nrm = state.touch.normal;
    const sLin = Math.cbrt(state.sizeScale);
    const poke = 0.012 * Math.max(0.65, Math.min(1.4, sLin));
    let dx = (tmpVecB.x - nrm[0]*poke) - anc[0];
    let dy = (tmpVecB.y - nrm[1]*poke) - anc[1];
    let dz = (tmpVecB.z - nrm[2]*poke) - anc[2];
    const maxPull = 0.085 * Math.max(0.75, sLin);
    const dm = Math.hypot(dx, dy, dz);
    if (dm > maxPull) { const sc = maxPull / dm; dx *= sc; dy *= sc; dz *= sc; }
    state.touch.target[0] = anc[0] + dx;
    state.touch.target[1] = anc[1] + dy;
    state.touch.target[2] = anc[2] + dz;
    touchMarker.position.set(state.touch.target[0], state.touch.target[1], state.touch.target[2]);
  }
};

orbit.onTouchEnd = () => {
  state.rod.dragging = false;
  state.touch.active = false;
  touchMarker.visible = false;
};


document.querySelectorAll('[data-anim]').forEach(b => b.onclick = () => {
  document.querySelectorAll('[data-anim]').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  state.anim = b.dataset.anim;
  state.animT = 0;
});
document.getElementById('btn-imp-jump').onclick = () => {
  for (const p of [patchL, patchR]) {
    for (let i = 0; i < p.nIn; i++) V[p.inner[i]*3 + 1] -= 0.95 * p.wIn[i];
    for (let li = 0; li < 6; li++) p.lvel[li*3 + 1] -= 0.95;
  }
};
document.getElementById('btn-imp-side').onclick = () => {
  for (const p of [patchL, patchR]) {
    for (let i = 0; i < p.nIn; i++) V[p.inner[i]*3] += 0.90 * p.wIn[i];
    for (let li = 0; li < 6; li++) p.lvel[li*3] += 0.90;
  }
};

document.getElementById('rng-stretch').oninput = e => setCooperState(parseInt(e.target.value, 10), Math.round(state.cut*100), '');
document.getElementById('rng-cut').oninput     = e => setCooperState(Math.round(state.stretch*100), parseInt(e.target.value, 10), '');
document.getElementById('rng-size').oninput = e => {
  state.sizeScale = parseFloat(e.target.value);
  orbit.sizeScale = state.sizeScale;
  document.getElementById('val-size').textContent = state.sizeScale.toFixed(2) + 'x';
};
function setFatDensity(rho) {
  const clampedRho = Math.round(clamp(rho, 300, 2000));
  state.fatDensity = clampedRho;
  document.getElementById('rng-fat-density').value = clampedRho;
  document.getElementById('val-fat-density').textContent = clampedRho + ' kg/m³';
  document.querySelectorAll('[data-fat-density]').forEach(x => x.classList.toggle('active', parseInt(x.dataset.fatDensity, 10) === clampedRho));
  applyPatchFatDensity(patchL, state.fatDensity);
  applyPatchFatDensity(patchR, state.fatDensity);
}
document.getElementById('rng-fat-density').oninput = e => setFatDensity(parseFloat(e.target.value));
document.querySelectorAll('[data-fat-density]').forEach(b => b.onclick = () => setFatDensity(parseInt(b.dataset.fatDensity, 10)));
function setFirmnessPct(pct) {
  state.firmness = clamp(pct / 100, 0.2, 2.2);
  document.getElementById('rng-firmness').value = pct;
  document.getElementById('val-firmness').textContent = Math.round(pct) + '%';
  document.querySelectorAll('[data-firm]').forEach(x => x.classList.toggle('active', parseInt(x.dataset.firm, 10) === Math.round(pct)));
}
document.getElementById('rng-firmness').oninput = e => setFirmnessPct(parseFloat(e.target.value));
document.querySelectorAll('[data-firm]').forEach(b => b.onclick = () => setFirmnessPct(parseInt(b.dataset.firm, 10)));
function setGlandFocusPct(pct) {
  const clampedPct = clamp(pct, 0, 100);
  state.glandFocus = clampedPct / 100;
  document.getElementById('rng-gland-focus').value = clampedPct;
  document.getElementById('val-gland-focus').textContent = Math.round(clampedPct) + '%';
  document.querySelectorAll('[data-gland]').forEach(x => x.classList.toggle('active', parseInt(x.dataset.gland, 10) === Math.round(clampedPct)));
  applyPatchGlandFocus(patchL, state.glandFocus);
  applyPatchGlandFocus(patchR, state.glandFocus);
}
document.getElementById('rng-gland-focus').oninput = e => setGlandFocusPct(parseFloat(e.target.value));
document.querySelectorAll('[data-gland]').forEach(b => b.onclick = () => setGlandFocusPct(parseInt(b.dataset.gland, 10)));
document.getElementById('rng-glass').oninput = e => {
  state.glassPct = parseFloat(e.target.value);
  document.getElementById('val-glass').textContent = state.glassPct + '%';
};
document.getElementById('rng-glass-pitch').oninput = e => {
  state.glassPitch = parseFloat(e.target.value);
  document.getElementById('val-gpitch').textContent = state.glassPitch + '°';
};
document.getElementById('rng-glass-fric').oninput = e => {
  state.glassFric = parseFloat(e.target.value) / 100;
  document.getElementById('val-gfric').textContent = Math.round(state.glassFric * 100) + '%';
};
document.querySelectorAll('.tab-btn').forEach(b => b.onclick = () => {
  const key = b.dataset.tab;
  document.querySelectorAll('.tab-btn').forEach(x => x.classList.toggle('active', x.dataset.tab === key));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === key));
});
document.getElementById('rng-glass-yaw').oninput = e => {
  state.glassYaw = parseFloat(e.target.value);
  document.getElementById('val-gyaw').textContent = state.glassYaw + '°';
};
document.getElementById('rng-squeeze').oninput = e => {
  state.squeezePct = parseFloat(e.target.value);
  document.getElementById('val-squeeze').textContent = state.squeezePct + '%';
};
document.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
  const m = b.dataset.g;
  document.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('active', x.dataset.g === m));
  state.gravity = m === 'stand' ? [0,-9.81,0] : m === 'supine' ? [0,0,-9.81] : m === 'prone' ? [0,0,9.81] : m === 'side' ? [-9.81,0,0] : m === 'inverted' ? [0,9.81,0] : [0,0,0];
  state.poseTargetX = m === 'supine' ? -Math.PI * 0.5 : m === 'prone' ? Math.PI * 0.5 : 0;
  state.poseTargetZ = m === 'side' ? Math.PI * 0.5 : m === 'inverted' ? Math.PI : 0;
  state.gMagTarget = m === 'zero' ? 0 : 9.81;
});
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));

function syncBraUI() {
  braGroup.visible = state.braOn;
  NIPPLESS.group.visible = state.nipplessOn && !state.braOn;
  const bTop = document.getElementById('btn-bra-top');
  const bPan = document.getElementById('btn-bra');
  if (bTop) bTop.classList.toggle('active', state.braOn);
  if (bPan) {
    bPan.classList.toggle('active', state.braOn);
    setUIMessage(bPan, state.braOn ? 'bra.on' : 'bra.off');
  }
}
function toggleBra() {
  state.braOn = !state.braOn;
  syncBraUI();
  if (state.braOn) BRA.update();
  else if (state.nipplessOn) NIPPLESS.update();
}
document.getElementById('btn-bra-top').onclick = toggleBra;
document.getElementById('btn-bra').onclick = toggleBra;
function syncNipplessUI() {
  NIPPLESS.group.visible = state.nipplessOn && !state.braOn;
  const b = document.getElementById('btn-nippless');
  if (b) {
    b.classList.toggle('active', state.nipplessOn);
    setUIMessage(b, state.nipplessOn ? 'pasties.on' : 'pasties.off');
  }
}
document.getElementById('btn-nippless').onclick = () => {
  state.nipplessOn = !state.nipplessOn;
  syncNipplessUI();
  if (state.nipplessOn && !state.braOn) NIPPLESS.update();
};
syncNipplessUI();
document.getElementById('rng-bra-support').oninput = e => {
  state.braSupport = parseFloat(e.target.value) / 100;
  document.getElementById('val-bra-support').textContent = Math.round(state.braSupport * 100) + '%';
};
document.getElementById('rng-bra-gather').oninput = e => {
  state.braGather = parseFloat(e.target.value) / 100;
  document.getElementById('val-bra-gather').textContent = Math.round(state.braGather * 100) + '%';
};
document.getElementById('rng-bra-alpha').oninput = e => {
  state.braAlpha = parseFloat(e.target.value) / 100;
  document.getElementById('val-bra-alpha').textContent = Math.round(state.braAlpha * 100) + '%';
  BRA.setMaterialMode(state.view, state.braAlpha, state.braColor);
};
document.querySelectorAll('[data-bra-col]').forEach(b => b.onclick = () => {
  state.braColor = b.dataset.braCol;
  document.querySelectorAll('[data-bra-col]').forEach(x => x.classList.toggle('active', x === b));
  BRA.setMaterialMode(state.view, state.braAlpha, state.braColor);
});
syncBraUI();
BRA.setMaterialMode(state.view, state.braAlpha, state.braColor);

const ARM_PRESETS = {
  natural: [22, 8],
  down: [0, 0],
  tpose: [90, 0],
  up: [152, 10],
  squeeze: [18, 115]
};
function setArmPose(elev, fwd, activeKey) {
  state.armElev = elev;
  state.armFwd = fwd;
  document.getElementById('rng-arm-elev').value = elev;
  document.getElementById('rng-arm-fwd').value = fwd;
  document.getElementById('val-arm-elev').textContent = Math.round(elev) + '°';
  document.getElementById('val-arm-fwd').textContent = Math.round(fwd) + '°';
  document.querySelectorAll('[data-arm]').forEach(x => x.classList.toggle('active', x.dataset.arm === activeKey));
}
document.getElementById('rng-arm-elev').oninput = e => {
  state.armElev = parseFloat(e.target.value);
  document.getElementById('val-arm-elev').textContent = Math.round(state.armElev) + '°';
  document.querySelectorAll('[data-arm]').forEach(x => x.classList.remove('active'));
};
document.getElementById('rng-arm-fwd').oninput = e => {
  state.armFwd = parseFloat(e.target.value);
  document.getElementById('val-arm-fwd').textContent = Math.round(state.armFwd) + '°';
  document.querySelectorAll('[data-arm]').forEach(x => x.classList.remove('active'));
};
document.querySelectorAll('[data-arm]').forEach(b => b.onclick = () => {
  const p = ARM_PRESETS[b.dataset.arm];
  if (p) setArmPose(p[0], p[1], b.dataset.arm);
});
updateArmAndShoulderPose(state.armElevCur, state.armFwdCur);

window.addEventListener('keydown', e => { if (e.key === 'r' || e.key === 'R') orbit.fit(); });

