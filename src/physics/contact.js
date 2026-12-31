// =====================================================================
// Bilateral Left <-> Right Breast Contact & Momentum Transfer (No Midline Wall!)
// =====================================================================
function makeContactScratch(p) {
  const nT = (p.F_patch.length / 3) | 0;
  const activeTri = new Uint8Array(nT);
  for (let t = 0; t < nT; t++) {
    const la = p.g2l[p.F_patch[t*3]], lb = p.g2l[p.F_patch[t*3+1]], lc = p.g2l[p.F_patch[t*3+2]];
    const wa = la >= 0 ? p.wIn[la] : 0;
    const wb = lb >= 0 ? p.wIn[lb] : 0;
    const wc = lc >= 0 ? p.wIn[lc] : 0;
    activeTri[t] = (wa > 0.12 || wb > 0.12 || wc > 0.12) ? 1 : 0;
  }
  return {
    nT, activeTri,
    nx: new Float64Array(nT), ny: new Float64Array(nT), nz: new Float64Array(nT),
    minX: new Float64Array(nT), maxX: new Float64Array(nT),
    minY: new Float64Array(nT), maxY: new Float64Array(nT),
    minZ: new Float64Array(nT), maxZ: new Float64Array(nT),
    cand: new Int32Array(nT)
  };
}
const cScratchL = makeContactScratch(patchL);
const cScratchR = makeContactScratch(patchR);
const cpOut = new Float64Array(6); // qx, qy, qz, u, v, w

function closestPtOnTri(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx-ax, aby = by-ay, abz = bz-az;
  const acx = cx-ax, acy = cy-ay, acz = cz-az;
  const apx = px-ax, apy = py-ay, apz = pz-az;
  const d1 = abx*apx + aby*apy + abz*apz;
  const d2 = acx*apx + acy*apy + acz*apz;
  if (d1 <= 0 && d2 <= 0) { cpOut[0]=ax; cpOut[1]=ay; cpOut[2]=az; cpOut[3]=1; cpOut[4]=0; cpOut[5]=0; return; }
  const bpx = px-bx, bpy = py-by, bpz = pz-bz;
  const d3 = abx*bpx + aby*bpy + abz*bpz;
  const d4 = acx*bpx + acy*bpy + acz*bpz;
  if (d3 >= 0 && d4 <= d3) { cpOut[0]=bx; cpOut[1]=by; cpOut[2]=bz; cpOut[3]=0; cpOut[4]=1; cpOut[5]=0; return; }
  const vc = d1*d4 - d3*d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    cpOut[0]=ax+v*abx; cpOut[1]=ay+v*aby; cpOut[2]=az+v*abz; cpOut[3]=1-v; cpOut[4]=v; cpOut[5]=0; return;
  }
  const cpx = px-cx, cpy = py-cy, cpz = pz-cz;
  const d5 = abx*cpx + aby*cpy + abz*cpz;
  const d6 = acx*cpx + acy*cpy + acz*cpz;
  if (d6 >= 0 && d5 <= d6) { cpOut[0]=cx; cpOut[1]=cy; cpOut[2]=cz; cpOut[3]=0; cpOut[4]=0; cpOut[5]=1; return; }
  const vb = d5*d2 - d1*d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    cpOut[0]=ax+w*acx; cpOut[1]=ay+w*acy; cpOut[2]=az+w*acz; cpOut[3]=1-w; cpOut[4]=0; cpOut[5]=w; return;
  }
  const va = d3*d6 - d5*d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    cpOut[0]=bx+w*(cx-bx); cpOut[1]=by+w*(cy-by); cpOut[2]=bz+w*(cz-bz); cpOut[3]=0; cpOut[4]=1-w; cpOut[5]=w; return;
  }
  const denom = 1.0 / (va + vb + vc);
  const v = vb * denom, w = vc * denom, u = 1.0 - v - w;
  cpOut[0]=ax+v*abx+w*acx; cpOut[1]=ay+v*aby+w*acy; cpOut[2]=az+v*abz+w*acz;
  cpOut[3]=u; cpOut[4]=v; cpOut[5]=w;
}

