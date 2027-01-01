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
  { name:'glass', g:[0,-9.81,0], stretch:0, cut:0, size:1,
    glass:{px:0,py:0.01,pz:0.13,nx:0,ny:0,nz:1,mu:0.75} },
];
for (const c of cases) {
  const context = vm.createContext({atob, input:c});
  vm.runInContext(core,context,{timeout:10000});
  const result = vm.runInContext(`(() => {
    const h=1/720, sizeDamp=input.size>1?input.size**(-0.42):1;
    const damp=Math.exp(-4.6*sizeDamp*h), dampRel=Math.exp(-11.2*(0.55+0.45*sizeDamp)*h);
    globalThis.state={anim:'walk',animSpeed:1,poseRotX:0,poseRotZ:0,gMag:9.81,sensorOn:false};
    globalThis._animOut={gL:[0,0,0],gR:[0,0,0],visPos:[0,0,0],visRot:[0,0,0]};
    const rod=input.rod?transformRodToBody(-0.17,-0.02,0.165,0.17,-0.02,0.165,0.009,0.45,{Rfb:[1,0,0,0,1,0,0,0,1],tfb:[0,0,0]},null,{}):null;
    for(let i=0;i<360;i++) {
      const drv=input.walk?computeAnimationForces(i*h*1.5):null;
      for(const p of [patchL,patchR]) stepPatchV14_4(p,input.stretch,input.cut,input.size,drv?(p===patchL?drv.gL:drv.gR):input.g,input.glass||null,null,{active:false},h,damp,dampRel,0,0,1,null,rod);
      resolveBreastContact(patchL,patchR,input.size,h,input.glass||null,null,rod);
    }
    return {finite:[X,V,patchL.lp,patchR.lp,patchL.lvel,patchR.lvel].every(a=>a.every(Number.isFinite)),
      leftVolume:patchL.lastVol, rightVolume:patchR.lastVol,
      maxDisplacement:Math.max(...Array.from(X,(v,i)=>Math.abs(v-V0_REST[i]))),
      apexDy:X[META.apexL*3+1]-V0_REST[META.apexL*3+1]};
  })()`, context,{timeout:20000});
  assert.ok(result.finite, `${c.name}: non-finite state`);
  assert.ok(result.leftVolume>0 && result.rightVolume>0, `${c.name}: invalid patch volume`);
  assert.ok(result.maxDisplacement>0 && result.maxDisplacement<0.5, `${c.name}: unexpected displacement`);
  console.log(c.name,JSON.stringify(result));
}
console.log('PASS: eight headless solver smoke cases (bra disabled; rest-pose arm capsules).');
