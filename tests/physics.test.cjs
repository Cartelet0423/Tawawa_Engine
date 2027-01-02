// Node-only smoke test of the existing solver, not a browser or anatomical validation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const rig = read('src/rig/shoulder.js');
// Keep the original collision capsule definition. The rest of the rig needs rendering state.
const joints = rig.match(/^const (?:CLAV_X|SH_X|ELB_X)\b.*$/gm);
const capsule = rig.match(/const armCaps = \[[\s\S]*?\n\];/);
assert.equal(joints?.length, 3);
assert.ok(capsule);
const core = [read('assets/model-data.js'),read('src/shared/math.js'),read('src/physics/state.js'),
  ...joints,rig.match(/function smoothstep\([^]*?\n\}/)[0],capsule[0],read('src/physics/patch.js'),read('src/physics/solver.js'),read('src/physics/contact.js'),read('src/input/animation.js')].join('\n');
const cases = [
  { name:'standing', g:[0,-9.81,0], stretch:0, cut:0, size:1 },
  { name:'large-supine', g:[0,0,-9.81], stretch:0, cut:0, size:3.2 },
  { name:'prone', g:[0,0,9.81], stretch:0, cut:0, size:1 },
  { name:'cut', g:[0,-9.81,0], stretch:0, cut:1, size:1 },
  { name:'larger', g:[0,-9.81,0], stretch:0.2, cut:0, size:1.25 },
  { name:'large-walk', g:[0,-9.81,0], stretch:0, cut:0, size:3.2, walk:true },
  { name:'rod', g:[0,-9.81,0], stretch:0, cut:0, size:1, rod:true },
  { name:'gland-dispersed', g:[0,-9.81,0], stretch:0, cut:0, size:1, focus:0 },
  { name:'gland-tip-focused', g:[0,-9.81,0], stretch:0, cut:0, size:1, focus:1 },
  { name:'fat-density-min', g:[0,-9.81,0], stretch:0, cut:0, size:1, density:300 },
  { name:'fat-density-max', g:[0,-9.81,0], stretch:0, cut:0, size:1, density:2000 },
  { name:'fat-density-change', g:[0,-9.81,0], stretch:0, cut:0, size:1, density:500, changeDensity:1500 },
  { name:'glass', g:[0,-9.81,0], stretch:0, cut:0, size:1,
    glass:{px:0,py:0.01,pz:0.13,nx:0,ny:0,nz:1,mu:0.75} },
];
for (const c of cases) {
  const context = vm.createContext({atob, input:c});
  vm.runInContext(core,context,{timeout:10000});
  const result = vm.runInContext(`(() => {
    const h=1/720;
    let rho=input.density??RHO_FAT;
    if(input.density!==undefined) for(const p of [patchL,patchR]) applyPatchFatDensity(p,rho);
    globalThis.state={anim:'walk',animSpeed:1,poseRotX:0,poseRotZ:0,gMag:9.81,sensorOn:false,sizeScale:input.size};
    if(input.focus!==undefined) for(const p of [patchL,patchR]) applyPatchGlandFocus(p,input.focus);
    const q=new Float64Array(6),qd=new Float64Array(6),qdd=new Float64Array(6);
    const rod=input.rod?transformRodToBody(-0.17,-0.02,0.165,0.17,-0.02,0.165,0.009,0.45,{Rfb:[1,0,0,0,1,0,0,0,1],tfb:[0,0,0]},null,{}):null;
    for(let i=0;i<360;i++) {
      if(i===180 && input.changeDensity!==undefined) { rho=input.changeDensity; for(const p of [patchL,patchR]) {const vol=p._volTargetEff; applyPatchFatDensity(p,rho); if(p._volTargetEff!==vol) throw Error("density change reset volume target");} }
      const effMassScale=input.size*rho/RHO_FAT, sizeDamp=effMassScale>1?Math.max(0.34,effMassScale**(-0.76)):1;
      const damp=Math.exp(-4.6*sizeDamp*h), dampRel=Math.exp(-11.2*(0.18+0.82*sizeDamp)*h);
      if(input.walk){evalAnimationTorsoKinematics('walk',i*h*1.5,1.5,q,qd,qdd);computeTorsoFrameKinematics(q,qd,qdd,0,0,0,_frameKin);}
      for(const p of [patchL,patchR]) stepPatchV14_4(p,input.stretch,input.cut,input.size,input.walk?_frameKin.gGrav:input.g,input.glass||null,null,{active:false},h,damp,dampRel,0,0,1,null,rod,input.walk?_frameKin:null);
      resolveBreastContact(patchL,patchR,input.size,h,input.glass||null,null,rod);
    }
    const massErrors=[patchL,patchR].map(p=>{const s=input.size, vg=0.30*BREAST_BASE_VOL*(s<1?s:s**0.55), vf=Math.max(BREAST_BASE_VOL*s*0.15,BREAST_BASE_VOL*s-vg);return Math.max(Math.abs(p._cMEffConst.reduce((a,b)=>a+b,0)-rho*vf),Math.abs(p._cLobeMass.reduce((a,b)=>a+b,0)-RHO_GLAND*vg));});
    return {massErrors,finite:[X,V,patchL.lp,patchR.lp,patchL.lvel,patchR.lvel].every(a=>a.every(Number.isFinite)),
      leftVolume:patchL.lastVol, rightVolume:patchR.lastVol,
      maxDisplacement:Math.max(...Array.from(X,(v,i)=>Math.abs(v-V0_REST[i]))),
      apexDy:X[META.apexL*3+1]-V0_REST[META.apexL*3+1]};
  })()`, context,{timeout:20000});
  assert.ok(result.massErrors.every(e=>e<1e-10),`${c.name}: mass normalization`);
  assert.ok(result.finite, `${c.name}: non-finite state`);
  assert.ok(result.leftVolume>0 && result.rightVolume>0, `${c.name}: invalid patch volume`);
  assert.ok(result.maxDisplacement>0 && result.maxDisplacement<0.5, `${c.name}: unexpected displacement`);
  console.log(c.name,JSON.stringify(result));
}
console.log('PASS: thirteen headless solver smoke cases (bra disabled; rest-pose arm capsules).');

