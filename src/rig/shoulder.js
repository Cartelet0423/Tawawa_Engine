// =====================================================================
// 3-Bone Hierarchical Dual-Quaternion Skinning (Torso -> Clavicle -> Arm)
// + Pectoralis / Breast Lift Coupling + Arm Collision Capsules
// =====================================================================
const hiPosRest = new Float32Array(hiPos);
// Render-side Taubin geometry smoothing + vertex-normal smoothing on coarse body/arm vertices (eliminates cylindrical Mach bands, 0ms runtime cost)
const smoothStaticBodyNormals = (() => {
  const nv = (hiPosRest.length / 3) | 0;
  const nt = (hiIdx.length / 3) | 0;
  const adj = Array.from({ length: nv }, () => []);
  const edgeCnt = new Map();
  const addEdge = (a, b) => {
    const lo = a < b ? a : b, hi = a < b ? b : a;
    const key = lo * nv + hi;
    const c = edgeCnt.get(key) || 0;
    edgeCnt.set(key, c + 1);
    if (c === 0) { adj[a].push(b); adj[b].push(a); }
  };
  for (let t = 0; t < nt; t++) {
    const a = hiIdx[t * 3], b = hiIdx[t * 3 + 1], c = hiIdx[t * 3 + 2];
    addEdge(a, b); addEdge(b, c); addEdge(c, a);
  }
  const lockedPos = new Uint8Array(nv);
  const isDyn = new Uint8Array(nv);
  for (let k = 0; k < dynOut.length; k++) { lockedPos[dynOut[k]] = 1; isDyn[dynOut[k]] = 1; }
  // Lock 1-ring around dynOut so breast-to-chest seam stays flush, and lock open mesh boundaries (neck/waist/wrists)
  for (let k = 0; k < dynOut.length; k++) {
    const nb = adj[dynOut[k]];
    for (let j = 0; j < nb.length; j++) lockedPos[nb[j]] = 1;
  }
  for (const [key, cnt] of edgeCnt) {
    if (cnt === 1) {
      const a = Math.floor(key / nv), b = key - a * nv;
      lockedPos[a] = 1; lockedPos[b] = 1;
    }
  }
  const tmp = new Float32Array(hiPosRest.length);
  const weights = [0.50, -0.53, 0.50, -0.53, 0.45, -0.47];
  for (let p = 0; p < weights.length; p++) {
    const lam = weights[p];
    const src = (p & 1) === 0 ? hiPosRest : tmp;
    const dst = (p & 1) === 0 ? tmp : hiPosRest;
    for (let v = 0; v < nv; v++) {
      const o = v * 3;
      const nb = adj[v];
      if (lockedPos[v] || nb.length === 0) {
        dst[o] = src[o]; dst[o + 1] = src[o + 1]; dst[o + 2] = src[o + 2];
        continue;
      }
      let ax = 0, ay = 0, az = 0;
      for (let j = 0; j < nb.length; j++) {
        const no = nb[j] * 3;
        ax += src[no]; ay += src[no + 1]; az += src[no + 2];
      }
      const inv = 1.0 / nb.length;
      dst[o]     = src[o]     + lam * (ax * inv - src[o]);
      dst[o + 1] = src[o + 1] + lam * (ay * inv - src[o + 1]);
      dst[o + 2] = src[o + 2] + lam * (az * inv - src[o + 2]);
    }
  }
  hiPos.set(hiPosRest);
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();

  // Reusable normal-only smoothing pass for non-dynamic arm/shoulder/torso vertices
  const nrmTmp = new Float32Array(hiPosRest.length);
  function smoothNormals(passes = 3) {
    const nrm = geo.attributes.normal.array;
    for (let p = 0; p < passes; p++) {
      nrmTmp.set(nrm);
      for (let v = 0; v < nv; v++) {
        if (isDyn[v]) continue;
        const nb = adj[v];
        if (nb.length === 0) continue;
        const o = v * 3;
        let nx = nrmTmp[o] * 0.5, ny = nrmTmp[o + 1] * 0.5, nz = nrmTmp[o + 2] * 0.5;
        const w = 0.5 / nb.length;
        for (let j = 0; j < nb.length; j++) {
          const no = nb[j] * 3;
          nx += nrmTmp[no] * w; ny += nrmTmp[no + 1] * w; nz += nrmTmp[no + 2] * w;
        }
        const invL = 1.0 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1.0);
        nrm[o] = nx * invL; nrm[o + 1] = ny * invL; nrm[o + 2] = nz * invL;
      }
    }
    geo.attributes.normal.needsUpdate = true;
  }
  smoothNormals(3);
  return smoothNormals;
})();
const capPosRest = new Float32Array(capPosArr);
const CLAV_X = 0.020, CLAV_Y = 0.132, CLAV_Z = 0.015; // Sternoclavicular (SC) joint
const SH_X   = 0.142, SH_Y   = 0.115, SH_Z   = -0.024; // True glenohumeral center (aligned with T-pose arm axis)
const ELB_X  = 0.368, ELB_Y  = 0.112, ELB_Z  = -0.028;

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function buildSmoothedRigWeights(posArr, idxArr, nSmooth) {
  const nv = (posArr.length / 3) | 0;
  const w0 = new Float32Array(nv);
  const w1 = new Float32Array(nv);
  const w2 = new Float32Array(nv);
  const wCh = new Float32Array(nv);
  const lock = new Uint8Array(nv);
  for (let i = 0; i < nv; i++) {
    const x = posArr[i * 3], y = posArr[i * 3 + 1], z = posArr[i * 3 + 2];
    const ax = Math.abs(x);
    const tTube = smoothstep(0.158, 0.188, ax);
    const ww2 = (1.0 - tTube) * smoothstep(0.118, 0.174, ax) * smoothstep(0.042, 0.082, y) + tTube;
    // Extend scapula/clavicle (Bone 1) lower on the posterior side (z < 0) so the back axilla transitions smoothly
    const backMask = 1.0 - smoothstep(-0.045, 0.005, z);
    const yLow = 0.082 * (1.0 - backMask) + 0.042 * backMask;
    const yHi  = 0.140 * (1.0 - backMask) + 0.112 * backMask;
    const neckMask = 1.0 - 0.72 * (1.0 - smoothstep(0.025, 0.075, ax)) * smoothstep(0.145, 0.175, y);
    const ww1 = (1.0 - ww2) * smoothstep(0.020, 0.105, ax) * smoothstep(yLow, yHi, y) * neckMask;
    const ww0 = Math.max(0.0, 1.0 - ww1 - ww2);
    w0[i] = ww0; w1[i] = ww1; w2[i] = ww2;
    if (ax > 0.21 || ax < 0.012) lock[i] = 1;
  }
  // Mesh-graph Laplacian smoothing for partition-of-unity bone weights (eliminates sharp weight cliffs)
  const adj = Array.from({ length: nv }, () => []);
  for (let t = 0; t < idxArr.length; t += 3) {
    const a = idxArr[t], b = idxArr[t + 1], c = idxArr[t + 2];
    adj[a].push(b, c); adj[b].push(a, c); adj[c].push(a, b);
  }
  const n0 = new Float32Array(nv), n1 = new Float32Array(nv), n2 = new Float32Array(nv);
  for (let pass = 0; pass < nSmooth; pass++) {
    for (let i = 0; i < nv; i++) {
      const nb = adj[i];
      if (lock[i] || nb.length === 0) {
        n0[i] = w0[i]; n1[i] = w1[i]; n2[i] = w2[i];
        continue;
      }
      let s0 = 0, s1 = 0, s2 = 0;
      for (let j = 0; j < nb.length; j++) {
        const k = nb[j];
        s0 += w0[k]; s1 += w1[k]; s2 += w2[k];
      }
      const inv = 1.0 / nb.length;
      n0[i] = 0.55 * w0[i] + 0.45 * s0 * inv;
      n1[i] = 0.55 * w1[i] + 0.45 * s1 * inv;
      n2[i] = 0.55 * w2[i] + 0.45 * s2 * inv;
    }
    for (let i = 0; i < nv; i++) {
      const sum = Math.max(1e-12, n0[i] + n1[i] + n2[i]);
      w0[i] = n0[i] / sum; w1[i] = n1[i] / sum; w2[i] = n2[i] / sum;
    }
  }
  for (let i = 0; i < nv; i++) {
    const y = posArr[i * 3 + 1], z = posArr[i * 3 + 2];
    wCh[i] = (1.0 - w2[i]) * (1.0 - w1[i]) * smoothstep(-0.040, 0.115, y) * smoothstep(0.008, 0.068, z);
  }
  return { w0, w1, w2, wCh };
}

