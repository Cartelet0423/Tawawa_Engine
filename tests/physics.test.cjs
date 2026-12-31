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
  ...joints,capsule[0],read('src/physics/patch.js'),read('src/physics/solver.js'),read('src/physics/contact.js')].join('\n');
const cases = [
  { name:'standing', g:[0,-9.81,0], stretch:0, cut:0, size:1 },
  { name:'prone', g:[0,0,9.81], stretch:0, cut:0, size:1 },
  { name:'cut', g:[0,-9.81,0], stretch:0, cut:1, size:1 },
  { name:'larger', g:[0,-9.81,0], stretch:0.2, cut:0, size:1.25 },
  { name:'glass', g:[0,-9.81,0], stretch:0, cut:0, size:1,
    glass:{px:0,py:0.01,pz:0.13,nx:0,ny:0,nz:1,mu:0.75} },
];
for (const c of cases) {
  const context = vm.createContext({atob, input:c});
  vm.runInContext(core,context,{timeout:10000});
  const result = vm.runInContext(`(() => {
    const h=1/720, damp=Math.exp(-4.6*h), dampRel=Math.exp(-11.5*h);
    for(let i=0;i<360;i++) {
      for(const p of [patchL,patchR]) stepPatchV14_4(p,input.stretch,input.cut,input.size,input.g,input.glass||null,null,{active:false},h,damp,dampRel,0,0);
      resolveBreastContact(patchL,patchR,input.size,h);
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
console.log('PASS: five headless solver smoke cases (bra disabled; rest-pose arm capsules).');
