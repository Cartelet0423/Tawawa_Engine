const _hudVol = document.getElementById('hud-vol');
const _hudMs  = document.getElementById('hud-ms');
const _hudDy  = document.getElementById('hud-dy');
const _hudLy  = document.getElementById('hud-ly');
const _stEl   = document.getElementById('sensor-status');
const _btnS   = document.getElementById('btn-sensor');
const _gLSub  = new Float64Array(3);
const _gRSub  = new Float64Array(3);
const _basePos = new THREE.Vector3();
const _tmpVisPos = new THREE.Vector3();
const _glassPlaneObj = { px: 0, py: 0.01, pz: 0, nx: 0, ny: 0, nz: 1, mu: 0.75 };
let _baseRotX = 0, _baseRotZ = 0;

let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dtFrame = Math.min(0.033, Math.max(0.005, (now - lastTime) / 1000));
  lastTime = now;
  state.animT += dtFrame * (state.animSpeed * 1.5);

  const alphaPose = 1 - Math.exp(-8.5 * dtFrame);
  state.poseRotX += (state.poseTargetX - state.poseRotX) * alphaPose;
  state.poseRotZ += (state.poseTargetZ - state.poseRotZ) * alphaPose;
  state.gMag += (state.gMagTarget - state.gMag) * alphaPose;
  if (Math.abs(state.armElev - state.armElevCur) > 0.01 || Math.abs(state.armFwd - state.armFwdCur) > 0.01) {
    const alphaArm = 1 - Math.exp(-12.0 * dtFrame);
    state.armElevCur += (state.armElev - state.armElevCur) * alphaArm;
    state.armFwdCur  += (state.armFwd  - state.armFwdCur)  * alphaArm;
    updateArmAndShoulderPose(state.armElevCur, state.armFwdCur);
  }

  const t0 = performance.now();
  const substeps = 12, h = (1 / 60) / substeps;
  const damp = Math.exp(-4.6 * h), dampRel = Math.exp(-11.5 * h);
  decayStaleSensorInput(now);
  const drv = computeAnimationForces(state.animT);

  const sLinNow = Math.cbrt(state.sizeScale);
  const glassZMax = 0.185 + Math.max(0, (sLinNow - 1.0) * 0.145);
  const glassZ = state.glassPct > 0 ? (glassZMax - (state.glassPct / 100) * (glassZMax - 0.105)) : null;
  let glassPlane = null;
  if (glassZ !== null) {
    const gp = state.glassPitch * Math.PI / 180;
    const gy = state.glassYaw * Math.PI / 180;
    _glassPlaneObj.pz = glassZ;
    _glassPlaneObj.nx = Math.cos(gp) * Math.sin(gy);
    _glassPlaneObj.ny = -Math.sin(gp);
    _glassPlaneObj.nz = Math.cos(gp) * Math.cos(gy);
    _glassPlaneObj.mu = state.glassFric;
    glassPlane = _glassPlaneObj;
    glassMesh.visible = true;
    glassMesh.position.set(0, 0.01, glassZ);
    glassMesh.rotation.set(gp, gy, 0);
    glassContactUniforms.uGlassActive.value = 1.0;
    glassContactUniforms.uGlassPos.value.set(_glassPlaneObj.px, _glassPlaneObj.py, _glassPlaneObj.pz);
    glassContactUniforms.uGlassNormal.value.set(_glassPlaneObj.nx, _glassPlaneObj.ny, _glassPlaneObj.nz);
  } else {
    glassMesh.visible = false;
    glassContactUniforms.uGlassActive.value = 0.0;
  }
  const squeezeX = state.squeezePct > 0 ? (0.145 - (state.squeezePct / 100) * 0.065) : null;

  const braSup = state.braOn ? state.braSupport : 0.0;
  const braGat = state.braOn ? state.braGather : 0.0;
  const cosP = Math.cos(state.poseRotX), sinP = Math.sin(state.poseRotX);
  const cosZ = Math.cos(state.poseRotZ), sinZ = Math.sin(state.poseRotZ);
  for (let s = 0; s < substeps; s++) {
    stepPadEasing(h);
    const pax = state.padAcc[0], pay = state.padAcc[1];
    const padLX = pax * cosZ + pay * cosP * sinZ;
    const padLY = -pax * sinZ + pay * cosP * cosZ;
    const padLZ = -pay * sinP;
    _gLSub[0] = clamp(drv.gL[0] + padLX, -48, 48);
    _gLSub[1] = clamp(drv.gL[1] + padLY, -52, 52);
    _gLSub[2] = clamp(drv.gL[2] + padLZ, -48, 48);
    _gRSub[0] = clamp(drv.gR[0] + padLX, -48, 48);
    _gRSub[1] = clamp(drv.gR[1] + padLY, -52, 52);
    _gRSub[2] = clamp(drv.gR[2] + padLZ, -48, 48);
    stepPatchV14_4(patchL, state.stretch, state.cut, state.sizeScale, _gLSub, glassPlane, squeezeX, state.touch, h, damp, dampRel, braSup, braGat);
    stepPatchV14_4(patchR, state.stretch, state.cut, state.sizeScale, _gRSub, glassPlane, squeezeX, state.touch, h, damp, dampRel, braSup, braGat);
    resolveBreastContact(patchL, patchR, state.sizeScale, h);
  }

  // Sync visual puck & torso position directly to the C3-smooth eased pad displacement
  const pd = state.pad;
  const puckPxX = clamp((pd.p[0] / pd.maxDisp) * pd.rw, -pd.rw, pd.rw);
  const puckPxY = clamp(-(pd.p[1] / pd.maxDisp) * pd.rh, -pd.rh, pd.rh);
  shakePuck.style.transform = `translate(${puckPxX.toFixed(2)}px, ${puckPxY.toFixed(2)}px)`;

  _tmpVisPos.set(drv.visPos[0], drv.visPos[1], drv.visPos[2]);
  _basePos.lerp(_tmpVisPos, 0.25);
  worldGroup.position.set(_basePos.x + pd.p[0], _basePos.y + pd.p[1], _basePos.z);
  _baseRotX += (drv.visRot[0] - _baseRotX) * 0.25;
  _baseRotZ += (drv.visRot[2] - _baseRotZ) * 0.25;
  worldGroup.rotation.x = state.poseRotX + _baseRotX;
  worldGroup.rotation.y += (drv.visRot[1] - worldGroup.rotation.y) * 0.25;
  worldGroup.rotation.z = state.poseRotZ + _baseRotZ;
  const ms = performance.now() - t0;

  updateSubdivRenderMesh(glassPlane);
  if (state.braOn) BRA.update();
  if (state.nipplessOn) NIPPLESS.update();

  if (anatomyGroup.visible) {
    updateAnatomyVisual(patchL, visL, state.stretch, state.cut, state.sizeScale);
    updateAnatomyVisual(patchR, visR, state.stretch, state.cut, state.sizeScale);
  }

  const vLcc = Math.round((BREAST_BASE_VOL + (patchL.lastVol - patchL.vol0)) * 1e6);
  const vRcc = Math.round((BREAST_BASE_VOL + (patchR.lastVol - patchR.vol0)) * 1e6);
  _hudVol.textContent = `${vLcc}/${vRcc} cc`;
  _hudMs.textContent = `${ms.toFixed(2)} ms`;
  _hudDy.textContent = `${((X[META.apexL * 3 + 1] - V0_REST[META.apexL * 3 + 1]) * 1000).toFixed(1)} mm`;
  _hudLy.textContent = `${((patchL.lp[4] - patchL.lobes0Rest[4]) * 1000).toFixed(1)} mm`;

  if (state.sensorOn && state.sCount > 0) {
    setUIMessage(_btnS, 'sensor.on');
    _stEl.className = 'sensor-stat ok';
    setUIMessage(_stEl, 'sensor.connected', { source: state.sensorSource, x: state.sLin[0].toFixed(1), y: state.sLin[1].toFixed(1), z: state.sLin[2].toFixed(1) });
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
