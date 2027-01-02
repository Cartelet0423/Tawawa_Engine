// Dependency-free localization regression checks using a small DOM test double.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const shell = read('src/app-shell.html');
const keys = [...shell.matchAll(/data-i18n="([^"]+)"/g)].map(m => m[1]);
const js = read('src/app/i18n.js');
function setup(languages, saved = null, blocked = false) {
  const nodes = keys.map(key => ({ dataset: { i18n: key }, textContent: '' }));
  const selector = { value: '', addEventListener(_, fn) { this.change = fn; } };
  const doc = { documentElement: {}, querySelectorAll: () => nodes, getElementById: () => selector };
  const storage = { getItem() { if (blocked) throw Error('blocked'); return saved; },
    setItem(k, v) { if (blocked) throw Error('blocked'); saved = v; } };
  const win = { addEventListener(_, fn) { this.languagechange = fn; } };
  const navigator = { languages, language: languages[0] };
  const ctx = vm.createContext({ document: doc, navigator, window: win, localStorage: storage });
  vm.runInContext(js, ctx);
  return {ctx, doc, navigator, win, selector, nodes, stored: () => saved,
    text: key => nodes.find(n => n.dataset.i18n === key).textContent,
    node: key => nodes.find(n => n.dataset.i18n === key),
    change: value => selector.change({target:{value}}),
    run: code => vm.runInContext(code, ctx)};
}
const a = setup(['ja-JP', 'en-US']);
assert.equal(a.doc.documentElement.lang, 'ja');
assert.equal(a.text('tab.view'), '表示');
assert.equal(a.selector.value, 'auto');
const b = setup(['en-US','ja-JP']);
assert.equal(b.text('tab.view'),'View');
assert.equal(b.text('density.amount'),'Adipose tissue density');
assert.equal(a.text('density.amount'),'脂肪組織の密度');
assert.equal(b.text('gland.amount'),'Gland tip concentration');
assert.equal(a.text('gland.amount'),'乳腺の先端集中度');
assert.equal(setup(['fr-FR','ja-JP']).doc.documentElement.lang,'ja');
assert.equal(setup(['fr-FR']).doc.documentElement.lang,'en');
assert.equal(setup(['ja-JP'],'en').doc.documentElement.lang,'en');
assert.equal(setup(['ja-JP'],'invalid').doc.documentElement.lang,'ja');
assert.equal(setup(['en-US'],null,true).doc.documentElement.lang,'en');
const sensor = a.node('sensor.idle'); const bra = a.node('bra.on');
a.ctx.sensor = sensor; a.ctx.bra = bra;
a.run(`setUIMessage(sensor,'sensor.connected',{source:'DeviceMotion',x:'1.0',y:'2.0',z:'3.0'}); setUIMessage(bra,'bra.off')`);
a.change('en');
assert.equal(a.stored(),'en');
assert.equal(a.text('bra.on'),'Bra: OFF');
assert.equal(sensor.textContent,'Connected (DeviceMotion) | Shake a=(1.0, 2.0, 3.0) m/s²');
a.win.languagechange(); assert.equal(a.doc.documentElement.lang,'en');
a.change('ja'); assert.equal(a.text('bra.on'),'ブラ: OFF');
assert.match(sensor.textContent,/接続中.*1\.0, 2\.0, 3\.0/);
a.change('auto'); a.navigator.languages=['en-GB']; a.win.languagechange();
assert.equal(a.doc.documentElement.lang,'en'); assert.equal(a.stored(),'auto');
for(const key of keys) assert.ok(a.run(`UI_STRINGS[${JSON.stringify(key)}].ja && UI_STRINGS[${JSON.stringify(key)}].en`));
const blocked = setup(['ja-JP'],null,true); blocked.change('en'); assert.equal(blocked.doc.documentElement.lang,'en');
for(const filename of ['src/input/sensors.js','src/app/ui.js','src/app/main.js']) {
  const source = read(filename);
  assert.doesNotMatch(source,/textContent\s*=\s*[^;\n]*[\u3040-\u30ff\u3400-\u9fff]/);
}
console.log('PASS: locale detection, fallback, persisted override, dynamic labels, storage failure and translation coverage.');