const hiWeights = buildSmoothedRigWeights(hiPosRest, hiIdx, 5);
const coWeights = buildSmoothedRigWeights(V0_REST, F, 3);

const dynSet = new Set(dynOut);
const _rigIdx = [], _rigSide = [], _rigW0 = [], _rigW1 = [], _rigW2 = [], _rigWCh = [];
for (let i = 0; i < hiPosRest.length / 3; i++) {
  if (dynSet.has(i)) continue;
  const w0 = hiWeights.w0[i], w1 = hiWeights.w1[i], w2 = hiWeights.w2[i], wCh = hiWeights.wCh[i];
  if (w1 > 1e-4 || w2 > 1e-4 || wCh > 1e-4) {
    _rigIdx.push(i);
    _rigSide.push(hiPosRest[i * 3] < 0 ? -1 : 1);
    _rigW0.push(w0);
    _rigW1.push(w1);
    _rigW2.push(w2);
    _rigWCh.push(wCh);
  }
}
const rigIdx = new Uint16Array(_rigIdx);
const rigSide = new Int8Array(_rigSide);
const rigW0 = new Float32Array(_rigW0);
const rigW1 = new Float32Array(_rigW1);
const rigW2 = new Float32Array(_rigW2);
const rigWCh = new Float32Array(_rigWCh);

