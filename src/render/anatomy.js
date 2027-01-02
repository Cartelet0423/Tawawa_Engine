const anatomyGroup = new THREE.Group();
anatomyGroup.visible = false;
worldGroup.add(anatomyGroup);

function createAnatomyVisual(patch) {
  const lobeMeshes = [];
  const matLobe = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.42, emissive: 0x3b0724 });
  const matSinus = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.35, emissive: 0x423005 });
  for (let li = 0; li < 6; li++) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(patch.lobeRadiusBase[li] * (li === 0 ? 0.55 : 0.78), 16, 12),
      li === 0 ? matSinus : matLobe
    );
    anatomyGroup.add(m);
    lobeMeshes.push(m);
  }
  const ductGeo = new THREE.BufferGeometry();
  ductGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 2 * 3), 3));
  anatomyGroup.add(new THREE.LineSegments(ductGeo, new THREE.LineBasicMaterial({ color: 0xec4899 })));

  const SEGS = 5;
  const cableIndices = [];
  for (let i = 0; i < patch.nIn; i++) {
    if (patch.wIn[i] > 0.45 && (i % 2 === 0)) cableIndices.push(i);
  }
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cableIndices.length * SEGS * 2 * 3), 3));
  cGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cableIndices.length * SEGS * 2 * 3), 3));
  anatomyGroup.add(new THREE.LineSegments(cGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92 })));
  return { lobeMeshes, ductGeo, cGeo, cableIndices, SEGS };
}
const visL = createAnatomyVisual(patchL);
const visR = createAnatomyVisual(patchR);
(function buildRibcageMesh() {
  const segR = 32, segY = 14, yMin = -0.14, yMax = 0.095;
  const pos = [], idx = [];
  for (let iy = 0; iy <= segY; iy++) {
    const y = yMin + (yMax - yMin) * (iy / segY);
    const Rx = Math.max(0.05, RIB_P[0] + RIB_P[1]*y);
    const Rz = Math.max(0.04, RIB_P[2] + RIB_P[3]*y);
    const Zc = RIB_P[4] + RIB_P[5]*y;
    for (let ir = 0; ir <= segR; ir++) {
      const a = (ir / segR) * Math.PI * 2;
      pos.push(Rx * Math.cos(a), y, Zc + Rz * Math.sin(a));
    }
  }
  for (let iy = 0; iy < segY; iy++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = iy*(segR+1) + ir, b = a + 1, c = a + segR + 1, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rGeo.setIndex(idx);
  rGeo.computeVertexNormals();
  anatomyGroup.add(new THREE.Mesh(
    rGeo,
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.22 })
  ));
})();

