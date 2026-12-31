// Precompute triangles & vertices affected by dynOut for partial normal updates
const _dynVertFlag = new Uint8Array(hiPos.length / 3);
for (let k = 0; k < dynOut.length; k++) _dynVertFlag[dynOut[k]] = 1;
const _dynTriList = [];
const _dynNrmFlag = new Uint8Array(hiPos.length / 3);
for (let t = 0; t < hiIdx.length; t += 3) {
  const a = hiIdx[t], b = hiIdx[t + 1], c = hiIdx[t + 2];
  if (_dynVertFlag[a] || _dynVertFlag[b] || _dynVertFlag[c]) {
    _dynTriList.push(a * 3, b * 3, c * 3);
    _dynNrmFlag[a] = 1; _dynNrmFlag[b] = 1; _dynNrmFlag[c] = 1;
  }
}
const _dynTriA3 = new Int32Array(_dynTriList.length / 3);
const _dynTriB3 = new Int32Array(_dynTriList.length / 3);
const _dynTriC3 = new Int32Array(_dynTriList.length / 3);
for (let t = 0, k = 0; t < _dynTriList.length; t += 3, k++) {
  _dynTriA3[k] = _dynTriList[t];
  _dynTriB3[k] = _dynTriList[t + 1];
  _dynTriC3[k] = _dynTriList[t + 2];
}
// Also collect all triangles incident to _dynNrmFlag vertices (needed so boundary normals stay exact)
const _dynNrmVertList = [];
for (let i = 0; i < _dynNrmFlag.length; i++) {
  if (_dynNrmFlag[i]) _dynNrmVertList.push(i * 3);
}
const _dynNrmV3 = new Int32Array(_dynNrmVertList);
const _dynIncTriList = [];
for (let t = 0; t < hiIdx.length; t += 3) {
  const a = hiIdx[t], b = hiIdx[t + 1], c = hiIdx[t + 2];
  if (_dynNrmFlag[a] || _dynNrmFlag[b] || _dynNrmFlag[c]) {
    _dynIncTriList.push(a * 3, b * 3, c * 3);
  }
}
const _dynIncTri = new Int32Array(_dynIncTriList);

function updateSubdivRenderMesh(glassPlane) {
  const arr = geo.attributes.position.array;
  const nDyn = dynOut.length;
  if (glassPlane !== null) {
    const gpx = glassPlane.px, gpy = glassPlane.py, gpz = glassPlane.pz;
    const gnx = glassPlane.nx, gny = glassPlane.ny, gnz = glassPlane.nz;
    for (let k = 0; k < nDyn; k++) {
      const o3 = dynOut[k] * 3;
      let sx = 0, sy = 0, sz = 0;
      const j0 = dynOff[k], j1 = dynOff[k + 1];
      for (let j = j0; j < j1; j++) {
        const s3 = dynSrc[j] * 3, w = dynW[j];
        sx += w * X[s3]; sy += w * X[s3 + 1]; sz += w * X[s3 + 2];
      }
      const dG = (sx - gpx) * gnx + (sy - gpy) * gny + (sz - gpz) * gnz;
      if (dG > -0.0003) {
        const push = dG + 0.0003;
        sx -= push * gnx; sy -= push * gny; sz -= push * gnz;
      }
      arr[o3] = sx; arr[o3 + 1] = sy; arr[o3 + 2] = sz;
    }
  } else {
    for (let k = 0; k < nDyn; k++) {
      const o3 = dynOut[k] * 3;
      let sx = 0, sy = 0, sz = 0;
      const j0 = dynOff[k], j1 = dynOff[k + 1];
      for (let j = j0; j < j1; j++) {
        const s3 = dynSrc[j] * 3, w = dynW[j];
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
    const nIT = _dynIncTri.length;
    for (let t = 0; t < nIT; t += 3) {
      const a3 = _dynIncTri[t], b3 = _dynIncTri[t + 1], c3 = _dynIncTri[t + 2];
      const ax = arr[a3], ay = arr[a3 + 1], az = arr[a3 + 2];
      const e1x = arr[b3] - ax, e1y = arr[b3 + 1] - ay, e1z = arr[b3 + 2] - az;
      const e2x = arr[c3] - ax, e2y = arr[c3 + 1] - ay, e2z = arr[c3 + 2] - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      if (_dynNrmFlag[a3 / 3]) { nrm[a3] += nx; nrm[a3 + 1] += ny; nrm[a3 + 2] += nz; }
      if (_dynNrmFlag[b3 / 3]) { nrm[b3] += nx; nrm[b3 + 1] += ny; nrm[b3 + 2] += nz; }
      if (_dynNrmFlag[c3 / 3]) { nrm[c3] += nx; nrm[c3 + 1] += ny; nrm[c3 + 2] += nz; }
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