const _capArmIdx = [], _capArmSide = [];
for (let i = 0; i < capPosRest.length / 3; i++) {
  const x = capPosRest[i * 3];
  if (Math.abs(x) > 0.20) {
    _capArmIdx.push(i);
    _capArmSide.push(x < 0 ? -1 : 1);
  }
}
const capArmIdx = new Uint16Array(_capArmIdx);
const capArmSide = new Int8Array(_capArmSide);

function qMul(a, b, out) {
  const ax=a[0], ay=a[1], az=a[2], aw=a[3];
  const bx=b[0], by=b[1], bz=b[2], bw=b[3];
  out[0] = aw*bx + ax*bw + ay*bz - az*by;
  out[1] = aw*by - ax*bz + ay*bw + az*bx;
  out[2] = aw*bz + ax*by - ay*bx + az*bw;
  out[3] = aw*bw - ax*bx - ay*by - az*bz;
}
function qRot(q, vx, vy, vz, out) {
  const qx=q[0], qy=q[1], qz=q[2], qw=q[3];
  const tx = 2*(qy*vz - qz*vy), ty = 2*(qz*vx - qx*vz), tz = 2*(qx*vy - qy*vx);
  out[0] = vx + qw*tx + (qy*tz - qz*ty);
  out[1] = vy + qw*ty + (qz*tx - qx*tz);
  out[2] = vz + qw*tz + (qx*ty - qy*tx);
}
function buildQuat(side, dElevDeg, dFwdDeg, out) {
  const hz = side * dElevDeg * Math.PI / 360;
  const hy = -side * dFwdDeg * Math.PI / 360;
  const cz = Math.cos(hz), sz = Math.sin(hz);
  const cy = Math.cos(hy), sy = Math.sin(hy);
  out[0] = -sz * sy; out[1] = cz * sy; out[2] = sz * cy; out[3] = cz * cy;
  if (out[3] < 0) { out[0]=-out[0]; out[1]=-out[1]; out[2]=-out[2]; out[3]=-out[3]; }
}
function swingQuat(vx0, vy0, vz0, vx1, vy1, vz1, out) {
  const l0 = Math.hypot(vx0, vy0, vz0) || 1.0;
  const l1 = Math.hypot(vx1, vy1, vz1) || 1.0;
  const a0 = vx0 / l0, a1 = vy0 / l0, a2 = vz0 / l0;
  const b0 = vx1 / l1, b1 = vy1 / l1, b2 = vz1 / l1;
  const dot = clamp(a0*b0 + a1*b1 + a2*b2, -1.0, 1.0);
  if (dot < -0.99999) {
    let cx = a1*0 - a2*1, cy = a2*0 - a0*0, cz = a0*1 - a1*0;
    let cl = Math.hypot(cx, cy, cz);
    if (cl < 1e-4) { cx = a1*1 - a2*0; cy = a2*0 - a0*1; cz = a0*0 - a1*0; cl = Math.hypot(cx, cy, cz) || 1.0; }
    out[0] = cx / cl; out[1] = cy / cl; out[2] = cz / cl; out[3] = 0.0;
    return;
  }
  const cx = a1*b2 - a2*b1, cy = a2*b0 - a0*b2, cz = a0*b1 - a1*b0;
  const w = 1.0 + dot;
  const inv = 1.0 / (Math.hypot(cx, cy, cz, w) || 1.0);
  out[0] = cx * inv; out[1] = cy * inv; out[2] = cz * inv; out[3] = w * inv;
  if (out[3] < 0) { out[0]=-out[0]; out[1]=-out[1]; out[2]=-out[2]; out[3]=-out[3]; }
}
function computeArmDir(side, elevDeg, fwdDeg, out) {
  const fwdPos = Math.max(0.0, fwdDeg - 8.0);
  const lowLift = (1.0 - smoothstep(10.0, 85.0, elevDeg)) * (0.42 * fwdPos);
  const elEff = clamp(elevDeg + lowLift, -18.0, 165.0) * Math.PI / 180.0;
  const fw = fwdDeg * Math.PI / 180.0;
  const s = Math.sin(elEff), c = -Math.cos(elEff);
  const dx = side * s * Math.cos(fw);
  const dy = c;
  const dz = Math.abs(s) * Math.sin(fw);
  const inv = 1.0 / (Math.hypot(dx, dy, dz) || 1.0);
  out[0] = dx * inv; out[1] = dy * inv; out[2] = dz * inv;
}
function dqFromPivotRot(q, px, py, pz, rOut, dOut) {
  rOut[0]=q[0]; rOut[1]=q[1]; rOut[2]=q[2]; rOut[3]=q[3];
  const tmp = [0, 0, 0];
  qRot(q, px, py, pz, tmp);
  const tx = px - tmp[0], ty = py - tmp[1], tz = pz - tmp[2];
  const qx=q[0], qy=q[1], qz=q[2], qw=q[3];
  dOut[0] = 0.5 * ( tx*qw + ty*qz - tz*qy);
  dOut[1] = 0.5 * (-tx*qz + ty*qw + tz*qx);
  dOut[2] = 0.5 * ( tx*qy - ty*qx + tz*qw);
  dOut[3] = 0.5 * (-tx*qx - ty*qy - tz*qz);
}
function dqMul(r1, d1, r2, d2, rOut, dOut) {
  const a = [0,0,0,0], b = [0,0,0,0];
  qMul(r1, r2, rOut);
  qMul(r1, d2, a);
  qMul(d1, r2, b);
  dOut[0]=a[0]+b[0]; dOut[1]=a[1]+b[1]; dOut[2]=a[2]+b[2]; dOut[3]=a[3]+b[3];
}
function dqTransform(r, d, px, py, pz, out) {
  const inv = 1.0 / (Math.hypot(r[0], r[1], r[2], r[3]) || 1.0);
  const rx=r[0]*inv, ry=r[1]*inv, rz=r[2]*inv, rw=r[3]*inv;
  const dx=d[0]*inv, dy=d[1]*inv, dz=d[2]*inv, dw=d[3]*inv;
  const tx = 2 * (-dw*rx + dx*rw - dy*rz + dz*ry);
  const ty = 2 * (-dw*ry + dy*rw - dz*rx + dx*rz);
  const tz = 2 * (-dw*rz + dz*rw - dx*ry + dy*rx);
  const ax = 2 * (ry*pz - rz*py), ay = 2 * (rz*px - rx*pz), az = 2 * (rx*py - ry*px);
  out[0] = px + rw*ax + (ry*az - rz*ay) + tx;
  out[1] = py + rw*ay + (rz*ax - rx*az) + ty;
  out[2] = pz + rw*az + (rx*ay - ry*ax) + tz;
}

