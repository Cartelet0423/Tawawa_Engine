// Synthetic sensor regression tests: no physical device or DOM required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
let now = 0;
const state = { sensorOn: true, sensorSens: 1, sensorSource: '', sCount: 0,
  sGrav: [0,-9.81,0], sLin: [0,0,0], sGravityValid: false, prevOri: null };
const ctx = vm.createContext({ state, screen: {orientation:{angle:0}}, window: {},
  performance:{now:()=>now}, clamp:(x,lo,hi)=>Math.max(lo,Math.min(hi,x)) });
vm.runInContext(fs.readFileSync(path.join(root,'src/input/sensors.js'),'utf8'),ctx);
const {feedAccelSample: feed,resetSensorFilter: reset,decayStaleSensorInput: decay} = ctx;
function response(hz, rate) {
  reset(); let xx=0, yy=0;
  for(let i=0;i<rate*10;i++) {
    const t=i/rate, x=Math.sin(2*Math.PI*hz*t);
    feed('DeviceMotion', x,9.81,0,x,0,0,t*1000);
    if(t>=5){xx+=x*x; yy+=state.sLin[0]**2;}
  }
  assert.ok(Math.abs(state.sGrav[0])<1e-10, 'linear motion does not contaminate gravity');
  return Math.sqrt(yy/xx);
}
for(const rate of [30,60,120]) {
  const low=response(2,rate), cutoff=response(4,rate), high=response(12,rate);
  console.log(`${rate} Hz sampling: gain at 2/4/12 Hz = ${[low,cutoff,high].map(x=>x.toFixed(3)).join('/')}`);
  assert.ok(low>0.87 && low<1);
  assert.ok(cutoff>0.66 && cutoff<0.75);
  assert.ok(high<0.26);
}
reset();
feed('DeviceMotion',0,9.81,0,0,0,0,0);
feed('Accelerometer',20,9.81,0,20,0,0,10);
assert.equal(state.sensorSource,'DeviceMotion'); assert.equal(state.sCount,1);
assert.equal(state.sLin[0],0);
feed('Accelerometer',0,9.81,0,0,0,0,300);
assert.equal(state.sensorSource,'Accelerometer');
reset();
feed('Orientation',0,9.81,0,0,0,0,0);
feed('DeviceMotion',0,9.81,0,0,0,0,10);
assert.equal(state.sensorSource,'DeviceMotion');
reset();
for(let i=0;i<60;i++) feed('DeviceMotion',2,9.81,0,2,0,0,i*1000/60);
assert.ok(Math.abs(state.sLin[0]+2)<1e-6);
decay(1600); assert.ok(Math.abs(state.sLin[0])<1e-4);
reset();
feed('DeviceMotion',null,null,null,2,0,0,0);
assert.equal(state.sGravityValid,false); assert.ok(state.sLin[0]<0);
reset();
feed('DeviceMotion',0,9.81,0,null,null,null,0);
assert.equal(state.sGravityValid,true); assert.ok(Math.abs(state.sLin[1])<1e-12);
feed('DeviceMotion',NaN,null,null,null,null,null,10); assert.equal(state.sCount,1);
reset(); assert.equal(state.sCount,0); assert.equal(state.sLin[0],0);
console.log('PASS: filter response, gravity separation, source selection, stale decay and reset.');
