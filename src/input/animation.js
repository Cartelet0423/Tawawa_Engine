// --- Unified Torso-Driven Kinematics (Single Source of Truth for Visuals & Breast Inertia) ---
// Every animation defines ONLY the 6-DOF C2-smooth torso trajectory q = [px, py, pz, rx, ry, rz].
// Translational (-p''), Euler (-alpha x r), centrifugal (-omega x (omega x r)), and gravity-rotation
// forces are derived automatically from the exact rendered worldGroup motion.
function _quinticJumpEdge(s, d1, c1) {
  const s2 = s * s, s3 = s2 * s;
  const A = 0.5 * c1 - 4.0 * d1;
  const B = 7.0 * d1 - c1;
  const C = 0.5 * c1 - 3.0 * d1;
  return s3 * (A + s * (B + s * C));
}

function evalAnimationTorsoPose(anim, t, out) {
  let px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0;
  if (anim === 'walk') {
    // Inverted-pendulum natural walk (1.15 Hz * 1.5 * animSpeed = 1.725 Hz step freq at 1x)
    const w = 2 * Math.PI * 1.15;
    const c1 = Math.cos(w * t), s1 = Math.sin(w * t), c2 = Math.cos(2.0 * w * t);
    const sH = Math.sin(0.5 * w * t);
    py = -0.012 * c1 - 0.0024 * c2;
    px = 0.009 * sH;
    pz = 0.0025 * s1;
    rx = 0.018 + 0.006 * c1;
    ry = 0.060 * sH;
    rz = -0.032 * sH;
  } else if (anim === 'run') {
    // Relaxed jog (1.65 Hz * 1.5 * animSpeed = 2.475 Hz step freq at 1x): ballistic arch + crisp footstrike turnaround
    const w = 2 * Math.PI * 1.65;
    const c1 = Math.cos(w * t), c2 = Math.cos(2.0 * w * t), c3 = Math.cos(3.0 * w * t);
    const sH = Math.sin(0.5 * w * t);
    py = -0.028 * c1 - 0.0065 * c2 - 0.0012 * c3;
    px = 0.011 * sH;
    pz = 0.004 * Math.sin(w * t);
    rx = 0.055 + 0.014 * c1;
    ry = 0.11 * sH;
    rz = -0.055 * sH;
  } else if (anim === 'jump') {
    // C2-smooth jump: crouch+push-off -> exact 0G parabolic flight -> cushion landing -> quiet dwell for elastic after-bounces
    const period = 2.10;
    const u = (((t % period) + period) % period) / period;
    const T0 = period / 1.5; // real-time period at 1.0x speed (1.40 s)
    const u1 = 0.20, u2 = 0.37, u3 = 0.57;
    const Ttake = u1 * T0, Tair = (u2 - u1) * T0, Tland = (u3 - u2) * T0;
    const g0 = 9.81, vLaunch = 0.5 * g0 * Tair;
    if (u < u1) {
      const s = u / u1;
      const sn = Math.sin(s * Math.PI);
      py = _quinticJumpEdge(s, vLaunch * Ttake, -g0 * Ttake * Ttake);
      rx = 0.050 * sn * sn * sn;
    } else if (u < u2) {
      const tau = (u - u1) * T0;
      py = vLaunch * tau - 0.5 * g0 * tau * tau;
    } else if (u < u3) {
      const s = (u - u2) / (u3 - u2);
      const sn = Math.sin(s * Math.PI);
      py = _quinticJumpEdge(1.0 - s, vLaunch * Tland, -g0 * Tland * Tland);
      rx = 0.060 * sn * sn * sn;
    }
  } else if (anim === 'stairs') {
    // Alternating L/R stair steps (period=1.25 -> 2.40 Hz step cadence at 1x)
    const w = 2 * Math.PI / 1.25;
    const c2 = Math.cos(2.0 * w * t), c4 = Math.cos(4.0 * w * t);
    const s1 = Math.sin(w * t);
    py = -0.017 * c2 - 0.0045 * c4;
    px = 0.014 * s1;
    pz = 0.004 * Math.sin(2.0 * w * t);
    rx = 0.045 + 0.016 * c2;
    ry = 0.085 * s1;
    rz = -0.065 * s1;
  } else if (anim === 'twist') {
    // Deliberate brisk torso twist (period=1.50 -> 1.00 Hz cycle at 1x)
    const w = 2 * Math.PI / 1.50;
    const s1 = Math.sin(w * t), s3 = Math.sin(3.0 * w * t);
    px = -0.032 * s1 - 0.004 * s3;
    py = -0.004 * Math.cos(2.0 * w * t);
    ry = -0.38 * s1 - 0.045 * s3;
    rz = -0.085 * s1;
  } else if (anim === 'breath') {
    // Slow deep ribcage breathing (period=4.2 -> 2.80 s cycle at 1x)
    const w = 2 * Math.PI / 4.2;
    const s1 = Math.sin(w * t);
    py = 0.009 * s1;
    pz = 0.007 * s1;
    rx = -0.055 * s1;
  }
  out[0] = px; out[1] = py; out[2] = pz;
  out[3] = rx; out[4] = ry; out[5] = rz;
}

