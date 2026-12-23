'use strict';
// 320 宽放得下吗：量字框和线，不看图。node chengyinhub-xcx/tests/playrun/fit-320/fit.test.js
const A = require('node:assert/strict');
const { test } = require('node:test');
const P = '../../../pages/playrun/components/';
const B = require(P + 'q-kit/break.js');
const U = require(P + 'q-kit/u.js');
const SL = require(P + 'q-sorting/layout.js');
const SM = require(P + 'q-sorting/model.js');
const SH = require(P + 'q-shell/layout.js');
const MT = require(P + 'q-match/engine/type.js');
const MM = require(P + 'q-match/engine/model.js');
const pet = require(P + 'q-match/pet.js');
const C = require(P + 'q-shell/contract.js');
const T = require('./cases.js');

const wide = (c) => (c.charCodeAt(0) < 0x2000 ? 0.56 : 1);
const measure = (f, t) => Array.from(t).reduce((n, c) => n + wide(c), 0) * Number(/([\d.]+)px/.exec(f)[1]);
// 和外壳同一套尺寸：320×568 的刘海和胶囊照 m5-0/stage.js
const area = (kind, q, W = 320) => { const s = W < 390, f = SH.frame({ w: W, h: s ? 568 : 844, dpr: 2, safe: s ? 0 : 34 }, s ? { contentTop: 64, actionTop: 24, actionRight: 94 } : { contentTop: 91, actionTop: 51, actionRight: 94 }), z = SH.stem(q, '', f); return SH.area(f, Math.ceil(q.length * z.fs / (W - f.side * 2)) * z.lh, kind); };
const flat = (s) => s.replace(/\s/g, '');

/* ---------- 分类 ---------- */
const model = (x, look, W, down) => { const a = area('sorting', x.q, W), k = T.kits.sorting(x); let t = 1; a.top += down || 0; const m = SM.createModel({ data: C.question(k.kit, look, {}), area: a, look, face: 'x', measure, reduced: true, now: () => t, emit() {} }); return { m, a, k, adv(s) { for (let i = 0; i < s * 60; i += 1) { t += 1 / 60; m.step(1 / 60, t); } } }; };
// 每行字占的框，页面像素：[左, 上, 右, 下, 属于哪条]
const boxes = (L) => L.rows.flatMap((r) => r.L.map((s, i) => { const w = measure(`${L.s}px`, s), y = r.y0 + (i + 0.5) * L.s * (L.lh || 1.4); return [r.cx - r.w / 2 + r.off, y - L.s * 0.47, r.cx - r.w / 2 + r.off + w, y + L.s * 0.47, r]; }));
/** 末世的裂缝（和着色器里一样的噪声）切到了几个字的点。soft = {jag, slip} */
function sliced(G, soft) {
  const { L } = G, oy = L.top - 16, H = Math.ceil(L.bot - oy + 34), F = SL.makeField(L.W, H), D = 2;
  SL.fillField(G, F, oy, false);
  U.noise();
  const near = (x, y) => { const k = (Math.floor(((y - oy) * D) / 4) * F.gw + Math.floor((x * D) / 4)) * 4; return (F.near[k + 3] ? 1 : -1) * Math.min(90, F.dist[k / 4]); };
  const ed = (x, y) => { const q = [x * D, (y - oy) * D]; return ((Math.abs(U.fb(q[0] * 0.55, q[1] * 0.55) - 0.5) - 0.12) * 34 + (U.fb(q[0] * 1.9, q[1] * 1.9) - 0.5) * 9) * soft.jag; };
  let bad = 0;
  boxes(L).forEach(([x0, y0, x1, y1, r]) => {
    for (let x = x0; x <= x1; x += 2) for (let y = y0; y <= y1; y += 2) {
      const s = near(x, y) + ed(x, y), other = near(x - 10, y + 7 * soft.slip) + ed(x - 10, y + 7 * soft.slip);   // 右半边盖过来
      if (r.side > 0 ? s > -5 || other > -1 : s < 5) bad += 1;
    }
  });
  return bad;
}

