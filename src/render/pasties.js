const NIPPLESS = (() => {
  const group = new THREE.Group();
  worldGroup.add(group);

  // Sleek dark-charcoal X-shaped pasty tape (unmistakably a pasty, clearly shows jiggle & tilt)
  function makeXTapeTex() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.save();
    ctx.translate(64, 64);
    for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
      ctx.save();
      ctx.rotate(ang);
      const w = 114, h = 42, r = 11;
      ctx.beginPath();
      ctx.moveTo(-w/2 + r, -h/2);
      ctx.lineTo(w/2 - r, -h/2);
      ctx.quadraticCurveTo(w/2, -h/2, w/2, -h/2 + r);
      ctx.lineTo(w/2, h/2 - r);
      ctx.quadraticCurveTo(w/2, h/2, w/2 - r, h/2);
      ctx.lineTo(-w/2 + r, h/2);
      ctx.quadraticCurveTo(-w/2, h/2, -w/2, h/2 - r);
      ctx.lineTo(-w/2, -h/2 + r);
      ctx.quadraticCurveTo(-w/2, -h/2, -w/2 + r, -h/2);
      ctx.closePath();
      ctx.fillStyle = '#252936';
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,228,240,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Curved square patch that hugs the convex breast apex without floating edges
  function makeCurvedPatchGeo(halfSize, segs) {
    const pos = [], uvs = [], idx = [];
    for (let j = 0; j <= segs; j++) {
      const v = j / segs;
      const y = (v - 0.5) * 2 * halfSize;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = (u - 0.5) * 2 * halfSize;
        const r2 = (x * x + y * y) / (halfSize * halfSize);
        const z = 0.0009 - 0.0048 * r2;
        pos.push(x, y, z);
        uvs.push(u, 1.0 - v);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < segs; j++) {
      for (let i = 0; i < segs; i++) {
        const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  const pastyMat = new THREE.MeshStandardMaterial({
    map: makeXTapeTex(),
    transparent: true,
    alphaTest: 0.45,
    roughness: 0.52,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    side: THREE.DoubleSide
  });
  attachGlassContactShader(pastyMat, false);

  const pastyGeo = makeCurvedPatchGeo(0.025, 8);
  const meshL = new THREE.Mesh(pastyGeo, pastyMat);
  const meshR = new THREE.Mesh(pastyGeo, pastyMat);
  group.add(meshL, meshR);

  // Find the natural anatomical nipple apex (golden-triangle spacing |x| ~ 0.074-0.088, max Z) on hiPosRest
  function findBreastApexHiVert(sideSign) {
    const nv = (hiPosRest.length / 3) | 0;
    let best = 0, bestZ = -1e9;
    for (let i = 0; i < nv; i++) {
      const o = i * 3;
      const x = hiPosRest[o], y = hiPosRest[o + 1], z = hiPosRest[o + 2];
      if (sideSign * x >= 0.090 && sideSign * x <= 0.112 && y >= 0.014 && y <= 0.045) {
        if (z > bestZ) { bestZ = z; best = i; }
      }
    }
    return best;
  }
  const hiApexL = findBreastApexHiVert(-1);
  const hiApexR = findBreastApexHiVert(1);

  const _zAxis = new THREE.Vector3(0, 0, 1);
  const _nVec = new THREE.Vector3();

  function placeOne(mesh, hiIdxV, sc) {
    const hPos = geo.attributes.position.array;
    const hNrm = geo.attributes.normal.array;
    const o = hiIdxV * 3;
    const nx = hNrm[o], ny = hNrm[o + 1], nz = hNrm[o + 2];
    const invL = 1.0 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1.0);
    _nVec.set(nx * invL, ny * invL, nz * invL);
    const off = 0.0014;
    mesh.position.set(hPos[o] + _nVec.x * off, hPos[o + 1] + _nVec.y * off, hPos[o + 2] + _nVec.z * off);
    mesh.quaternion.setFromUnitVectors(_zAxis, _nVec);
    mesh.scale.set(sc, sc, sc);
  }

  function update() {
    if (!group.visible) return;
    const sc = 0.85 + 0.15 * Math.cbrt(state.sizeScale);
    placeOne(meshL, hiApexL, sc);
    placeOne(meshR, hiApexR, sc);
  }

  return { group, update };
})();