const armCaps = [
  { ax: -SH_X, ay: SH_Y, az: SH_Z, bx: -ELB_X, by: ELB_Y, bz: ELB_Z, r0: 0.038, r1: 0.030 },
  { ax:  SH_X, ay: SH_Y, az: SH_Z, bx:  ELB_X, by: ELB_Y, bz: ELB_Z, r0: 0.038, r1: 0.030 }
];
const _dqTmpP = [0, 0, 0];
const _dqR = [0, 0, 0, 1], _dqD = [0, 0, 0, 0];
let _innerMask = null;

function makeSideDQs(side, elevDeg, fwdDeg) {
  const clavElev = clamp((elevDeg - 90.0) * 0.18, -18.0, 16.0);
  const clavFwd  = clamp((fwdDeg - 8.0) * 0.20, -10.0, 26.0);
  const qC = [0,0,0,1], qHWorld = [0,0,0,1], qCConj = [0,0,0,1], qTmp = [0,0,0,1], qHLocal = [0,0,0,1];
  buildQuat(side, clavElev, clavFwd, qC);
  const vClavArm = [0,0,0], vWorld = [0,0,0];
  qRot(qC, side, 0, 0, vClavArm);
  computeArmDir(side, elevDeg, fwdDeg, vWorld);
  swingQuat(vClavArm[0], vClavArm[1], vClavArm[2], vWorld[0], vWorld[1], vWorld[2], qHWorld);
  qCConj[0] = -qC[0]; qCConj[1] = -qC[1]; qCConj[2] = -qC[2]; qCConj[3] = qC[3];
  qMul(qCConj, qHWorld, qTmp);
  qMul(qTmp, qC, qHLocal);
  if (qHLocal[3] < 0) { for (let k=0;k<4;k++) qHLocal[k] = -qHLocal[k]; }

  const r1 = [0,0,0,1], d1 = [0,0,0,0];
  const rH = [0,0,0,1], dH = [0,0,0,0];
  const r2 = [0,0,0,1], d2 = [0,0,0,0];
  dqFromPivotRot(qC, side * CLAV_X, CLAV_Y, CLAV_Z, r1, d1);
  dqFromPivotRot(qHLocal, side * SH_X, SH_Y, SH_Z, rH, dH);
  dqMul(r1, d1, rH, dH, r2, d2);
  if (r1[3] < 0) { for (let k=0;k<4;k++){ r1[k]=-r1[k]; d1[k]=-d1[k]; } }
  if (r2[3] < 0) { for (let k=0;k<4;k++){ r2[k]=-r2[k]; d2[k]=-d2[k]; } }
  return { r1, d1, r2, d2 };
}

