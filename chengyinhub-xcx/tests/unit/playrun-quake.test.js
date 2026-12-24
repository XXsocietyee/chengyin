// 掉心震一下：五段位移、共 0.3 秒，走过渡不写动画；只有故事页用，题目里整屏不晃
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const X = path.resolve(__dirname, '../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8');
const { createQuake } = require('../../pages/playrun/core/quake.js');
const at = (s) => (s ? s.match(/translate\((-?[\d.]+)rpx,(-?[\d.]+)rpx\)/).slice(1).map(Number) : []);

// 一毫秒一毫秒走：一口气拨过去，后一段接的计时器不一定当次就响
const run = (t, ms) => { for (let i = 0; i < ms; i += 1) t.mock.timers.tick(1); };

test('五段走完回到原位，时长合起来 300 毫秒', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const out = [], q = createQuake((s) => out.push(s)); q.go();
  assert.deepEqual(at(out[0]), [-15.4, -4.6]);
  run(t, 299); assert.notEqual(out[out.length - 1], '');
  t.mock.timers.tick(1); assert.equal(out[out.length - 1], '');
  assert.deepEqual(out.map(at), [[-15.4, -4.6], [13.1, -3.9], [-8.5, -2.5], [4.6, -1.4], [0, 0], []]);
  assert.equal(out.reduce((n, s) => n + Number((s.match(/transform (\d+)ms/) || [0, 0])[1]), 0), 300);
});

test('没抖完又掉一颗：从头抖，前一轮不再出来；收掉以后不再写', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const out = [], q = createQuake((s) => out.push(s)); q.go(); run(t, 100); out.length = 0;
  q.go(); run(t, 300); assert.equal(out.length, 6);
  q.go(); out.length = 0; q.free(); run(t, 1000); assert.deepEqual(out, []);
});

test('只有故事页用这一份：题面、那排图标不晃，样式表里没有抖动动画', () => {
  assert.match(read('pages/playrun/story/host.js'), /createQuake\(/);
  for (const f of ['run-stage/index.js', 'run-stage/index.wxml', 'run-feel/index.js', 'run-feel/index.wxml']) assert.doesNotMatch(read('pages/playrun/components/' + f), /quake/i, f);
  assert.match(read('pages/play/index.wxml'), /\(dice\.quake && !reducedMotion \? dice\.quake : ''\)/);
  for (const f of ['pages/playrun/components/run-stage/index.wxss', 'pages/playrun/components/run-feel/index.wxss', 'pages/play/index.wxss']) assert.doesNotMatch(read(f), /quake|@keyframes dq-/, f);
});