const _kinPm = new Float64Array(6);
const _kinPp = new Float64Array(6);
function evalAnimationTorsoKinematics(anim, t, rate, outQ, outQd, outQdd) {
  evalAnimationTorsoPose(anim, t, outQ);
  if (anim === 'none' || rate <= 1e-6) {
    outQd.fill(0); outQdd.fill(0);
    return;
  }
  const eps = 2e-4;
  evalAnimationTorsoPose(anim, t - eps, _kinPm);
  evalAnimationTorsoPose(anim, t + eps, _kinPp);
  const inv2e = rate / (2.0 * eps);
  const invE2 = (rate * rate) / (eps * eps);
  for (let k = 0; k < 6; k++) {
    outQd[k]  = (_kinPp[k] - _kinPm[k]) * inv2e;
    outQdd[k] = (_kinPp[k] - 2.0 * outQ[k] + _kinPm[k]) * invE2;
  }
}

const _frameKin = {
  gGrav: new Float64Array(3),
  aInert: new Float64Array(3),
  omega: new Float64Array(3),
  alpha: new Float64Array(3)
};

const _poseAnimRp = new Float64Array(9);
const _poseAnimRa = new Float64Array(9);
const _poseAnimRb = new Float64Array(9);
function composePoseAndAnimWorld(poseX, poseZ, q, outPos, outEuler) {
  const cPX = Math.cos(poseX), sPX = Math.sin(poseX);
  const cPZ = Math.cos(poseZ), sPZ = Math.sin(poseZ);
  // 1) World animation translation = R_pose * q[0..2] = R_x(poseX) * R_z(poseZ) * q[0..2]
  const lx = q[0], ly = q[1], lz = q[2];
  const x1 = cPZ * lx - sPZ * ly;
  const y1 = sPZ * lx + cPZ * ly;
  outPos[0] = x1;
  outPos[1] = cPX * y1 - sPX * lz;
  outPos[2] = sPX * y1 + cPX * lz;

  // 2) World orientation R_body = R_pose * R_anim -> Three.js XYZ Euler angles
  const rx = q[3], ry = q[4], rz = q[5];
  if (Math.abs(poseZ) < 1e-9) {
    // R_x(poseX) commutes with R_x(rx): exact shortcut for Stand, Prone, Supine
    outEuler[0] = poseX + rx;
    outEuler[1] = ry;
    outEuler[2] = rz;
    return;
  }
  buildEulerXYZ(poseX, 0, poseZ, _poseAnimRp);
  buildEulerXYZ(rx, ry, rz, _poseAnimRa);
  for (let r = 0; r < 3; r++) {
    const r3 = r * 3;
    for (let c = 0; c < 3; c++) {
      _poseAnimRb[r3 + c] =
        _poseAnimRp[r3]     * _poseAnimRa[c] +
        _poseAnimRp[r3 + 1] * _poseAnimRa[3 + c] +
        _poseAnimRp[r3 + 2] * _poseAnimRa[6 + c];
    }
  }
  const m02 = clamp(_poseAnimRb[2], -1, 1);
  outEuler[1] = Math.asin(m02);
  if (Math.abs(m02) < 0.999999) {
    outEuler[0] = Math.atan2(-_poseAnimRb[5], _poseAnimRb[8]);
    outEuler[2] = Math.atan2(-_poseAnimRb[1], _poseAnimRb[0]);
  } else {
    outEuler[0] = Math.atan2(_poseAnimRb[7], _poseAnimRb[4]);
    outEuler[2] = 0;
  }
}

