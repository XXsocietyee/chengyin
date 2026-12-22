'use strict';
// 1221 审查(业主批准第一批 E3 / E4):
// E3 两个字体地址在 OSS 上 404(static/fonts/longcang-v21.ttf、upload/xfer-20261208/audit-system/wenkai-sub.woff2),
//    每次都白请求一次再回落系统字体 —— 地址先空着(空 = 不发请求),上传后再填回清单里的地址。
// E4 client_perf 埋点存成 {}:perf-probe 把读数平铺在 payload 上,analytics.track 只收 payload.properties。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');

test('E3:两个不存在的字体不再发请求', () => {
  const config = require('../../utils/config.js');
  assert.doesNotMatch(config.storyFontUrl, /longcang-v21\.ttf/);
  const pf = require('../../pages/play/utils/paper-font.js');
  assert.doesNotMatch(pf.URL, /wenkai-sub\.woff2/);
  pf._reset();
  const calls = [];
  pf.ensurePaperFont('play look--paper', { loadFontFace(o) { calls.push(o); } });
  assert.equal(calls.length, pf.URL ? 1 : 0);
  pf._reset();
});

test('E4:client_perf 的读数放进 properties,过了脱敏后不是 {};长字符串截到 64 字', () => {
  const sent = [];
  const analyticsPath = require.resolve('../../utils/analytics.js');
  const real = require(analyticsPath);
  const probePath = require.resolve('../../pages/playkit/utils/perf-probe.js');
  delete require.cache[probePath];
  const origTrack = real.track;
  real.track = (name, payload) => sent.push({ name, payload });
  try {
    const probe = require(probePath);
    const flush = probe._flush;
    const page = {
      data: { topicId: '9914601', chapterParas: [1, 2, 3], paraLimit: 40, kitReady: true },
      _perfProbe: { keys: { 'a.b': { n: 3, ms: 999.4, max: 500 }, 'c.d.e.f.g.h.i.j': { n: 2, ms: 800, max: 700 }, 'k.l.m.n.o.p': { n: 9, ms: 700, max: 60 } },
        model: 'Redmi Note 13 Pro+', seq: 0, t0: Date.now() - 15000, lagMax: 812, lag200: 4, sdN: 30, sdMs: 120.6, errs: [] },
    };
    assert.equal(typeof flush, 'function', 'perf-probe 导出 flush(或 _flush)给单测');
    flush(page, 'trial');
  } finally { real.track = origTrack; delete require.cache[probePath]; }
  assert.equal(sent.length, 1);
  const { name, payload } = sent[0];
  assert.equal(name, 'client_perf');
  assert.equal(payload.bizType, 'play_perf');
  assert.equal(payload.bizId, 9914601);
  const p = payload.properties;
  assert.ok(p && typeof p === 'object');
  assert.equal(p.env, 'trial'); assert.equal(p.lagMax, 812); assert.equal(p.sdMs, 121); assert.equal(p.paras, 3); assert.equal(p.kit, 1);
  assert.ok(p.top.length <= 64 && p.top.startsWith('a.b:3x999ms'));
  // 走一遍真的脱敏:存下来的 propertiesJson 不再是 {}
  const json = real.sanitizeProperties(payload.properties);
  assert.deepEqual(real.sanitizeProperties(Object.assign({}, p, { properties: undefined })), json);
  assert.deepEqual(real.sanitizeProperties(undefined), {}, '老写法(没有 properties)就是这个 {}');
  assert.ok(Object.keys(json).length >= 10, JSON.stringify(json));
});
