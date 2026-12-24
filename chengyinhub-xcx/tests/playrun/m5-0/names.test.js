// 组件实例自带的名字不能拿来放自己的东西：有的环境里只读，写不进去，画布就一直不建
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const DIR = path.resolve(__dirname, '../../../pages/playrun/components');
const OWN = /\bthis\.(id|is|dataset|properties|data|router|pageRouter|renderer|exitState)\s*=(?!=)/;
const files = fs.readdirSync(DIR).map((n) => path.join(DIR, n, 'index.js')).concat(path.resolve(__dirname, '../../../subpackagePass/run-passport/index.js')).filter((f) => fs.existsSync(f));
files.forEach((f) => fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => assert(!OWN.test(l), `${path.relative(DIR, f)}:${i + 1} 写了组件自带的名字`)));

// 句号题：id 只读时也要把画布建出来
let def = null;
const real = global.Component;
global.Component = (d) => { def = d; };
const file = path.join(DIR, 'q-dot/index.js');
delete require.cache[require.resolve(file)];
require(file);
global.Component = real;
const asked = [];
const me = Object.assign({
  data: {}, setData(d, cb) { Object.assign(this.data, d); if (cb) cb(); }, triggerEvent() {},
  createSelectorQuery() { return { select(s) { asked.push(s); return this; }, fields() { return this; }, boundingClientRect() { return this; }, exec() {} }; },
  properties: { show: true, look: 'stardust', pal: {}, reduced: false, area: { w: 320, h: 568, top: 120, bottom: 540 }, data: { kind: 'choice-dot', q: '题', options: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }], hints: [] }, phase: 'play', receipt: {} },
}, def.methods);
Object.defineProperty(me, 'id', { value: 'node', writable: false });
me.ready = true;
const watch = Object.keys(def.observers)[0];
def.observers[watch].call(me);
assert(asked.includes('.qd__cv'), '画布没去取');
assert(me.key && me.id === 'node');
console.log(`${files.length} 个组件都没占自带的名字；句号题能建画布`);