function computeTorsoFrameKinematics(q, qd, qdd, padAccX, padAccY, padAccZ, out) {
  const cPX = Math.cos(state.poseRotX), sPX = Math.sin(state.poseRotX);
  const cPZ = Math.cos(state.poseRotZ), sPZ = Math.sin(state.poseRotZ);
  // Posture-local animation rotation R_anim = R_x(rx)*R_y(ry)*R_z(rz)
  const rx = q[3], ry = q[4], rz = q[5];
  const rxd = qd[3], ryd = qd[4], rzd = qd[5];
  const rxdd = qdd[3], rydd = qdd[4], rzdd = qdd[5];
  const cX = Math.cos(rx), sX = Math.sin(rx);
  const cY = Math.cos(ry), sY = Math.sin(ry);
  const cZ = Math.cos(rz), sZ = Math.sin(rz);

  // Helper: apply R_anim^T = R_z(-rz) * R_y(-ry) * R_x(-rx) to a posture-local vector
  // 1) Pure Earth gravity: R_body^T * g_world = R_anim^T * (R_pose^T * (0, -gMag, 0))
  if (state.sensorOn && state.sensorTilt && state.sCount > 3) {
    const sg0 = state.sGrav[0], sg1 = state.sGrav[1], sg2 = state.sGrav[2];
    const gm = Math.sqrt(sg0 * sg0 + sg1 * sg1 + sg2 * sg2) || 9.81;
    const sc = 9.81 / gm;
    out.gGrav[0] = sg0 * sc; out.gGrav[1] = sg1 * sc; out.gGrav[2] = sg2 * sc;
  } else {
    // R_pose^T * (0, -gMag, 0)
    const gPy1 = -state.gMag * cPX, gPz1 = state.gMag * sPX;
    const gPx = sPZ * gPy1, gPy = cPZ * gPy1, gPz = gPz1;
    // R_anim^T * gP
    const gx1 = gPx, gy1 = cX * gPy + sX * gPz, gz1 = -sX * gPy + cX * gPz;
    const gx2 = cY * gx1 - sY * gz1, gy2 = gy1, gz2 = sY * gx1 + cY * gz1;
    out.gGrav[0] = cZ * gx2 + sZ * gy2;
    out.gGrav[1] = -sZ * gx2 + cZ * gy2;
    out.gGrav[2] = gz2;
  }

  // 2) Pure translational inertial acceleration:
  //    R_body^T * (-R_pose * qdd_anim + padAcc_world) = R_anim^T * (-qdd_anim + R_pose^T * padAcc_world) + sLin
  const pX1 = padAccX, pY1 = cPX * padAccY + sPX * padAccZ, pZ1 = -sPX * padAccY + cPX * padAccZ;
  const aPx = -qdd[0] + (cPZ * pX1 + sPZ * pY1);
  const aPy = -qdd[1] + (-sPZ * pX1 + cPZ * pY1);
  const aPz = -qdd[2] + pZ1;
  const ax1 = aPx, ay1 = cX * aPy + sX * aPz, az1 = -sX * aPy + cX * aPz;
  const ax2 = cY * ax1 - sY * az1, ay2 = ay1, az2 = sY * ax1 + cY * az1;
  let a0x = cZ * ax2 + sZ * ay2;
  let a0y = -sZ * ax2 + cZ * ay2;
  let a0z = az2;
  if (state.sensorOn && state.sCount > 0) {
    a0x += state.sLin[0]; a0y += state.sLin[1]; a0z += state.sLin[2];
  }
  out.aInert[0] = clamp(a0x, -48, 48);
  out.aInert[1] = clamp(a0y, -52, 52);
  out.aInert[2] = clamp(a0z, -48, 48);

  // 3) Exact body-frame angular velocity omega_B = R_anim^T * dR_anim/dt and alpha_B (invariant to fixed R_pose!)
  out.omega[0] = clamp(rxd * cY * cZ + ryd * sZ, -14, 14);
  out.omega[1] = clamp(-rxd * cY * sZ + ryd * cZ, -14, 14);
  out.omega[2] = clamp(rxd * sY + rzd, -14, 14);
  out.alpha[0] = clamp(rxdd * cY * cZ - rxd * ryd * sY * cZ - rxd * rzd * cY * sZ + rydd * sZ + ryd * rzd * cZ, -120, 120);
  out.alpha[1] = clamp(-rxdd * cY * sZ + rxd * ryd * sY * sZ - rxd * rzd * cY * cZ + rydd * cZ - ryd * rzd * sZ, -120, 120);
  out.alpha[2] = clamp(rxdd * sY + rxd * ryd * cY + rzdd, -120, 120);
}