function updateAnatomyVisual(patch, vis, stretch, cut, sizeScale) {
  const sG = Math.pow(sizeScale, 0.25);
  const lp = patch.lp;
  for (let li = 0; li < 6; li++) {
    vis.lobeMeshes[li].position.set(lp[li*3], lp[li*3+1], lp[li*3+2]);
    const massVis = Math.cbrt(patch.lobeMass[li] / Math.max(1e-6, patch.lobeMassBase[li]));
    vis.lobeMeshes[li].scale.setScalar(sG * massVis);
  }
  const dp = vis.ductGeo.attributes.position.array;
  const ai = patch.apexIdx * 3;
  dp[0]=X[ai]; dp[1]=X[ai+1]; dp[2]=X[ai+2]; dp[3]=lp[0]; dp[4]=lp[1]; dp[5]=lp[2];
  for (let li = 1; li < 6; li++) {
    const o = li * 6;
    dp[o]=lp[0]; dp[o+1]=lp[1]; dp[o+2]=lp[2];
    dp[o+3]=lp[li*3]; dp[o+4]=lp[li*3+1]; dp[o+5]=lp[li*3+2];
  }
  vis.ductGeo.attributes.position.needsUpdate = true;

  const cp = vis.cGeo.attributes.position.array;
  const cc = vis.cGeo.attributes.color.array;
  const SEGS = vis.SEGS;
  let ptr = 0;
  for (let k = 0; k < vis.cableIndices.length; k++) {
    const i = vis.cableIndices[k];
    const vi = patch.inner[i] * 3, li = patch.nl1[i] * 3;
    const ax = lp[li], ay = lp[li+1], az = lp[li+2];
    const bx = X[vi], by = X[vi+1], bz = X[vi+2];
    const dx = bx-ax, dy = by-ay, dz = bz-az;
    let px = -dy, py = dx, pz = 0;
    const plen = Math.hypot(px, py, pz) || 1e-9;
    px /= plen; py /= plen; pz /= plen;

    const thr = 1.0 - patch.cutOrder[i];
    const alive = clamp(1.0 - (cut - thr) / 0.22, 0, 1);
    const isBroken = alive <= 0.3;
    const isWavy = !isBroken && stretch >= 0.35;
    const amp = isWavy ? (0.0032 * stretch) : 0.0;
    const r = isBroken ? 0.97 : 0.98;
    const g = isBroken ? 0.44 : (isWavy ? 0.57 : 0.80);
    const b = isBroken ? 0.44 : (isWavy ? 0.24 : 0.08);

    for (let s = 0; s < SEGS; s++) {
      if (isBroken && s > 0 && s < SEGS - 1) {
        for (let z = 0; z < 6; z++) { cp[ptr+z] = 0; cc[ptr+z] = 0; }
        ptr += 6; continue;
      }
      const t0 = s / SEGS, t1 = (s + 1) / SEGS;
      const w0 = amp * Math.sin(t0 * Math.PI * 3.0);
      const w1 = amp * Math.sin(t1 * Math.PI * 3.0);
      cp[ptr]   = ax+dx*t0+px*w0; cp[ptr+1] = ay+dy*t0+py*w0; cp[ptr+2] = az+dz*t0+pz*w0;
      cp[ptr+3] = ax+dx*t1+px*w1; cp[ptr+4] = ay+dy*t1+py*w1; cp[ptr+5] = az+dz*t1+pz*w1;
      cc[ptr]=r; cc[ptr+1]=g; cc[ptr+2]=b; cc[ptr+3]=r; cc[ptr+4]=g; cc[ptr+5]=b;
      ptr += 6;
    }
  }
  vis.cGeo.attributes.position.needsUpdate = true;
  vis.cGeo.attributes.color.needsUpdate = true;
}

const glassMesh = new THREE.Group();
const sideGlassL = new THREE.Group();
const sideGlassR = new THREE.Group();
{
  const gW = 0.44, gH = 0.34, gT = 0.0055;
  const slabGeo = new THREE.BoxGeometry(gW, gH, gT);
  const matFace = new THREE.MeshStandardMaterial({
    color: 0xe2f0ee, roughness: 0.07, metalness: 0.08,
    transparent: true, opacity: 0.08, depthWrite: false
  });
  const matEdge = new THREE.MeshStandardMaterial({
    color: 0x4b7f75, roughness: 0.20, metalness: 0.06,
    transparent: true, opacity: 0.80
  });
  const matLine = new THREE.LineBasicMaterial({ color: 0x8fbdb3, transparent: true, opacity: 0.52 });
  const slab = new THREE.Mesh(slabGeo, [matEdge, matEdge, matEdge, matEdge, matFace, matFace]);
  // Inner/back face sits exactly at local z = 0 (contact plane)
  slab.position.z = gT * 0.5;
  slab.renderOrder = 10;
  glassMesh.add(slab);

  const edgeLines = new THREE.LineSegments(new THREE.EdgesGeometry(slabGeo), matLine);
  edgeLines.position.z = gT * 0.5;
  edgeLines.renderOrder = 11;
  glassMesh.add(edgeLines);

  // Left & Right Squeeze Glass Panels (inner contact face at local x = 0)
  const sD = 0.21, sH = 0.34;
  const sideGeo = new THREE.BoxGeometry(gT, sH, sD);
  const sideEdgesGeo = new THREE.EdgesGeometry(sideGeo);
  const sideMats = [matFace, matFace, matEdge, matEdge, matEdge, matEdge];

  const slabL = new THREE.Mesh(sideGeo, sideMats);
  slabL.position.x = -gT * 0.5;
  slabL.renderOrder = 10;
  sideGlassL.add(slabL);
  const lineL = new THREE.LineSegments(sideEdgesGeo, matLine);
  lineL.position.x = -gT * 0.5;
  lineL.renderOrder = 11;
  sideGlassL.add(lineL);

  const slabR = new THREE.Mesh(sideGeo, sideMats);
  slabR.position.x = gT * 0.5;
  slabR.renderOrder = 10;
  sideGlassR.add(slabR);
  const lineR = new THREE.LineSegments(sideEdgesGeo, matLine);
  lineR.position.x = gT * 0.5;
  lineR.renderOrder = 11;
  sideGlassR.add(lineR);
}
glassMesh.visible = false;
glassMesh.rotation.order = 'YXZ';
sideGlassL.visible = false;
sideGlassR.visible = false;
fixtureGroup.add(glassMesh);
fixtureGroup.add(sideGlassL);
fixtureGroup.add(sideGlassR);

