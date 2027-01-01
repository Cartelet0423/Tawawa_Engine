// Precompute triangles & vertices affected by dynOut for partial normal updates
const _dynVertFlag = new Uint8Array(hiPos.length / 3);
for (let k = 0; k < dynOut.length; k++) _dynVertFlag[dynOut[k]] = 1;
const _dynNrmFlag = new Uint8Array(hiPos.length / 3);
for (let t = 0; t < hiIdx.length; t += 3) {
  const a = hiIdx[t], b = hiIdx[t + 1], c = hiIdx[t + 2];
  if (_dynVertFlag[a] || _dynVertFlag[b] || _dynVertFlag[c]) {
    _dynNrmFlag[a] = 1; _dynNrmFlag[b] = 1; _dynNrmFlag[c] = 1;
  }
}
const _dynNrmVertList = [];
for (let i = 0; i < _dynNrmFlag.length; i++) {
  if (_dynNrmFlag[i]) _dynNrmVertList.push(i * 3);
}
const _dynNrmV3 = new Int32Array(_dynNrmVertList);
const _dynIncTriList = [], _dynIncMaskList = [];
for (let t = 0; t < hiIdx.length; t += 3) {
  const a = hiIdx[t], b = hiIdx[t + 1], c = hiIdx[t + 2];
  const m = (_dynNrmFlag[a] ? 1 : 0) | (_dynNrmFlag[b] ? 2 : 0) | (_dynNrmFlag[c] ? 4 : 0);
  if (m) {
    _dynIncTriList.push(a * 3, b * 3, c * 3);
    _dynIncMaskList.push(m);
  }
}
const _dynIncTri = new Int32Array(_dynIncTriList);
const _dynIncMask = new Uint8Array(_dynIncMaskList);

// Precompute flat dynOut*3 and dynSrc*3 indices for zero-multiply render mesh update
const _dynOut3 = new Int32Array(dynOut.length);
for (let k = 0; k < dynOut.length; k++) _dynOut3[k] = dynOut[k] * 3;
const _dynSrc3 = new Int32Array(dynSrc.length);
for (let j = 0; j < dynSrc.length; j++) _dynSrc3[j] = dynSrc[j] * 3;