// Exact per-vertex non-inertial coordinate transform forces (100% mathematically equivalent to moving ONLY
// the chest wall / boundary in world space with ZERO direct torso force on interior breast vertices):
//   F_inert,i = m_i * (a_inert - alpha_B x r_i - omega_B x (omega_B x r_i) - 2 * omega_B x v_i)
function applyExactFrameInertia(p, frame) {
  const a0x = frame.aInert[0], a0y = frame.aInert[1], a0z = frame.aInert[2];
  const wx = frame.omega[0], wy = frame.omega[1], wz = frame.omega[2];
  const axB = frame.alpha[0], ayB = frame.alpha[1], azB = frame.alpha[2];
  if (a0x * a0x + a0y * a0y + a0z * a0z + wx * wx + wy * wy + wz * wz + axB * axB + ayB * ayB + azB * azB < 1e-12) return;
  const hasRot = (wx * wx + wy * wy + wz * wz + axB * axB + ayB * ayB + azB * azB) > 1e-12;
  const nIn = p.nIn, inner3 = p.inner3, mEff = p._cMEffConst, fGrav = p.bufGrav;
  const cLobeMass = p._cLobeMass, fLGrav = p.bufFLGrav;
  if (!hasRot) {
    for (let i = 0; i < nIn; i++) {
      const o = i * 3, mi = mEff[i];
      fGrav[o] += mi * a0x; fGrav[o + 1] += mi * a0y; fGrav[o + 2] += mi * a0z;
    }
    for (let li = 0; li < 6; li++) {
      const o = li * 3, ml = cLobeMass[li];
      fLGrav[o] += ml * a0x; fLGrav[o + 1] += ml * a0y; fLGrav[o + 2] += ml * a0z;
    }
    return;
  }
  for (let i = 0; i < nIn; i++) {
    const vi = inner3[i], o = i * 3, mi = mEff[i];
    const rx = X[vi], ry = X[vi + 1], rz = X[vi + 2];
    const vx = V[vi], vy = V[vi + 1], vz = V[vi + 2];
    const crx = wy * rz - wz * ry, cry = wz * rx - wx * rz, crz = wx * ry - wy * rx;
    fGrav[o]     += mi * (a0x - (ayB * rz - azB * ry) - (wy * crz - wz * cry) - 2.0 * (wy * vz - wz * vy));
    fGrav[o + 1] += mi * (a0y - (azB * rx - axB * rz) - (wz * crx - wx * crz) - 2.0 * (wz * vx - wx * vz));
    fGrav[o + 2] += mi * (a0z - (axB * ry - ayB * rx) - (wx * cry - wy * crx) - 2.0 * (wx * vy - wy * vx));
  }
  const lp = p.lp, lvel = p.lvel;
  for (let li = 0; li < 6; li++) {
    const o = li * 3, ml = cLobeMass[li];
    const rx = lp[o], ry = lp[o + 1], rz = lp[o + 2];
    const vx = lvel[o], vy = lvel[o + 1], vz = lvel[o + 2];
    const crx = wy * rz - wz * ry, cry = wz * rx - wx * rz, crz = wx * ry - wy * rx;
    fLGrav[o]     += ml * (a0x - (ayB * rz - azB * ry) - (wy * crz - wz * cry) - 2.0 * (wy * vz - wz * vy));
    fLGrav[o + 1] += ml * (a0y - (azB * rx - axB * rz) - (wz * crx - wx * crz) - 2.0 * (wz * vx - wx * vz));
    fLGrav[o + 2] += ml * (a0z - (axB * ry - ayB * rx) - (wx * cry - wy * crx) - 2.0 * (wx * vy - wy * vx));
  }
}

