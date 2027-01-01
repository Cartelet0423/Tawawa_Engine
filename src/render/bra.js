// Multi-API Android/iOS Sensor Manager + Virtual Shake Pad + Paced Animations
// =====================================================================

// =========================================================================
// High-Detail Parametric Bra Module
// (Smooth 3/4 Cups + Lace Trim + Underwire Piping + Center Gore & Bow +
//  Tapered U-Back Band + Back Hook Clasp + Smooth Straps & Adjusters)
// =========================================================================
const braGroup = new THREE.Group();
braGroup.visible = false;
worldGroup.add(braGroup);

function makeBraLaceBumpTex() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  const d = img.data;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      // Fine satin weave + delicate diamond/floral lace mesh relief
      const u = (x / 128) * Math.PI * 2;
      const v = (y / 128) * Math.PI * 2;
      const weave = 0.5 + 0.5 * Math.sin(u * 24) * Math.sin(v * 24);
      const diag1 = Math.abs(Math.sin((u + v) * 4));
      const diag2 = Math.abs(Math.sin((u - v) * 4));
      const mesh = Math.pow(Math.max(diag1, diag2), 3.0);
      const petal = Math.max(0, Math.cos(u * 4) * Math.cos(v * 4));
      const val = Math.round(92 + 52 * (0.28 * weave + 0.44 * mesh + 0.28 * petal));
      const o = (y * 128 + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = val;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  return tex;
}

const _braLaceTex = makeBraLaceBumpTex();
const matBra = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#252834'),
  roughness: 0.48,
  metalness: 0.06,
  bumpMap: _braLaceTex,
  bumpScale: 0.0007,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4,
  side: THREE.DoubleSide
});
attachGlassContactShader(matBra, false);

const matBraTrim = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#252834'),
  roughness: 0.36,
  metalness: 0.10,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4,
  side: THREE.DoubleSide
});
attachGlassContactShader(matBraTrim, false);

const matBraHardware = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#d8c8a8'),
  roughness: 0.25,
  metalness: 0.82
});

const matBraWire = new THREE.MeshBasicMaterial({
  color: 0xf472b6,
  wireframe: true,
  transparent: true,
  opacity: 0.88
});