function clampVel3(idx) {
  const vx = V[idx], vy = V[idx + 1], vz = V[idx + 2];
  const vm2 = vx * vx + vy * vy + vz * vz;
  if (vm2 > 9.0) { const s = 3.0 / Math.sqrt(vm2); V[idx] = vx * s; V[idx + 1] = vy * s; V[idx + 2] = vz * s; }
}

function resolveOneSideContact(pA, pB, sB, selfBoundX, oppBoundX, clear, doVel) {
  const sideA = pA.side; // -1 for L, +1 for R
  const F = pB.F_patch, nT = sB.nT, activeTri = sB.activeTri;
  const nxArr = sB.nx, nyArr = sB.ny, nzArr = sB.nz;
  const minXArr = sB.minX, maxXArr = sB.maxX, minYArr = sB.minY, maxYArr = sB.maxY, minZArr = sB.minZ, maxZArr = sB.maxZ;
  const cand = sB.cand;
  let nCand = 0;

  // Build normals & AABBs for candidate triangles of pB facing toward pA
  for (let t = 0; t < nT; t++) {
    if (!activeTri[t]) continue;
    const ia = F[t * 3] * 3, ib = F[t * 3 + 1] * 3, ic = F[t * 3 + 2] * 3;
    const ax = X[ia], ay = X[ia + 1], az = X[ia + 2];
    const bx = X[ib], by = X[ib + 1], bz = X[ib + 2];
    const cx = X[ic], cy = X[ic + 1], cz = X[ic + 2];
    const mnX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
    const mxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
    if (sideA < 0 ? (mnX > selfBoundX + 0.016) : (mxX < selfBoundX - 0.016)) continue;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const crx = uy * vz - uz * vy, cry = uz * vx - ux * vz, crz = ux * vy - uy * vx;
    const invNl = 1.0 / (Math.sqrt(crx * crx + cry * cry + crz * crz) || 1e-12);
    const nx = crx * invNl, ny = cry * invNl, nz = crz * invNl;
    if (nx * sideA < -0.15) continue;
    nxArr[t]=nx; nyArr[t]=ny; nzArr[t]=nz;
    minXArr[t]=mnX; maxXArr[t]=mxX;
    minYArr[t] = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy);
    maxYArr[t] = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy);
    minZArr[t] = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
    maxZArr[t] = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
    cand[nCand++] = t;
  }
  if (nCand === 0) return false;

  let anyHit = false;
  const innerA = pA.inner, wInA = pA.wIn, mEffA = pA.bufMEff;
  const g2lB = pB.g2l, wInB = pB.wIn, mEffB = pB.bufMEff;
  const padYZ = 0.016;

  for (let li = 0; li < pA.nIn; li++) {
    const wi = wInA[li];
    if (wi < 0.08) continue;
    const vi = innerA[li]*3;
    const px = X[vi], py = X[vi+1], pz = X[vi+2];
    if (sideA < 0 ? (px < oppBoundX - 0.016) : (px > oppBoundX + 0.016)) continue;

    let bestT = -1, bestD2 = 0.045 * 0.045;
    let bqx = 0, bqy = 0, bqz = 0, bu = 0, bv = 0, bw = 0;
    for (let ci = 0; ci < nCand; ci++) {
      const t = cand[ci];
      if (py < minYArr[t] - padYZ || py > maxYArr[t] + padYZ) continue;
      if (pz < minZArr[t] - padYZ || pz > maxZArr[t] + padYZ) continue;
      const ia = F[t*3]*3, ib = F[t*3+1]*3, ic = F[t*3+2]*3;
      closestPtOnTri(px, py, pz, X[ia], X[ia+1], X[ia+2], X[ib], X[ib+1], X[ib+2], X[ic], X[ic+1], X[ic+2]);
      const dx = px - cpOut[0], dy = py - cpOut[1], dz = pz - cpOut[2];
      const d2 = dx*dx + dy*dy + dz*dz;
      if (d2 < bestD2) {
        bestD2 = d2; bestT = t;
        bqx = cpOut[0]; bqy = cpOut[1]; bqz = cpOut[2];
        bu = cpOut[3]; bv = cpOut[4]; bw = cpOut[5];
      }
    }
    if (bestT < 0) continue;

    const nx = nxArr[bestT], ny = nyArr[bestT], nz = nzArr[bestT];
    const d = (px - bqx)*nx + (py - bqy)*ny + (pz - bqz)*nz;
    if (d >= clear || d <= -0.045) continue;
    const tang2 = bestD2 - d*d;
    if (tang2 > 0.014 * 0.014) continue;

    const pen = clear - d;
    const wp = wi / mEffA[li];
    const ia = F[bestT*3], ib = F[bestT*3+1], ic = F[bestT*3+2];
    const la = g2lB[ia], lb = g2lB[ib], lc = g2lB[ic];
    const wa = la >= 0 ? (wInB[la] / mEffB[la]) : 0;
    const wb = lb >= 0 ? (wInB[lb] / mEffB[lb]) : 0;
    const wc = lc >= 0 ? (wInB[lc] / mEffB[lc]) : 0;
    const wTot = wp + bu*bu*wa + bv*bv*wb + bw*bw*wc;
    if (wTot < 1e-12) continue;

    anyHit = true;
    const lam = (0.52 * pen) / wTot;
    X[vi]   += lam * wp * nx;
    X[vi+1] += lam * wp * ny;
    X[vi+2] += lam * wp * nz;
    const ia3 = ia*3, ib3 = ib*3, ic3 = ic*3;
    if (la >= 0) { const s = lam * bu * wa; X[ia3]-=s*nx; X[ia3+1]-=s*ny; X[ia3+2]-=s*nz; }
    if (lb >= 0) { const s = lam * bv * wb; X[ib3]-=s*nx; X[ib3+1]-=s*ny; X[ib3+2]-=s*nz; }
    if (lc >= 0) { const s = lam * bw * wc; X[ic3]-=s*nx; X[ic3+1]-=s*ny; X[ic3+2]-=s*nz; }

    if (doVel) {
      const vqx = bu*V[ia3] + bv*V[ib3] + bw*V[ic3];
      const vqy = bu*V[ia3+1] + bv*V[ib3+1] + bw*V[ic3+1];
      const vqz = bu*V[ia3+2] + bv*V[ib3+2] + bw*V[ic3+2];
      const rvx = V[vi] - vqx, rvy = V[vi+1] - vqy, rvz = V[vi+2] - vqz;
      const vn = rvx*nx + rvy*ny + rvz*nz;
      if (vn < 0) {
        const jn = -(1.12 * vn) / wTot;
        V[vi] += jn*wp*nx; V[vi+1] += jn*wp*ny; V[vi+2] += jn*wp*nz;
        if (la >= 0) { const s = jn*bu*wa; V[ia3]-=s*nx; V[ia3+1]-=s*ny; V[ia3+2]-=s*nz; }
        if (lb >= 0) { const s = jn*bv*wb; V[ib3]-=s*nx; V[ib3+1]-=s*ny; V[ib3+2]-=s*nz; }
        if (lc >= 0) { const s = jn*bw*wc; V[ic3]-=s*nx; V[ic3+1]-=s*ny; V[ic3+2]-=s*nz; }
        // Subtle fleshy tangential friction
        const vtx = rvx - vn*nx, vty = rvy - vn*ny, vtz = rvz - vn*nz;
        const jt = -0.14 / wTot;
        V[vi] += jt*wp*vtx; V[vi+1] += jt*wp*vty; V[vi+2] += jt*wp*vtz;
        if (la >= 0) { const s = jt*bu*wa; V[ia3]-=s*vtx; V[ia3+1]-=s*vty; V[ia3+2]-=s*vtz; clampVel3(ia3); }
        if (lb >= 0) { const s = jt*bv*wb; V[ib3]-=s*vtx; V[ib3+1]-=s*vty; V[ib3+2]-=s*vtz; clampVel3(ib3); }
        if (lc >= 0) { const s = jt*bw*wc; V[ic3]-=s*vtx; V[ic3+1]-=s*vty; V[ic3+2]-=s*vtz; clampVel3(ic3); }
        clampVel3(vi);
      }
    }
  }
  return anyHit;
}