const _animOut = {
  gL: new Float64Array(3),
  gR: new Float64Array(3),
  visPos: new Float64Array(3),
  visRot: new Float64Array(3)
};
const _animTmpQ = new Float64Array(6);
const _animTmpQd = new Float64Array(6);
const _animTmpQdd = new Float64Array(6);
function computeAnimationForces(t) {
  evalAnimationTorsoKinematics(state.anim, t, 1.5 * state.animSpeed, _animTmpQ, _animTmpQd, _animTmpQdd);
  computeTorsoFrameKinematics(_animTmpQ, _animTmpQd, _animTmpQdd, 0, 0, 0, _frameKin);
  const wx = _frameKin.omega[0], wy = _frameKin.omega[1], wz = _frameKin.omega[2];
  const axB = _frameKin.alpha[0], ayB = _frameKin.alpha[1], azB = _frameKin.alpha[2];
  const sLin = Math.cbrt(Math.max(0.10, state.sizeScale));
  const rLx = patchL.G_base[0] - 0.022 * sLin, rLy = patchL.G_base[1] - 0.015 * sLin, rLz = patchL.G_base[2] + 0.055 * sLin;
  const rRx = patchR.G_base[0] + 0.022 * sLin, rRy = patchR.G_base[1] - 0.015 * sLin, rRz = patchR.G_base[2] + 0.055 * sLin;
  const aB0x = _frameKin.gGrav[0] + _frameKin.aInert[0];
  const aB0y = _frameKin.gGrav[1] + _frameKin.aInert[1];
  const aB0z = _frameKin.gGrav[2] + _frameKin.aInert[2];
  const crLx = wy * rLz - wz * rLy, crLy = wz * rLx - wx * rLz, crLz = wx * rLy - wy * rLx;
  _animOut.gL[0] = clamp(aB0x - (ayB * rLz - azB * rLy) - (wy * crLz - wz * crLy), -48, 48);
  _animOut.gL[1] = clamp(aB0y - (azB * rLx - axB * rLz) - (wz * crLx - wx * crLz), -52, 52);
  _animOut.gL[2] = clamp(aB0z - (axB * rLy - ayB * rLx) - (wx * crLy - wy * crLx), -48, 48);
  const crRx = wy * rRz - wz * rRy, crRy = wz * rRx - wx * rRz, crRz = wx * rRy - wy * rRx;
  _animOut.gR[0] = clamp(aB0x - (ayB * rRz - azB * rRy) - (wy * crRz - wz * crRy), -48, 48);
  _animOut.gR[1] = clamp(aB0y - (azB * rRx - axB * rRz) - (wz * crRx - wx * crRz), -52, 52);
  _animOut.gR[2] = clamp(aB0z - (axB * rRy - ayB * rRx) - (wx * crRy - wy * crRx), -48, 48);
  let vx = _animTmpQ[0], vy = _animTmpQ[1], vz = _animTmpQ[2];
  if (state.sensorOn && state.sCount > 0) {
    vx += clamp(-state.sLin[0] * 0.0008, -0.025, 0.025);
    vy += clamp(-state.sLin[1] * 0.0008, -0.025, 0.025);
    vz += clamp(-state.sLin[2] * 0.0008, -0.025, 0.025);
  }
  _animOut.visPos[0] = vx; _animOut.visPos[1] = vy; _animOut.visPos[2] = vz;
  _animOut.visRot[0] = _animTmpQ[3]; _animOut.visRot[1] = _animTmpQ[4]; _animOut.visRot[2] = _animTmpQ[5];
  return _animOut;
}

