'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path');
const DIR = path.join(__dirname, '../../../pages/playrun/components/story-ending'), M = require(DIR + '/model.js'), F = require(DIR + '/flow.js'), D = require(DIR + '/draw.js'), B = require(DIR + '/breaks.js'), R = require(DIR + '/reveal.js');
const WIN = ['后来那间屋子改成了早餐铺。窗台上留着一台录音机，每天七点五十，有人在里面说一句：「听得见。」'], LOSE = ['八点，车来了，她还没到。', '你把录音机放在门口的台阶上，底下压着登记簿，翻在她那一页。', '车开出去很远，阿蓬还趴在后窗上看。'];
const at = (look, version, lines) => M.last({ W: 390, H: 844, top: 83, bottom: 34, lines, version, look, die: { total: 24, ok: true }, take: '收下最后一张签' });
const rows = (l) => l.paras.map((p) => p.rows.join('/'));

/* 右边的字都是在网页上逐字量出来的（shots.js 打印的 web.rows） */
test('四套主题断行和网页一样', () => {
  const four = '窗台上留着一台录音/机，每天七点五十，/有人在里面说一句：/「听得见。」';
  const want = { stardust: '窗台上留着一台录音机，/每天七点五十，有人在里面/说一句：「听得见。」', paper: '窗台上留着一台录音机，/每天七点五十，有人在里/面说一句：「听得见。」', survival: four, cyber: four };
  Object.keys(want).forEach((k) => {
    assert.deepEqual(rows(at(k, 'whole', WIN)), ['后来那间屋子改成了早餐铺。', want[k]], k);
    assert.deepEqual(rows(at(k, 'regret', LOSE)), ['八点，车来了，她还没到。', '你把录音机放在门口的台阶上，/底下压着登记簿，翻在她那一页。', '车开出去很远，阿蓬还/趴在后窗上看。'], k);
  });
});
test('字号、行距、句间距照网页', () => {
  const w = at('stardust', 'whole', WIN).paras, l = at('stardust', 'regret', LOSE).paras;
  assert.deepEqual(w.map((p) => [p.fs, p.lh, p.mt, p.die]), [[21, 36.75, 0, 0], [27, 43.25, 86, 40]]);
  assert.deepEqual(l.map((p) => p.mt), [0, 30, 100]);
});
test('时刻表：900 落笔，写 字数×190，停 2400，1496 走完', () => {
  const text = '抱上录音机，给她送过河去', box = M.soloBox({ W: 390, H: 844, top: 83, bottom: 34 }), b = D.inkBox({ text }, box, false), cut = D.inkBox({ text }, box, true);
  assert.equal(b.ms, 12 * 190); assert.ok(b.stop > 0.98 && b.stop <= 1); assert.ok(cut.stop > 0.6 && cut.stop < 0.8, '没写成的那句停得早');
  const f = F.create({ tl: F.timeline({ solo: true, write: b.ms, stop: 1, reveal: 0 }), solo: true, last: false }), leave = 900 + b.ms + 2400;
  assert.deepEqual(f.start(0), []); assert.equal(f.ink(899), -1, '落笔以前什么都不画'); assert.equal(f.ink(900), 0); assert.equal(f.ink(900 + b.ms), 1);
  assert.equal(f.due(), leave); f.tick(leave - 1); assert.equal(f.s.at, 'solo'); assert.deepEqual(f.tick(leave), []); assert.equal(f.s.at, 'gone'); assert.deepEqual(f.tick(leave + 1495), []); assert.deepEqual(f.tick(leave + 1496), ['drift', 'done']);
});
test('跟手：慢三分之一，推 40 开始淡，440 淡完就让开', () => {
  assert.deepEqual(F.follow(0, 844).a, 1); assert.equal(F.follow(240, 844).a, 0.5); assert.equal(Math.round(F.follow(100, 844).dy), -68);
  const f = F.create({ tl: F.timeline({ solo: true, write: 2000, stop: 1 }), solo: true, last: false }); f.start(0); f.touch(100);
  assert.deepEqual(f.pull(200, 200), []); assert.equal(f.s.at, 'solo'); assert.deepEqual(f.pull(-50, 210), []); assert.equal(f.s.y, 0); assert.deepEqual(f.pull(440, 300), ['drift', 'done']);
});
test('停着不动：赶在总控当它坏了（30 秒）以前让开', () => {
  const { timers } = require('../../../pages/playrun/components/run-stage/engine/view.js');
  const lim = timers({ run: { zero: [] }, scene: 'ending', step: 'solo', visit: 1, feels: [], broken: {}, kind: '' }).find((x) => x.do === 'stuck').ms;
  [{ reduced: true }, { solo: true, write: 5200, stop: 1 }].forEach((o) => { const f = F.create({ tl: F.timeline(o), solo: true, last: false }); f.start(0); if (!o.reduced) f.touch(3000); let done = 0; for (let t = 0; t < lim && !done; t += 100) if (f.tick(t).includes('done')) done = t; assert.ok(done > 20000 && done < lim, String(done)); });
});
test('那句话的断行：没有 Intl.Segmenter 也不丢字、标点不在行首', () => {
  const m = (c, fs) => fs * 0.6, seg = Intl.Segmenter;
  const long = '把门留着，灯也留着，录音机就放在窗台上，等她哪天自己想起来，再慢慢走过桥来拿', box = { width: 316, height: 330, max: 50, min: 24 };
  assert.deepEqual(B.fit(m, long, box), { fs: 39, lines: ['把门留着，灯也', '留着，录音机就', '放在窗台上，等她', '哪天自己想起来，', '再慢慢走过桥来拿'] });
  try { delete Intl.Segmenter; ['抱上录音机，给她送过河去', long, '走', 'OK, let us go'].forEach((t) => { const l = B.fit(m, t, box).lines; assert.equal(l.join(''), t); l.forEach((q) => assert.doesNotMatch(q, /^[，。、；：！？]/)); }); assert.deepEqual(B.fit(m, '抱上录音机，给她送过河去', box).lines, ['抱上录音机，', '给她送过河去']); } finally { Intl.Segmenter = seg; }
});
test('四套主题各自的出字：星尘按行，纸本一支笔接着写，城市逐字，末世乱着来', () => {
  const p = [{ text: '一二三。四五', rows: ['一二三。', '四五'] }, { text: '六七', rows: ['六七'] }], of = (k) => R.plan(k, p).paras, at = (q) => q.rows.flatMap((r) => r.chars.map((c) => c[1])), up = (a) => a.every((v, i) => !i || v > a[i - 1]);
  assert.deepEqual(of('stardust')[0].rows.map((r) => [r.at, r.chars]), [[0, null], [140, null]]);
  const w = of('paper'), a = at(w[0]); assert.ok(up(a)); assert.ok(a[4] - a[3] > 148, '句号后面停一下'); assert.ok(at(w[1])[0] > a[5] + 120, '一支笔，等前一段写完');
  assert.ok(up(at(of('cyber')[0]))); assert.ok(!up(at(of('survival')[0]))); assert.deepEqual(R.plan('survival', p), R.plan('survival', p));
});
