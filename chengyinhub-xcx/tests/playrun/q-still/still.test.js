'use strict';
// 选完以后一个像素都不许晃。真外壳、真题组件、假画布：落定以后每一帧画的每一笔、着色器收到的每一个数都要和上一帧一样，只放过管明暗的那几样。
//   node --test chengyinhub-xcx/tests/playrun/q-still/still.test.js ；KIND=order 只跑一种
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const { C, ALL, K, KITS, V, ready, frames, moved, waiting } = require('./wait.js');
const only = process.env.KIND ? process.env.KIND.split(',') : Object.keys(K);
only.forEach((name) => ALL.forEach((look) => {
  test(`${name} ${look}：交了以后等结果，画的东西一动不动`, async () => { assert.strictEqual(await waiting(name, look), ''); });
  if (name === 'story') return;
  test(`${name} ${look}：答错坏完以后停住`, async () => {
    const P = await ready(name, look);
    try { await K[name](P); for (let i = 0; i < 400 && !P.asked(); i += 1) await P.go(16); await P.go(1500); if (KITS[name].right && Array.isArray(KITS[name].key)) { P.kit = V.judge(name, P.kit, P.asked()[1].payload.detail, null); P.s.setProps(P.props()); } else P.judge(); await P.go(4500); assert.strictEqual(moved(await frames(P, 1400)), ''); } finally { P.free(); }
  });
}));

/* ---------- 把抖加回去要红 ---------- */
const BACK = [
  ['choice', 'paper', 'q-choice/engine/model.js', 'q.k = 1 - 0.13 * cl(t / 0.09) ** 2;', 'q.k = 1 - 0.13 * cl(t / 0.09) ** 2 + Math.sin(t * 90) * 0.006;'],
  ['multi', 'cyber', 'q-choice/engine/draw.js', 'pl[i] = q.pull * g.out * D;', 'pl[i] = (q.pull + Math.sin((g.time || 0) * 90) * 0.03) * g.out * D;'],
  ['choice', 'survival', 'q-dot/engine/model.js', "g.pk.sw = g.ph === 'wait' ? 1 :", "g.pk.sw = g.ph === 'wait' ? 1 + Math.sin(g.now * 70) * 0.012 :"],
  ['choice', 'stardust', 'q-dot/engine/model.js', "g.pk.sw = g.ph === 'wait' ? 1 :", "g.pk.sw = g.ph === 'wait' ? 1 - 0.05 * (1 - Math.cos(T * 3)) :"],
  ['order', 'paper', 'q-order/draw.js', '    c.translate(t.x, y);', '    c.translate(t.x, y + (g.waiting ? Math.sin(T * 5) * 1.6 : 0));'],
  ['story', 'cyber', 'q-story/engine/draw.js', " && !(z.st === 'set' && !z.ready)", ''],
  ['sorting', 'paper', 'q-sorting/model.js', "    mv(G, 'fy', fy,", "    if (mute) fy += 3.5 * Math.sin(now * 19);\n    mv(G, 'fy', fy,"],
];
BACK.forEach(([name, look, file, from, to]) => test(`${name} ${look}：把 ${file} 里的抖加回去，上面那条会红`, () => {
  const src = fs.readFileSync(path.join(C, file), 'utf8'); assert.strictEqual(src.split(from).length, 2, `${file} 里找不到「${from}」`);
  // 另开一个进程，读这个文件时换成加了抖的那份
  const code = `const M=require('node:module'),f=require('node:path').resolve(${JSON.stringify(path.join(C, file))}),o=M._extensions['.js'];M._extensions['.js']=(m,n)=>n===f?m._compile(require('node:fs').readFileSync(n,'utf8').replace(${JSON.stringify(from)},()=>${JSON.stringify(to)}),n):o(m,n);require(${JSON.stringify(require.resolve('./wait.js'))}).waiting(${JSON.stringify(name)},${JSON.stringify(look)}).then((s)=>{console.log('动了：'+s);process.exit(0)});`;
  const out = require('node:child_process').execFileSync(process.execPath, ['-e', code], { encoding: 'utf8' });
  assert.match(out, /动了：第 \d+ 帧/);
}));

/* ---------- 着色器里不许拿时间去推位置 ---------- */
test('着色器：时间只用来闪和发光，不拿去挪纸、挪字', () => {
  const S = { 'q-match/engine/glsl.js': /un\(p\+|vec2\(T\*/, 'q-story/engine/shaders.js': /q=p\+vec2\(0\.,S\)\+|sin\(g0/, 'q-kit/mat-glsl.js': /q=p\+o\*|vec2\(T\*/, 'q-image/engine/glsl.js': /sin\(rj\*/, 'q-sorting/glsl.js': /q=p\+|vec2\(T\*|\+T\*/ };
  Object.keys(S).forEach((f) => assert.doesNotMatch(fs.readFileSync(path.join(C, f), 'utf8').replace(/q=p\+vec2\(0\.,\(1\.-I\)\*/g, ''), S[f], f));
});
