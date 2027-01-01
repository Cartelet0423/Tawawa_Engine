function makeCheckerTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) {
    ctx.fillStyle = ((x/64 + y/64) & 1) ? '#f1f5f9' : '#3b4c66';
    ctx.fillRect(x, y, 64, 64);
  }
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 64) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

const viewport = document.getElementById('viewport');
const wrap = document.getElementById('canvas-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.86;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0e16);
scene.add(new THREE.AmbientLight(0xffe9dc, 0.05));
const hemiLight = new THREE.HemisphereLight(0xfff6ee, 0x2e1a15, 0.22); scene.add(hemiLight);
const keyLight = new THREE.DirectionalLight(0xfff4ea, 0.96); keyLight.position.set(1.25, 1.10, 0.70);
const fillLight = new THREE.DirectionalLight(0xffdfd0, 0.18); fillLight.position.set(-1.35, -0.35, 0.45);
const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.28); rimLight.position.set(-0.6, 0.5, -1.30);

const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 20);
const orbit = new OrbitPanZoomCam(camera, renderer.domElement);

const panelEl = document.getElementById('panel');

function syncViewportSize(doFit) {
  const w = Math.max(1, viewport.clientWidth);
  const h = Math.max(1, viewport.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  if (doFit) orbit.fit(); else orbit.update();
}
new ResizeObserver(() => syncViewportSize(false)).observe(viewport);
syncViewportSize(true);

const glassContactUniforms = {
  uGlassActive: { value: 0.0 },
  uGlassPos:    { value: new THREE.Vector3(0, 0.01, 0.2) },
  uGlassNormal: { value: new THREE.Vector3(0, 0, 1) },
  uSideActive:  { value: 0.0 },
  uSideLPos:    { value: new THREE.Vector3(-0.145, 0.01, 0.18) },
  uSideLNormal: { value: new THREE.Vector3(-1, 0, 0) },
  uSideRPos:    { value: new THREE.Vector3( 0.145, 0.01, 0.18) },
  uSideRNormal: { value: new THREE.Vector3( 1, 0, 0) }
};

function attachGlassContactShader(mat, isSkin) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uGlassActive = glassContactUniforms.uGlassActive;
    shader.uniforms.uGlassPos    = glassContactUniforms.uGlassPos;
    shader.uniforms.uGlassNormal = glassContactUniforms.uGlassNormal;
    shader.uniforms.uSideActive  = glassContactUniforms.uSideActive;
    shader.uniforms.uSideLPos    = glassContactUniforms.uSideLPos;
    shader.uniforms.uSideLNormal = glassContactUniforms.uSideLNormal;
    shader.uniforms.uSideRPos    = glassContactUniforms.uSideRPos;
    shader.uniforms.uSideRNormal = glassContactUniforms.uSideRNormal;
    shader.uniforms.uGlassIsSkin = { value: isSkin ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform vec3 uGlassNormal;
uniform vec3 uSideLNormal;
uniform vec3 uSideRNormal;
varying vec3 vGlassLocalPos;
varying vec3 vGlassLocalNorm;
varying vec3 vGlassViewNorm;
varying vec3 vSideLViewNorm;
varying vec3 vSideRViewNorm;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vGlassLocalNorm = objectNormal;
vGlassViewNorm = normalize(normalMatrix * uGlassNormal);
vSideLViewNorm = normalize(normalMatrix * uSideLNormal);
vSideRViewNorm = normalize(normalMatrix * uSideRNormal);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlassLocalPos = transformed;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uGlassActive;
uniform vec3 uGlassPos;
uniform vec3 uGlassNormal;
uniform float uSideActive;
uniform vec3 uSideLPos;
uniform vec3 uSideLNormal;
uniform vec3 uSideRPos;
uniform vec3 uSideRNormal;
uniform float uGlassIsSkin;
varying vec3 vGlassLocalPos;
varying vec3 vGlassLocalNorm;
varying vec3 vGlassViewNorm;
varying vec3 vSideLViewNorm;
varying vec3 vSideRViewNorm;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (uGlassActive > 0.5) {
  float dG = dot(vGlassLocalPos - uGlassPos, uGlassNormal);
  float nAlign = clamp(dot(normalize(vGlassLocalNorm), uGlassNormal), 0.0, 1.0);

  // Per-pixel crisp flat contact mask driven by exact distance to glass plane
  float flatMask = smoothstep(-0.00115, -0.00038, dG);
  // Subtle optical coupling on pressed patch (skin: warm compression tint; fabric: subtle compressed darkening)
  vec3 contactTint = mix(vec3(0.84, 0.85, 0.86), vec3(0.96, 0.91, 0.90), uGlassIsSkin);
  diffuseColor.rgb *= mix(vec3(1.0), contactTint, flatMask);

  // Tight crevice AO (only ~4.5mm outside contact perimeter, never a wide smudge)
  float peelBand = smoothstep(-0.0052, -0.00075, dG) * (1.0 - flatMask);
  float curveAway = smoothstep(0.06, 0.55, 1.0 - nAlign);
  float tightAO = peelBand * (0.35 + 0.65 * curveAway);

  // Hairline meniscus line right at the contact boundary
  float meniscus = flatMask * (1.0 - flatMask) * 4.0;

  diffuseColor.rgb *= (1.0 - tightAO * 0.14 - meniscus * 0.09);
}
if (uSideActive > 0.5 && vGlassLocalPos.z > 0.078) {
  float dSL = dot(vGlassLocalPos - uSideLPos, uSideLNormal);
  float dSR = dot(vGlassLocalPos - uSideRPos, uSideRNormal);
  float dS = max(dSL, dSR);
  float antFade = smoothstep(0.078, 0.096, vGlassLocalPos.z);
  float sFlat = smoothstep(-0.0016, -0.0003, dS) * antFade;
  vec3 sTint = mix(vec3(0.86, 0.87, 0.88), vec3(0.96, 0.92, 0.91), uGlassIsSkin);
  diffuseColor.rgb *= mix(vec3(1.0), sTint, sFlat);
  float sMen = sFlat * (1.0 - sFlat) * 4.0;
  diffuseColor.rgb *= (1.0 - sMen * 0.08);
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (uGlassActive > 0.5) {
  float dG_r = dot(vGlassLocalPos - uGlassPos, uGlassNormal);
  float flatMask_r = smoothstep(-0.00115, -0.00038, dG_r);
  // Skin becomes glossy on optical glass contact; fabric stays matte so it doesn't turn bright silver
  float targetRough = mix(0.46, 0.16, uGlassIsSkin);
  roughnessFactor = mix(roughnessFactor, targetRough, flatMask_r);
}
if (uSideActive > 0.5 && vGlassLocalPos.z > 0.078) {
  float dS_r = max(dot(vGlassLocalPos - uSideLPos, uSideLNormal), dot(vGlassLocalPos - uSideRPos, uSideRNormal));
  float sFlat_r = smoothstep(-0.0016, -0.0003, dS_r) * smoothstep(0.078, 0.096, vGlassLocalPos.z);
  roughnessFactor = mix(roughnessFactor, mix(0.46, 0.18, uGlassIsSkin), sFlat_r);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (uGlassActive > 0.5) {
  float dG_n = dot(vGlassLocalPos - uGlassPos, uGlassNormal);
  // Snap shading normal sharply to the exact flat glass normal on skin; softer blend on fabric
  float flatMask_n = smoothstep(-0.00135, -0.00038, dG_n) * mix(0.55, 1.0, uGlassIsSkin);
  vec3 gViewN = normalize(vGlassViewNorm);
  #ifdef DOUBLE_SIDED
    gViewN *= (float(gl_FrontFacing) * 2.0 - 1.0);
  #endif
  normal = normalize(mix(normal, gViewN, flatMask_n));
}
if (uSideActive > 0.5 && vGlassLocalPos.z > 0.078) {
  float dSL_n = dot(vGlassLocalPos - uSideLPos, uSideLNormal);
  float dSR_n = dot(vGlassLocalPos - uSideRPos, uSideRNormal);
  float antF_n = smoothstep(0.078, 0.096, vGlassLocalPos.z) * mix(0.5, 0.9, uGlassIsSkin);
  float mL_n = smoothstep(-0.0016, -0.0003, dSL_n) * antF_n;
  float mR_n = smoothstep(-0.0016, -0.0003, dSR_n) * antF_n;
  if (mL_n > 0.001) {
    vec3 sVN = normalize(vSideLViewNorm);
    #ifdef DOUBLE_SIDED
      sVN *= (float(gl_FrontFacing) * 2.0 - 1.0);
    #endif
    normal = normalize(mix(normal, sVN, mL_n));
  }
  if (mR_n > 0.001) {
    vec3 sVN = normalize(vSideRViewNorm);
    #ifdef DOUBLE_SIDED
      sVN *= (float(gl_FrontFacing) * 2.0 - 1.0);
    #endif
    normal = normalize(mix(normal, sVN, mR_n));
  }
}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if (uGlassIsSkin > 0.5) {
  float skinLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
  float sssBand = smoothstep(0.0, 0.38, skinLum) * (1.0 - smoothstep(0.28, 0.90, skinLum));
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.20, 0.06, 0.035) * sssBand;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.04, 0.015, 0.010);
}`);
  };
  mat.customProgramCacheKey = () => isSkin ? 'glass_contact_skin_v4' : 'glass_contact_checker_v4';
}

const matSkin = new THREE.MeshStandardMaterial({ color: 0xe6a68a, roughness: 0.62, metalness: 0.0, side: THREE.DoubleSide });
attachGlassContactShader(matSkin, true);
const matXray = new THREE.MeshStandardMaterial({ color: 0xe6a68a, roughness: 0.54, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide });
const matChecker = new THREE.MeshStandardMaterial({ map: makeCheckerTex(), roughness: 0.44, metalness: 0.04, side: THREE.DoubleSide });
attachGlassContactShader(matChecker, false);
const matWire = new THREE.MeshBasicMaterial({ color: 0x58a6ff, wireframe: true });
const matCapSkin = new THREE.MeshStandardMaterial({ color: 0xc2846c, roughness: 0.68, metalness: 0.0, flatShading: true });
const matCapNeutral = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.58, metalness: 0.05, flatShading: true });
const matCapXray = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, transparent: true, opacity: 0.14, depthWrite: false, flatShading: true });

