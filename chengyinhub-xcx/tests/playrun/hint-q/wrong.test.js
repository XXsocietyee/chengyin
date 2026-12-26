'use strict';
// 答错以后停稳了还看得出错在哪：连线错的那一对淡着、选字错的那个字淡着、竹简那条换成一句话、圆点那颗没了、选图那张留着痕迹、排序错的缝裂着、分类停在错的那条前面。真外壳、真题组件、假画布。
const test = require('node:test'), A = require('node:assert/strict');
const { ready } = require('../feel/phone.js'), { model, touch } = require('./hands.js');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], go = async (name, look, act, see) => { const P = await ready(name, look); try { await act(P, model(P)); await P.go(1500); P.judge(); await P.go(3000); await see(P, model(P)); } finally { P.free(); } };
for (const look of LOOKS) {
  test(`连线 ${look}：错的那条淡着，别的不淡；再碰就亮回来`, () => go('match', look, async (P, m) => { m.tap(0); await P.go(300); m.tapLeft(1); }, async (P, m) => {
    A.deepEqual(m.g.S.map((s) => s.al < 0.6), [true, false, false, false]); A.equal(m.g.S[0].slot, 1, '停在刚才配的那一行'); m.tap(2); P.kid().r.kick(); await P.go(900); A.ok(m.g.S.every((s) => s.al === 1));
  }));
  test(`选字 ${look}：判错以后字都回到下面，缺口不留淡影；再放照常`, () => go('spell', look, async (P, m) => { for (const c of ['渡', '头']) { m.tiles.tap(m.model.tiles.findIndex((b) => b.t === c), true); await P.go(900); } }, async (P, m) => {
    const pale = () => P.kid().data.gaps.map((g) => /opacity:\.62/.test(g.style)); A.deepEqual(m.model.picks(), {}, '业主 12-26'); A.deepEqual(pale(), [false, false]); m.tiles.tap(m.model.tiles.findIndex((b) => b.t === '口'), true); touch(P); await P.go(200); A.deepEqual(pale(), [false, false]);
  }));
  test(`选择、选图、排序、分类 ${look}：本来就看得出，守着`, async () => {
    await go('choice', look, async (P, m) => { m.choose(0); if (P.kid().kick) P.kid().kick(); if (P.kid().scene) P.kid().scene.choose(0); }, async (P, m) => { if (m.g) A.deepEqual(m.g.rows.map((q) => q.fail), [1, 0, 0, 0]); else A.equal(m.o.filter((q) => q.dead).length <= 1, true); });
    await go('image', look, async (P, m) => { m.choose(0); }, async (P, m) => { A.deepEqual(m.g.bad.map((v) => v > 0), [true, false, false, false]); });
    await go('order', look, async (P) => { P.kid().onRun(); }, async (P, m) => { A.ok(Object.keys(m.g.fault).length > 0); });
    await go('sorting', look, async (P, m) => { m.G.L.rows.forEach((r, i) => m.tap(i)); await P.go(700); m.tap(-1); }, async (P, m) => { A.ok(m.G.L.rows.some((r) => r.scar) && m.G.ph === 'draw'); });
  });
}