function resolveBreastContact(pL, pR, sizeScale, h) {
  // 1. Bilateral mammary lobe-to-lobe repulsion (replaces fixed x=+-0.022 wall)
  const sGland = sizeScale < 1.0 ? Math.cbrt(sizeScale) : Math.pow(sizeScale, 0.25);
  const sGland3 = sGland * sGland * sGland;
  for (let i = 0; i < 6; i++) {
    const o1 = i*3;
    const m1 = pL.lobeMass[i] * sGland3, w1 = 1.0 / m1;
    const r1 = pL.lobeRadius[i] * sGland;
    for (let j = 0; j < 6; j++) {
      const o2 = j*3;
      const dx = pL.lp[o1] - pR.lp[o2];
      const dy = pL.lp[o1+1] - pR.lp[o2+1];
      const dz = pL.lp[o1+2] - pR.lp[o2+2];
      const rMin = r1 + pR.lobeRadius[j] * sGland + 0.003;
      const d2 = dx*dx + dy*dy + dz*dz;
      if (d2 < rMin * rMin) {
        const dist = Math.sqrt(d2);
        const nx = dist > 1e-6 ? dx/dist : -1.0;
        const ny = dist > 1e-6 ? dy/dist : 0.0;
        const nz = dist > 1e-6 ? dz/dist : 0.0;
        const pen = rMin - dist;
        const m2 = pR.lobeMass[j] * sGland3, w2 = 1.0 / m2;
        const lam = (0.55 * pen) / (w1 + w2);
        pL.lp[o1] += lam*w1*nx; pL.lp[o1+1] += lam*w1*ny; pL.lp[o1+2] += lam*w1*nz;
        pR.lp[o2] -= lam*w2*nx; pR.lp[o2+1] -= lam*w2*ny; pR.lp[o2+2] -= lam*w2*nz;
        const vn = (pL.lvel[o1]-pR.lvel[o2])*nx + (pL.lvel[o1+1]-pR.lvel[o2+1])*ny + (pL.lvel[o1+2]-pR.lvel[o2+2])*nz;
        if (vn < 0) {
          const imp = -(1.12 * vn) / (w1 + w2);
          pL.lvel[o1] += imp*w1*nx; pL.lvel[o1+1] += imp*w1*ny; pL.lvel[o1+2] += imp*w1*nz;
          pR.lvel[o2] -= imp*w2*nx; pR.lvel[o2+1] -= imp*w2*ny; pR.lvel[o2+2] -= imp*w2*nz;
        }
      }
    }
  }

  // 2. Fast X-axis AABB early-out for skin meshes
  let maxXL = -1e9, minXR = 1e9;
  for (let i = 0; i < pL.nIn; i++) { const x = X[pL.inner[i]*3]; if (x > maxXL) maxXL = x; }
  for (let i = 0; i < pR.nIn; i++) { const x = X[pR.inner[i]*3]; if (x < minXR) minXR = x; }
  const clear = 0.0024;
  if (maxXL + clear + 0.004 < minXR) return;

  // 3. Symmetric 2-pass XPBD vertex-triangle bilateral contact
  let anyHit = false;
  if (resolveOneSideContact(pL, pR, cScratchR, maxXL, minXR, clear, true)) anyHit = true;
  if (resolveOneSideContact(pR, pL, cScratchL, minXR, maxXL, clear, true)) anyHit = true;
  if (anyHit) {
    resolveOneSideContact(pR, pL, cScratchL, minXR, maxXL, clear, false);
    resolveOneSideContact(pL, pR, cScratchR, maxXL, minXR, clear, false);
    for (let i = 0; i < pL.nIn; i++) projectRibcage3D(X, pL.inner[i]*3, pL.ribClear[i], null);
    for (let i = 0; i < pR.nIn; i++) projectRibcage3D(X, pR.inner[i]*3, pR.ribClear[i], null);
  }
}