// Interactive 3D Rod (thin object interaction mode, Three.js r128 compatible Cylinder + 2 Sphere caps)
const rodMesh = new THREE.Group();
let rodShaftMesh, rodCapAMesh, rodCapBMesh, rodRingMesh, rodHitMesh;
{
  const cylGeo = typeof THREE.CylinderGeometry === 'function'
    ? new THREE.CylinderGeometry(1, 1, 1, 20)
    : new THREE.BoxGeometry(1, 1, 1);
  const sphGeo = new THREE.SphereGeometry(1, 16, 12);
  const matRodShaft = new THREE.MeshStandardMaterial({
    color: 0xdce6f2, roughness: 0.24, metalness: 0.52
  });
  const matRodTip = new THREE.MeshStandardMaterial({
    color: 0x38bdf8, roughness: 0.22, metalness: 0.35, emissive: 0x072636
  });
  const matRodHandle = new THREE.MeshStandardMaterial({
    color: 0x334155, roughness: 0.48, metalness: 0.25
  });
  rodShaftMesh = new THREE.Mesh(cylGeo, matRodShaft);
  rodCapAMesh = new THREE.Mesh(sphGeo, matRodTip);
  rodCapBMesh = new THREE.Mesh(sphGeo, matRodHandle);
  rodRingMesh = new THREE.Mesh(cylGeo, matRodTip);
  rodMesh.add(rodShaftMesh, rodCapAMesh, rodCapBMesh, rodRingMesh);

  // Invisible wider raycast collider so even a thin 8mm rod is effortless to grab
  const matHit = new THREE.MeshBasicMaterial({ visible: false });
  rodHitMesh = new THREE.Mesh(cylGeo, matHit);
  rodMesh.add(rodHitMesh);
}
rodMesh.visible = false;
fixtureGroup.add(rodMesh);

const _rodYAxis = new THREE.Vector3(0, 1, 0);
const _rodDirVec = new THREE.Vector3();
function updateRodVisual(ax, ay, az, bx, by, bz, radius) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.34;
  rodMesh.position.set(0.5 * (ax + bx), 0.5 * (ay + by), 0.5 * (az + bz));
  _rodDirVec.set(dx / len, dy / len, dz / len);
  if (_rodDirVec.y < -0.9999) rodMesh.quaternion.set(1, 0, 0, 0);
  else rodMesh.quaternion.setFromUnitVectors(_rodYAxis, _rodDirVec);
  rodShaftMesh.scale.set(radius, len, radius);
  rodCapAMesh.position.set(0, -len * 0.5, 0);
  rodCapAMesh.scale.set(radius, radius, radius);
  rodCapBMesh.position.set(0,  len * 0.5, 0);
  rodCapBMesh.scale.set(radius, radius, radius);
  rodRingMesh.position.set(0, -len * 0.5 + Math.min(0.022, len * 0.12), 0);
  rodRingMesh.scale.set(radius * 1.08, 0.008, radius * 1.08);
  const hitR = Math.max(radius + 0.022, 0.032);
  rodHitMesh.scale.set(hitR, len + 0.05, hitR);
}

const touchMarker = new THREE.Mesh(
  new THREE.SphereGeometry(0.011, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, depthTest: false })
);
touchMarker.visible = false;
touchMarker.renderOrder = 10;
worldGroup.add(touchMarker);

