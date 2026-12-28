'use strict';
// 七种题 × 四套，只用手势走一遍（拖、划、写、压、点画面上看得见的东西），一下读屏按钮都不碰。真外壳、真题组件、假时钟。
// 手的路线照 m5-0/walk.js 的 ROUTE：从题组件自己的 model 里读东西在哪。走完 = 回复读出来了，点「继续」以后发 done。
const test = require('node:test'), assert = require('node:assert/strict');
const { ready, KITS } = require('../feel/phone.js');
const TAU = Math.PI * 2;
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
async function drag(P, pts, step) { P.down(pts[0]); await P.go(32); for (const p of pts) { P.move(p); await P.go(step || 16); } P.up(pts[pts.length - 1]); await P.go(200); }
const through = (L, n) => L.slice(1).flatMap((p, i) => line(L[i], p, n || 8));
// 回执：交一次回一次
async function wait(P, ms) { for (let t = 0; t < ms; t += 100) { await P.go(100); const a = P.asked(); if (a && a !== P.seenAsk) { P.seenAsk = a; await P.go(300); P.judge(); } } }

const DO = {
  async choice(P) {   // 竹简：从两头把别的句子压过去，只剩要的那句（第 3 句）
    const m = P.kid().m, q = () => m.g.rows, n = q().length, i = 2, len = (a, b) => { let d = 5; for (let j = a; j < b; j += 1) d += q()[j].H - 11; return d; };
    if (i > 0) { const y = q()[0].y0 + 14; await drag(P, line([230, y], [230, y + len(0, i)], 30), 24); }
    if (i < n - 1) { const y = q()[n - 1].y0 + q()[n - 1].H - 14; await drag(P, line([160, y], [160, y - len(i + 1, n)], 30), 24); }
  },
  async 'choice-dot'(P) {   // 圆点：把要的那个圆拨到最底下松手
    const g = P.kid().scene.g, q = g.o[0], need = g.need(q);
    await drag(P, Array.from({ length: 25 }, (_, s) => { const a = q.a0 + need * s / 24 * 1.02; return [195 + Math.cos(a) * g.RH, g.C + Math.sin(a) * g.RH]; }), 24);
  },
  async image(P) {   // 圈住第 3 张
    const k = P.kid(), r = k.r.m.g.R[2], top = k.top || 0;
    await drag(P, Array.from({ length: 61 }, (_, j) => { const a = -2.2 + j / 60 * TAU, c = Math.cos(a), s = Math.sin(a), X = Math.sign(c) * Math.abs(c) ** 0.66 * (r.w + 11), Y = Math.sign(s) * Math.abs(s) ** 0.66 * (r.h + 11), co = Math.cos(r.a || 0), si = Math.sin(r.a || 0); return [r.x + X * co - Y * si, r.y + top + X * si + Y * co]; }), 20);
  },
  async spell(P) {   // 字块点（或拖）进空里，再在匾上来回擦
    const y = P.kid().play;
    const tile = (c) => y.model.tiles.findIndex((b) => b.t === c && !b.v);
    for (const c of ['渡', '口']) { const k = tile(c); P.down([60, 600], { k }); await P.go(32); P.up([60, 600]); await P.go(700); }   // 字块是看得见的，点一下放进空里
    const { B } = y.state(), D = B.RW / B.W, cells = y.model.vs.map((v) => ({ x: B.x + v.x / D, y: B.y + v.y / D, w: B.cw / D, h: B.ch / D }));
    const pts = cells.flatMap((c) => Array.from({ length: 7 }, (_, j) => [c.x + c.w * (j % 2 ? 0.97 : 0.03), c.y + c.h * (0.04 + 0.92 * j / 6)]));
    await drag(P, through(pts, 10), 16);
  },
  async order(P) {   // 把条拖到位，拿工具从头捋到底
    const game = P.kid().game, L = game.layout, g = game.model.g, mid = (s) => L.top + L.h * (s + 0.5);
    for (let k = 0; k < 4; k += 1) { const s = game.model.order().indexOf('a' + (k + 1)); if (s !== k) await drag(P, line([250, mid(s)], [258, mid(k)], 20), 24); await P.go(400); }
    const t = g.tool; await drag(P, line([t.x, t.y - 6], [t.x, g.end + 40], 60), 25);
  },
  async sorting(P) {   // 按住线头从每句旁边绕过去，松手不交；点「确认」才交，错的一轮接着划
    for (let round = 0; round < 6 && P.s._m.view().ph !== 'read'; round += 1) {
      const e = P.kid()._e; if (!e) return; const G = e.model.G; for (let k = 0; k < 60 && G.demo; k += 1) await P.go(100);
      if (G.ph !== 'draw') { await P.go(1500); continue; }
      const right = (id) => (KITS.sorting.answer.placement[id] === ['b1', 'b2', 'b3'][G.round] ? 1 : -1), at = (p) => [p[0], p[1] - G.scroll];
      const pts = [at(G.dot)];
      G.L.rows.forEach((r, i) => { if (i < G.lock) return; const x = r.cx + right(r.id) * (r.w / 2 + 25); pts.push(at([x, r.y0 - 4]), at([x, r.y1 + 4])); });
      pts.push([pts[pts.length - 1][0], G.L.rows[G.L.rows.length - 1].y1 + 60 - G.scroll]);
      const was = P.seenAsk; await drag(P, through(pts, 10), 16); await wait(P, 1500);
      assert.equal(P.seenAsk, was, '松手就交了');
      P.s.onGo(); await wait(P, 5000);
    }
  },
  async match(P) {   // 右边那条拖到对的那一行，往左碰上
    const k = P.kid(), m = k.r.m, H = k.r.H, top = k.top + k.r.y;
    for (let i = 0; i < 4; i += 1) {
      const z = m.g.S[i], x = m.g.ox + 330, y = top + (z.slot + 0.5) * H, to = top + (i + 0.5) * H;
      await drag(P, [...line([x, y], [x, to], 16), ...line([x, to], [x - z.x - 40, to], 16)], 24); await wait(P, 2600);
    }
  },
  async story(P) {   // 顺着第二句描过去
    const z = P.kid().m.z, m = z.m, r = m.o[1];
    for (const l of r.lines) await drag(P, line([l.x + 4, l.y + r.lh / 2], [l.x + l.w + 8, l.y + r.lh / 2], 40), 24);
  },
};
const KINDS = { choice: ['paper', 'cyber'], 'choice-dot': ['stardust', 'survival'], image: ['paper', 'stardust', 'survival', 'cyber'], spell: ['paper', 'stardust', 'survival', 'cyber'], order: ['paper', 'stardust', 'survival', 'cyber'], sorting: ['paper', 'stardust', 'survival', 'cyber'], match: ['paper', 'stardust', 'survival', 'cyber'], story: ['paper', 'stardust', 'survival', 'cyber'] };
// 选择题竹简（纸本、城市）和圆点（星尘、末世）是同一种题的两副样子，合起来正好四套：七种题 × 四套 = 28 格

for (const [name, looks] of Object.entries(KINDS)) for (const look of looks) {
  test(`手势走完：${name} ${look}`, async () => {
    const P = await ready(name, look, 16, name === 'sorting' ? { modern: true } : null);
    try {
      await DO[name](P); await wait(P, 4000);
      if (name === 'story' && !P.done) { P.kit = { ...P.kit, version: 2, ended: true, title: '', body: '她来了。' }; P.s.setProps(P.props()); }
      await wait(P, 9000);
      assert.equal(P.s._m.view().ph, 'read', `停在 ${P.s._m.view().ph}`);
      P.s.onNext(); await P.go(3000); P.s.setProps(P.props()); await P.go(1000);
      assert.ok(P.acts.some((a) => a[1].type === 'done' || a[1].type === 'next') || P.done || P.s._m.view().ph === 'fly' || P.s._m.view().ph === 'closed', '点了继续没走');
    } finally { P.free(); }
  });
}
