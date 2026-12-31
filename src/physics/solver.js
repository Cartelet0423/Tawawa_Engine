const vNrmBuf = new Float64Array(nVerts * 3);
const ngABuf = new Float64Array(nVerts * 3);

function ribcageDist3D(x, y, z) {
  const Rx = Math.max(0.05, RIB_P[0] + RIB_P[1] * y);
  const Rz = Math.max(0.04, RIB_P[2] + RIB_P[3] * y);
  const Zc = RIB_P[4] + RIB_P[5] * y;
  const ux = x / Rx, uz = (z - Zc) / Rz;
  const r = Math.sqrt(ux * ux + uz * uz) || 1e-12;
  const gx = ux / (Rx * r), gz = uz / (Rz * r);
  const gy = -(ux * ux * RIB_P[1] / Rx + uz * uz * RIB_P[3] / Rz + uz * RIB_P[5] / Rz) / r;
  const gn = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1e-12;
  return (r - 1.0) / gn;
}

function projectRibcage3D(arr, idx3, minClear, velArr) {
  const x = arr[idx3], y = arr[idx3 + 1], z = arr[idx3 + 2];
  const Rx = Math.max(0.05, RIB_P[0] + RIB_P[1] * y);
  const Rz = Math.max(0.04, RIB_P[2] + RIB_P[3] * y);
  const Zc = RIB_P[4] + RIB_P[5] * y;
  const ux = x / Rx, uz = (z - Zc) / Rz;
  const r2 = ux * ux + uz * uz;
  // Fast skip when clearly outside ribcage
  if (r2 > 1.25) return;
  const r = Math.sqrt(r2) || 1e-12;
  const gx = ux / (Rx * r), gz = uz / (Rz * r);
  const gy = -(ux * ux * RIB_P[1] / Rx + uz * uz * RIB_P[3] / Rz + uz * RIB_P[5] / Rz) / r;
  const gn = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1e-12;
  const dist = (r - 1.0) / gn;
  if (dist < minClear) {
    const invGn = 1.0 / gn;
    const unx = gx * invGn, uny = gy * invGn, unz = gz * invGn;
    const push = minClear - dist;
    arr[idx3] += push * unx; arr[idx3 + 1] += push * uny; arr[idx3 + 2] += push * unz;
    if (velArr) {
      const vn = velArr[idx3] * unx + velArr[idx3 + 1] * uny + velArr[idx3 + 2] * unz;
      if (vn < 0) {
        velArr[idx3] -= vn * unx; velArr[idx3 + 1] -= vn * uny; velArr[idx3 + 2] -= vn * unz;
      }
    }
  }
}

// v14.7 Operator-Split Physics Step (Optimized):
//   A) True 1G Gravity & Hydrostatic acceleration (single-pass mathematically equivalent)
//   B) Internal Elastic Forces (Cooper's ligaments, adipose gel cushion, skin edges, bending, Young-Laplace)
//   C) Momentum-Conserving High-Frequency Velocity Laplacian (inner-inner edges ONLY -> zero drag on gravity!)
//   D) XPBD 2-pass Volume Projection + Contacts
function projectArmCapsules(arr, o, margin, wFactor, refX, refY, refZ, velArr) {
  let hit = false;
  const px = arr[o], py = arr[o + 1], pz = arr[o + 2];
  for (let c = 0; c < 2; c++) {
    const cap = armCaps[c];
    const abx = cap.bx - cap.ax, aby = cap.by - cap.ay, abz = cap.bz - cap.az;
    const ab2 = abx * abx + aby * aby + abz * abz + 1e-12;
    let tSeg = ((px - cap.ax) * abx + (py - cap.ay) * aby + (pz - cap.az) * abz) / ab2;
    if (tSeg < 0.12) tSeg = 0.12; else if (tSeg > 1.0) tSeg = 1.0;
    const qx = cap.ax + tSeg * abx, qy = cap.ay + tSeg * aby, qz = cap.az + tSeg * abz;
    const dxA = arr[o] - qx, dyA = arr[o + 1] - qy, dzA = arr[o + 2] - qz;
    const rA = cap.r0 + (cap.r1 - cap.r0) * tSeg + margin;
    const dA2 = dxA * dxA + dyA * dyA + dzA * dzA;
    if (dA2 < rA * rA) {
      const dA = Math.sqrt(dA2);
      hit = true;
      // Chest/breast-side reference vector perpendicular to arm axis prevents tunneling & dragging across the capsule centerline
      const rx0 = refX - qx, ry0 = refY - qy, rz0 = refZ - qz;
      const rDot = (rx0 * abx + ry0 * aby + rz0 * abz) / ab2;
      const rpx = rx0 - rDot * abx, rpy = ry0 - rDot * aby, rpz = rz0 - rDot * abz;
      const rpLen = Math.sqrt(rpx * rpx + rpy * rpy + rpz * rpz);
      let nx, ny, nz;
      if (dA < 1e-5 || (dA < 0.80 * rA && rpLen > 1e-5 && (dxA * rpx + dyA * rpy + dzA * rpz) < 0)) {
        // Rescued back to the breast/chest side of the arm
        const invR = 1.0 / (rpLen || 1.0);
        nx = rpx * invR; ny = rpy * invR; nz = rpz * invR;
        const tx = qx + nx * rA, ty = qy + ny * rA, tz = qz + nz * rA;
        arr[o]     += (tx - arr[o]) * wFactor;
        arr[o + 1] += (ty - arr[o + 1]) * wFactor;
        arr[o + 2] += (tz - arr[o + 2]) * wFactor;
      } else {
        const invD = 1.0 / dA;
        nx = dxA * invD; ny = dyA * invD; nz = dzA * invD;
        const push = (rA - dA) * wFactor;
        arr[o]     += nx * push;
        arr[o + 1] += ny * push;
        arr[o + 2] += nz * push;
      }
      if (velArr) {
        const vn = velArr[o] * nx + velArr[o + 1] * ny + velArr[o + 2] * nz;
        if (vn < 0) {
          velArr[o] -= vn * nx; velArr[o + 1] -= vn * ny; velArr[o + 2] -= vn * nz;
        }
      }
    }
  }
  return hit;
}