const _p1Tmp = [0, 0, 0], _p2Tmp = [0, 0, 0];
const _pecRefRest = [0, 0, 0];
{
  const dqStand = makeSideDQs(1, 22, 8);
  dqTransform(dqStand.r1, dqStand.d1, 0.085, 0.132, 0.024, _pecRefRest);
}

function skinPointHybrid(dq, w0, w1, w2, rx, ry, rz, alphaDQS, alphaLBS, out) {
  _dqR[0] = w1*dq.r1[0] + w2*dq.r2[0];
  _dqR[1] = w1*dq.r1[1] + w2*dq.r2[1];
  _dqR[2] = w1*dq.r1[2] + w2*dq.r2[2];
  _dqR[3] = w0 + w1*dq.r1[3] + w2*dq.r2[3];
  _dqD[0] = w1*dq.d1[0] + w2*dq.d2[0];
  _dqD[1] = w1*dq.d1[1] + w2*dq.d2[1];
  _dqD[2] = w1*dq.d1[2] + w2*dq.d2[2];
  _dqD[3] = w1*dq.d1[3] + w2*dq.d2[3];
  dqTransform(_dqR, _dqD, rx, ry, rz, out);
  if (alphaLBS > 1e-4) {
    let lx = w0 * rx, ly = w0 * ry, lz = w0 * rz;
    if (w1 > 1e-5) {
      dqTransform(dq.r1, dq.d1, rx, ry, rz, _p1Tmp);
      lx += w1 * _p1Tmp[0]; ly += w1 * _p1Tmp[1]; lz += w1 * _p1Tmp[2];
    }
    if (w2 > 1e-5) {
      dqTransform(dq.r2, dq.d2, rx, ry, rz, _p2Tmp);
      lx += w2 * _p2Tmp[0]; ly += w2 * _p2Tmp[1]; lz += w2 * _p2Tmp[2];
    }
    out[0] = alphaDQS * out[0] + alphaLBS * lx;
    out[1] = alphaDQS * out[1] + alphaLBS * ly;
    out[2] = alphaDQS * out[2] + alphaLBS * lz;
  }
}