test('1 末世单行条目：横着的裂缝和灌的金都不碰上下两行字', () => {
  let was = 0;
  // 纹理跟着位置走：六到九条、纸放高放低都量一遍
  [6, 7, 8, 9].forEach((n) => [0, 8, 16, 24, 32, 40].forEach((down) => {
    const r = model({ ...T.LINES, items: T.LINES.items.concat('掉了漆的纽扣').slice(0, n), put: T.LINES.put.concat(0).slice(0, n) }, 'survival', 320, down);
    r.m.G.L.rows.forEach((_, i) => { r.m.tap(i); if (i % 2) r.m.tap(i); });
    r.adv(1);
    const { G } = r.m, soft = SL.calm(G.L.gap, G.L.s, G.L.lh, 'survival'), at = `${n} 条 低 ${down} 空当 ${G.L.gap} 字号 ${G.L.s}`;
    A.deepEqual(G.L.rows.map((q) => q.side), G.L.rows.map((_, i) => (i % 2 ? -1 : 1)));
    A.ok(G.L.gap >= 20 || (G.L.s <= 12.5 && G.L.gap >= 15), `${at}：该先减字号`);
    A.ok(G.L.s >= 12);
    A.equal(sliced(G, soft), 0, `切到字：${at}`);
    G.L.rows.forEach((q, i) => { const d = i * (G.L.gap - 15.3); q.y0 -= d; q.y1 -= d; });   // 原来的最小空当，线贴着下一行走
    G.L.air = 5;
    was += sliced(G, { jag: 1, slip: 1 });
  }));
  A.ok(was > 0, '照原来的抖法要量得出切字，不然这条测试没用');
});
test('2 六条长句：空当守住 20，放不下就露半条，底边渐隐；字不出纸', () => {
  ['stardust', 'paper', 'survival', 'cyber'].forEach((look) => {
    const { m, a } = model(T.SIX, look);
    const { L } = m.G;
    A.equal(L.rows.length, 6);
    L.rows.forEach((r, i) => { A.equal(flat(r.L.join('')), flat(T.SIX.items[i])); A.ok(r.cx - r.w / 2 > L.sl + 8 && r.cx + r.w / 2 < L.sr - 8); if (i) A.ok(r.y0 - L.rows[i - 1].y1 >= 20 - 1e-6); });
    A.ok(L.s >= 12 && L.s <= 14);
    const fold = Math.min(a.h, a.bottom + 14);
    if (L.bot > fold) { A.equal(L.fold, fold); A.ok(L.rows.some((r) => fold > r.y0 + (r.y1 - r.y0) * 0.45 && fold < r.y1), '底边没有切在半条上'); } else A.equal(L.fold, 0);
  });
});
test('2 390 宽还是照网页排', () => {
  const { m } = model(T.LINES, 'survival', 390);
  A.equal(m.G.L.air, undefined);
  A.equal(m.G.L.fold, undefined);
});

/* ---------- 连线 ---------- */
const g = { font: '', measureText(t) { return { width: measure(this.font, t) }; } };
const board = (x, mat, W) => { const a = area('match', x.q, W), n = Math.max(x.left.length, x.right.length), all = x.left.concat(x.right), e = MM.layout(n, a.w, 30, a.bottom - a.top + 30), L = MT.split(g, all, x.left.length, mat, Object.assign({ lw: e.half, rw: e.half }, e), a.w, 'x'), F = MT.setType(g, all, mat, L.half, L.H, 'x', { N: x.left.length, lw: L.lw, rw: L.rw, small: a.w < 390 }); return { a, L, F, all, low: a.top + L.y - 30 + (n - 0.5) * L.H + F.l[all.length - 1].length * F.lh / 2 }; };
test('5 底下不到 46 像素，宠物缩到一半多一点贴着右下角，话跟着缩；够高就照网页 0.9', () => {
  const tight = pet.spot({ h: 568 }, { low: 523 }), free = pet.spot({ h: 568 }, { low: 522 });
  A.equal(tight.by, 0.54); A.equal(tight.bottom, 0); A.ok(tight.bub.right > 4);
  A.equal(free.by, 0.9); A.equal(pet.spot({ h: 568 }, null).by, 0.9);
  const b = board(T.MATCH6, 'paper');
  A.equal(pet.spot(b.a, { low: b.low }).by === 0.54, b.a.h - b.low < 46);
});
test('7 城市灯牌，两种宽：字框都在灯管里，离右边框至少 6 像素', () => {
  [320, 390].forEach((W) => [T.MATCH, T.MATCH6].forEach((x) => {
    const { L, F, all } = board(x, 'cyber', W), N = x.left.length;
    F.l.forEach((a, i) => a.forEach((s) => {
      const w = measure(`${F.z}px`, s), x0 = i < N ? F.pad : 19, end = (i < N ? L.lw : L.rw) - 9;      // 灯管的里沿离边 9 像素；右边那条的左灯管在 16
      A.ok(x0 >= (i < N ? 9 : 16), '行首探出去了');
      A.ok(end - (x0 + w) >= 6 - 0.7, `${W} 「${s}」离右边框 ${end - x0 - w}`);
    }));
    F.l.forEach((a, i) => { A.equal(flat(a.join('')), flat(all[i])); A.ok(a.length * F.lh <= L.H - 18, `${W} 高出去了`); });
  }));
});