function updateSubdivRenderMesh(glassPlane, sideGlass = null, rod = null) {
  const arr = geo.attributes.position.array;
  const nDyn = _dynOut3.length;
  const hasG = glassPlane !== null;
  const hasSG = sideGlass !== null && typeof sideGlass === 'object';
  const hasR = rod !== null;
  if (hasG || hasSG || hasR) {
    const gpx = hasG ? glassPlane.px : 0, gpy = hasG ? glassPlane.py : 0, gpz = hasG ? glassPlane.pz : 0;
    const gnx = hasG ? glassPlane.nx : 0, gny = hasG ? glassPlane.ny : 0, gnz = hasG ? glassPlane.nz : 1;
    const sLx = hasSG ? sideGlass.lx : 0, sLy = hasSG ? sideGlass.ly : 0, sLz = hasSG ? sideGlass.lz : 0;
    const sLnx = hasSG ? sideGlass.lnx : -1, sLny = hasSG ? sideGlass.lny : 0, sLnz = hasSG ? sideGlass.lnz : 0;
    const sRx = hasSG ? sideGlass.rx : 0, sRy = hasSG ? sideGlass.ry : 0, sRz = hasSG ? sideGlass.rz : 0;
    const sRnx = hasSG ? sideGlass.rnx : 1, sRny = hasSG ? sideGlass.rny : 0, sRnz = hasSG ? sideGlass.rnz : 0;
    const rAx = hasR ? rod.ax : 0, rAy = hasR ? rod.ay : 0, rAz = hasR ? rod.az : 0;
    const rAbx = hasR ? rod.abx : 0, rAby = hasR ? rod.aby : 0, rAbz = hasR ? rod.abz : 0;
    const rAb2 = hasR ? (1.0 / rod.invAb2) : 1.0;
    const rInvAb2 = hasR ? rod.invAb2 : 0;
    const rEff = hasR ? (rod.r + (state.braOn ? 0.0010 : 0.0002)) : 0, rEff2 = rEff * rEff;
    const rMinX = hasR ? rod.minX : 0, rMaxX = hasR ? rod.maxX : 0;
    const rMinY = hasR ? rod.minY : 0, rMaxY = hasR ? rod.maxY : 0;
    const rMinZ = hasR ? rod.minZ : 0, rMaxZ = hasR ? rod.maxZ : 0;
    const rP0 = RIB_P[0], rP1 = RIB_P[1], rP2 = RIB_P[2], rP3 = RIB_P[3], rP4 = RIB_P[4], rP5 = RIB_P[5];
    const oxL = patchL.G_base[0], oxR = patchR.G_base[0], oyB = patchL.G_base[1];

    for (let k = 0; k < nDyn; k++) {
      const o3 = _dynOut3[k];
      let sx = 0, sy = 0, sz = 0;
      const j0 = dynOff[k], j1 = dynOff[k + 1];
      for (let j = j0; j < j1; j++) {
        const s3 = _dynSrc3[j], w = dynW[j];
        sx += w * X[s3]; sy += w * X[s3 + 1]; sz += w * X[s3 + 2];
      }
      if (hasSG && sz > 0.075) {
        const tAnt = sz < 0.093 ? (sz - 0.075) / 0.018 : 1.0;
        const dSL = (sx - sLx) * sLnx + (sy - sLy) * sLny + (sz - sLz) * sLnz;
        if (dSL > -0.0003) {
          const pS = (dSL + 0.0003) * tAnt;
          sx -= pS * sLnx; sy -= pS * sLny; sz -= pS * sLnz;
        }
        const dSR = (sx - sRx) * sRnx + (sy - sRy) * sRny + (sz - sRz) * sRnz;
        if (dSR > -0.0003) {
          const pS = (dSR + 0.0003) * tAnt;
          sx -= pS * sRnx; sy -= pS * sRny; sz -= pS * sRnz;
        }
      }
      if (hasR) {
        const oxS = sx < 0 ? oxL : oxR;
        const bx = clamp(sx, oxS - 0.11, oxS + 0.11);
        const by = clamp(sy, oyB - 0.14, oyB + 0.09);
        if (!((sx < rMinX && bx < rMinX) || (sx > rMaxX && bx > rMaxX) ||
              (sy < rMinY && by < rMinY) || (sy > rMaxY && by > rMaxY))) {
          const RxB = Math.max(0.05, rP0 + rP1 * by);
          const RzB = Math.max(0.04, rP2 + rP3 * by);
          const ZcB = rP4 + rP5 * by;
          const uxB = clamp(bx / RxB, -0.92, 0.92);
          const bz = ZcB + RzB * Math.sqrt(Math.max(0.04, 1.0 - uxB * uxB));
          if (!((sz < rMinZ && bz < rMinZ) || (sz > rMaxZ && bz > rMaxZ))) {
            const dxR = sx - bx, dyR = sy - by, dzR = sz - bz;
            const L2 = dxR * dxR + dyR * dyR + dzR * dzR;
            if (L2 > 2.5e-5) {
              const wx = bx - rAx, wy = by - rAy, wz = bz - rAz;
              const b = dxR * rAbx + dyR * rAby + dzR * rAbz;
              const d = dxR * wx + dyR * wy + dzR * wz;
              const e = rAbx * wx + rAby * wy + rAbz * wz;
              const denom = L2 * rAb2 - b * b;
              let sN, tN;
              if (denom > 1e-10) {
                sN = clamp((b * e - rAb2 * d) / denom, 0, 1);
                tN = clamp((b * sN + e) * rInvAb2, 0, 1);
                sN = clamp((b * tN - d) / L2, 0, 1);
              } else {
                sN = 1.0;
                tN = clamp((b + e) * rInvAb2, 0, 1);
              }
              const qx = rAx + tN * rAbx, qy = rAy + tN * rAby, qz = rAz + tN * rAbz;
              const cx = bx + sN * dxR - qx, cy = by + sN * dyR - qy, cz = bz + sN * dzR - qz;
              const d2 = cx * cx + cy * cy + cz * cz;
              if (d2 < rEff2) {
                const L = Math.sqrt(L2), invL = 1.0 / L;
                const uDx = dxR * invL, uDy = dyR * invL, uDz = dzR * invL;
                const pDot = (sx - qx) * uDx + (sy - qy) * uDy + (sz - qz) * uDz;
                let wOut = 0.0;
                if (sN > 0.90 && d2 > 1e-12) {
                  wOut = smoothstep(0.90, 0.995, sN) * (1.0 - smoothstep(-0.18 * rEff, 0.18 * rEff, pDot));
                }
                const alphaIn = 1.0 - wOut;
                let dmx = 0, dmy = 0, dmz = 0;
                if (wOut > 1e-4 && d2 > 1e-12) {
                  const dist = Math.sqrt(d2);
                  const pOut = (rEff - dist) * wOut / dist;
                  dmx += cx * pOut; dmy += cy * pOut; dmz += cz * pOut;
                }
                if (alphaIn > 1e-4) {
                  const qBx = qx - bx, qBy = qy - by, qBz = qz - bz;
                  const sQ = qBx * uDx + qBy * uDy + qBz * uDz;
                  const exP = qBx - sQ * uDx, eyP = qBy - sQ * uDy, ezP = qBz - sQ * uDz;
                  const perp2 = exP * exP + eyP * eyP + ezP * ezP;
                  if (perp2 < rEff2 && sQ > 0) {
                    const sTgt = Math.max(0.004, sQ - Math.sqrt(rEff2 - perp2));
                    if (L > sTgt) {
                      const dRet = L - sTgt;
                      const perp = Math.sqrt(perp2);
                      const dSide = rEff - perp;
                      const wSide = (perp > 0.58 * rEff && dRet > 1e-6)
                        ? smoothstep(0.58 * rEff, 0.86 * rEff, perp) * smoothstep(0.85, 1.35, dRet / Math.max(1e-6, dSide))
                        : 0.0;
                      if (wSide > 1e-4 && perp > 1e-6) {
                        const pS = (dSide * alphaIn * wSide) / perp;
                        dmx -= exP * pS; dmy -= eyP * pS; dmz -= ezP * pS;
                      }
                      if (wSide < 0.999) {
                        const pIn = dRet * alphaIn * (1.0 - wSide);
                        dmx -= uDx * pIn; dmy -= uDy * pIn; dmz -= uDz * pIn;
                      }
                    }
                  }
                }
                sx += dmx; sy += dmy; sz += dmz;
              }
            }
          }
        }
      }
      if (hasG) {
        const dG = (sx - gpx) * gnx + (sy - gpy) * gny + (sz - gpz) * gnz;
        if (dG > -0.0003) {
          const push = dG + 0.0003;
          sx -= push * gnx; sy -= push * gny; sz -= push * gnz;
        }
      }
      arr[o3] = sx; arr[o3 + 1] = sy; arr[o3 + 2] = sz;
    }
  } else {
    for (let k = 0; k < nDyn; k++) {
      const o3 = _dynOut3[k];
      let sx = 0, sy = 0, sz = 0;
      const j0 = dynOff[k], j1 = dynOff[k + 1];
      for (let j = j0; j < j1; j++) {
        const s3 = _dynSrc3[j], w = dynW[j];
        sx += w * X[s3]; sy += w * X[s3 + 1]; sz += w * X[s3 + 2];
      }
      arr[o3] = sx; arr[o3 + 1] = sy; arr[o3 + 2] = sz;
    }
  }
  geo.attributes.position.needsUpdate = true;

  // Partial fast inline vertex normal update (only dynamic breast region + 1-ring boundary)
  const nrmAttr = geo.attributes.normal;
  if (nrmAttr) {
    const nrm = nrmAttr.array;
    const nV = _dynNrmV3.length;
    for (let k = 0; k < nV; k++) {
      const o = _dynNrmV3[k];
      nrm[o] = 0; nrm[o + 1] = 0; nrm[o + 2] = 0;
    }
    const nIT = _dynIncMask.length;
    for (let t = 0; t < nIT; t++) {
      const t3 = t * 3;
      const a3 = _dynIncTri[t3], b3 = _dynIncTri[t3 + 1], c3 = _dynIncTri[t3 + 2];
      const ax = arr[a3], ay = arr[a3 + 1], az = arr[a3 + 2];
      const e1x = arr[b3] - ax, e1y = arr[b3 + 1] - ay, e1z = arr[b3 + 2] - az;
      const e2x = arr[c3] - ax, e2y = arr[c3 + 1] - ay, e2z = arr[c3 + 2] - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const m = _dynIncMask[t];
      if (m & 1) { nrm[a3] += nx; nrm[a3 + 1] += ny; nrm[a3 + 2] += nz; }
      if (m & 2) { nrm[b3] += nx; nrm[b3 + 1] += ny; nrm[b3 + 2] += nz; }
      if (m & 4) { nrm[c3] += nx; nrm[c3 + 1] += ny; nrm[c3 + 2] += nz; }
    }
    for (let k = 0; k < nV; k++) {
      const o = _dynNrmV3[k];
      const nx = nrm[o], ny = nrm[o + 1], nz = nrm[o + 2];
      const invL = 1.0 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-12);
      nrm[o] = nx * invL; nrm[o + 1] = ny * invL; nrm[o + 2] = nz * invL;
    }
    nrmAttr.needsUpdate = true;
  } else {
    geo.computeVertexNormals();
  }
}

