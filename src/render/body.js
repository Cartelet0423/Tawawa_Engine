const worldGroup = new THREE.Group();
scene.add(worldGroup);
worldGroup.add(keyLight, keyLight.target, fillLight, fillLight.target, rimLight, rimLight.target);

// World-fixed posture fixture group (front/side glass & interactive rod stay stationary during torso animations & shake-pad drag)
const fixtureGroup = new THREE.Group();
scene.add(fixtureGroup);

const hiPos = b64ToF32(META.hiPos);
const hiUv  = b64ToF32(META.hiUv);
const hiIdx = b64ToU16(META.hiIdx);
const dynOut = b64ToU16(META.dynOut);
const dynOff = b64ToU16(META.dynOff);
const dynSrc = b64ToU16(META.dynSrc);
const dynW   = b64ToF32(META.dynW);

const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(hiPos, 3));
geo.setAttribute('uv', new THREE.BufferAttribute(hiUv, 2));
geo.setIndex(new THREE.BufferAttribute(hiIdx, 1));
geo.computeVertexNormals();
const bodyMesh = new THREE.Mesh(geo, matSkin);
worldGroup.add(bodyMesh);

const capPosArr = b64ToF32(META.capPos);
const capGeo = new THREE.BufferGeometry();
capGeo.setAttribute('position', new THREE.BufferAttribute(capPosArr, 3));
capGeo.setIndex(new THREE.BufferAttribute(b64ToU16(META.capIdx), 1));
capGeo.computeVertexNormals();
const capMesh = new THREE.Mesh(capGeo, matCapSkin);
worldGroup.add(capMesh);

// =====================================================================