function syncPatchParams(p, cooperStretch, cooperCut, sizeScale) {
  if (p._pStretch === cooperStretch && p._pCut === cooperCut && p._pSize === sizeScale) return;
  p._pStretch = cooperStretch;
  p._pCut = cooperCut;
  p._pSize = sizeScale;

  const sLin = Math.cbrt(sizeScale);
  const isSmall = sizeScale < 1.0;
  const sGland = isSmall ? sLin : Math.pow(sizeScale, 0.25);
  p._sLin = sLin;
  p._sGland = sGland;
  p._sGland3 = sGland * sGland * sGland;
  p._sNipDuct = isSmall ? Math.pow(sizeScale, 0.24) : sLin;
  p._hydroScale = isSmall ? Math.pow(sizeScale, 1.6) : 1.0;
  p._gravScale = isSmall ? (0.42 + 0.58 * sizeScale) : 1.0;
  p._volTarget = p.vol0 + (sizeScale - 1.0) * BREAST_BASE_VOL;
  p._stFactor = 1.0 - 0.55 * cooperStretch;
  p._sLin15 = sLin * Math.sqrt(sLin);
  const meanArea = p.meanArea0 * sLin * sLin;
  p._gammaPos = 24.0 * meanArea * 120.0;
  p._gammaConc = 340.0 * meanArea * 120.0;
  p._toeStrain = 0.34 + 0.14 * Math.max(cooperStretch, 0.7 * cooperCut);
  p._maxPocket = (0.050 + 0.080 * Math.max(cooperCut, 0.6 * cooperStretch)) * sLin;

  const nIn = p.nIn, wIn = p.wIn, massSkin = p.massSkin, cutOrder = p.cutOrder;
  const L0_c1 = p.L0_c1, L0_c2 = p.L0_c2, H0_in = p.H0_in;
  const cAlive = p._cAlive, cL1_0 = p._cL1_0, cL1Rest = p._cL1Rest, cL2Rest = p._cL2Rest;
  const cLmax = p._cLmax, cGelF = p._cGelF, cCurvMem = p._cCurvMem, cH0eff = p._cH0eff;
  const cInvMGrav = p._cInvMGrav, cMEff = p._cMEffConst;
  const stMul1 = 0.92 + 0.34 * cooperStretch;
  const stMul2 = 0.94 + 0.34 * cooperStretch;
  const stGel = 1.0 - 0.5 * cooperStretch;

  for (let i = 0; i < nIn; i++) {
    const wi = wIn[i];
    const sLoc = 1.0 + (sLin - 1.0) * wi;
    const thr = 1.0 - cutOrder[i];
    const alive = clamp(1.0 - (cooperCut - thr) / 0.22, 0, 1);
    cAlive[i] = alive;
    const l10 = L0_c1[i] * sLoc;
    cL1_0[i] = l10;
    cL1Rest[i] = l10 * stMul1;
    cL2Rest[i] = L0_c2[i] * sLoc * stMul2;
    cLmax[i] = l10 * (1.55 + 1.25 * (1.0 - alive) + 0.35 * cooperStretch);
    cGelF[i] = 0.22 + 0.78 * alive * stGel;
    cCurvMem[i] = 0.55 * (0.30 + 0.70 * alive * stGel);
    cH0eff[i] = isSmall ? (H0_in[i] * sLin) : H0_in[i];
    const mScaleGrav = Math.max(0.25, 1.0 + (sizeScale - 1.0) * wi);
    cInvMGrav[i] = 1.0 / (massSkin[i] * 1.35 * mScaleGrav);
    cMEff[i] = massSkin[i] * Math.max(0.22, 1.0 + (sizeScale - 1.0) * wi);
  }
  const nE = p.nE, wEdge = p.wEdge, L0 = p.L0, cLr = p._cLrEdge;
  for (let ei = 0; ei < nE; ei++) {
    const we = wEdge[ei];
    cLr[ei] = L0[ei] * (1.0 + (sLin - 1.0) * we) * (1.0 - 0.025 * we);
  }
}