// Isolated regression checks: interior piercing must withdraw the shallowest endpoint;
// a pinned-rim triangle must preserve the outward correction even if the other tip is shallower.
const regression = vm.createContext({atob});
vm.runInContext(core, regression, {timeout:10000});
const checks = vm.runInContext(`(() => {
  function checkPierce(z0,z1,rim) {
    X.set([0,0,0, 0.02,0,0, 0,0.02,0, 0.005,0.005,z0, 0.005,0.005,z1]);
    const delta=new Float64Array(15), hit=new Int32Array(5), weights=new Float64Array(5).fill(1);
    const severity=_unpierceEdgeVsTri(9,12,3,4,0,3,6,rim?-1:0,1,2,0,0,1,weights,delta,hit);
    return {severity, dz0:delta[11],dz1:delta[14],faceZ:delta[2]+delta[5]+delta[8],rimZ:delta[2]};
  }
  globalThis.state={poseRotX:0,poseRotZ:0,gMag:9.81,sensorOn:false};
  computeTorsoFrameKinematics([0,0,0,0,0,0],[0,0,0,100,-100,100],[0,0,0,1000,-1000,1000],0,0,0,_frameKin);
  return {positive:checkPierce(0.002,-0.008,false),negative:checkPierce(-0.002,0.008,false),rim:checkPierce(0.002,-0.008,true),omega:Array.from(_frameKin.omega),alpha:Array.from(_frameKin.alpha)};
})()`,regression,{timeout:10000});
assert.ok(checks.positive.severity>0 && checks.positive.dz0<0 && checks.positive.dz1===0 && checks.positive.faceZ>0);
assert.ok(checks.negative.severity>0 && checks.negative.dz0>0 && checks.negative.dz1===0 && checks.negative.faceZ<0);
assert.ok(checks.rim.severity>0 && checks.rim.dz0===0 && checks.rim.dz1>0 && checks.rim.rimZ===0);
assert.ok(checks.omega.every(v=>Math.abs(v)===14));
assert.ok(checks.alpha.every(v=>Math.abs(v)===120));
console.log('PASS: interior/rim piercing direction and angular limits',JSON.stringify(checks));

// Exercise the actual final damping branch, not a separate reimplementation.
const maskBranch = read('src/physics/solver.js').match(/    const cf = contactFlag\[i\];[\s\S]*?(?=    const vm2 = vx)/)[0];
const maskDamping = new Function('mask', `let vx=1,vy=1,vz=1,i=0; const contactFlag=[mask]; ${maskBranch} return [vx,vy,vz];`);
for (const mask of [0,1,2,4,8,16,32,1|1,8|8,32|32]) assert.deepEqual(maskDamping(mask),[1,1,1]);
for (const mask of [1|2,4|8,8|16,32|8,32|16,32|1]) assert.deepEqual(maskDamping(mask),[0.68,0.68,0.68]);
for (const mask of [1|2|4,4|8|16,31,32|8|16,63]) assert.deepEqual(maskDamping(mask),[0.42,0.42,0.42]);
console.log('PASS: final contact-mask damping branch.');

// Exercise the actual rod projection, including repeated contacts and existing flags.
const rodContext = vm.createContext({atob});
vm.runInContext(core, rodContext, {timeout:10000});
const rodCheck = vm.runInContext(`(() => {
  const p=patchL, flags=p._contactFlag;
  const rod=transformRodToBody(-0.17,-0.02,0.125,0.17,-0.02,0.125,0.009,0.45,{Rfb:[1,0,0,0,1,0,0,0,1],tfb:[0,0,0]},null,{});
  const initial=X.slice();
  flags.fill(0);
  patchRodSolidContact(p,rod,false,null);
  const first=Array.from(flags);
  X.set(initial);
  patchRodSolidContact(p,rod,false,null);
  const repeated=Array.from(flags);
  X.set(initial);
  flags.fill(8);
  patchRodSolidContact(p,rod,false,null);
  return {first,repeated,mixed:Array.from(flags)};
})()`,rodContext,{timeout:10000});
assert.ok(rodCheck.first.includes(32), 'rod must actually contact the skin');
assert.ok(rodCheck.first.every(v=>v===0||v===32));
assert.deepEqual(rodCheck.repeated,rodCheck.first);
assert.ok(rodCheck.mixed.every((v,i)=>v===(rodCheck.first[i]|8)));
// Guard the separate post-rod rib projection branch against the former self-contact alias.
assert.match(read('src/physics/solver.js'), /contactFlag\[i\] \|= \(rodHit\[i\] > 0 \? 40 : 8\);/);
console.log('PASS: actual rod contact, repeated contact, mixed rod/rib flags and post-rod rib branch source guard');