/* ---------- 剧情 ---------- */
/** 把 q-story/index.js 当普通对象跑起来，画布给不出来，直接走能滑的普通文字 */
function storyPage(W, data) {
  let def = null;
  const was = [global.Component, global.Behavior];
  global.Component = (d) => { def = d; };
  global.Behavior = (d) => d;
  delete require.cache[require.resolve(P + 'q-story/index.js')];
  require(P + 'q-story/index.js');
  [global.Component, global.Behavior] = was;
  const area = { w: W, h: 568, top: 68, bottom: 552, dpr: 2 }, into = [], sent = [];
  const p = Object.assign({ data: JSON.parse(JSON.stringify(def.data)), properties: { show: true, look: 'survival', pal: 'default', reduced: false, area, data, receipt: { seq: 0, fail: 0 }, phase: 'play' }, setData(d, fn) { Object.assign(this.data, d); if (d.into) into.push(d.into); if (fn) fn(); }, triggerEvent(n, d) { sent.push([n, d]); }, fireFeel() {}, createSelectorQuery() { const q = { select: () => q, fields: () => q, node: () => q, exec: (f) => f && f([null]) }; return q; } }, def.methods);
  p.ready = true; p.path = [];
  return { p, area, into, sent };
}
const ask = (k, hints) => ({ q: k.title, body: k.body, stepId: k.stepId, hints: hints || [], options: k.options.map((x) => ({ id: x.id, label: x.t })) });
const tick = () => new Promise((r) => { setTimeout(r, 20); });
test('11 正文一屏放不下：从「返回」下面滑起，上一步那句还在，提示来了滑过去', async () => {
  const { p, area, into, sent } = storyPage(320, ask(T.STORY.b));
  p.sync(); await tick();
  A.equal(p.data.plain, true);
  const px = (k) => Number(new RegExp(`(?:^|;)${k}:([\\d.]+)px`).exec(p.data.win)[1]);
  A.equal(px('top'), area.top);
  A.ok(px('top') + px('height') <= area.h);
  p.properties.data = ask(T.STORY.b, [T.HINT]); p.sync();
  A.equal(flat(p.data.hint), flat(T.HINT));
  A.equal(into.pop(), 'qst-hint');
  const pick = { currentTarget: { dataset: { i: 1 } } };
  p.onPick(pick); p.onPick(pick);
  A.deepEqual(sent.filter((x) => x[0] === 'answer'), [['answer', { answer: { index: 1 } }]]);
  A.equal(p.path[0].text, T.STORY.b.options[1].t, '交给故事的那句不能带着换行');
  p.properties.data = ask({ ...T.STORY.b, stepId: 'b2' }, [T.HINT]); p.properties.receipt = { seq: 1, fail: 0 }; p.sync();
  A.equal(flat(p.data.step.prev), flat(T.STORY.b.options[1].t));
  A.equal(p.data.hint, '', '上一步的提示不带过来');
  A.equal(into.pop(), 'qst-top');
  const css = require('node:fs').readFileSync(require.resolve(P + 'q-story/index.wxss'), 'utf8');
  A.match(/\.qst__plain \{[^}]*\}/.exec(css)[0], /mask-image: linear-gradient\(#000 90%, transparent\)/);
  A.ok(Number(/([\d.]+)px$/.exec(/padding:([^;]*)/.exec(p.data.ink)[1])[1]) >= (area.h - area.top) * 0.1, '滑到底时最后一句要在渐隐的上面');
});
