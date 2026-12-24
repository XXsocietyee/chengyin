#!/usr/bin/env node
'use strict';
// 排序开场那几行字变成的条带：网页 kit/entry.js 和小程序 q-kit/entry.js 逐帧对，每 16.5 毫秒一次。不开浏览器，两边都画在记账的画布上。
//   git fetch origin proto/dice-run:refs/remotes/origin/proto/dice-run
//   node tests/playrun/cmp-tail/entry.js [改前的提交]     写 entry.md（每条差多少）和 golden.json（网页的数，order.test.js 用）
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), { execFileSync } = require('child_process');
const KIT = path.resolve(__dirname, '../../../pages/playrun/components/q-kit/entry.js'), F = 0.0165, N = 16, LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const git = (at) => execFileSync('git', ['show', at], { cwd: __dirname, encoding: 'utf8', maxBuffer: 1e8 });
const old = (at) => { const m = new Module(KIT); m.filename = KIT; m.paths = Module._nodeModulePaths(path.dirname(KIT)); m._compile(git(`${at}:chengyinhub-xcx/pages/playrun/components/q-kit/entry.js`), KIT); return m.exports; };

// 只记条带（fillRect）：左上角在哪、多透明。放大倍数两边都是 2，不算进去
function paper() {
  const st = []; let at = [0, 0];
  const c = { bars: [], globalAlpha: 1, save() { st.push([c.globalAlpha, at]); }, restore() { [c.globalAlpha, at] = st.pop(); }, setTransform() { at = [0, 0]; }, translate(x, y) { at = [at[0] + x, at[1] + y]; }, rotate() {}, scale() {}, clearRect() { c.bars = []; }, fillText() {}, measureText: (t) => ({ width: t.length * 17 }), fillRect(x, y) { c.bars.push([x + at[0], y + at[1], c.globalAlpha]); } };
  return c;
}
const story = Array.from({ length: N * 3 }, (_, i) => ({ c: '字', x: 28 + (i % 3) * 18, y: 150 + ((i / 3) | 0) * 31, t: 138 + ((i / 3) | 0) * 31, h: 24, w: 17, z: 17, f: '17px x', col: '#111', a: 1, ln: (i / 3) | 0, p: 0 }));
// → 每一帧十六条的 [x, y, 透明度]；收掉以后是空的
function mine(kit, look) { const c = paper(), Z = kit.gait(look, { C: { ink: '#111', acc: '#222' }, W: 390, H: 844 }), out = []; for (let i = 0, r = 0; i < 90; i++) { if (r < 2) r = kit.enter('order', c, i * F, story, Z); out.push(r < 2 ? c.bars.slice() : []); } return out; }
function web(look, src) {
  const c = paper(), JN = { u: { cl: (x) => Math.max(0, Math.min(1, x)), mix: (a, b, t) => a + (b - a) * t, el: () => ({ getContext: () => c, remove() {} }) } }; let fn = null;
  vm.runInNewContext(src, { JN, Math: Object.assign(Object.create(Math), { random: () => 0.5 }) });   // 末世的抖是随机的，这里按不抖算
  const me = { mat: look, C: { ink: '#111', acc: '#222' }, story, y0: 155, now: () => 0, root: { append() {} }, kick(f) { fn = f; } }; JN.enter(me, JN.entry.order, () => {});
  const out = []; for (let i = 0, go = true; i < 90; i++) { if (go) go = fn(F, i * F); out.push(go ? c.bars.slice() : []); } return out;
}
// 差多少：位置、透明度各取最大；只有一边还在屏里的，记那几帧
const seen = (b) => b && Math.abs(b[0] - 18) < 390;
function gap(a, b, l) { let far = 0, thin = 0, lone = 0; a.forEach((f, i) => { const p = f[l], q = b[i][l]; if (p && q) { if (seen(p) || seen(q)) { far = Math.max(far, Math.hypot(p[0] - q[0], p[1] - q[1])); thin = Math.max(thin, Math.abs(p[2] - q[2])); } } else if (seen(p || q)) lone++; }); return { far, thin, lone }; }
module.exports = { mine, web, gap, N, F, LOOKS };

if (require.main === module) {
  const src = git('origin/proto/dice-run:proto/kit/entry.js'), was = old(process.argv[2] || 'origin/dice/q-next'), now = require(KIT), r2 = (v) => Math.round(v * 100) / 100, gold = {};
<<<<<<< Updated upstream
  let md = '# 排序开场十六条：每 16.5 毫秒对一次网页\n\n`node tests/playrun/cmp-tail/entry.js` 写的。差 = 同一帧里位置差几像素、透明度差多少，取整段最大；「少／多」= 只有一边还在屏里的帧数。末世两边都有随机的抖（最多 1.5 像素），没有算进来。\n';
=======
  let md = '# 排序开场十六条：每 16.5 毫秒对一次网页\n\n`node tests/playrun/cmp-tail/entry.js` 写的。差 = 同一帧里位置差几像素、透明度差多少，取整段最大；「少／多」= 只有一边还在屏里的帧数。末世两边都有随机的抖（横竖各最多 1.5 像素），没有算进来。\n';
>>>>>>> Stashed changes
  LOOKS.forEach((k) => { const w = web(k, src), a = mine(was, k), b = mine(now, k); if (k === 'stardust' || k === 'paper') gold[k] = w.map((f) => f.map((v) => v.map(r2)));
    md += `\n## ${k}\n\n收掉：网页 ${Math.round(w.findIndex((f) => !f.length) * F * 1000)}，改前 ${Math.round(a.findIndex((f) => !f.length) * F * 1000)}，改后 ${Math.round(b.findIndex((f) => !f.length) * F * 1000)} 毫秒\n\n| 第几条 | 改前位置 | 改前透明度 | 改前少／多 | 改后位置 | 改后透明度 | 改后少／多 |\n|---|---|---|---|---|---|---|\n`;
    for (let l = 0; l < N; l++) { const p = gap(w, a, l), q = gap(w, b, l); md += `| ${l + 1} | ${p.far.toFixed(1)} px | ${p.thin.toFixed(3)} | ${p.lone} 帧 | ${q.far.toFixed(1)} px | ${q.thin.toFixed(3)} | ${q.lone} 帧 |\n`; } });
  fs.writeFileSync(path.join(__dirname, 'entry.md'), md); fs.writeFileSync(path.join(__dirname, 'golden.json'), `${JSON.stringify(gold)}\n`); console.log(md);
}
