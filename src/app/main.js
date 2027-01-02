const _hudVol = document.getElementById('hud-vol');
const _hudMs  = document.getElementById('hud-ms');
const _hudDy  = document.getElementById('hud-dy');
const _hudLy  = document.getElementById('hud-ly');
const _stEl   = document.getElementById('sensor-status');
const _btnS   = document.getElementById('btn-sensor');
const _gLSub  = new Float64Array(3);
const _gRSub  = new Float64Array(3);
const _braShAncL = new Float64Array(3);
const _braShAncR = new Float64Array(3);
const _fixGlassObj  = { px: 0, py: 0.01, pz: 0, nx: 0, ny: 0, nz: 1, mu: 0.75, rStep: null, tStep: null };
const _bodyGlassObj = { px: 0, py: 0.01, pz: 0, nx: 0, ny: 0, nz: 1, mu: 0.75, rStep: null, tStep: null, yieldDist: 0 };
const _bodySideObj  = { lx: -0.145, ly: 0.01, lz: 0.18, lnx: -1, lny: 0, lnz: 0, rx: 0.145, ry: 0.01, rz: 0.18, rnx: 1, rny: 0, rnz: 0, mu: 0.75, rStep: null, tStep: null };
const _rodEndPrev = new Float64Array(6);
const _rodEndTgt  = new Float64Array(6);
const _prevBodyRod = { valid: false, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0 };
const _bodyRodObj = {
  ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, abx: 1, aby: 0, abz: 0, invAb2: 1,
  r: 0.009, mu: 0.45, dAx: 0, dAy: 0, dAz: 0, dBx: 0, dBy: 0, dBz: 0,
  minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0,
  shiftFixX: 0, shiftFixY: 0, shiftFixZ: 0
};
let _animLast = state.anim;
const _animQ = new Float64Array(6), _animQd = new Float64Array(6), _animQdd = new Float64Array(6);
const _animOffQ = new Float64Array(6), _animOffQd = new Float64Array(6), _animOffQdd = new Float64Array(6);
const _torsoQ = new Float64Array(6), _torsoQd = new Float64Array(6), _torsoQdd = new Float64Array(6);
const _animWorldPos = new Float64Array(3), _bodyWorldEuler = new Float64Array(3);

