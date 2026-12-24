'use strict';
// 纸本照新定稿：飞进来、连翻六张、再翻三张、合上、回到现在这一页票夹。只查数，画面在 artifacts-passport/paper
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const need = (n) => require(path.resolve(__dirname, '../../pages/playrun/components/run-passport', n));
const T = need('times.js');
const { TOP } = need('print-gl.js');
const { uni, BG } = need('paper-bg.js');
const { drop } = need('stardust-move.js');
const { pacer } = need('kit.js');
const { riffle, unfold, N, END } = need('paper-flip.js');
const { visas, slot, rise } = need('paper-visa.js');
const paper = need('paper.js');
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} 不接近 ${b}`);
const H = 220, PASS = T.pass;

test('飞进来：从镜头边上来，越来越低，到点正好落平，之后不再动', () => {
  const a = drop(PASS.shade); assert.ok(a[0] > 300 && a[1] < -500 && a[3] >= 700);
  let h = Infinity; for (let t = PASS.shade; t <= PASS.land; t += 10) { const z = drop(t)[3]; assert.ok(z <= h + 1e-9, `${t}`); h = z; }
  drop(PASS.land).forEach((v) => near(v, 0));
  drop(PASS.open[0]).forEach((v) => near(v, 0, 1e-4));
});

test('连翻六张：一张接一张，先起的先到头，翻完停在照片那一页', () => {
  assert.equal(N, 6); assert.deepEqual(riffle(PASS.flip[0][0], PASS.flip, -N, H).leaves, []);
  let low = -N;
  for (let t = PASS.flip[0][0]; t <= END; t += 5) {
    const q = riffle(t, PASS.flip, -N, H); assert.ok(q.low >= low && q.low <= 0); low = q.low;
    q.leaves.forEach((l) => { assert.ok(l.i >= -N && l.i < 0 && Number.isFinite(l.k)); assert.ok(l.t > -40 && l.t < TOP + 40, `${t} ${l.t}`); });
    assert.ok(q.leaves.filter((l) => l.rest).length <= 1);
  }
  const z = riffle(END, PASS.flip, -N, H); assert.equal(z.low, 0); assert.deepEqual(z.leaves.map((l) => [l.i, l.rest]), [[-1, true]]); near(z.leaves[0].t, TOP);
});

test('最后一张落平的前后，书和镜头接得上，不跳', () => {
  const a = paper.at(END - 0.01, H), b = paper.at(END, H);
  for (const k of ['q', 'v', 'sweep', 'shine', 'rain']) near(a[k], b[k], 1e-3);
  assert.equal(b.leaves, undefined); assert.equal(a.got, 0);
});

test('照片落稳以前不露面；这一段演完，光带已经走出书外', () => {
  paper.at(END - 1, H).drop.forEach(([, on]) => assert.equal(on, 0));
  const z = paper.at(PASS.ms, H); assert.equal(z.flash, 9); assert.equal(z.dim, 0); z.drop.slice(0, 2).forEach(([up, on]) => { near(up, 0); assert.equal(on, 1); });
});

test('再往后翻三张，停在清点那一页，这时东西还没开始落', () => {
  const [a, b] = T.tally.turn; assert.deepEqual(paper.tally(a, H), {}); assert.equal(T.tally.flip.length, 3);
  assert.equal(paper.tally(b - 0.01, H).low, 3); assert.deepEqual(paper.tally(b, H).leaf, { t: TOP, k: 0 }); assert.ok(T.tally.items[0] >= b);
});

test('同一刻算两遍一样', () => { for (const t of [300, 1200, 2800, 4200]) assert.deepEqual(paper.at(t, H), paper.at(t, H)); assert.deepEqual(unfold(2800, (u) => ({ q: u, v: u, sweep: 0, shine: 0, rain: 0 }), H).leaves, riffle(2800, PASS.flip, -N, H).leaves); });

const names = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛'], trip = { done: 8, from: '甲', to: '辛', stops: names.map((name) => ({ name })) };
test('前面六页盖着走过的每一站，最后一站留给玩家自己盖', () => {
  const L = visas(trip, N, 7); assert.equal(L.length, N); assert.deepEqual([...new Set(L.flat().map((v) => v.stop))].sort(), names.slice(0, 7).sort());
  L.flat().forEach((v) => assert.ok(v.x > 0.2 && v.x < 0.8 && v.y > 0.35 && v.y < 0.65)); assert.deepEqual(visas(trip, N, 7), L);
});
test('没有站名写第几站，不编；一站都没走就是空白页', () => {
  const L = visas({ done: 3, from: '甲', to: '丙' }, N, 7).flat().map((v) => v.stop); assert.deepEqual([...new Set(L)].sort(), ['甲', '第 2 站'].sort());
  assert.ok(visas({ done: 0 }, N, 7).every((l) => !l.length));
});

test('升上来的票停在现在这一页票夹的位置，背景到那时才全亮', () => {
  const css = require('node:fs').readFileSync(path.resolve(__dirname, '../../subpackageMember/signup/index.wxss'), 'utf8');
  assert.match(css, /\.deck \{[^}]*top: max\(calc\(50vh - 414rpx\), 290rpx\); height: 865rpx/); assert.match(css, /\.wc, \.wm \{[^}]*left: 86\.5rpx; width: 577rpx; height: 865rpx/); assert.match(css, /gbg \{ filter: blur\(120rpx\) saturate\(1\.2\); transform: scale\(1\.15\)/);
  for (const [w, h] of [[390, 844], [320, 568]]) {
    const k = slot(w, h), a = rise(T.home.rise[0], h, k), z = rise(T.home.ms, h, k); assert.ok(k.y + a.y >= h); near(z.y, 0); near(z.rz, 0); near(z.s, 1); near(z.bg, 1); near(rise(T.home.gone, h, k).bg, 0);
    near(k.w, 577 * w / 750); near(k.y, Math.max(h / 2 - 414 * w / 750, 290 * w / 750));
  }
});

test('钟一段接一段，光不跳；减弱动态绒布不动', () => {
  assert.deepEqual(T.from, { pass: 0, press: T.pass.ms, tally: T.pass.ms + T.press.ms, home: T.pass.ms + T.press.ms + T.tally.ms });
  const Z = { sw: 390, sh: 844 }; assert.deepEqual(uni(Z, { clk: 2000 }).uBg, [-1, -1, 2, 1]); assert.deepEqual(uni(Z, { clk: 2000, still: 1 }).uBg.slice(2), [0, 0]);
});

test('掉帧才省：偶尔一帧慢不算，连着八帧才降一档，最多三档，不自己升回去', () => {
  let level = 0; const p = pacer({ slow: 24, run: 8, most: 3, get: () => level, set: (n) => { level = n; } }); for (let i = 0; i < 40; i += 1) assert.equal(p(i % 7 ? 16 : 40), 0);
  let v = 0; for (let i = 0; i < 8; i += 1) v = p(33); assert.equal(v, 1); for (let i = 0; i < 80; i += 1) v = p(33); assert.equal(v, 3); assert.equal(p(16), 3);
  assert.match(BG, /uBr\.z>\.5/); assert.match(BG, /uBr\.z<1\.5/); assert.match(BG, /uBr\.z>2\.5/);
});
