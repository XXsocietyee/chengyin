// 掉心震一下：五段位移、共 0.3 秒，走过渡不写动画；故事页、题面、那排图标用同一份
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

test('两处用这一份，样式表里没有抖动动画；答错那一层自己不再左右晃', () => {
  for (const f of ['components/run-stage/index.js', 'story/host.js']) assert.match(read('pages/playrun/' + f), /createQuake\(/, f);
  assert.match(read('pages/playrun/components/run-stage/index.wxml'), /class="rs__q [^"]*" style="\{\{quake\}\}"/);
  for (const f of ['index.js', 'index.wxml']) assert.doesNotMatch(read('pages/playrun/components/run-feel/' + f), /quake|type: 'shake'/i, f);
  assert.match(read('pages/play/index.wxml'), /\(dice\.quake && !reducedMotion \? dice\.quake : ''\)/);
  for (const f of ['pages/playrun/components/run-stage/index.wxss', 'pages/playrun/components/run-feel/index.wxss', 'pages/play/index.wxss']) assert.doesNotMatch(read(f), /quake|@keyframes dq-/, f);
});
