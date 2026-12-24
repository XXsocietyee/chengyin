'use strict';
// 八种题加证据表的手感：真的外壳加真的题组件，假时钟。KIND=order 只跑一种，SAY=1 打出毫秒数。node --test …/feel/kinds.test.js
const test = require('node:test'), assert = require('node:assert');
const { ready, FROM, phone } = require('./phone.js');
const ALL = ['paper', 'stardust', 'survival', 'cyber'], say = (...a) => { if (process.env.SAY) console.log(...a); };
const ROW = 'row', at = (i) => ({ currentTarget: { dataset: { i } } });
// look 哪几套主题画的是这种题；key 按哪几个（读屏按钮的第几个）；go 怎么答错一次交出去；words 网页从坏掉到那句话的毫秒（算不出来的不写）
const K = {
  choice: { look: ['paper', 'cyber'], key: [0], go: async (P) => { P.kid().onPick(at(0)); } },
  'choice-dot': { look: ['stardust'], key: [0], go: async (P) => { P.kid().onTap(at(2)); } },
  image: { look: ALL, key: [0], go: async (P) => { P.kid().onPick(at(0)); }, words: 850 },
  spell: { look: ALL, key: [], go: async (P) => { const y = P.kid().play; y.tiles.tap(0); await P.go(1200); y.tiles.tap(5); await P.go(1200); y.tapGap(0); }, words: { cyber: 1100, other: 700 } },
  order: { look: ALL, key: [1], go: async (P) => { P.kid().onRun(); }, words: { stardust: 1300, paper: 1350, survival: 300, cyber: 550 } },   // 网页 MAT.wait：「错」从捋到底算，再过这么久说话
  sorting: { look: ALL, key: [1], go: async (P) => { const b = P.kid().data.box; P.down([195, b.y + 60]); for (let n = 1; n <= 50; n += 1) { P.move([195, b.y + 60 + n * (b.h - 60) / 50]); await P.go(16); } P.up([195, b.y + b.h]); await P.go(1200); P.kid()._e.model.tap(-1); }, words: 500 },
  match: { look: ALL, key: [0, 4], go: async (P) => { const m = P.kid().r.m; m.tap(0); await P.go(300); m.tapLeft(m.g.S[0].slot === 0 ? 1 : 0); }, words: { cyber: 800, other: 600 } },
  table: { look: ALL, key: [ROW], go: async (P) => { P.kid().m.choose(0); P.kid().kick(); await P.go(300); P.s.onGo(); } },
  story: { look: ALL, key: [0], go: async (P) => { P.kid().onTap(at(0)); }, calm: true },
};
const only = process.env.KIND ? process.env.KIND.split(',') : Object.keys(K);
// 一帧里画的东西。时间本身在走不算动
const seen = (s, time) => s.split(';').filter((x) => x && !/^setData/.test(x) && (time || !/^(T|t|time|uT|uTime),/.test(x))).join(';');
const with_ = async (name, look, fn) => { const P = await ready(name, look); try { return await fn(P); } finally { P.free(); } };
const send = async (P, name) => { await K[name].go(P); for (let i = 0; i < 400 && !P.asked(); i += 1) await P.go(16); assert.ok(P.asked(), `${name} 没交出去`); };

only.forEach((name) => K[name].look.forEach((look) => {
  test(`${name} ${look}：手一碰，50 毫秒内画面就变`, async () => {
    for (const i of K[name].key) {
      const run = (press) => with_(name, look, async (P) => { const L0 = P.keys(), q = i === ROW ? L0.find((x) => x.n.at.class === 'qt__key' && /守桥人/.test(x.name)) : L0[i]; P.take(); if (press) P.down([q.w ? q.x : 195, q.y]); const L = [P.take()]; for (let n = 0; n < 6; n += 1) { await P.go(16); L.push(P.take()); } return L; });
      const a = await run(false), b = await run(true); let last = '', ms = -1;
      // 没人碰时停着的题没有上一帧可比：拿自己醒来那一帧比
      for (let n = 0; n < b.length && ms < 0; n += 1) { const x = seen(a[n]), y = seen(b[n]); if (x) last = x; if (y && last && y !== last) ms = n * 16; else if (y) last = y; }
      say(`${name} ${look} 第 ${i} 个：${ms} 毫秒`); assert.ok(ms >= 0 && ms <= 50, `${ms}`);
    }
  });
  test(`${name} ${look}：等结果 0.6 秒以后一直在明暗，400 毫秒才出三个点；答错的话不抢在坏掉前面`, async () => {
    await with_(name, look, async (P) => {
      await send(P, name); const t0 = P.asked()[0]; let dots = 0, stop = 0, idle = 0; P.take();   // 头 0.6 秒按住不动，不算停
      for (let n = 0; n < 484; n += 1) { await P.go(16); if (!dots && P.s.data.st.wait) dots = P.now() - t0; idle = seen(P.take(), true) || P.now() - t0 < 1000 ? 0 : idle + 16; stop = Math.max(stop, idle); }
      say(`${name} ${look} 三个点 ${dots}，最长 ${stop} 毫秒没画`); assert.ok(dots >= 398 && dots <= 420, `三个点 ${dots}`); assert.ok(stop <= 50, `停了 ${stop} 毫秒`);
    });
    if (K[name].calm) return;                                      // 剧情没有对错
    await with_(name, look, async (P) => {
      await send(P, name); await P.go(1500); const t0 = P.now(), f0 = P.feels.length; P.judge(); let words = 0; for (let n = 0; n < 420 && !words; n += 1) { await P.go(16); if (P.s.data.st.msg) words = P.now() - t0; }
      const bad = P.feels.slice(f0).filter((x) => x[1] === 'wrong')[0]; assert.ok(bad && words, '没坏，或者没说话'); const from = bad[0] - t0, gap = words - from, w = K[name].words, web = w && (typeof w === 'number' ? w : w[look] || w.other);
      say(`${name} ${look} 回来 ${from} 毫秒坏掉，再过 ${gap} 出那句话${web ? `，网页 ${web}` : ''}`); assert.ok(gap >= Math.min(450, (web || 450) - 50)); if (web) assert.ok(Math.abs(gap - web) <= 50, `${gap} / ${web}`);
    });
  });
}));

test('每种题开关 6 次：画布、贴图、着色器、定时器、帧都归零', async () => {
  for (const name of only) {
    const P = phone(16); try {
      for (let i = 0; i < 6; i += 1) { P.open(name, i % 2 ? FROM : null, K[name].look[i % K[name].look.length]); await P.go(200 + i * 500); P.s.detach(); await P.go(60); }
      say(`${name} 关掉以后剩下：画布 ${P.live.size}，贴图和着色器 ${P.gpu.size}，等着的 ${P.wait()}`); assert.deepStrictEqual([P.live.size, P.gpu.size, P.wait()], [0, 0, 0], name);
    } finally { P.free(); }
  }
});