const BRA = (() => {
  const nHiV = (hiPosRest.length / 3) | 0;
  const nHiT = (hiIdx.length / 3) | 0;

  // Build Y-bucket spatial index over hiPosRest torso triangles (|x| < 0.158) for ~20x faster startup binding
  const bTriA3 = new Int32Array(nHiT);
  const bTriB3 = new Int32Array(nHiT);
  const bTriC3 = new Int32Array(nHiT);
  const bValidList = [];
  let bYMin = 1e9, bYMax = -1e9;
  for (let ti = 0; ti < nHiT; ti++) {
    const a = hiIdx[ti * 3], b = hiIdx[ti * 3 + 1], c = hiIdx[ti * 3 + 2];
    const a3 = a * 3, b3 = b * 3, c3 = c * 3;
    bTriA3[ti] = a3; bTriB3[ti] = b3; bTriC3[ti] = c3;
    if (Math.abs(hiPosRest[a3]) < 0.158 && Math.abs(hiPosRest[b3]) < 0.158 && Math.abs(hiPosRest[c3]) < 0.158) {
      bValidList.push(ti);
      const y0 = hiPosRest[a3 + 1], y1 = hiPosRest[b3 + 1], y2 = hiPosRest[c3 + 1];
      const mn = y0 < y1 ? (y0 < y2 ? y0 : y2) : (y1 < y2 ? y1 : y2);
      const mx = y0 > y1 ? (y0 > y2 ? y0 : y2) : (y1 > y2 ? y1 : y2);
      if (mn < bYMin) bYMin = mn;
      if (mx > bYMax) bYMax = mx;
    }
  }
  const bValidTris = new Int32Array(bValidList);
  const B_NY = 64;
  const bInvSpanY = B_NY / Math.max(1e-4, bYMax - bYMin + 1e-4);
  const bYBuckets = Array.from({ length: B_NY }, () => []);
  for (let k = 0; k < bValidTris.length; k++) {
    const ti = bValidTris[k];
    const y0 = hiPosRest[bTriA3[ti] + 1], y1 = hiPosRest[bTriB3[ti] + 1], y2 = hiPosRest[bTriC3[ti] + 1];
    const mn = y0 < y1 ? (y0 < y2 ? y0 : y2) : (y1 < y2 ? y1 : y2);
    const mx = y0 > y1 ? (y0 > y2 ? y0 : y2) : (y1 > y2 ? y1 : y2);
    let lo = Math.floor((mn - bYMin) * bInvSpanY);
    let hi = Math.floor((mx - bYMin) * bInvSpanY);
    if (lo < 0) lo = 0; else if (lo >= B_NY) lo = B_NY - 1;
    if (hi < 0) hi = 0; else if (hi >= B_NY) hi = B_NY - 1;
    for (let b = lo; b <= hi; b++) bYBuckets[b].push(ti);
  }
  const bYBucketArr = bYBuckets.map(arr => new Int32Array(arr));

  // Exact closest point on triangle (returns [qx,qy,qz, u,v,w])
  const _bcp = new Float64Array(6);
  function cpTri(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    const apx = px - ax, apy = py - ay, apz = pz - az;
    const d1 = abx * apx + aby * apy + abz * apz;
    const d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) { _bcp[0]=ax; _bcp[1]=ay; _bcp[2]=az; _bcp[3]=1; _bcp[4]=0; _bcp[5]=0; return; }
    const bpx = px - bx, bpy = py - by, bpz = pz - bz;
    const d3 = abx * bpx + aby * bpy + abz * bpz;
    const d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) { _bcp[0]=bx; _bcp[1]=by; _bcp[2]=bz; _bcp[3]=0; _bcp[4]=1; _bcp[5]=0; return; }
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      const v = d1 / (d1 - d3);
      _bcp[0]=ax+v*abx; _bcp[1]=ay+v*aby; _bcp[2]=az+v*abz; _bcp[3]=1-v; _bcp[4]=v; _bcp[5]=0; return;
    }
    const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
    const d5 = abx * cpx + aby * cpy + abz * cpz;
    const d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) { _bcp[0]=cx; _bcp[1]=cy; _bcp[2]=cz; _bcp[3]=0; _bcp[4]=0; _bcp[5]=1; return; }
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      const w = d2 / (d2 - d6);
      _bcp[0]=ax+w*acx; _bcp[1]=ay+w*acy; _bcp[2]=az+w*acz; _bcp[3]=1-w; _bcp[4]=0; _bcp[5]=w; return;
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
      const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
      _bcp[0]=bx+w*(cx-bx); _bcp[1]=by+w*(cy-by); _bcp[2]=bz+w*(cz-bz); _bcp[3]=0; _bcp[4]=1-w; _bcp[5]=w; return;
    }
    const denom = 1.0 / (va + vb + vc);
    const v = vb * denom, w = vc * denom, u = 1.0 - v - w;
    _bcp[0]=ax+abx*v+acx*w; _bcp[1]=ay+aby*v+acy*w; _bcp[2]=az+abz*v+acz*w;
    _bcp[3]=u; _bcp[4]=v; _bcp[5]=w;
  }

  // Raycast from (0, y, zc) along (sin(th), 0, cos(th)) onto hiPosRest torso triangles -> exact (ti, u, v, w)
  function rayBindTorso(y, th, zc) {
    let by = Math.floor((y - bYMin) * bInvSpanY);
    if (by < 0 || by >= B_NY) return null;
    const tris = bYBucketArr[by];
    const dx = Math.sin(th), dz = Math.cos(th);
    let bestT = -1, bestTi = -1, bu = 1, bv = 0, bw = 0;
    for (let k = 0; k < tris.length; k++) {
      const ti = tris[k];
      const a3 = bTriA3[ti], b3 = bTriB3[ti], c3 = bTriC3[ti];
      const y0 = hiPosRest[a3 + 1], y1 = hiPosRest[b3 + 1], y2 = hiPosRest[c3 + 1];
      if ((y0 < y && y1 < y && y2 < y) || (y0 > y && y1 > y && y2 > y)) continue;
      const x0 = hiPosRest[a3], z0 = hiPosRest[a3 + 2];
      const e1x = hiPosRest[b3] - x0, e1y = y1 - y0, e1z = hiPosRest[b3 + 2] - z0;
      const e2x = hiPosRest[c3] - x0, e2y = y2 - y0, e2z = hiPosRest[c3 + 2] - z0;
      const px = -dz * e2y;
      const py = dz * e2x - dx * e2z;
      const pz = dx * e2y;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-10) continue;
      const invD = 1.0 / det;
      const tx = -x0, ty = y - y0, tz = zc - z0;
      const v = (tx * px + ty * py + tz * pz) * invD;
      if (v < -1e-4 || v > 1.0001) continue;
      const qx = ty * e1z - tz * e1y;
      const qy = tz * e1x - tx * e1z;
      const qz = tx * e1y - ty * e1x;
      const w = (dx * qx + dz * qz) * invD;
      if (w < -1e-4 || v + w > 1.0001) continue;
      const hitT = (e2x * qx + e2y * qy + e2z * qz) * invD;
      if (hitT > bestT) {
        bestT = hitT; bestTi = ti;
        bv = clamp(v, 0, 1); bw = clamp(w, 0, 1 - bv); bu = 1 - bv - bw;
      }
    }
    return bestTi >= 0 ? { ti: bestTi, u: bu, v: bv, w: bw } : null;
  }

  // Closest-point bind to hiPosRest torso triangles (for cups, gore, straps)
  function closestBindTorso(px, py, pz, sideFilter, zFilter) {
    let bestD2 = 1e9, bestTi = 0, bu = 1, bv = 0, bw = 0;
    for (let k = 0; k < bValidTris.length; k++) {
      const ti = bValidTris[k];
      const a3 = bTriA3[ti], b3 = bTriB3[ti], c3 = bTriC3[ti];
      const ax = hiPosRest[a3], ay = hiPosRest[a3 + 1], az = hiPosRest[a3 + 2];
      const bx = hiPosRest[b3], by = hiPosRest[b3 + 1], bz = hiPosRest[b3 + 2];
      const cx = hiPosRest[c3], cy = hiPosRest[c3 + 1], cz = hiPosRest[c3 + 2];
      const mx = (ax + bx + cx) * 0.333333, my = (ay + by + cy) * 0.333333, mz = (az + bz + cz) * 0.333333;
      if (sideFilter !== 0 && mx * sideFilter < -0.008) continue;
      if (zFilter > 0 && mz < 0.005) continue;
      if (zFilter < 0 && mz > -0.005) continue;
      const cd2 = (px - mx) * (px - mx) + (py - my) * (py - my) + (pz - mz) * (pz - mz);
      if (cd2 > bestD2 + 0.0016) continue;
      cpTri(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz);
      const dx = px - _bcp[0], dy = py - _bcp[1], dz = pz - _bcp[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2; bestTi = ti;
        bu = _bcp[3]; bv = _bcp[4]; bw = _bcp[5];
      }
    }
    return { ti: bestTi, u: bu, v: bv, w: bw };
  }

  // Helper to create a barycentric-bound parametric mesh
  const boundMeshes = [];
  function createBoundMesh(bindings, offsets, uvs, indices, material) {
    const nV = bindings.length;
    const a3 = new Int32Array(nV), b3 = new Int32Array(nV), c3 = new Int32Array(nV);
    const bu = new Float32Array(nV), bv = new Float32Array(nV), bw = new Float32Array(nV);
    const offArr = new Float32Array(offsets);
    for (let i = 0; i < nV; i++) {
      const bi = bindings[i];
      a3[i] = bTriA3[bi.ti]; b3[i] = bTriB3[bi.ti]; c3[i] = bTriC3[bi.ti];
      bu[i] = bi.u; bv[i] = bi.v; bw[i] = bi.w;
    }
    const posArr = new Float32Array(nV * 3);
    const nrmArr = new Float32Array(nV * 3);
    const geoB = new THREE.BufferGeometry();
    geoB.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geoB.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
    geoB.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    geoB.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1));
    const mesh = new THREE.Mesh(geoB, material);
    braGroup.add(mesh);
    const entry = { nV, a3, b3, c3, bu, bv, bw, offArr, posArr, nrmArr, geo: geoB, mesh, baseMat: material };
    boundMeshes.push(entry);
    return entry;
  }

  // Precomputed unit circle lookup for 6-segment piping tubes (eliminates ~1000 cos/sin calls/frame)
  const _tubeCos = new Float32Array(6), _tubeSin = new Float32Array(6);
  for (let r = 0; r < 6; r++) {
    const ang = (r / 6) * Math.PI * 2;
    _tubeCos[r] = Math.cos(ang);
    _tubeSin[r] = Math.sin(ang);
  }

  // Helper to build a smooth tube/piping along a sequence of bindings (with analytic normal buffer)
  const boundTubes = [];
  function createBoundTube(bindings, surfOffset, radius, material) {
    const N = bindings.length;
    const RSEG = 6;
    const a3 = new Int32Array(N), b3 = new Int32Array(N), c3 = new Int32Array(N);
    const bu = new Float32Array(N), bv = new Float32Array(N), bw = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const bi = bindings[i];
      a3[i] = bTriA3[bi.ti]; b3[i] = bTriB3[bi.ti]; c3[i] = bTriC3[bi.ti];
      bu[i] = bi.u; bv[i] = bi.v; bw[i] = bi.w;
    }
    const posArr = new Float32Array(N * RSEG * 3);
    const nrmArr = new Float32Array(N * RSEG * 3);
    const idx = [];
    for (let k = 0; k < N - 1; k++) {
      for (let r = 0; r < RSEG; r++) {
        const rN = (r + 1) % RSEG;
        const p0 = k * RSEG + r, p1 = k * RSEG + rN;
        const p2 = (k + 1) * RSEG + r, p3 = (k + 1) * RSEG + rN;
        idx.push(p0, p2, p1, p1, p2, p3);
      }
    }
    const geoT = new THREE.BufferGeometry();
    geoT.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geoT.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
    geoT.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
    const mesh = new THREE.Mesh(geoT, material);
    braGroup.add(mesh);
    const entry = { N, RSEG, a3, b3, c3, bu, bv, bw, surfOffset, radius, posArr, nrmArr, cPos: new Float32Array(N * 3), cNrm: new Float32Array(N * 3), geo: geoT, mesh, baseMat: material };
    boundTubes.push(entry);
    return entry;
  }

  // -------------------------------------------------------------------------
  // 1) Seamless Full-Wrap 3/4-Cup Bra Body (96 angular x 18 vertical rows)
  //    Uses exact horizontal raycast from torso centerline (0, y, 0.015) so
  //    cups, center gore, side wings, and U-back form ONE continuous smooth mesh!
  // -------------------------------------------------------------------------
  const N_ANG = 96, N_ROW = 18;
  const zcBra = 0.015;

  // Shared exact anatomical bra contour curves (used by BOTH 3D mesh and biomechanical support physics!)
  function braTopY(phi) {
    // phi in [0, PI]: 0=front gore, 0.24*PI=cup strap apex, 0.50*PI=side wing, PI=back clasp
    const pApex = 0.24 * Math.PI;
    const pSide = 0.50 * Math.PI;
    if (phi < pApex) {
      const u = phi / pApex;
      const s = 0.5 - 0.5 * Math.cos(u * Math.PI);
      return -0.022 + (0.056 - (-0.022)) * Math.pow(s, 0.85);
    } else if (phi < pSide) {
      const u = (phi - pApex) / (pSide - pApex);
      const s = 0.5 - 0.5 * Math.cos(u * Math.PI);
      return 0.056 + (-0.014 - 0.056) * s;
    } else {
      const u = (phi - pSide) / (Math.PI - pSide);
      const s = 0.5 - 0.5 * Math.cos(u * Math.PI);
      return -0.014 + (-0.036 - (-0.014)) * s;
    }
  }

  function braBotY(phi) {
    const backT = smoothstep(0.45 * Math.PI, Math.PI, phi);
    return -0.068 + 0.010 * backT;
  }

  // Raycast vertically downward from y=+0.30 at (x, z) onto hiPosRest torso triangles (for shoulder crest)
  function rayBindShoulderTop(x, z) {
    let bestY = -1e9, bestTi = -1, bu = 1, bv = 0, bw = 0;
    for (let k = 0; k < bValidTris.length; k++) {
      const ti = bValidTris[k];
      const a3 = bTriA3[ti], b3 = bTriB3[ti], c3 = bTriC3[ti];
      const x0 = hiPosRest[a3], z0 = hiPosRest[a3 + 2];
      const x1 = hiPosRest[b3], z1 = hiPosRest[b3 + 2];
      const x2 = hiPosRest[c3], z2 = hiPosRest[c3 + 2];
      const d00 = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0);
      if (Math.abs(d00) < 1e-10) continue;
      const v = ((x - x0) * (z2 - z0) - (x2 - x0) * (z - z0)) / d00;
      const w = ((x1 - x0) * (z - z0) - (x - x0) * (z1 - z0)) / d00;
      if (v >= -0.02 && w >= -0.02 && v + w <= 1.02) {
        const u = 1 - v - w;
        const yHit = u * hiPosRest[a3 + 1] + v * hiPosRest[b3 + 1] + w * hiPosRest[c3 + 1];
        if (yHit > bestY) {
          bestY = yHit; bestTi = ti;
          bv = clamp(v, 0, 1); bw = clamp(w, 0, 1 - bv); bu = 1 - bv - bw;
        }
      }
    }
    return bestTi >= 0 ? { ti: bestTi, u: bu, v: bv, w: bw, y: bestY } : null;
  }

  // Horizontal raycast at fixed (x, y) in +Z (dirZ=+1, front) or -Z (dirZ=-1, back)
  function rayBindZ(x, y, dirZ) {
    const by = Math.floor((y - bYMin) * bInvSpanY);
    if (by < 0 || by >= B_NY) return null;
    const tris = bYBucketArr[by];
    let bestZ = dirZ > 0 ? -1e9 : 1e9, bestTi = -1, bu = 1, bv = 0, bw = 0;
    for (let k = 0; k < tris.length; k++) {
      const ti = tris[k];
      const a3 = bTriA3[ti], b3 = bTriB3[ti], c3 = bTriC3[ti];
      const x0 = hiPosRest[a3], y0 = hiPosRest[a3 + 1];
      const x1 = hiPosRest[b3], y1 = hiPosRest[b3 + 1];
      const x2 = hiPosRest[c3], y2 = hiPosRest[c3 + 1];
      const d00 = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (Math.abs(d00) < 1e-10) continue;
      const v = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d00;
      const w = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d00;
      if (v >= -0.02 && w >= -0.02 && v + w <= 1.02) {
        const u = 1 - v - w;
        const zHit = u * hiPosRest[a3 + 2] + v * hiPosRest[b3 + 2] + w * hiPosRest[c3 + 2];
        if (dirZ > 0 ? (zHit > bestZ) : (zHit < bestZ)) {
          bestZ = zHit; bestTi = ti;
          bv = clamp(v, 0, 1); bw = clamp(w, 0, 1 - bv); bu = 1 - bv - bw;
        }
      }
    }
    return bestTi >= 0 ? { ti: bestTi, u: bu, v: bv, w: bw, z: bestZ } : null;
  }

  const bodyBinds = [], bodyOffs = [], bodyUvs = [], bodyIdx = [];
  const topTrimBinds = [];
  const wireBindsR = [], wireBindsL = [];
  const strapFrontBindings = [];
  const strapBackBindings = [];
  let bowBind = null, claspBind = null;

  const iApexR = Math.round(N_ANG * 0.12);       // phi = 0.24*PI (right cup top)
  const iApexL = N_ANG - iApexR;                 // left cup top
  const iBackR = Math.round(N_ANG * 0.35);       // right back strap attach (aligned straight with shoulder)
  const iBackL = N_ANG - iBackR;                 // left back strap attach
  const iClasp = Math.round(N_ANG * 0.50);       // center back

  for (let j = 0; j < N_ROW; j++) {
    const v = j / (N_ROW - 1); // 0=bottom band edge, 1=top neckline/back edge
    for (let i = 0; i <= N_ANG; i++) {
      const iMod = i % N_ANG;
      const th = (2 * Math.PI * iMod) / N_ANG; // 0=front, +PI/2=right, PI=back
      const phi = th <= Math.PI ? th : 2 * Math.PI - th;
      const yB = braBotY(phi);
      const yT = braTopY(phi);
      const y = yB + (yT - yB) * v;

      let bi = rayBindTorso(y, th, zcBra);
      if (!bi) bi = closestBindTorso(0.13 * Math.sin(th), y, zcBra + 0.11 * Math.cos(th), 0, 0);
      bodyBinds.push(bi);

      // Molded cup thickness slightly fuller over front cups, snug on band/back
      const frontCupMask = smoothstep(0.45 * Math.PI, 0.10 * Math.PI, phi) * Math.sin(v * Math.PI);
      bodyOffs.push(0.0020 + 0.0012 * frontCupMask);
      bodyUvs.push((i / N_ANG) * 4.0, v);

      if (j === N_ROW - 1 && i < N_ANG) topTrimBinds.push(bi);
      if (j === N_ROW - 1 && i === iApexR) strapFrontBindings.push({ side: 1, bi });
      if (j === N_ROW - 1 && i === iApexL) strapFrontBindings.push({ side: -1, bi });
      if (j === N_ROW - 1 && i === iBackR) strapBackBindings.push({ side: 1, bi });
      if (j === N_ROW - 1 && i === iBackL) strapBackBindings.push({ side: -1, bi });
      if (j === N_ROW - 2 && i === 0) bowBind = bi;
      if (j === Math.floor(N_ROW / 2) && i === iClasp) claspBind = bi;

      // Underwire piping along the lower cup U-curve (j === 2)
      if (j === 2) {
        if (i >= 2 && i <= Math.round(N_ANG * 0.22)) wireBindsR.push(bi);
        if (i >= N_ANG - Math.round(N_ANG * 0.22) && i <= N_ANG - 2) wireBindsL.push(bi);
      }

      if (j < N_ROW - 1 && i < N_ANG) {
        const a = j * (N_ANG + 1) + i, b = a + 1, c = a + (N_ANG + 1), d = c + 1;
        bodyIdx.push(a, b, c, b, d, c);
      }
    }
  }
  createBoundMesh(bodyBinds, bodyOffs, bodyUvs, bodyIdx, matBra);

  // Piping trims: underwires + continuous top edge trim
  if (wireBindsR.length >= 2) createBoundTube(wireBindsR, 0.0026, 0.0013, matBraTrim);
  if (wireBindsL.length >= 2) createBoundTube(wireBindsL, 0.0026, 0.0013, matBraTrim);
  topTrimBinds.push(topTrimBinds[0]); // close loop
  createBoundTube(topTrimBinds, 0.0024, 0.0010, matBraTrim);

  // Small satin bow at center gore
  const bowGroup = new THREE.Group();
  {
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 8, 8), matBraTrim);
    knot.scale.set(1.0, 0.85, 0.7);
    bowGroup.add(knot);
    for (const s of [-1, 1]) {
      const loopG = new THREE.SphereGeometry(0.0042, 10, 8);
      const loop = new THREE.Mesh(loopG, matBraTrim);
      loop.scale.set(1.25, 0.62, 0.42);
      loop.position.set(s * 0.0045, 0.0005, 0.0005);
      loop.rotation.z = s * 0.22;
      bowGroup.add(loop);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0085, 0.0009), matBraTrim);
      tail.position.set(s * 0.0028, -0.0045, 0.0002);
      tail.rotation.z = s * 0.32;
      bowGroup.add(tail);
    }
  }
  braGroup.add(bowGroup);

  // Back hook-and-eye clasp detail
  const claspGroup = new THREE.Group();
  {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.0024), matBraTrim);
    claspGroup.add(pad);
    for (const dy of [-0.0055, 0.0055]) {
      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.0016, 0.0016), matBraHardware);
      hook.position.set(0, dy, -0.0015);
      claspGroup.add(hook);
    }
  }
  braGroup.add(claspGroup);

  // -------------------------------------------------------------------------
  // 2) Taut, Anatomically Routed Shoulder Straps (36 nodes each)
  //    Straight tension line in X from cup apex -> shoulder crest -> back band,
  //    using exact front (+Z), crest (-Y), and back (-Z) raycasts so the strap
  //    is NEVER bent sideways and NEVER clips into the shoulder or scapula!
  // -------------------------------------------------------------------------
  const N_STR_FRONT = 10, N_STR_CREST = 14, N_STR_BACK = 12;
  const N_STR = N_STR_FRONT + N_STR_CREST + N_STR_BACK;
  const strapCrestAnchors = {}; // side -> binding on shoulder crest (for physics tension direction)

  function evalRestBindPos(bi) {
    const a3 = bTriA3[bi.ti], b3 = bTriB3[bi.ti], c3 = bTriC3[bi.ti];
    return [
      bi.u * hiPosRest[a3]     + bi.v * hiPosRest[b3]     + bi.w * hiPosRest[c3],
      bi.u * hiPosRest[a3 + 1] + bi.v * hiPosRest[b3 + 1] + bi.w * hiPosRest[c3 + 1],
      bi.u * hiPosRest[a3 + 2] + bi.v * hiPosRest[b3 + 2] + bi.w * hiPosRest[c3 + 2]
    ];
  }

  const straps = [-1, 1].map(side => {
    const fEntry = strapFrontBindings.find(e => e.side === side);
    const bEntry = strapBackBindings.find(e => e.side === side);
    const pF = evalRestBindPos(fEntry.bi);
    const pB = evalRestBindPos(bEntry.bi);
    // Straight tension line in X from cup apex (pF[0]) to back band (pB[0])
    const xCrest = 0.52 * pF[0] + 0.48 * pB[0];
    // Find front-of-shoulder and back-of-shoulder crest Z limits at xCrest
    const zCrestFront = 0.048, zCrestBack = -0.048;
    const cFront = rayBindShoulderTop(xCrest, zCrestFront);
    const cBack  = rayBindShoulderTop(xCrest, zCrestBack);
    const yCrestF = cFront ? cFront.y : 0.145;
    const yCrestB = cBack  ? cBack.y  : 0.145;

    const sBinds = [];
    // Segment A: Front cup apex -> front of shoulder crest (exact +Z raycast)
    for (let k = 0; k < N_STR_FRONT; k++) {
      if (k === 0) { sBinds.push(fEntry.bi); continue; }
      const t = k / N_STR_FRONT;
      const x = pF[0] + (xCrest - pF[0]) * t;
      const y = pF[1] + (yCrestF - pF[1]) * t;
      let bi = rayBindZ(x, y, 1);
      if (!bi) bi = closestBindTorso(x, y, 0.10, side, 1);
      sBinds.push(bi);
    }
    // Segment B: Over shoulder crest (exact downward -Y raycast -> zero shoulder clipping!)
    for (let k = 0; k < N_STR_CREST; k++) {
      const t = k / (N_STR_CREST - 1);
      const z = zCrestFront + (zCrestBack - zCrestFront) * t;
      let bi = rayBindShoulderTop(xCrest, z);
      if (!bi) bi = closestBindTorso(xCrest, 0.16, z, side, 0);
      sBinds.push(bi);
      if (k === Math.floor(N_STR_CREST / 2)) strapCrestAnchors[side] = bi;
    }
    // Segment C: Back of shoulder crest -> back underband (exact -Z raycast)
    for (let k = 0; k < N_STR_BACK; k++) {
      if (k === N_STR_BACK - 1) { sBinds.push(bEntry.bi); continue; }
      const t = (k + 1) / N_STR_BACK;
      const x = xCrest + (pB[0] - xCrest) * t;
      const y = yCrestB + (pB[1] - yCrestB) * t;
      let bi = rayBindZ(x, y, -1);
      if (!bi) bi = closestBindTorso(x, y, -0.10, side, -1);
      sBinds.push(bi);
    }

    const a3 = new Int32Array(N_STR), b3 = new Int32Array(N_STR), c3 = new Int32Array(N_STR);
    const bu = new Float32Array(N_STR), bv = new Float32Array(N_STR), bw = new Float32Array(N_STR);
    for (let k = 0; k < N_STR; k++) {
      const bi = sBinds[k];
      a3[k] = bTriA3[bi.ti]; b3[k] = bTriB3[bi.ti]; c3[k] = bTriC3[bi.ti];
      bu[k] = bi.u; bv[k] = bi.v; bw[k] = bi.w;
    }
    const sPos = new Float32Array(N_STR * 2 * 3);
    const sNrm = new Float32Array(N_STR * 2 * 3);
    const sUv  = new Float32Array(N_STR * 2 * 2);
    const sIdx = [];
    for (let k = 0; k < N_STR; k++) {
      sUv[k * 4] = 0; sUv[k * 4 + 1] = k / (N_STR - 1);
      sUv[k * 4 + 2] = 1; sUv[k * 4 + 3] = k / (N_STR - 1);
      if (k < N_STR - 1) {
        const a = k * 2, b = k * 2 + 1, c = (k + 1) * 2, d = (k + 1) * 2 + 1;
        sIdx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(sNrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(sIdx), 1));
    const m = new THREE.Mesh(g, matBraTrim);
    braGroup.add(m);

    // Metallic adjuster ring on back strap
    const ring = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.0065, 0.0018), matBraHardware);
    braGroup.add(ring);

    const cupApexIdx = (N_ROW - 1) * (N_ANG + 1) + (side > 0 ? iApexR : iApexL);
    return { a3, b3, c3, bu, bv, bw, cupApexIdx, geo: g, mesh: m, ring, arr: sPos, nrmArr: sNrm, cPos: new Float32Array(N_STR * 3), sPos: new Float32Array(N_STR * 3), cNrm: new Float32Array(N_STR * 3) };
  });

  function evalBind(hPos, hNrm, bi, off, outP, outN) {
    const a3 = bTriA3[bi.ti], b3 = bTriB3[bi.ti], c3 = bTriC3[bi.ti];
    const u = bi.u, v = bi.v, w = bi.w;
    let nx = u * hNrm[a3]     + v * hNrm[b3]     + w * hNrm[c3];
    let ny = u * hNrm[a3 + 1] + v * hNrm[b3 + 1] + w * hNrm[c3 + 1];
    let nz = u * hNrm[a3 + 2] + v * hNrm[b3 + 2] + w * hNrm[c3 + 2];
    const invL = 1.0 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-12);
    nx *= invL; ny *= invL; nz *= invL;
    outP[0] = u * hPos[a3]     + v * hPos[b3]     + w * hPos[c3]     + nx * off;
    outP[1] = u * hPos[a3 + 1] + v * hPos[b3 + 1] + w * hPos[c3 + 1] + ny * off;
    outP[2] = u * hPos[a3 + 2] + v * hPos[b3 + 2] + w * hPos[c3 + 2] + nz * off;
    if (outN) { outN[0] = nx; outN[1] = ny; outN[2] = nz; }
  }
  const _tmpP = new Float64Array(3), _tmpN = new Float64Array(3);
  const _braSmoothTmp = new Float32Array(boundMeshes[0].posArr.length);
  const _braOrigPos = new Float32Array(boundMeshes[0].posArr.length);
  const _braBodyIdx = new Uint32Array(bodyIdx);
  const _braStride = N_ANG + 1;

  function update() {
    if (!braGroup.visible) return;
    const hPos = geo.attributes.position.array;
    const hNrm = geo.attributes.normal.array;
    // Extra clearance for large breast sizes (high cup/lower-pole curvature) so chords never slit-clip
    const sizeExtraOff = 0.0010 + Math.max(0, Math.cbrt(state.sizeScale) - 1.0) * 0.0135;

    // 1) Update all barycentric-bound surfaces (cups, gore, underband)
    for (let m = 0; m < boundMeshes.length; m++) {
      const bm = boundMeshes[m];
      const nV = bm.nV, a3 = bm.a3, b3 = bm.b3, c3 = bm.c3;
      const bu = bm.bu, bv = bm.bv, bw = bm.bw, offArr = bm.offArr;
      const posArr = bm.posArr, nrmArr = bm.nrmArr;
      for (let i = 0; i < nV; i++) {
        const ia = a3[i], ib = b3[i], ic = c3[i];
        const u = bu[i], v = bv[i], w = bw[i];
        const off = offArr[i] + sizeExtraOff;
        let nx = u * hNrm[ia]     + v * hNrm[ib]     + w * hNrm[ic];
        let ny = u * hNrm[ia + 1] + v * hNrm[ib + 1] + w * hNrm[ic + 1];
        let nz = u * hNrm[ia + 2] + v * hNrm[ib + 2] + w * hNrm[ic + 2];
        const invL = 1.0 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-12);
        nx *= invL; ny *= invL; nz *= invL;
        const o = i * 3;
        posArr[o]     = u * hPos[ia]     + v * hPos[ib]     + w * hPos[ic]     + nx * off;
        posArr[o + 1] = u * hPos[ia + 1] + v * hPos[ib + 1] + w * hPos[ic + 1] + ny * off;
        posArr[o + 2] = u * hPos[ia + 2] + v * hPos[ib + 2] + w * hPos[ic + 2] + nz * off;
        nrmArr[o] = nx; nrmArr[o + 1] = ny; nrmArr[o + 2] = nz;
      }

      // 2-pass Taubin smoothing (zero shrinkage) + outward skin-clearance clamp + smooth triangle normal recomputation
      if (m === 0) {
        _braOrigPos.set(posArr);
        const tmp = _braSmoothTmp;
        const weights = [0.50, -0.53, 0.50, -0.53];
        for (let p = 0; p < weights.length; p++) {
          const lam = weights[p];
          const src = (p & 1) === 0 ? posArr : tmp;
          const dst = (p & 1) === 0 ? tmp : posArr;
          for (let j = 0; j < N_ROW; j++) {
            const rowOff = j * _braStride;
            const isEdgeRow = (j === 0 || j === N_ROW - 1);
            for (let i = 0; i < N_ANG; i++) {
              const idx = (rowOff + i) * 3;
              const iL = (rowOff + (i === 0 ? N_ANG - 1 : i - 1)) * 3;
              const iR = (rowOff + (i === N_ANG - 1 ? 0 : i + 1)) * 3;
              let ax, ay, az;
              if (isEdgeRow) {
                ax = 0.5 * (src[iL] + src[iR]);
                ay = 0.5 * (src[iL + 1] + src[iR + 1]);
                az = 0.5 * (src[iL + 2] + src[iR + 2]);
              } else {
                const iD = ((j - 1) * _braStride + i) * 3;
                const iU = ((j + 1) * _braStride + i) * 3;
                ax = 0.25 * (src[iL] + src[iR] + src[iD] + src[iU]);
                ay = 0.25 * (src[iL + 1] + src[iR + 1] + src[iD + 1] + src[iU + 1]);
                az = 0.25 * (src[iL + 2] + src[iR + 2] + src[iD + 2] + src[iU + 2]);
              }
              dst[idx]     = src[idx]     + lam * (ax - src[idx]);
              dst[idx + 1] = src[idx + 1] + lam * (ay - src[idx + 1]);
              dst[idx + 2] = src[idx + 2] + lam * (az - src[idx + 2]);
            }
            // Weld seam i === N_ANG to i === 0
            const s0 = rowOff * 3, sN = (rowOff + N_ANG) * 3;
            dst[sN] = dst[s0]; dst[sN + 1] = dst[s0 + 1]; dst[sN + 2] = dst[s0 + 2];
          }
        }
        // Clamp any inward smoothing displacement back outward along the skin normal so smoothing never causes skin slit-clipping
        for (let i = 0; i < nV; i++) {
          const o = i * 3;
          const nx = nrmArr[o], ny = nrmArr[o + 1], nz = nrmArr[o + 2];
          const d = (posArr[o] - _braOrigPos[o]) * nx + (posArr[o + 1] - _braOrigPos[o + 1]) * ny + (posArr[o + 2] - _braOrigPos[o + 2]) * nz;
          if (d < 0) {
            posArr[o]     -= d * nx;
            posArr[o + 1] -= d * ny;
            posArr[o + 2] -= d * nz;
          }
        }
        // Recompute smooth area-weighted vertex normals directly from smoothed bra triangles
        nrmArr.fill(0);
        for (let t = 0; t < _braBodyIdx.length; t += 3) {
          const ia = _braBodyIdx[t] * 3, ib = _braBodyIdx[t + 1] * 3, ic = _braBodyIdx[t + 2] * 3;
          const e1x = posArr[ib] - posArr[ia], e1y = posArr[ib + 1] - posArr[ia + 1], e1z = posArr[ib + 2] - posArr[ia + 2];
          const e2x = posArr[ic] - posArr[ia], e2y = posArr[ic + 1] - posArr[ia + 1], e2z = posArr[ic + 2] - posArr[ia + 2];
          const cx = e1y * e2z - e1z * e2y;
          const cy = e1z * e2x - e1x * e2z;
          const cz = e1x * e2y - e1y * e2x;
          nrmArr[ia] += cx; nrmArr[ia + 1] += cy; nrmArr[ia + 2] += cz;
          nrmArr[ib] += cx; nrmArr[ib + 1] += cy; nrmArr[ib + 2] += cz;
          nrmArr[ic] += cx; nrmArr[ic + 1] += cy; nrmArr[ic + 2] += cz;
        }
        // Weld seam normals so i=0 and i=N_ANG share the exact same smooth normal
        for (let j = 0; j < N_ROW; j++) {
          const s0 = (j * _braStride) * 3, sN = (j * _braStride + N_ANG) * 3;
          const sx = nrmArr[s0] + nrmArr[sN], sy = nrmArr[s0 + 1] + nrmArr[sN + 1], sz = nrmArr[s0 + 2] + nrmArr[sN + 2];
          nrmArr[s0] = nrmArr[sN] = sx;
          nrmArr[s0 + 1] = nrmArr[sN + 1] = sy;
          nrmArr[s0 + 2] = nrmArr[sN + 2] = sz;
        }
        for (let i = 0; i < nV; i++) {
          const o = i * 3;
          const nx = nrmArr[o], ny = nrmArr[o + 1], nz = nrmArr[o + 2];
          const invL = 1.0 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-12);
          nrmArr[o] = nx * invL; nrmArr[o + 1] = ny * invL; nrmArr[o + 2] = nz * invL;
        }
      }

      bm.geo.attributes.position.needsUpdate = true;
      bm.geo.attributes.normal.needsUpdate = true;
    }

    // 2) Update underwire & lace piping tubes (precomputed cos/sin LUT + analytic normals -> zero computeVertexNormals!)
    for (let t = 0; t < boundTubes.length; t++) {
      const bt = boundTubes[t];
      const N = bt.N, RSEG = bt.RSEG, cPos = bt.cPos, cNrm = bt.cNrm, arr = bt.posArr, nArr = bt.nrmArr;
      const rad = bt.radius, off = bt.surfOffset;
      for (let k = 0; k < N; k++) {
        const ia = bt.a3[k], ib = bt.b3[k], ic = bt.c3[k];
        const u = bt.bu[k], v = bt.bv[k], w = bt.bw[k];
        let nx = u * hNrm[ia]     + v * hNrm[ib]     + w * hNrm[ic];
        let ny = u * hNrm[ia + 1] + v * hNrm[ib + 1] + w * hNrm[ic + 1];
        let nz = u * hNrm[ia + 2] + v * hNrm[ib + 2] + w * hNrm[ic + 2];
        const invL = 1.0 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-12);
        nx *= invL; ny *= invL; nz *= invL;
        const o = k * 3;
        cPos[o]     = u * hPos[ia]     + v * hPos[ib]     + w * hPos[ic]     + nx * off;
        cPos[o + 1] = u * hPos[ia + 1] + v * hPos[ib + 1] + w * hPos[ic + 1] + ny * off;
        cPos[o + 2] = u * hPos[ia + 2] + v * hPos[ib + 2] + w * hPos[ic + 2] + nz * off;
        cNrm[o] = nx; cNrm[o + 1] = ny; cNrm[o + 2] = nz;
      }
      for (let k = 0; k < N; k++) {
        const o = k * 3;
        const px = cPos[o], py = cPos[o + 1], pz = cPos[o + 2];
        const a3 = (k > 0 ? k - 1 : 0) * 3;
        const b3 = (k < N - 1 ? k + 1 : N - 1) * 3;
        let tx = cPos[b3] - cPos[a3], ty = cPos[b3 + 1] - cPos[a3 + 1], tz = cPos[b3 + 2] - cPos[a3 + 2];
        const invT = 1.0 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1e-8);
        tx *= invT; ty *= invT; tz *= invT;
        const nx = cNrm[o], ny = cNrm[o + 1], nz = cNrm[o + 2];
        let bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
        const invB = 1.0 / (Math.sqrt(bx * bx + by * by + bz * bz) || 1e-8);
        bx *= invB; by *= invB; bz *= invB;
        const kOff = k * RSEG;
        for (let r = 0; r < RSEG; r++) {
          const c0 = _tubeCos[r], s0 = _tubeSin[r];
          const rnx = nx * c0 + bx * s0, rny = ny * c0 + by * s0, rnz = nz * c0 + bz * s0;
          const p3 = (kOff + r) * 3;
          arr[p3]      = px + rnx * rad;
          arr[p3 + 1]  = py + rny * rad;
          arr[p3 + 2]  = pz + rnz * rad;
          nArr[p3]     = rnx;
          nArr[p3 + 1] = rny;
          nArr[p3 + 2] = rnz;
        }
      }
      bt.geo.attributes.position.needsUpdate = true;
      bt.geo.attributes.normal.needsUpdate = true;
    }

    // 3) Update bow & back clasp positions
    if (bowBind) {
      evalBind(hPos, hNrm, bowBind, 0.0036, _tmpP, _tmpN);
      bowGroup.position.set(_tmpP[0], _tmpP[1], _tmpP[2]);
    }
    if (claspBind) {
      evalBind(hPos, hNrm, claspBind, 0.0024, _tmpP, _tmpN);
      claspGroup.position.set(_tmpP[0], _tmpP[1], _tmpP[2]);
    }

    // 4) Update taut shoulder straps + metallic adjuster rings (taut-cable front bridge + analytic normals)
    const halfW = 0.0036;
    const braPosArr = boundMeshes[0].posArr;
    const kPeak = N_STR_FRONT + Math.floor(N_STR_CREST * 0.65); // Top of shoulder crest
    for (let s = 0; s < 2; s++) {
      const st = straps[s];
      const cPos = st.cPos, sPos = st.sPos, cNrm = st.cNrm, arr = st.arr, nArr = st.nrmArr;
      for (let k = 0; k < N_STR; k++) {
        const ia = st.a3[k], ib = st.b3[k], ic = st.c3[k];
        const u = st.bu[k], v = st.bv[k], w = st.bw[k];
        let nx = u * hNrm[ia]     + v * hNrm[ib]     + w * hNrm[ic];
        let ny = u * hNrm[ia + 1] + v * hNrm[ib + 1] + w * hNrm[ic + 1];
        let nz = u * hNrm[ia + 2] + v * hNrm[ib + 2] + w * hNrm[ic + 2];
        const invL = 1.0 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-12);
        nx *= invL; ny *= invL; nz *= invL;
        const k3 = k * 3;
        const surfOff = 0.0024;
        const sx0 = u * hPos[ia]     + v * hPos[ib]     + w * hPos[ic]     + nx * surfOff;
        const sy0 = u * hPos[ia + 1] + v * hPos[ib + 1] + w * hPos[ic + 1] + ny * surfOff;
        const sz0 = u * hPos[ia + 2] + v * hPos[ib + 2] + w * hPos[ic + 2] + nz * surfOff;
        sPos[k3] = sx0; sPos[k3 + 1] = sy0; sPos[k3 + 2] = sz0;
        cPos[k3] = sx0; cPos[k3 + 1] = sy0; cPos[k3 + 2] = sz0;
        cNrm[k3] = nx; cNrm[k3 + 1] = ny; cNrm[k3 + 2] = nz;
      }
      // Anchor front strap start (k = 0) seamlessly to the live smoothed bra cup apex
      const ao = st.cupApexIdx * 3;
      cPos[0] = braPosArr[ao]; cPos[1] = braPosArr[ao + 1]; cPos[2] = braPosArr[ao + 2];

      // Solve taut tension ribbon from cup apex (k=0) to shoulder crest (k=kPeak) with one-sided skin contact:
      // floats naturally across the concave infraclavicular/upper-chest hollow while wrapping over any bulge!
      const p0x = cPos[0], p0y = cPos[1], p0z = cPos[2];
      const p1o = kPeak * 3;
      const p1x = cPos[p1o], p1y = cPos[p1o + 1], p1z = cPos[p1o + 2];
      const invPeak = 1.0 / kPeak;
      // Initialize interior nodes on the straight taut chord, clamped outside skin
      for (let k = 1; k < kPeak; k++) {
        const t = k * invPeak, k3 = k * 3;
        let lx = p0x + (p1x - p0x) * t;
        let ly = p0y + (p1y - p0y) * t;
        let lz = p0z + (p1z - p0z) * t;
        const nx = cNrm[k3], ny = cNrm[k3 + 1], nz = cNrm[k3 + 2];
        const d = (lx - sPos[k3]) * nx + (ly - sPos[k3 + 1]) * ny + (lz - sPos[k3 + 2]) * nz;
        if (d < 0) { lx -= d * nx; ly -= d * ny; lz -= d * nz; }
        cPos[k3] = lx; cPos[k3 + 1] = ly; cPos[k3 + 2] = lz;
      }
      // 18 Gauss-Seidel taut-cable passes yield the exact convex tension envelope over chest & clavicle
      for (let it = 0; it < 18; it++) {
        for (let k = 1; k < kPeak; k++) {
          const k3 = k * 3, p3 = k3 - 3, n3 = k3 + 3;
          let lx = 0.5 * (cPos[p3] + cPos[n3]);
          let ly = 0.5 * (cPos[p3 + 1] + cPos[n3 + 1]);
          let lz = 0.5 * (cPos[p3 + 2] + cPos[n3 + 2]);
          const nx = cNrm[k3], ny = cNrm[k3 + 1], nz = cNrm[k3 + 2];
          const d = (lx - sPos[k3]) * nx + (ly - sPos[k3 + 1]) * ny + (lz - sPos[k3 + 2]) * nz;
          if (d < 0) { lx -= d * nx; ly -= d * ny; lz -= d * nz; }
          cPos[k3] = lx; cPos[k3 + 1] = ly; cPos[k3 + 2] = lz;
        }
      }
      // Smooth ribbon outward normals across the floating front span so the strap never twists
      for (let it = 0; it < 4; it++) {
        for (let k = 1; k < kPeak; k++) {
          const k3 = k * 3, p3 = k3 - 3, n3 = k3 + 3;
          let nx = cNrm[p3] + 2.0 * cNrm[k3] + cNrm[n3];
          let ny = cNrm[p3 + 1] + 2.0 * cNrm[k3 + 1] + cNrm[n3 + 1];
          let nz = cNrm[p3 + 2] + 2.0 * cNrm[k3 + 2] + cNrm[n3 + 2];
          const invN = 1.0 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-12);
          cNrm[k3] = nx * invN; cNrm[k3 + 1] = ny * invN; cNrm[k3 + 2] = nz * invN;
        }
      }

      for (let k = 0; k < N_STR; k++) {
        const k3 = k * 3;
        const px = cPos[k3], py = cPos[k3 + 1], pz = cPos[k3 + 2];
        const a3 = (k > 0 ? k - 1 : 0) * 3;
        const b3 = (k < N_STR - 1 ? k + 1 : N_STR - 1) * 3;
        let tx = cPos[b3] - cPos[a3], ty = cPos[b3 + 1] - cPos[a3 + 1], tz = cPos[b3 + 2] - cPos[a3 + 2];
        const invT = 1.0 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1e-8);
        tx *= invT; ty *= invT; tz *= invT;
        const ox = cNrm[k3], oy = cNrm[k3 + 1], oz = cNrm[k3 + 2];
        let sx = ty * oz - tz * oy, sy = tz * ox - tx * oz, sz = tx * oy - ty * ox;
        const invS = halfW / (Math.sqrt(sx * sx + sy * sy + sz * sz) || 1e-8);
        sx *= invS; sy *= invS; sz *= invS;
        const o0 = k * 6;
        arr[o0]      = px - sx; arr[o0 + 1]  = py - sy; arr[o0 + 2]  = pz - sz;
        arr[o0 + 3]  = px + sx; arr[o0 + 4]  = py + sy; arr[o0 + 5]  = pz + sz;
        nArr[o0]     = ox;      nArr[o0 + 1] = oy;      nArr[o0 + 2] = oz;
        nArr[o0 + 3] = ox;      nArr[o0 + 4] = oy;      nArr[o0 + 5] = oz;
      }
      st.geo.attributes.position.needsUpdate = true;
      st.geo.attributes.normal.needsUpdate = true;
      // Place adjuster ring on back strap (~80% along strap)
      const rk = Math.round(N_STR * 0.80) * 3;
      st.ring.position.set(cPos[rk], cPos[rk + 1], cPos[rk + 2]);
    }
  }

  function getShoulderAnchor(side, out) {
    const bi = strapCrestAnchors[side];
    if (!bi) { out[0] = side * 0.085; out[1] = 0.165; out[2] = 0.0; return; }
    evalBind(geo.attributes.position.array, geo.attributes.normal.array, bi, 0.0038, out, null);
  }

  function setMaterialMode(viewMode, alpha, colorHex) {
    matBra.color.set(colorHex);
    matBraTrim.color.set(colorHex);
    const isWire = (viewMode === 'wire');
    const isXray = (viewMode === 'xray');
    if (!isWire) {
      const effAlpha = isXray ? Math.min(alpha, 0.30) : alpha;
      for (const m of [matBra, matBraTrim]) {
        m.opacity = effAlpha;
        m.transparent = effAlpha < 0.99;
        m.depthWrite = effAlpha >= 0.99;
        m.needsUpdate = true;
      }
    }
    for (const bm of boundMeshes) bm.mesh.material = isWire ? matBraWire : bm.baseMat;
    for (const bt of boundTubes) bt.mesh.material = isWire ? matBraWire : bt.baseMat;
    for (const st of straps) st.mesh.material = isWire ? matBraWire : matBraTrim;
  }

  return { update, setMaterialMode, braTopY, braBotY, getShoulderAnchor };
})();

