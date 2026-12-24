/* 按下去看得见、连着触发的不从头跳：「再掷」、外面那一圈、飞的时候那串尾巴 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { createUi } = require('../engine/ui.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), xml = read('index.wxml'), css = read('index.wxss'), js = read('index.js');
test('能点的四块（气泡在有下一句时也能点）都有按下的样子；「再掷」自己在跳，按住时先停，缩那一下才看得见', () => {
  const tags = xml.match(/<view[^>]*(?:bind|catch)tap=[^>]*>/g); assert.equal(tags.length, 4); tags.forEach(t => assert.match(t, /hover-class="[^"]*dz--press/)); assert.match(css, /\.dz--press \{ transform: scale\(\.97\); \}/);
  const star = tags.find(t => t.includes('onAgain')); assert.match(star, /starOn \? ';animation:none' : ''/); ['start', 'end', 'cancel'].forEach(k => assert.ok(star.includes(`bindtouch${k}="onStar"`)));
  const def = {}, was = globalThis.Component, beh = globalThis.Behavior, G = require('node:vm').runInThisContext('this'); G.Behavior = d => d; G.Component = d => Object.assign(def, d); try { delete require.cache[require.resolve('../index.js')]; require('../index.js'); } finally { G.Component = was; G.Behavior = beh; }
  const c = { data: {}, setData(q) { Object.assign(c.data, q); } }; for (const [type, on] of [['touchstart', true], ['touchend', false], ['touchstart', true], ['touchcancel', false]]) { def.methods.onStar.call(c, { type }); assert.equal(c.data.starOn, on, type); }
});
test('圈和尾巴不用关键帧：圈是过渡，收起时不带过渡', () => { assert.deepEqual(css.match(/@keyframes [\w-]+/g), ['@keyframes dz-in', '@keyframes dz-on', '@keyframes dz-up', '@keyframes dz-st', '@keyframes dz-win', '@keyframes dz-lose', '@keyframes dz-sub']); const [, off, go] = /RING = \{ off: '([^']*)', go: '([^']*)' \}/.exec(js); assert.ok(!/transition/.test(off)); assert.match(go, /transition:box-shadow 1\.2s ease-out/); });
test('尾巴：每一点从六成淡到没、缩到两成，300 毫秒收掉；纸本顺便转正；减弱动态没有尾巴', () => {
  for (const look of ['stardust', 'paper']) for (const reduced of [false, true]) {
    let t = 0, max = 0, last = []; const by = new Map(), ui = createUi({ W: 390, H: 844, safe: 0, look, reduced, clock: { now: () => t }, icons: () => '', set: q => { if (!q.trails) return; last = q.trails; max = Math.max(max, last.length); last.forEach(r => by.set(r.id, (by.get(r.id) || []).concat(r.s))); } });
    ui.burn(2, 34, reduced ? 0 : 340, () => ({ x: 200, y: 300 })); for (let i = 0; i < 60; i++) { t += 1000 / 60; ui.step(1000 / 60, null, null); ui.flush(); }
    if (reduced) { assert.equal(by.size, 0); continue; } assert.ok(by.size >= 8 && max > 2); assert.deepEqual(last, [], '收干净');
    by.forEach(l => { assert.equal(l[0], look === 'paper' ? 'opacity:0.6;transform:rotate(30deg) scale(1)' : 'opacity:0.6;transform:scale(1)'); const n = l.map(s => +/opacity:([\d.]+)/.exec(s)[1]); n.slice(1).forEach((v, i) => assert.ok(v < n[i])); assert.ok(n[n.length - 1] < 0.02); });
  }
});