let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dtFrame = Math.min(0.033, Math.max(0.004, (now - lastTime) / 1000));
  lastTime = now;
  decayStaleSensorInput(now);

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
  const firmDamp = 0.75 + 0.25 * state.firmness;
  // Keep damping ratio zeta = lambda/(2*omega_n) physically consistent as larger mass (volume or fat density) lowers omega_n
  const effMassScale = state.sizeScale * (state.fatDensity / RHO_FAT);
  const sizeDamp = effMassScale > 1.0 ? Math.max(0.34, Math.pow(effMassScale, -0.76)) : 1.0;
  const damp = Math.exp(-4.6 * firmDamp * sizeDamp * h), dampRel = Math.exp(-11.2 * firmDamp * (0.18 + 0.82 * sizeDamp) * h);

  // World-fixed (fixtureGroup) definitions of front glass, left/right side glass, and thin interactive rod
  const fixGlass = computeSafeGlassPlane(state.glassPct, state.glassPitch, state.glassYaw, state.glassFric, state.sizeScale, _fixGlassObj);
  const squeezeX = state.squeezePct > 0 ? (0.145 - (state.squeezePct / 100) * 0.065) : null;
  const rodOn = state.rod.active;
  const rodPitchRad = state.rod.pitchDeg * Math.PI / 180;

  const braSup = state.braOn ? state.braSupport : 0.0;
  const braGat = state.braOn ? state.braGather : 0.0;
  let shAncL = null, shAncR = null;
  if (braSup > 1e-4 || braGat > 1e-4) {
    BRA.getShoulderAnchor(-1, _braShAncL);
    BRA.getShoulderAnchor( 1, _braShAncR);
    shAncL = _braShAncL; shAncR = _braShAncR;
  }
  const pd = state.pad;
  let bodyGlass = null, bodySide = null, bodyRod = null;
  const invSub = 1.0 / substeps;
  const animRate = 1.5 * state.animSpeed;
  const dAnimT = dtFrame * invSub * animRate;
  const wc = 14.0, wc2 = wc * wc, twoWc = 2.0 * wc;
  const sVisX = (state.sensorOn && state.sCount > 0) ? clamp(-state.sLin[0] * 0.0008, -0.025, 0.025) : 0.0;
  const sVisY = (state.sensorOn && state.sCount > 0) ? clamp(-state.sLin[1] * 0.0008, -0.025, 0.025) : 0.0;
  const sVisZ = (state.sensorOn && state.sCount > 0) ? clamp(-state.sLin[2] * 0.0008, -0.025, 0.025) : 0.0;
  const rodMaxStep = Math.min(0.42 * Math.min(state.rod.radius, state.rod.prevRadius), 0.0038);
  const rodMaxAng = rodMaxStep / Math.max(0.08, 0.5 * state.rod.length);
  const rodMaxRadStep = 0.0012;

  for (let s = 0; s < substeps; s++) {
    stepPadEasing(h);
    state.animT += dAnimT;
    evalAnimationTorsoKinematics(state.anim, state.animT, animRate, _animQ, _animQd, _animQdd);
    if (state.anim !== _animLast) {
      _animLast = state.anim;
      for (let k = 0; k < 6; k++) {
        _animOffQ[k] = _torsoQ[k] - _animQ[k];
        _animOffQd[k] = _torsoQd[k] - _animQd[k];
      }
    }
    for (let k = 0; k < 6; k++) {
      let qO = _animOffQ[k], vO = _animOffQd[k], aO = 0.0;
      if (Math.abs(qO) > 1e-10 || Math.abs(vO) > 1e-10) {
        aO = -wc2 * qO - twoWc * vO;
        vO += h * aO;
        qO += h * vO;
      } else {
        qO = 0.0; vO = 0.0;
      }
      _animOffQ[k] = qO; _animOffQd[k] = vO; _animOffQdd[k] = aO;
      _torsoQ[k]   = _animQ[k]   + qO;
      _torsoQd[k]  = _animQd[k]  + vO;
      _torsoQdd[k] = _animQdd[k] + aO;
    }

    const needFix = (fixGlass !== null || squeezeX !== null || rodOn);
    if (needFix || s === substeps - 1) {
      composePoseAndAnimWorld(state.poseRotX, state.poseRotZ, _torsoQ, _animWorldPos, _bodyWorldEuler);
    }

    if (needFix) {
      const bTx = _animWorldPos[0] + pd.p[0] + sVisX;
      const bTy = _animWorldPos[1] + pd.p[1] + sVisY;
      const bTz = _animWorldPos[2] + pd.p[2] + sVisZ;
      updateFixToBodyTransform(state.poseRotX, state.poseRotZ, bTx, bTy, bTz, _bodyWorldEuler[0], _bodyWorldEuler[1], _bodyWorldEuler[2], _fixXform);
      bodyGlass = fixGlass !== null ? transformGlassPlaneToBody(fixGlass, _fixXform, _bodyGlassObj) : null;
      bodySide  = squeezeX !== null ? transformSideGlassToBody(squeezeX, state.glassFric, _fixXform, _bodySideObj) : null;
      if (rodOn) {
        // Velocity-limited substep tracking for position, orientation, pitch, and radius (zero tunneling or whip shock!)
        const rP = state.rod.prevPos, rT = state.rod.pos;
        const dpx = rT[0] - rP[0], dpy = rT[1] - rP[1], dpz = rT[2] - rP[2];
        const dLen = Math.sqrt(dpx * dpx + dpy * dpy + dpz * dpz);
        if (dLen > rodMaxStep) {
          const sc = rodMaxStep / dLen;
          rP[0] += dpx * sc; rP[1] += dpy * sc; rP[2] += dpz * sc;
        } else {
          rP[0] = rT[0]; rP[1] = rT[1]; rP[2] = rT[2];
        }
        const rD = state.rod.prevDir, rDT = state.rod.dir;
        const dotD = clamp(rD[0] * rDT[0] + rD[1] * rDT[1] + rD[2] * rDT[2], -1.0, 1.0);
        const angD = Math.acos(dotD);
        if (angD > rodMaxAng) {
          const frac = rodMaxAng / angD;
          let ndx = rD[0] + (rDT[0] - rD[0]) * frac;
          let ndy = rD[1] + (rDT[1] - rD[1]) * frac;
          let ndz = rD[2] + (rDT[2] - rD[2]) * frac;
          const ndL = Math.sqrt(ndx * ndx + ndy * ndy + ndz * ndz) || 1.0;
          rD[0] = ndx / ndL; rD[1] = ndy / ndL; rD[2] = ndz / ndL;
        } else {
          rD[0] = rDT[0]; rD[1] = rDT[1]; rD[2] = rDT[2];
        }
        const dPitch = rodPitchRad - state.rod.prevPitchRad;
        if (Math.abs(dPitch) > rodMaxAng) state.rod.prevPitchRad += Math.sign(dPitch) * rodMaxAng;
        else state.rod.prevPitchRad = rodPitchRad;
        const dRad = state.rod.radius - state.rod.prevRadius;
        if (Math.abs(dRad) > rodMaxRadStep) state.rod.prevRadius += Math.sign(dRad) * rodMaxRadStep;
        else state.rod.prevRadius = state.rod.radius;
        computeRodEndpointsFix(rP, rD, state.rod.length, state.rod.prevPitchRad, _rodEndTgt);
        bodyRod = transformRodToBody(_rodEndTgt[0], _rodEndTgt[1], _rodEndTgt[2], _rodEndTgt[3], _rodEndTgt[4], _rodEndTgt[5], state.rod.prevRadius, state.rod.fric, _fixXform, _prevBodyRod, _bodyRodObj);
      } else {
        bodyRod = null;
      }
    } else {
      _fixXform.hasPrev = false;
      bodyGlass = null; bodySide = null; bodyRod = null;
    }

    // Separate pure Earth gravity (gGrav) from exact per-vertex non-inertial coordinate transform forces (_frameKin),
    // both integrated jointly with elastic forces so static/dynamic equilibrium holds identically at any stiffness
    computeTorsoFrameKinematics(_torsoQ, _torsoQd, _torsoQdd, state.padAcc[0], state.padAcc[1], state.padAcc[2], _frameKin);
    stepPatchV14_4(patchL, state.stretch, state.cut, state.sizeScale, _frameKin.gGrav, bodyGlass, bodySide, state.touch, h, damp, dampRel, braSup, braGat, state.firmness, shAncL, bodyRod, _frameKin);
    stepPatchV14_4(patchR, state.stretch, state.cut, state.sizeScale, _frameKin.gGrav, bodyGlass, bodySide, state.touch, h, damp, dampRel, braSup, braGat, state.firmness, shAncR, bodyRod, _frameKin);
    resolveBreastContact(patchL, patchR, state.sizeScale, h, bodyGlass, bodySide, bodyRod);
  }

  // Sync visual puck (projected into current camera right/up), world-fixed fixtures, and animated torso
  getCameraRightUp(_camR, _camU);
  const puckCamX = pd.p[0] * _camR[0] + pd.p[1] * _camR[1] + pd.p[2] * _camR[2];
  const puckCamY = pd.p[0] * _camU[0] + pd.p[1] * _camU[1] + pd.p[2] * _camU[2];
  const puckPxX = clamp((puckCamX / pd.maxDisp) * pd.rw, -pd.rw, pd.rw);
  const puckPxY = clamp(-(puckCamY / pd.maxDisp) * pd.rh, -pd.rh, pd.rh);
  shakePuck.style.transform = `translate(${puckPxX.toFixed(2)}px, ${puckPxY.toFixed(2)}px)`;

  fixtureGroup.position.set(0, 0, 0);
  fixtureGroup.rotation.set(state.poseRotX, 0, state.poseRotZ);

  worldGroup.position.set(_animWorldPos[0] + pd.p[0] + sVisX, _animWorldPos[1] + pd.p[1] + sVisY, _animWorldPos[2] + pd.p[2] + sVisZ);
  worldGroup.rotation.set(_bodyWorldEuler[0], _bodyWorldEuler[1], _bodyWorldEuler[2]);

  // Update Front Glass visual (stationary in fixtureGroup, yielding only if ribcage physically touches it)
  if (fixGlass !== null && bodyGlass !== null) {
    const gp = state.glassPitch * Math.PI / 180;
    const gy = state.glassYaw * Math.PI / 180;
    const yd = bodyGlass.yieldDist || 0;
    glassMesh.visible = true;
    glassMesh.position.set(fixGlass.px + fixGlass.nx * yd, fixGlass.py + fixGlass.ny * yd, fixGlass.pz + fixGlass.nz * yd);
    glassMesh.rotation.set(gp, gy, 0);
    glassContactUniforms.uGlassActive.value = 1.0;
    glassContactUniforms.uGlassPos.value.set(bodyGlass.px, bodyGlass.py, bodyGlass.pz);
    glassContactUniforms.uGlassNormal.value.set(bodyGlass.nx, bodyGlass.ny, bodyGlass.nz);
  } else {
    glassMesh.visible = false;
    glassContactUniforms.uGlassActive.value = 0.0;
  }

  // Update Left & Right Squeeze Glass visuals (stationary in fixtureGroup)
  if (squeezeX !== null && bodySide !== null) {
    sideGlassL.visible = true;
    sideGlassR.visible = true;
    sideGlassL.position.set(-squeezeX, 0.01, 0.18);
    sideGlassR.position.set( squeezeX, 0.01, 0.18);
    glassContactUniforms.uSideActive.value = 1.0;
    glassContactUniforms.uSideLPos.value.set(bodySide.lx, bodySide.ly, bodySide.lz);
    glassContactUniforms.uSideLNormal.value.set(bodySide.lnx, bodySide.lny, bodySide.lnz);
    glassContactUniforms.uSideRPos.value.set(bodySide.rx, bodySide.ry, bodySide.rz);
    glassContactUniforms.uSideRNormal.value.set(bodySide.rnx, bodySide.rny, bodySide.rnz);
  } else {
    sideGlassL.visible = false;
    sideGlassR.visible = false;
    glassContactUniforms.uSideActive.value = 0.0;
  }

  // Update Interactive 3D Rod visual (stationary in fixtureGroup unless dragged, clamped flush to ribcage)
  if (rodOn && bodyRod !== null) {
    rodMesh.visible = true;
    updateRodVisual(
      _rodEndTgt[0] + bodyRod.shiftFixX, _rodEndTgt[1] + bodyRod.shiftFixY, _rodEndTgt[2] + bodyRod.shiftFixZ,
      _rodEndTgt[3] + bodyRod.shiftFixX, _rodEndTgt[4] + bodyRod.shiftFixY, _rodEndTgt[5] + bodyRod.shiftFixZ,
      state.rod.prevRadius
    );
  } else {
    rodMesh.visible = false;
  }
  const ms = performance.now() - t0;

  updateSubdivRenderMesh(bodyGlass, bodySide, bodyRod);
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
    setUIMessage(_stEl, 'sensor.connected', {source: state.sensorSource, x: state.sLin[0].toFixed(1), y: state.sLin[1].toFixed(1), z: state.sLin[2].toFixed(1)});
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
