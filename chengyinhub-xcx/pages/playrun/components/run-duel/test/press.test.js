/* 按下去看得见、连着触发的不从头跳：「再掷」、外面那一圈、飞的时候 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { createUi } = require('../engine/ui.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), xml = read('index.wxml'), css = read('index.wxss'), js = read('index.js');
test('能点的五块（气泡在有下一句时也能点）都有按下的样子；「再掷」自己在跳，按住时先停，缩那一下才看得见', () => {
  const tags = xml.match(/<view[^>]*(?:bind|catch)tap=[^>]*>/g); assert.equal(tags.length, 5); tags.forEach(t => assert.match(t, /hover-class="[^"]*dz--press/)); assert.match(css, /\.dz--press \{ transform: scale\(\.97\); \}/);
  const star = tags.find(t => t.includes('onAgain')); assert.match(star, /starOn \? ';animation:none' : ''/); ['start', 'end', 'cancel'].forEach(k => assert.ok(star.includes(`bindtouch${k}="onStar"`)));
  const def = {}, was = globalThis.Component, beh = globalThis.Behavior, G = require('node:vm').runInThisContext('this'); G.Behavior = d => d; G.Component = d => Object.assign(def, d); try { delete require.cache[require.resolve('../index.js')]; require('../index.js'); } finally { G.Component = was; G.Behavior = beh; }
  const c = { data: {}, setData(q) { Object.assign(c.data, q); } }; for (const [type, on] of [['touchstart', true], ['touchend', false], ['touchstart', true], ['touchcancel', false]]) { def.methods.onStar.call(c, { type }); assert.equal(c.data.starOn, on, type); }
});
test('圈不用关键帧：圈是过渡，收起时不带过渡', () => { assert.deepEqual(css.match(/@keyframes [\w-]+/g), ['@keyframes dz-in', '@keyframes dz-on', '@keyframes dz-up', '@keyframes dz-return', '@keyframes dz-st']); const [, off, go] = /RING = \{ off: '([^']*)', go: '([^']*)' \}/.exec(js); assert.ok(!/transition/.test(off)); assert.match(go, /transition:box-shadow 1\.2s ease-out/); });
test('飞的时候后面不拖小点：界面数据、标签、样式里都没有', () => {
  for (const look of ['stardust', 'paper']) for (const reduced of [false, true]) {
    let t = 0, n = 0; const seen = new Set(), ui = createUi({ W: 390, H: 844, safe: 0, look, reduced, clock: { now: () => t }, icons: () => '', set: q => { n++; Object.keys(q).forEach(k => seen.add(k)); } });
    ui.burn(2, 34, reduced ? 0 : 340, () => ({ x: 200, y: 300 })); for (let i = 0; i < 60; i++) { t += 1000 / 60; ui.step(1000 / 60, null, null); ui.flush(); } assert.ok(n && seen.has('starFly')); assert.ok(!seen.has('trails'));
  }
  assert.ok(!/trails|dz__tr/.test(xml + css + js));
});
test('按钮上那颗体力是真的图（不带外面那层 url），花的时候飞的也是它；读屏说清楚花什么', () => {
  const { art } = require('../engine/art.js'); for (const look of ['stardust', 'paper', 'survival', 'cyber']) assert.match(art(look, { ink: '#fff', popc: '#000', acc: '#fff' }, false).sta, /^data:image\/svg\+xml,/); assert.match(xml, /src="\{\{spark \? art\.luck2 : many \? art\.sta : art\.star\}\}"/); assert.match(xml, /再掷，花 1 点体力，还有/); assert.match(xml, /没有体力了，去摇球/);
});