function stepPatchV14_4(p, cooperStretch, cooperCut, sizeScale, gVec, glassPlane, squeezeX, touch, h, damp, dampRel, braSupport, braGather) {
  syncPatchParams(p, cooperStretch, cooperCut, sizeScale);

  const { side, inner3, nIn, nFP, fA3, fB3, fC3, fLa, fLb, fLc,
          nE, eU3, eV3, eLu, eLv, nInE, inEU3, inEV3, inELu, inELv,
          nH, hU3, hV3, hO03, hO13, hLu, hLv, hLo0, hLo1,
          nippleIdx, collarIdx, wIn, wIn15, kCollar, dot0Cap, minDotArr, imfBendMul, ribClear, imfV,
          G_base, lobes0, lp, lvel, lobeMass, lobeRadius, ductEdges, L0_ducts,
          nl1, nl2, wNipple, L0_nipple } = p;

  const sGland = p._sGland, sGland3 = p._sGland3, sNipDuct = p._sNipDuct;
  const hydroScale = p._hydroScale, gravScale = p._gravScale;
  const volTarget = p._volTarget, stFactor = p._stFactor, sLin15 = p._sLin15;
  const gammaPos = p._gammaPos, gammaConc = p._gammaConc;
  const toeStrain = p._toeStrain, maxPocket = p._maxPocket;

  const cAlive = p._cAlive, cL1_0 = p._cL1_0, cL1Rest = p._cL1Rest, cL2Rest = p._cL2Rest;
  const cLmax = p._cLmax, cGelF = p._cGelF, cCurvMem = p._cCurvMem, cH0eff = p._cH0eff;
  const cInvMGrav = p._cInvMGrav, mEff = p._cMEffConst, cLrEdge = p._cLrEdge;
  // Keep p.bufMEff synced for resolveBreastContact
  const bufMEff = p.bufMEff;
  for (let i = 0; i < nIn; i++) bufMEff[i] = mEff[i];

  const gxV = gVec[0], gyV = gVec[1], gzV = gVec[2];
  const invH = 1.0 / h;

  // --- STEP A: True 1.0G Gravity & Hydrostatic Fat Acceleration (1-pass mathematically exact!) ---
  const ox = G_base[0], oy = G_base[1], oz = G_base[2];
  const rhoFat = 740.0;
  const hydroCoeff = (rhoFat * hydroScale) / 6.0;
  const gravCoeff = 0.25 * (rhoFat * gravScale);
  const fGrav = p.bufGrav; fGrav.fill(0);
  const areaN = p.bufAreaN; areaN.fill(0);
  let vCurrLocal = 0, gDotSum = 0;

  for (let k = 0; k < nFP; k++) {
    const ia = fA3[k], ib = fB3[k], ic = fC3[k];
    const ax = X[ia] - ox, ay = X[ia + 1] - oy, az = X[ia + 2] - oz;
    const bx = X[ib] - ox, by = X[ib + 1] - oy, bz = X[ib + 2] - oz;
    const cx = X[ic] - ox, cy = X[ic + 1] - oy, cz = X[ic + 2] - oz;
    const bcx = by * cz - bz * cy, bcy = bz * cx - bx * cz, bcz = bx * cy - by * cx;
    const cax = cy * az - cz * ay, cay = cz * ax - cx * az, caz = cx * ay - cy * ax;
    const abx = ay * bz - az * by, aby = az * bx - ax * bz, abz = ax * by - ay * bx;
    const Vt = (ax * bcx + ay * bcy + az * bcz) * (1.0 / 6.0);
    const gdot = 0.25 * ((ax + bx + cx) * gxV + (ay + by + cy) * gyV + (az + bz + cz) * gzV);
    vCurrLocal += Vt;
    gDotSum += Vt * gdot;

    const fpRaw = hydroCoeff * gdot;
    const rG = gravCoeff * Vt;
    const fg2x = rG * gxV, fg2y = rG * gyV, fg2z = rG * gzV;
    const la = fLa[k], lb = fLb[k], lc = fLc[k];
    if (la >= 0) {
      const o = la * 3;
      fGrav[o] += fpRaw * bcx + fg2x; fGrav[o + 1] += fpRaw * bcy + fg2y; fGrav[o + 2] += fpRaw * bcz + fg2z;
      areaN[o] += bcx; areaN[o + 1] += bcy; areaN[o + 2] += bcz;
    }
    if (lb >= 0) {
      const o = lb * 3;
      fGrav[o] += fpRaw * cax + fg2x; fGrav[o + 1] += fpRaw * cay + fg2y; fGrav[o + 2] += fpRaw * caz + fg2z;
      areaN[o] += cax; areaN[o + 1] += cay; areaN[o + 2] += caz;
    }
    if (lc >= 0) {
      const o = lc * 3;
      fGrav[o] += fpRaw * abx + fg2x; fGrav[o + 1] += fpRaw * aby + fg2y; fGrav[o + 2] += fpRaw * abz + fg2z;
      areaN[o] += abx; areaN[o + 1] += aby; areaN[o + 2] += abz;
    }
  }
  const gDotMeanCoeff = hydroCoeff * (gDotSum / Math.max(1e-8, vCurrLocal));

  for (let i = 0; i < nIn; i++) {
    const vi = inner3[i], o = i * 3;
    const sc = h * wIn[i] * cInvMGrav[i];
    V[vi]     += (fGrav[o]     - gDotMeanCoeff * areaN[o])     * sc;
    V[vi + 1] += (fGrav[o + 1] - gDotMeanCoeff * areaN[o + 1]) * sc;
    V[vi + 2] += (fGrav[o + 2] - gDotMeanCoeff * areaN[o + 2]) * sc;
  }
  const hgX = h * gravScale * gxV, hgY = h * gravScale * gyV, hgZ = h * gravScale * gzV;
  for (let li = 0; li < 6; li++) {
    const o = li * 3;
    lvel[o] += hgX; lvel[o + 1] += hgY; lvel[o + 2] += hgZ;
  }

  // --- STEP B: Internal Elastic Forces ---
  const fI = p.bufFI; fI.fill(0);
  const kDiag = p.bufKDiag; kDiag.fill(0);
  const fL = p.bufFL; fL.fill(0);
  const kL = p.bufKL; kL.fill(0);

  // 1. Mammary gland tree
  const kDuct = 72.0, cDuct = 0.85;
  for (let d = 0; d < ductEdges.length; d += 2) {
    const u = ductEdges[d], v = ductEdges[d + 1];
    const u3 = u * 3, v3 = v * 3;
    const dx = lp[u3] - lp[v3], dy = lp[u3 + 1] - lp[v3 + 1], dz = lp[u3 + 2] - lp[v3 + 2];
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
    const invL = 1.0 / L;
    const nx = dx * invL, ny = dy * invL, nz = dz * invL;
    const vrel = (lvel[u3] - lvel[v3]) * nx + (lvel[u3 + 1] - lvel[v3 + 1]) * ny + (lvel[u3 + 2] - lvel[v3 + 2]) * nz;
    const sDuct = (u === 0) ? sNipDuct : sGland;
    const fmag = kDuct * (L - L0_ducts[d >> 1] * sDuct) + cDuct * vrel;
    const fx = fmag * nx, fy = fmag * ny, fz = fmag * nz;
    fL[u3] -= fx; fL[u3 + 1] -= fy; fL[u3 + 2] -= fz;
    fL[v3] += fx; fL[v3 + 1] += fy; fL[v3 + 2] += fz;
    kL[u] += kDuct; kL[v] += kDuct;
  }

  for (let ni = 0; ni < nippleIdx.length; ni++) {
    const i = nippleIdx[ni];
    const wn = wNipple[i];
    const vi = inner3[i], o = i * 3;
    const dx = X[vi] - lp[0], dy = X[vi + 1] - lp[1], dz = X[vi + 2] - lp[2];
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
    const invL = 1.0 / L;
    const nx = dx * invL, ny = dy * invL, nz = dz * invL;
    const kn = 18.0 * wn, cn = 0.04 * wn;
    const vrel = (V[vi] - lvel[0]) * nx + (V[vi + 1] - lvel[1]) * ny + (V[vi + 2] - lvel[2]) * nz;
    const fmag = kn * (L - L0_nipple[i] * sNipDuct) + cn * vrel;
    const fx = fmag * nx, fy = fmag * ny, fz = fmag * nz;
    fI[o] -= fx; fI[o + 1] -= fy; fI[o + 2] -= fz;
    fL[0] += fx; fL[1] += fy; fL[2] += fz;
    kDiag[i] += kn; kL[0] += kn;
  }

  // 2. Pure Cooper's ligaments (Lobe <-> Skin ONLY) + Adipose Gel Cushion
  for (let i = 0; i < nIn; i++) {
    const vi = inner3[i], o = i * 3, wi = wIn[i];
    const alive = cAlive[i];
    const l1 = nl1[i], n13 = l1 * 3;
    const dx = X[vi] - lp[n13], dy = X[vi + 1] - lp[n13 + 1], dz = X[vi + 2] - lp[n13 + 2];
    const L1 = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
    const invL1 = 1.0 / L1;
    const nx = dx * invL1, ny = dy * invL1, nz = dz * invL1;
    const L1_0 = cL1_0[i];
    const L1Rest = cL1Rest[i];
    const vrel1 = (V[vi] - lvel[n13]) * nx + (V[vi + 1] - lvel[n13 + 1]) * ny + (V[vi + 2] - lvel[n13 + 2]) * nz;
    let fNet = (0.025 + 0.025 * alive) * wi * vrel1;
    let kAdd = 0;
    if (L1 > L1Rest && alive > 1e-4) {
      const k1 = 30.0 * stFactor * alive * wi;
      fNet += k1 * (L1 - L1Rest);
      kAdd += k1;
    }
    const comp1 = (L1_0 * 0.96 - L1) * wi;
    if (comp1 > 0) {
      const cStrain = comp1 / (L1_0 > 0.015 ? L1_0 : 0.015);
      const kGel = (20.0 + 60.0 * cStrain) * wi * cGelF[i];
      fNet -= kGel * comp1;
      kAdd += kGel;
    }
    const rL = lobeRadius[l1] * sGland;
    if (wi > 0.25 && L1 < rL) {
      fNet -= 100.0 * (rL - L1);
      kAdd += 100.0;
    }
    const Lmax = cLmax[i];
    if (L1 > Lmax) {
      const ke = 22.0 * wi;
      fNet += ke * (L1 - Lmax);
      kAdd += ke;
    }
    const fx = fNet * nx, fy = fNet * ny, fz = fNet * nz;
    fI[o] -= fx; fI[o + 1] -= fy; fI[o + 2] -= fz;
    fL[n13] += fx; fL[n13 + 1] += fy; fL[n13 + 2] += fz;
    if (kAdd > 0) { kDiag[i] += kAdd; kL[l1] += kAdd; }

    if (alive > 1e-4) {
      const l2 = nl2[i], n23 = l2 * 3;
      const d2x = X[vi] - lp[n23], d2y = X[vi + 1] - lp[n23 + 1], d2z = X[vi + 2] - lp[n23 + 2];
      const L2Rest = cL2Rest[i];
      const L2_2 = d2x * d2x + d2y * d2y + d2z * d2z;
      if (L2_2 > L2Rest * L2Rest) {
        const L2 = Math.sqrt(L2_2);
        const k2 = 15.0 * stFactor * alive * wi;
        const fmag = k2 * (L2 - L2Rest) / L2;
        fI[o] -= fmag * d2x; fI[o + 1] -= fmag * d2y; fI[o + 2] -= fmag * d2z;
        fL[n23] += fmag * d2x; fL[n23 + 1] += fmag * d2y; fL[n23 + 2] += fmag * d2z;
        kDiag[i] += k2; kL[l2] += k2;
      }
    }
  }
  for (let ci = 0; ci < collarIdx.length; ci++) {
    const i = collarIdx[ci];
    const vi = inner3[i], o = i * 3, kcCol = kCollar[i];
    fI[o]     -= kcCol * (X[vi]     - V0[vi]);
    fI[o + 1] -= kcCol * (X[vi + 1] - V0[vi + 1]);
    fI[o + 2] -= kcCol * (X[vi + 2] - V0[vi + 2]);
    kDiag[i] += kcCol;
  }

  const maxPocket2 = maxPocket * maxPocket;
  for (let li = 0; li < 6; li++) {
    const o = li * 3;
    const rx = ox + (lobes0[o]     - ox) * sGland;
    const ry = oy + (lobes0[o + 1] - oy) * sGland;
    const rz = oz + (lobes0[o + 2] - oz) * sGland;
    const dpx = lp[o] - rx, dpy = lp[o + 1] - ry, dpz = lp[o + 2] - rz;
    const dpr2 = dpx * dpx + dpy * dpy + dpz * dpz;
    if (dpr2 > maxPocket2) {
      const dpr = Math.sqrt(dpr2);
      const fp = 35.0 * (dpr - maxPocket) / dpr;
      fL[o] -= fp * dpx; fL[o + 1] -= fp * dpy; fL[o + 2] -= fp * dpz;
      kL[li] += 35.0;
    }
  }

  // 3. Skin Membrane Edges (pure elastic; high-freq damping handled in Step C!)
  const kToe = 0.38, kJ = 120.0, kComp = 0.16;
  for (let ei = 0; ei < nE; ei++) {
    const u = eU3[ei], v = eV3[ei];
    const dx = X[u] - X[v], dy = X[u + 1] - X[v + 1], dz = X[u + 2] - X[v + 2];
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
    const Lr = cLrEdge[ei];
    const invLr = 1.0 / Lr;
    const strain = (L - Lr) * invLr;
    let fmag, ke;
    if (strain >= 0) {
      const ex = strain > toeStrain ? strain - toeStrain : 0;
      fmag = (kToe * strain + kJ * ex * ex) / L;
      ke = (kToe + 2.0 * kJ * ex) * invLr;
    } else {
      const cex = -strain > 0.32 ? -strain - 0.32 : 0;
      fmag = (kComp * strain - 14.0 * cex * cex) / L;
      ke = (kComp + 28.0 * cex) * invLr;
    }
    const lu = eLu[ei], lv = eLv[ei];
    const fx = fmag * dx, fy = fmag * dy, fz = fmag * dz;
    if (lu >= 0) { const o = lu * 3; fI[o] -= fx; fI[o + 1] -= fy; fI[o + 2] -= fz; kDiag[lu] += ke; }
    if (lv >= 0) { const o = lv * 3; fI[o] += fx; fI[o + 1] += fy; fI[o + 2] += fz; kDiag[lv] += ke; }
  }

  // 4. Progressive Anti-Fold Hinge Bending (soft at IMF so breast drapes naturally!)
  for (let hIdx = 0; hIdx < nH; hIdx++) {
    const u3 = hU3[hIdx], v3 = hV3[hIdx], o03 = hO03[hIdx], o13 = hO13[hIdx];
    const ux0 = X[u3], uy0 = X[u3 + 1], uz0 = X[u3 + 2];
    const ex = X[v3] - ux0, ey = X[v3 + 1] - uy0, ez = X[v3 + 2] - uz0;
    const a0x = X[o03] - ux0, a0y = X[o03 + 1] - uy0, a0z = X[o03 + 2] - uz0;
    const a1x = X[o13] - ux0, a1y = X[o13 + 1] - uy0, a1z = X[o13 + 2] - uz0;
    const c0x = ey * a0z - ez * a0y, c0y = ez * a0x - ex * a0z, c0z = ex * a0y - ey * a0x;
    const c1x = a1y * ez - a1z * ey, c1y = a1z * ex - a1x * ez, c1z = a1x * ey - a1y * ex;
    const l0_2 = c0x * c0x + c0y * c0y + c0z * c0z;
    const l1_2 = c1x * c1x + c1y * c1y + c1z * c1z;
    const invL0 = 1.0 / (Math.sqrt(l0_2) || 1e-12);
    const invL1 = 1.0 / (Math.sqrt(l1_2) || 1e-12);
    const n0x = c0x * invL0, n0y = c0y * invL0, n0z = c0z * invL0;
    const n1x = c1x * invL1, n1y = c1y * invL1, n1z = c1z * invL1;
    const dot = n0x * n1x + n0y * n1y + n0z * n1z;
    const bendEx = dot0Cap[hIdx] > dot ? (dot0Cap[hIdx] - dot) : 0;
    const kBend = (0.00085 + 0.009 * bendEx) * imfBendMul[hIdx] * sLin15;
    const s0 = -kBend * invL0, s1 = -kBend * invL1;
    const d0x = s0 * (n1x - dot * n0x), d0y = s0 * (n1y - dot * n0y), d0z = s0 * (n1z - dot * n0z);
    const d1x = s1 * (n0x - dot * n1x), d1y = s1 * (n0y - dot * n1y), d1z = s1 * (n0z - dot * n1z);
    const gex = (a0y * d0z - a0z * d0y) + (d1y * a1z - d1z * a1y);
    const gey = (a0z * d0x - a0x * d0z) + (d1z * a1x - d1x * a1z);
    const gez = (a0x * d0y - a0y * d0x) + (d1x * a1y - d1y * a1x);
    const ga0x = d0y * ez - d0z * ey, ga0y = d0z * ex - d0x * ez, ga0z = d0x * ey - d0y * ex;
    const ga1x = ey * d1z - ez * d1y, ga1y = ez * d1x - ex * d1z, ga1z = ex * d1y - ey * d1x;
    const kbRaw = 0.35 * kBend * (ex * ex + ey * ey + ez * ez) * (invL0 * invL0 + invL1 * invL1);
    const kb = kbRaw < 220.0 ? kbRaw : 220.0;
    const lu = hLu[hIdx], lv = hLv[hIdx], lo0 = hLo0[hIdx], lo1 = hLo1[hIdx];
    if (lv >= 0)  { const o = lv * 3;  fI[o] -= gex;  fI[o + 1] -= gey;  fI[o + 2] -= gez;  kDiag[lv] += kb; }
    if (lo0 >= 0) { const o = lo0 * 3; fI[o] -= ga0x; fI[o + 1] -= ga0y; fI[o + 2] -= ga0z; kDiag[lo0] += kb; }
    if (lo1 >= 0) { const o = lo1 * 3; fI[o] -= ga1x; fI[o + 1] -= ga1y; fI[o + 2] -= ga1z; kDiag[lo1] += kb; }
    if (lu >= 0)  { const o = lu * 3;  fI[o] += gex + ga0x + ga1x; fI[o + 1] += gey + ga0y + ga1y; fI[o + 2] += gez + ga0z + ga1z; kDiag[lu] += kb; }
  }

  // 5. Normal-only Young-Laplace + Anti-Flatness Turgor (zero-allocation)
  for (let i = 0; i < nIn; i++) {
    const vi = inner3[i];
    vNrmBuf[vi] = 0; vNrmBuf[vi + 1] = 0; vNrmBuf[vi + 2] = 0;
    ngABuf[vi] = 0; ngABuf[vi + 1] = 0; ngABuf[vi + 2] = 0;
  }
  for (let k = 0; k < nFP; k++) {
    const ia = fA3[k], ib = fB3[k], ic = fC3[k];
    const ax = X[ia], ay = X[ia + 1], az = X[ia + 2];
    const bx = X[ib], by = X[ib + 1], bz = X[ib + 2];
    const cx = X[ic], cy = X[ic + 1], cz = X[ic + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const crx = uy * vz - uz * vy, cry = uz * vx - ux * vz, crz = ux * vy - uy * vx;
    const invA2 = 0.5 / (Math.sqrt(crx * crx + cry * cry + crz * crz) || 1e-12);
    const ntx = crx * invA2, nty = cry * invA2, ntz = crz * invA2;
    vNrmBuf[ia] += crx; vNrmBuf[ia + 1] += cry; vNrmBuf[ia + 2] += crz;
    vNrmBuf[ib] += crx; vNrmBuf[ib + 1] += cry; vNrmBuf[ib + 2] += crz;
    vNrmBuf[ic] += crx; vNrmBuf[ic + 1] += cry; vNrmBuf[ic + 2] += crz;
    const bcx = bx - cx, bcy = by - cy, bcz = bz - cz;
    const cax = cx - ax, cay = cy - ay, caz = cz - az;
    const abx = ax - bx, aby = ay - by, abz = az - bz;
    ngABuf[ia] += nty * bcz - ntz * bcy; ngABuf[ia + 1] += ntz * bcx - ntx * bcz; ngABuf[ia + 2] += ntx * bcy - nty * bcx;
    ngABuf[ib] += nty * caz - ntz * cay; ngABuf[ib + 1] += ntz * cax - ntx * caz; ngABuf[ib + 2] += ntx * cay - nty * cax;
    ngABuf[ic] += nty * abz - ntz * aby; ngABuf[ic + 1] += ntz * abx - ntx * abz; ngABuf[ic + 2] += ntx * aby - nty * abx;
  }
  for (let i = 0; i < nIn; i++) {
    const vi = inner3[i], o = i * 3, wi = wIn[i];
    const vnx = vNrmBuf[vi], vny = vNrmBuf[vi + 1], vnz = vNrmBuf[vi + 2];
    const invVnl = 1.0 / (Math.sqrt(vnx * vnx + vny * vny + vnz * vnz) || 1e-12);
    const nx = vnx * invVnl, ny = vny * invVnl, nz = vnz * invVnl;
    const gx = ngABuf[vi], gy = ngABuf[vi + 1], gz = ngABuf[vi + 2];
    const hN = gx * nx + gy * ny + gz * nz;
    const isImfV = imfV[i] === 1;
    const H0eff = cH0eff[i];
    const hFlat = isImfV ? 0 : Math.max(0, hN - 0.35 * (H0eff < 0 ? H0eff : 0));
    const hConc = isImfV ? 0 : Math.max(0, hN - (H0eff > 0 ? H0eff : 0));
    const fN = (gammaPos * (hN - cCurvMem[i] * H0eff) + 0.35 * gammaConc * hFlat + gammaConc * hConc) * wi;
    const ts = 0.12 * gammaPos * wi;
    fI[o]     += fN * nx + ts * (gx - hN * nx);
    fI[o + 1] += fN * ny + ts * (gy - hN * ny);
    fI[o + 2] += fN * nz + ts * (gz - hN * nz);
    kDiag[i] += (gammaPos + (hFlat > 0 ? 0.35 * gammaConc : 0) + (hConc > 0 ? gammaConc : 0)) * 3.5 * wi;
  }

  // Interactive touch spring-damper force (soft local poke & drag)
  if (touch && touch.active && touch.side === side && touch.weights) {
    const tx = touch.target[0], ty = touch.target[1], tz = touch.target[2];
    const tw = touch.weights, toff = touch.offsets;
    const kTouchBase = 175.0, cTouchBase = 1.65;
    for (let i = 0; i < nIn; i++) {
      const wt = tw[i];
      if (wt > 1e-4) {
        const vi = inner3[i], o = i * 3;
        const kT = kTouchBase * wt, cT = cTouchBase * wt;
        fI[o]     += kT * (tx + toff[o]     - X[vi])     - cT * V[vi];
        fI[o + 1] += kT * (ty + toff[o + 1] - X[vi + 1]) - cT * V[vi + 1];
        fI[o + 2] += kT * (tz + toff[o + 2] - X[vi + 2]) - cT * V[vi + 2];
        kDiag[i]  += kT;
      }
    }
    if (touch.lobeWeights) {
      const lw = touch.lobeWeights, loff = touch.lobeOffsets;
      for (let li = 0; li < 6; li++) {
        const wt = lw[li];
        if (wt > 1e-4) {
          const o = li * 3;
          const kTL = 48.0 * wt, cTL = 0.55 * wt;
          fL[o]     += kTL * (tx + loff[o]     - lp[o])     - cTL * lvel[o];
          fL[o + 1] += kTL * (ty + loff[o + 1] - lp[o + 1]) - cTL * lvel[o + 1];
          fL[o + 2] += kTL * (tz + loff[o + 2] - lp[o + 2]) - cTL * lvel[o + 2];
          kL[li]    += kTL;
        }
      }
    }
  }

  // Biomechanically coupled bra support matching exact 3D bra geometry:
  //   1) Underwire & underband unilateral cradle (carries ~75% of breast weight from below)
  //   2) Tension-only 3/4-cup membrane (acts ONLY on skin covered by the cup; exposed upper decollete moves freely!)
  //   3) Shoulder strap cable tension anchored to live shoulder crest (carries ~25%, responds to shoulder/arm pose!)
  if ((braSupport > 1e-4 || braGather > 1e-4) && typeof BRA !== 'undefined') {
    const bSup = braSupport || 0.0;
    const bGat = braGather || 0.0;
    // Lazy-init per-vertex cup coverage mask & strap weights from exact BRA.braTopY/braBotY curves
    if (!p._braMaskInit) {
      p._braMaskInit = true;
      p._braCupMask = new Float64Array(nIn);
      p._braWireW   = new Float64Array(nIn);
      p._braStrapW  = new Float64Array(nIn);
      p._braLatW    = new Float64Array(nIn);
      p._braStrapL0 = new Float64Array(nIn);
      const ancRest = new Float64Array(3);
      BRA.getShoulderAnchor(side, ancRest);
      for (let i = 0; i < nIn; i++) {
        const vi = inner3[i];
        const rx = V0_REST[vi], ry = V0_REST[vi + 1], rz = V0_REST[vi + 2];
        const phi = Math.atan2(Math.abs(rx), Math.max(1e-4, rz - 0.015));
        const yT = BRA.braTopY(phi);
        const yB = BRA.braBotY(phi);
        // Smooth 6mm transition at exact cup neckline boundary (exposed upper chest gets 0!)
        const covTop = smoothstep(yT + 0.004, yT - 0.006, ry);
        const covBot = smoothstep(yB - 0.008, yB + 0.004, ry);
        const mask = covTop * covBot;
        p._braCupMask[i] = mask;
        // Underwire cradle weight: concentrated along lower pole & IMF (vCup in [0, 0.58])
        const vCup = clamp((ry - yB) / Math.max(0.02, yT - yB), 0, 1);
        p._braWireW[i] = mask * smoothstep(0.64, 0.10, vCup);
        // Side-wing gather weight: strongest on outer lateral cup (pushes tissue medially into cleavage)
        p._braLatW[i] = mask * smoothstep(0.035, 0.105, Math.abs(rx));
        // Strap tension fan weight: concentrated near cup strap apex (phi ~ 0.24*PI, upper half of cup)
        const angDist = Math.abs(phi - 0.24 * Math.PI);
        const angW = Math.exp(-(angDist * angDist) / (0.18 * 0.18));
        p._braStrapW[i] = mask * smoothstep(0.25, 0.85, vCup) * angW;
        const dxS = ancRest[0] - rx, dyS = ancRest[1] - ry, dzS = ancRest[2] - rz;
        p._braStrapL0[i] = Math.sqrt(dxS * dxS + dyS * dyS + dzS * dzS);
      }
    }

    const sLinB = p._sLin;
    // Scale underwire stiffness with breast mass so large sizes (1.5x-2.5x) stay cleanly cradled above wire!
    const massBoost = Math.max(1.0, sizeScale);
    const cupMask = p._braCupMask, wireW = p._braWireW, latW = p._braLatW, strapW = p._braStrapW, strapL0 = p._braStrapL0;
    const shAnc = p._braShAnc || (p._braShAnc = new Float64Array(3));
    BRA.getShoulderAnchor(side, shAnc);
    const shX = shAnc[0], shY = shAnc[1], shZ = shAnc[2];

    const kWire  = 46.0 * bSup * massBoost;
    const kCup   = 18.0 * bSup * Math.sqrt(massBoost);
    const kStrap = 26.0 * bSup * Math.sqrt(massBoost);
    const kGat   = 34.0 * bGat * massBoost;
    const cFab   = 0.14 * bSup;
    const gatherX = -side * (0.003 * bSup + 0.024 * bGat) * sLinB;
    const gatherZ = 0.008 * bGat * sLinB;
    const wireLiftY = (0.0065 * bSup + 0.004 * bGat) * sLinB;

    for (let i = 0; i < nIn; i++) {
      const mCup = cupMask[i];
      if (mCup < 1e-4) continue; // Exposed upper decollete above cup edge: NO artificial constraint!
      const wi = wIn[i];
      if (wi < 0.04) continue;
      const vi = inner3[i], o = i * 3;
      const sLoc = 1.0 + (sLinB - 1.0) * wi;
      const px = X[vi], py = X[vi + 1], pz = X[vi + 2];

      // Reference cup surface point (anchored to chest wall V0 + scaled breast shape)
      const tx = ox + (V0[vi]     - ox) * sLoc + gatherX * wi;
      const ty = oy + (V0[vi + 1] - oy) * sLoc + wireLiftY * wi;
      const tz = oz + (V0[vi + 2] - oz) * sLoc + gatherZ * wi;

      // 1) Underwire unilateral cradle: pushes UP and INWARD when lower pole sags below wire curve
      const ww = wireW[i] * wi;
      if (ww > 1e-4 && bSup > 1e-4) {
        const sagY = ty - py;
        if (sagY > 0) {
          const kw = kWire * ww;
          fI[o + 1] += kw * sagY;
          kDiag[i] += kw;
        }
        const latOut = (px - tx) * side;
        if (latOut > 0) {
          const kwL = kWire * 0.65 * ww;
          fI[o] -= side * kwL * latOut;
          kDiag[i] += kwL;
        }
      }

      // 2) Side-wing & side-bone medial gather (pushes lateral breast tissue inward & slightly forward into cleavage)
      if (bGat > 1e-4) {
        const lw = (0.35 * mCup + 0.65 * latW[i]) * wi;
        const latErr = (px - tx) * side;
        if (latErr > 0) {
          const kg = kGat * lw;
          fI[o]     -= side * kg * latErr;
          fI[o + 2] += kg * latErr * 0.25;
          kDiag[i]  += kg;
        }
      }

      // 3) Tension-only cup membrane: resists outward/forward over-extension beyond cup contour
      if (bSup > 1e-4) {
        const dxC = px - tx, dzC = pz - tz;
        const outZ = dzC > 0 ? dzC : 0;
        const outX = (dxC * side > 0) ? dxC : 0;
        const kc = kCup * mCup * wi;
        fI[o]     -= kc * 0.70 * outX + cFab * mCup * wi * V[vi];
        fI[o + 1] -= cFab * 1.15 * mCup * wi * V[vi + 1];
        fI[o + 2] -= kc * outZ + cFab * mCup * wi * V[vi + 2];
        kDiag[i]  += kc;

        // 4) Shoulder strap unilateral cable tension toward live shoulder crest anchor
        const sw = strapW[i] * wi;
        if (sw > 1e-4) {
          const sx = shX - px, sy = shY - py, sz = shZ - pz;
          const sLen = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1e-6;
          const lRest = strapL0[i] * (1.0 - 0.035 * bSup);
          if (sLen > lRest) {
            const ks = kStrap * sw;
            const fmag = ks * (sLen - lRest) / sLen;
            fI[o]     += fmag * sx;
            fI[o + 1] += fmag * sy;
            fI[o + 2] += fmag * sz;
            kDiag[i]  += ks;
          }
        }
      }
    }

    // Internal mammary lobe support via underwire cradle + medial gather
    const kLobeWire = 18.0 * bSup * massBoost, kLobeGat = 22.0 * bGat * massBoost, cLobeFab = 0.09 * bSup;
    for (let li = 0; li < 6; li++) {
      const o = li * 3;
      const rx = ox + (lobes0[o]     - ox) * sGland + gatherX * 0.85;
      const ry = oy + (lobes0[o + 1] - oy) * sGland + wireLiftY * 0.85;
      const sagY = ry - lp[o + 1];
      if (sagY > 0 && bSup > 1e-4) {
        fL[o + 1] += kLobeWire * sagY;
        kL[li]    += kLobeWire;
      }
      const latOut = (lp[o] - rx) * side;
      if (latOut > 0) {
        const kl = kLobeWire * 0.50 + kLobeGat;
        fL[o]  -= side * kl * latOut;
        kL[li] += kl;
      }
      if (bSup > 1e-4) {
        fL[o]     -= cLobeFab * lvel[o];
        fL[o + 1] -= cLobeFab * 1.15 * lvel[o + 1];
        fL[o + 2] -= cLobeFab * lvel[o + 2];
      }
    }
  }

  // Apply elastic forces (COM-split)
  let mTot = 0, cmVx = 0, cmVy = 0, cmVz = 0;
  for (let i = 0; i < nIn; i++) {
    const mi = mEff[i], vi = inner3[i];
    mTot += mi; cmVx += mi * V[vi]; cmVy += mi * V[vi + 1]; cmVz += mi * V[vi + 2];
  }
  for (let li = 0; li < 6; li++) {
    const ml = lobeMass[li] * sGland3, o = li * 3;
    mTot += ml; cmVx += ml * lvel[o]; cmVy += ml * lvel[o + 1]; cmVz += ml * lvel[o + 2];
  }
  const invMTot = 1.0 / mTot;
  cmVx *= invMTot; cmVy *= invMTot; cmVz *= invMTot;
  const cmVxD = cmVx * damp, cmVyD = cmVy * damp, cmVzD = cmVz * damp;
  const h2 = h * h;

  const xPrev = p.bufXPrev;
  for (let i = 0; i < nIn; i++) {
    const vi = inner3[i], o = i * 3, mi = mEff[i];
    xPrev[o] = X[vi]; xPrev[o + 1] = X[vi + 1]; xPrev[o + 2] = X[vi + 2];
    const diff = h2 * kDiag[i] - 0.22 * mi;
    const invD = 1.0 / (mi + (diff > 0 ? diff * 0.50 : 0));
    const miDR = mi * dampRel;
    V[vi]     = cmVxD + (miDR * (V[vi]     - cmVx) + h * fI[o])     * invD;
    V[vi + 1] = cmVyD + (miDR * (V[vi + 1] - cmVy) + h * fI[o + 1]) * invD;
    V[vi + 2] = cmVzD + (miDR * (V[vi + 2] - cmVz) + h * fI[o + 2]) * invD;
  }

  // --- STEP C: Momentum-Conserving High-Frequency Velocity Laplacian (pre-filtered inner-inner edges ONLY!) ---
  const dvAcc = p.bufDvAcc; dvAcc.fill(0);
  const alphaHF = 0.085;
  for (let k = 0; k < nInE; k++) {
    const u3 = inEU3[k], v3 = inEV3[k], lu = inELu[k], lv = inELv[k];
    const mu = mEff[lu], mv = mEff[lv];
    const w = alphaHF * (mu * mv) / (mu + mv);
    const dvx = w * (V[v3] - V[u3]), dvy = w * (V[v3 + 1] - V[u3 + 1]), dvz = w * (V[v3 + 2] - V[u3 + 2]);
    const lu3 = lu * 3, lv3 = lv * 3;
    dvAcc[lu3] += dvx; dvAcc[lu3 + 1] += dvy; dvAcc[lu3 + 2] += dvz;
    dvAcc[lv3] -= dvx; dvAcc[lv3 + 1] -= dvy; dvAcc[lv3 + 2] -= dvz;
  }
  for (let i = 0; i < nIn; i++) {
    const vi = inner3[i], o = i * 3, invM = 1.0 / mEff[i];
    let vx = V[vi] + dvAcc[o] * invM;
    let vy = V[vi + 1] + dvAcc[o + 1] * invM;
    let vz = V[vi + 2] + dvAcc[o + 2] * invM;
    const vm2 = vx * vx + vy * vy + vz * vz;
    if (vm2 > 9.0) { const s = 3.0 / Math.sqrt(vm2); vx *= s; vy *= s; vz *= s; }
    V[vi] = vx; V[vi + 1] = vy; V[vi + 2] = vz;
    X[vi] += h * vx; X[vi + 1] += h * vy; X[vi + 2] += h * vz;
  }

  for (let li = 0; li < 6; li++) {
    const ml = lobeMass[li] * sGland3, o = li * 3;
    const diffL = h2 * kL[li] - 0.22 * ml;
    const invD = 1.0 / (ml + (diffL > 0 ? diffL * 0.50 : 0));
    const mlDR = ml * dampRel;
    let vx = cmVxD + (mlDR * (lvel[o]     - cmVx) + h * fL[o])     * invD;
    let vy = cmVyD + (mlDR * (lvel[o + 1] - cmVy) + h * fL[o + 1]) * invD;
    let vz = cmVzD + (mlDR * (lvel[o + 2] - cmVz) + h * fL[o + 2]) * invD;
    const vm2 = vx * vx + vy * vy + vz * vz;
    if (vm2 > 9.0) { const s = 3.0 / Math.sqrt(vm2); vx *= s; vy *= s; vz *= s; }
    lvel[o] = vx; lvel[o + 1] = vy; lvel[o + 2] = vz;
    lp[o] += h * vx; lp[o + 1] += h * vy; lp[o + 2] += h * vz;
    projectArmCapsules(lp, o, lobeRadius[li] * sGland * 0.62, 1.0, ox, oy, oz, lvel);
    projectRibcage3D(lp, o, lobeRadius[li] * sGland * 0.72, lvel);
  }

  // --- STEP D: XPBD 2-pass Anti-Fold Dihedral Guard + Volume Projection + 3D Ribcage Contact ---
  const alphaVol = 2.0e-9 / h2;
  const dXf = p.bufDXf;
  const gradV = p.bufGradV;
  for (let vp = 0; vp < 2; vp++) {
    // 1) Geometric Anti-Fold Dihedral Relaxation (early-out without sqrt/div for non-folded hinges)
    dXf.fill(0);
    let anyFold = false;
    for (let hIdx = 0; hIdx < nH; hIdx++) {
      const u3 = hU3[hIdx], v3 = hV3[hIdx], o03 = hO03[hIdx], o13 = hO13[hIdx];
      const ux0 = X[u3], uy0 = X[u3 + 1], uz0 = X[u3 + 2];
      const ex = X[v3] - ux0, ey = X[v3 + 1] - uy0, ez = X[v3 + 2] - uz0;
      const a0x = X[o03] - ux0, a0y = X[o03 + 1] - uy0, a0z = X[o03 + 2] - uz0;
      const a1x = X[o13] - ux0, a1y = X[o13 + 1] - uy0, a1z = X[o13 + 2] - uz0;
      const c0x = ey * a0z - ez * a0y, c0y = ez * a0x - ex * a0z, c0z = ex * a0y - ey * a0x;
      const c1x = a1y * ez - a1z * ey, c1y = a1z * ex - a1x * ez, c1z = a1x * ey - a1y * ex;
      const c0c1 = c0x * c1x + c0y * c1y + c0z * c1z;
      const minDot = minDotArr[hIdx];
      // Fast reject when c0c1 >= 0 && minDot <= 0
      if (minDot <= 0 && c0c1 >= 0) continue;
      const l0 = Math.sqrt(c0x * c0x + c0y * c0y + c0z * c0z) || 1e-12;
      const l1 = Math.sqrt(c1x * c1x + c1y * c1y + c1z * c1z) || 1e-12;
      if (c0c1 >= minDot * l0 * l1) continue;

      anyFold = true;
      const invL0 = 1.0 / l0, invL1 = 1.0 / l1;
      const n0x = c0x * invL0, n0y = c0y * invL0, n0z = c0z * invL0;
      const n1x = c1x * invL1, n1y = c1y * invL1, n1z = c1z * invL1;
      const dot = c0c1 * invL0 * invL1;
      const viol = minDot - dot;
      const d0x = (n1x - dot * n0x) * invL0, d0y = (n1y - dot * n0y) * invL0, d0z = (n1z - dot * n0z) * invL0;
      const d1x = (n0x - dot * n1x) * invL1, d1y = (n0y - dot * n1y) * invL1, d1z = (n0z - dot * n1z) * invL1;
      const go0x = d0y * ez - d0z * ey, go0y = d0z * ex - d0x * ez, go0z = d0x * ey - d0y * ex;
      const go1x = ey * d1z - ez * d1y, go1y = ez * d1x - ex * d1z, go1z = ex * d1y - ey * d1x;
      const gvx = (a0y * d0z - a0z * d0y) + (d1y * a1z - d1z * a1y);
      const gvy = (a0z * d0x - a0x * d0z) + (d1z * a1x - d1x * a1z);
      const gvz = (a0x * d0y - a0y * d0x) + (d1x * a1y - d1y * a1x);
      const gux = -(gvx + go0x + go1x), guy = -(gvy + go0y + go1y), guz = -(gvz + go0z + go1z);
      const den = (gux * gux + guy * guy + guz * guz) + (gvx * gvx + gvy * gvy + gvz * gvz) +
                  (go0x * go0x + go0y * go0y + go0z * go0z) + (go1x * go1x + go1y * go1y + go1z * go1z) + 1e-6;
      const lamF = 0.28 * viol / den;
      const lu = hLu[hIdx], lv = hLv[hIdx], lo0 = hLo0[hIdx], lo1 = hLo1[hIdx];
      if (lu >= 0)  { const o = lu * 3;  dXf[o] += lamF * gux;  dXf[o + 1] += lamF * guy;  dXf[o + 2] += lamF * guz; }
      if (lv >= 0)  { const o = lv * 3;  dXf[o] += lamF * gvx;  dXf[o + 1] += lamF * gvy;  dXf[o + 2] += lamF * gvz; }
      if (lo0 >= 0) { const o = lo0 * 3; dXf[o] += lamF * go0x; dXf[o + 1] += lamF * go0y; dXf[o + 2] += lamF * go0z; }
      if (lo1 >= 0) { const o = lo1 * 3; dXf[o] += lamF * go1x; dXf[o + 1] += lamF * go1y; dXf[o + 2] += lamF * go1z; }
    }
    if (anyFold) {
      for (let i = 0; i < nIn; i++) {
        const o = i * 3;
        let dx = dXf[o], dy = dXf[o + 1], dz = dXf[o + 2];
        const dm2 = dx * dx + dy * dy + dz * dz;
        if (dm2 > 1e-18) {
          if (dm2 > 2.25e-6) { const s = 0.0015 / Math.sqrt(dm2); dx *= s; dy *= s; dz *= s; }
          const vi = inner3[i];
          X[vi] += dx; X[vi + 1] += dy; X[vi + 2] += dz;
        }
      }
    }
    let volCurr = 0;
    gradV.fill(0);
    const inv6 = 1.0 / 6.0;
    for (let k = 0; k < nFP; k++) {
      const ia = fA3[k], ib = fB3[k], ic = fC3[k];
      const ax = X[ia] - ox, ay = X[ia + 1] - oy, az = X[ia + 2] - oz;
      const bx = X[ib] - ox, by = X[ib + 1] - oy, bz = X[ib + 2] - oz;
      const cx = X[ic] - ox, cy = X[ic + 1] - oy, cz = X[ic + 2] - oz;
      const bcx = by * cz - bz * cy, bcy = bz * cx - bx * cz, bcz = bx * cy - by * cx;
      const cax = cy * az - cz * ay, cay = cz * ax - cx * az, caz = cx * ay - cy * ax;
      const abx = ay * bz - az * by, aby = az * bx - ax * bz, abz = ax * by - ay * bx;
      volCurr += (ax * bcx + ay * bcy + az * bcz) * inv6;
      const la = fLa[k], lb = fLb[k], lc = fLc[k];
      if (la >= 0) { const o = la * 3; gradV[o] += bcx * inv6; gradV[o + 1] += bcy * inv6; gradV[o + 2] += bcz * inv6; }
      if (lb >= 0) { const o = lb * 3; gradV[o] += cax * inv6; gradV[o + 1] += cay * inv6; gradV[o + 2] += caz * inv6; }
      if (lc >= 0) { const o = lc * 3; gradV[o] += abx * inv6; gradV[o + 1] += aby * inv6; gradV[o + 2] += abz * inv6; }
    }
    if (volCurr < 0) volCurr = -volCurr;
    let denomV = alphaVol;
    for (let i = 0; i < nIn; i++) {
      const o = i * 3;
      const gx = gradV[o], gy = gradV[o + 1], gz = gradV[o + 2];
      denomV += (wIn15[i] / mEff[i]) * (gx * gx + gy * gy + gz * gz);
    }
    const lam = -(volCurr - volTarget) / denomV;
    for (let i = 0; i < nIn; i++) {
      const vi = inner3[i], o = i * 3;
      const lw = lam * (wIn15[i] / mEff[i]);
      let dx = lw * gradV[o], dy = lw * gradV[o + 1], dz = lw * gradV[o + 2];
      const dm2 = dx * dx + dy * dy + dz * dz;
      if (dm2 > 6.25e-6) { const s = 0.0025 / Math.sqrt(dm2); dx *= s; dy *= s; dz *= s; }
      X[vi] += dx; X[vi + 1] += dy; X[vi + 2] += dz;
    }
    for (let i = 0; i < nIn; i++) {
      const vi = inner3[i], o = i * 3;
      if (squeezeX !== null) {
        const dRib = ribcageDist3D(X[vi], X[vi + 1], X[vi + 2]);
        const tRib = clamp((dRib - 0.012) / 0.016, 0, 1);
        const sRib = tRib * tRib * (3 - 2 * tRib);
        const tAnt = clamp((X[vi + 2] - 0.070) / 0.022, 0, 1);
        const sAnt = tAnt * tAnt * (3 - 2 * tAnt);
        const wSq = sRib * sAnt * wIn[i];
        if (wSq > 1e-4) {
          const targetX = clamp(X[vi], -squeezeX, squeezeX);
          if (targetX !== X[vi]) {
            const dxSq = (targetX - X[vi]) * wSq;
            X[vi] += dxSq;
            X[vi + 2] += Math.abs(dxSq) * 0.22 * sRib;
          }
        }
      }
      if (glassPlane !== null) {
        const dG = (X[vi] - glassPlane.px) * glassPlane.nx
                 + (X[vi + 1] - glassPlane.py) * glassPlane.ny
                 + (X[vi + 2] - glassPlane.pz) * glassPlane.nz;
        if (dG > -0.0012) {
          if (dG > 0) {
            X[vi]     -= dG * glassPlane.nx;
            X[vi + 1] -= dG * glassPlane.ny;
            X[vi + 2] -= dG * glassPlane.nz;
          }
          const mu = glassPlane.mu || 0;
          if (mu > 1e-4) {
            const pen = dG > 0 ? dG : 0;
            const dx = X[vi] - xPrev[o], dy = X[vi + 1] - xPrev[o + 1], dz = X[vi + 2] - xPrev[o + 2];
            const dn = dx * glassPlane.nx + dy * glassPlane.ny + dz * glassPlane.nz;
            const tx = dx - dn * glassPlane.nx, ty = dy - dn * glassPlane.ny, tz = dz - dn * glassPlane.nz;
            const tLen = Math.sqrt(tx * tx + ty * ty + tz * tz);
            if (tLen > 1e-8) {
              const staticGrip = mu >= 0.99 ? 1.0 : Math.min(1.0, (mu * 3.0 * pen) / tLen + mu * 0.72);
              X[vi]     -= tx * staticGrip;
              X[vi + 1] -= ty * staticGrip;
              X[vi + 2] -= tz * staticGrip;
            }
          }
        }
      }
      if (wIn[i] > 0.01) {
        const wArm = wIn[i] < 0.15 ? (wIn[i] / 0.15) : 1.0;
        const refX = 0.55 * V0[vi] + 0.45 * ox;
        const refY = 0.55 * V0[vi + 1] + 0.45 * oy;
        const refZ = 0.55 * V0[vi + 2] + 0.45 * oz;
        if (projectArmCapsules(X, vi, 0.003, wArm, refX, refY, refZ, null)) {
          xPrev[o]     = xPrev[o]     * 0.5 + X[vi]     * 0.5;
          xPrev[o + 1] = xPrev[o + 1] * 0.5 + X[vi + 1] * 0.5;
          xPrev[o + 2] = xPrev[o + 2] * 0.5 + X[vi + 2] * 0.5;
        }
      }
      projectRibcage3D(X, vi, ribClear[i], null);
    }
    p.lastVol = volCurr;
  }

  for (let i = 0; i < nIn; i++) {
    const vi = inner3[i], o = i * 3;
    let vx = (X[vi]     - xPrev[o])     * invH;
    let vy = (X[vi + 1] - xPrev[o + 1]) * invH;
    let vz = (X[vi + 2] - xPrev[o + 2]) * invH;
    const vm2 = vx * vx + vy * vy + vz * vz;
    if (vm2 > 9.0) { const s = 3.0 / Math.sqrt(vm2); vx *= s; vy *= s; vz *= s; }
    V[vi] = vx; V[vi + 1] = vy; V[vi + 2] = vz;
  }
}


