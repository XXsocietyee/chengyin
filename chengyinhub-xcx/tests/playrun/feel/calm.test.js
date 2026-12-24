'use strict';
// 减弱动态时答错那一刻，和网页一样：node --test chengyinhub-xcx/tests/playrun/feel/calm.test.js ；加 SAY=1 打出毫秒数
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { phone, KITS } = require('./phone.js'), { XCX } = require('../m5-0/load.js');
const say = (...a) => { if (process.env.SAY) console.log(...a); };

test('那排心到点就没：减弱动态时不留淡出的过渡', () => {
  const css = fs.readFileSync(path.join(XCX, 'pages/playrun/components/run-feel/index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), rule = (s) => { const m = css.split('}').map((r) => r.split('{')).find((r) => r[0].trim() === s); return m ? m[1] : ''; };
  assert.match(rule('.rf__row'), /transition:\s*opacity \.3s/, '动效开着时照旧淡出'); assert.match(rule('.rf--reduced .rf__row'), /transition:\s*none/);
});

/** 真的外壳和真的分类：划一条线，挑一条放错，拉到「错」，数宠物和那句话各过多久来 */
async function wrong(look, reduced) {
  const P = phone(16); try {
    P.open('sorting', null, look); const props = P.props; P.props = () => Object.assign(props(), { reduced }); P.s.setProps(P.props());
    for (let i = 0; i < 80 && !P.s.data.kind; i += 1) await P.go(50); await P.go(3600);
    const m = P.kid()._e.model, key = KITS.sorting.answer.placement, n = m.G.L.rows.length; m.G.L.rows.forEach((r, i) => { const want = key[r.id] === 'b1' ? 1 : -1; if (!r.side) m.tap(i); if (m.G.L.rows[i].side !== (i === n - 1 ? -want : want)) m.tap(i); }); await P.go(600);
    const pet = P.s.selectComponent('.qs__pet'), bad = pet.bad; let came = null, words = null, back = null; pet.bad = (a) => { if (came == null) came = [P.now(), a]; return bad(a); };
    m.tap(-1); for (let i = 0; i < 400 && !P.asked(); i += 1) await P.go(16); assert.ok(P.asked(), '没交上去'); P.judge();
    const miss = () => P.feels.find((f) => f[1] === 'wrong'); for (let i = 0; i < 400 && !miss(); i += 1) await P.go(8); assert.ok(miss(), '没演出「错」'); const t0 = miss()[0];
    for (let i = 0; i < 400 && (came == null || words == null || back == null); i += 1) { if (words == null && P.s.data.st.msg) words = P.now() - t0; if (back == null && m.G.ph !== 'held') back = P.now() - t0; await P.go(8); }
    const r = { pet: came && came[0] - t0, words, back, spot: came && came[1].bottom, bot: m.G.L.bot }; say(look, reduced ? '减弱动态' : '动效开着', JSON.stringify(r)); return r;
  } finally { P.free(); }
}
for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  test(`分类 ${look} 减弱动态：「错」那一帧宠物就来，站的地方和动效开着时一样`, async () => { const a = await wrong(look, true), b = await wrong(look, false); assert.ok(a.pet <= 34, `晚了 ${a.pet} 毫秒`); assert.strictEqual(a.spot, b.spot); assert.ok(Math.abs(b.pet - 1710) <= 40, `动效开着 ${b.pet}`); });
  test(`分类 ${look} 减弱动态：东西 0.1 秒回去，那句话照网页等半秒`, async () => { const a = await wrong(look, true), b = await wrong(look, false); assert.ok(a.back <= 140, `${a.back}`); assert.ok(Math.abs(a.words - 500) <= 34, `${a.words}`); assert.ok(Math.abs(b.words - 500) <= 34, `动效开着 ${b.words}`); });
}