function updateArmAndShoulderPose(elevDeg, fwdDeg) {
  const dqL = makeSideDQs(-1, elevDeg, fwdDeg);
  const dqR = makeSideDQs( 1, elevDeg, fwdDeg);

  // Derive pectoralis & breast suspension from clavicle displacement relative to natural standing (elev=22, fwd=8)
  dqTransform(dqR.r1, dqR.d1, 0.085, 0.132, 0.024, _dqTmpP);
  const clavDx = _dqTmpP[0] - _pecRefRest[0];
  const clavDy = _dqTmpP[1] - _pecRefRest[1];
  const clavDz = _dqTmpP[2] - _pecRefRest[2];

  const uFwd  = clamp((fwdDeg - 8) / 110, -0.35, 1.0);
  const liftY = clavDy * 0.96;
  const liftX = clavDx * 0.45 - Math.max(0, uFwd) * 0.008;
  const liftZ = clavDz * 0.55 + Math.max(0, uFwd) * 0.004;

  // Rotation-aware hybrid DQS/LBS:
  //   - Preserves volume near natural/T-pose
  //   - Smoothly blends LBS for overhead elevation OR large forward/crossing rotation to eliminate posterior axilla bulge
  const rotMag = 1.0 - Math.abs(dqR.r2[3]);
  const alphaLBS = Math.max(smoothstep(90, 145, elevDeg) * 0.85, smoothstep(0.14, 0.36, rotMag) * 0.65);
  const alphaDQS = 1.0 - alphaLBS;

  const posArr = geo.attributes.position.array;
  for (let k = 0; k < rigIdx.length; k++) {
    const i3 = rigIdx[k] * 3;
    const s = rigSide[k];
    const dq = s < 0 ? dqL : dqR;
    const w0 = rigW0[k], w1 = rigW1[k], w2 = rigW2[k], wCh = rigWCh[k];
    const rx = hiPosRest[i3], ry = hiPosRest[i3+1], rz = hiPosRest[i3+2];
    skinPointHybrid(dq, w0, w1, w2, rx, ry, rz, alphaDQS, alphaLBS, _dqTmpP);
    if (wCh > 1e-4) {
      const wMidX = smoothstep(0.008, 0.055, Math.abs(rx));
      _dqTmpP[0] += s * liftX * wCh * wMidX;
      _dqTmpP[1] += liftY * wCh;
      _dqTmpP[2] += liftZ * wCh;
    }
    posArr[i3] = _dqTmpP[0]; posArr[i3+1] = _dqTmpP[1]; posArr[i3+2] = _dqTmpP[2];
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();
  smoothStaticBodyNormals(3);

  // Update elbow caps with 100% Bone 2 (rigid upper arm)
  const cArr = capGeo.attributes.position.array;
  for (let k = 0; k < capArmIdx.length; k++) {
    const i3 = capArmIdx[k] * 3;
    const dq = capArmSide[k] < 0 ? dqL : dqR;
    dqTransform(dq.r2, dq.d2, capPosRest[i3], capPosRest[i3+1], capPosRest[i3+2], _dqTmpP);
    cArr[i3] = _dqTmpP[0]; cArr[i3+1] = _dqTmpP[1]; cArr[i3+2] = _dqTmpP[2];
  }
  capGeo.attributes.position.needsUpdate = true;
  capGeo.computeVertexNormals();

  // Update collision capsules
  for (let c = 0; c < 2; c++) {
    const s = c === 0 ? -1 : 1;
    const dq = s < 0 ? dqL : dqR;
    dqTransform(dq.r2, dq.d2, s * SH_X, SH_Y, SH_Z, _dqTmpP);
    armCaps[c].ax = _dqTmpP[0]; armCaps[c].ay = _dqTmpP[1]; armCaps[c].az = _dqTmpP[2];
    dqTransform(dq.r2, dq.d2, s * ELB_X, ELB_Y, ELB_Z, _dqTmpP);
    armCaps[c].bx = _dqTmpP[0]; armCaps[c].by = _dqTmpP[1]; armCaps[c].bz = _dqTmpP[2];
  }

  // Apply the EXACT same 3-bone hybrid skinning + pectoralis lift to V0 & non-inner X boundary
  // so the dynOut subdivision seam matches the upper chest/axilla with ZERO step/groove!
  if (typeof patchL !== 'undefined' && typeof patchR !== 'undefined') {
    if (!_innerMask) {
      _innerMask = new Uint8Array(nVerts);
      for (let i = 0; i < patchL.inner.length; i++) _innerMask[patchL.inner[i]] = 1;
      for (let i = 0; i < patchR.inner.length; i++) _innerMask[patchR.inner[i]] = 1;
    }
    for (let i = 0; i < nVerts; i++) {
      const i3 = i * 3;
      const rx = V0_REST[i3], ry = V0_REST[i3 + 1], rz = V0_REST[i3 + 2];
      const s = rx < 0 ? -1 : 1;
      const dq = s < 0 ? dqL : dqR;
      const w0 = coWeights.w0[i], w1 = coWeights.w1[i], w2 = coWeights.w2[i], wCh = coWeights.wCh[i];
      if (w1 > 1e-4 || w2 > 1e-4) {
        skinPointHybrid(dq, w0, w1, w2, rx, ry, rz, alphaDQS, alphaLBS, _dqTmpP);
      } else {
        _dqTmpP[0] = rx; _dqTmpP[1] = ry; _dqTmpP[2] = rz;
      }
      if (wCh > 1e-4) {
        const wMidX = smoothstep(0.008, 0.055, Math.abs(rx));
        _dqTmpP[0] += s * liftX * wCh * wMidX;
        _dqTmpP[1] += liftY * wCh;
        _dqTmpP[2] += liftZ * wCh;
      }
      V0[i3] = _dqTmpP[0]; V0[i3 + 1] = _dqTmpP[1]; V0[i3 + 2] = _dqTmpP[2];
      if (!_innerMask[i]) {
        X[i3] = _dqTmpP[0]; X[i3 + 1] = _dqTmpP[1]; X[i3 + 2] = _dqTmpP[2];
      }
    }
    for (const p of [patchL, patchR]) {
      const s = p.side;
      p.G_base[0] = p.G_base0[0] + s * liftX * 0.80;
      p.G_base[1] = p.G_base0[1] + liftY * 0.90;
      p.G_base[2] = p.G_base0[2] + liftZ * 0.80;
      for (let l = 0; l < 6; l++) {
        const o = l * 3;
        const wLobe = smoothstep(-0.035, 0.055, p.lobes0Rest[o + 1]);
        const wf = 0.65 + 0.35 * wLobe;
        p.lobes0[o]     = p.lobes0Rest[o]     + s * liftX * wf;
        p.lobes0[o + 1] = p.lobes0Rest[o + 1] + liftY * wf;
        p.lobes0[o + 2] = p.lobes0Rest[o + 2] + liftZ * wf;
      }
    }
  }
}

