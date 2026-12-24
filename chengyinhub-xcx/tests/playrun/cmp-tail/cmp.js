#!/usr/bin/env node
'use strict';
// 收尾三件事的并排图：左网页右小程序，390×844，同一根手指、同一个假时钟。
//   git worktree add ../proto origin/proto/dice-run
//   node tests/playrun/cmp-tail/cmp.js <sorting|dot|order> <主题> [--proto ../proto]     存成 <哪件>-<主题>.jpg
// sorting：四类，后两类一条都不该放。dot：选项里有时间、长数字、收尾只剩一个字的。order：故事有十六行字的开场。
const path = require('path');
const { both, sheet, args } = require('../cmp-sorting/lib.js');
const what = process.argv.splice(2, 1)[0], A = args(__dirname);
const r2 = '(v) => Math.round(v * 100) / 100';

/* ---------- 分类 ---------- */
const ITEMS = [['写着名字的课本', 0], ['磨花了的硬币', 1], ['绣着地址的手帕', 0], ['单只的旧手套', 1]], BINS = ['找得到', '找不到', '说不准', '不用找'];
const sorting = {
  kind: 'sorting', mine: { k: 'sorting', q: '哪些还找得到主人？', b: BINS, o: ITEMS, ok: '手帕上绣的是阿禾的地址。', no: '有一件放错了边。', h: ['看看上面有没有字。'] },
  kit: { kit: { prompt: '哪些还找得到主人？', bins: BINS.map((label, i) => ({ id: `b${i + 1}`, label })), items: ITEMS.map(([label], i) => ({ id: `i${i + 1}`, label })) }, answer: { cats: ['b1', 'b2', 'b3', 'b4'], placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b2' } } },
  state: {
    proto: "(() => { const X = JN.X(), G = X && X.ph === 'play' && JN.test.sorting.G(); return G ? { ph: G.ph, 轮: G.round, 条数: G.L.rows.length } : { ph: X ? X.ph : 'shut' }; })()",
    shell: "(() => { const v = SHOT.live.s._m.view(), k = SHOT.live.kid(), G = k && k._e && k._e.model.G; return v.ph === 'read' || !G ? { ph: v.ph } : { ph: G.ph, 轮: G.round, 条数: G.L.rows.length }; })()",
  },
  async walk(S) {
    const cls = Object.fromEntries(ITEMS);
    const round = async (tag, y) => {
      const g = await S.page.evaluate((p) => { const G = p ? JN.test.sorting.G() : SHOT.live.kid()._e.model.G; return { tip: [G.tip[0], G.tip[1]], k: G.round, rows: G.L.rows.map((r) => ({ t: r.t, y0: r.y0, y1: r.y1, cx: r.cx, w: r.w })) }; }, S.isP);
      const P = [g.tip]; g.rows.forEach((r) => { const x = r.cx + (cls[r.t] === g.k ? 1 : -1) * (r.w / 2 + 25); P.push([x, r.y0 - 4], [x, r.y1 + 4]); }); P.push([P[P.length - 1][0], g.rows[g.rows.length - 1].y1 + 60]);
      await S.drag(P, 1200, { 0.6: `${tag}划到一半` }); await S.go(300);
      const up = await S.drag([[120, y], [385, y]], 1000, {}, true, (s) => s.ph === 'done'); await up(); await S.at(700, `${tag}判对`);
    };
    await S.until((s) => s.ph === 'draw', '能动'); await S.go(600); await round('第一类', 480);
    await S.until((s) => s.ph === 'draw' && s.轮 === 1, '第二类'); await S.go(600); await round('第二类', 340); await S.at(2600, '第二类以后 2.6 秒'); await S.at(7000, '第二类以后 7 秒');
  },
};

/* ---------- 句号 ---------- */
const OPT = ['船票背面写着 12:45', '找回1,200元', '登记簿最后一页写过。', '2026/12/24那天'];
const dot = {
  kind: 'choice-dot', mine: { n: '', q: '哪一样，只有她认得？', o: OPT.map((t, i) => [t, i ? 0 : 1, '']), ok: '她认得。', no: '这个谁都认得。', h: ['再看一眼。'] },
  kit: { kit: { options: OPT.map((t, i) => ({ id: `o${i + 1}`, t })) } },
  state: {
    proto: `(() => { const g = JN.play.G(), X = JN.X(), r = ${r2}; return g && X ? { ph: g.ph, 字: g.o.map((q) => q.f.L.map((l) => l[0]).join('/') + ' ' + q.f.z), 圆: r(g.r) } : { ph: 'none' }; })()`,
    shell: `(() => { const k = SHOT.live.kid(), g = k && k.scene && k.scene.g, r = ${r2}; return g ? { ph: g.ph, 字: g.o.map((q) => q.f.L.map((l) => l[0]).join('/') + ' ' + q.f.z), 圆: r(g.r) } : { ph: 'none' }; })()`,
  },
  async walk(S) { await S.until((s) => s.ph === 'play', '能动'); await S.at(1200, '能动 1.2 秒'); },
};

/* ---------- 排序开场 ---------- */
const TELL = ['架子上的东西都挂着签', '只有最里头那一件没有', '你把它拿下来擦了擦', '是一台旧的录音机', '带子还在里面没有断', '你插上电等了一会儿', '先是一阵沙沙的声音', '接着有人清了清嗓子', '她说今天船来得很早', '她说她会在窗口等着', '后面的话听不清楚了', '你又从头放了一遍', '窗外的灯正好亮起来', '登记簿上有四个名字', '每一个都来过这间屋', '先后却没有人记得了'];
const order = {
  kind: 'order',
  prep: `(() => { const T = ${JSON.stringify(TELL)}, E = JN.enter; JN.enter = function (me, fn, done) { const q = me.story[0]; me.story = T.flatMap((s, l) => Array.from(s).map((c, i) => Object.assign({}, q, { c, x: 28 + i * q.z * ${A.look === 'stardust' ? 1.01 : 1.02}, w: q.z * ${A.look === 'stardust' ? 1.01 : 1.02}, a: 1, ln: l, t: 140 + l * 38 - 12, h: 24, y: 140 + l * 38 + q.z * ${A.look === 'paper' ? 0.334 : 0.36} }))); const t0 = me.now(); return E.call(JN, me, function (...x) { window.OPEN = me.now() - t0; return fn.apply(this, x); }, done); }; })()`,
  // 网页按题面算出来的乱序，小程序给成一样的
  kit: { kit: { items: [[4, '有人捡起它，送到这儿'], [2, '船笛响了，她跑下船去'], [1, '姑娘坐下来，按了录音'], [3, '座位空了，带子还在转']].map(([i, label]) => ({ id: `a${i}`, label })) } },
  state: { proto: "({ ph: JN.X() ? JN.X().ph : 'shut', 开场秒: Math.round(window.OPEN * 1e4) / 1e4 })", shell: '({ ph: SHOT.live.s._m.view().ph, 开场秒: Math.round(SHOT.live.s._ent * 1e4) / 1e4 })' },
  async walk(S) { S.zero(); for (const ms of [300, 600, 800, 950, 1100, 1250]) await S.at(ms, `开场 ${ms}`); },
};

(async () => {
  const o = { sorting, dot, order }[what], r = await both(Object.assign({}, o, A));
  if (!r.P || !r.H) { await r.close(); throw r.bad[0]; }
  const tags = Object.keys(r.H.pics).length > Object.keys(r.P.pics).length ? Object.keys(r.H.pics) : Object.keys(r.P.pics);
  await r.close(); console.log(await sheet(r.P, r.H, tags, path.join(A.out, `${what}-${A.look}.jpg`), { w: what === 'dot' ? 390 : 260, cols: what === 'dot' ? 1 : 3, max: 480 }));
  tags.forEach((t) => [['网页', r.P], ['小程序', r.H]].forEach(([n, X]) => console.log(t, n, JSON.stringify(X.log[t] && { ph: X.log[t].ph, 轮: X.log[t].轮, 条数: X.log[t].条数, 字: X.log[t].字, 开场秒: X.log[t].开场秒 }))));
  if (r.errs.length) console.log('页面报错：', [...new Set(r.errs)].join('\n')); r.bad.forEach((e) => console.log('没走完：', e.message));
})().catch((e) => { console.error(e); process.exit(1); });
