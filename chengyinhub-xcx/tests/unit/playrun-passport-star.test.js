'use strict';
// 星尘、城市两本自己的数和算式：几点到哪、清点怎么摆、道具和骰子在不在页里。画出来像不像在 artifacts-passport/b 里比
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../subpackagePass/run-passport');
const S = require(path.join(DIR, 'stardust.js'));
const M = require(path.join(DIR, 'stardust-move.js'));
const B = require(path.join(DIR, 'stardust-bag.js'));
const { LATHE, ground } = require(path.join(DIR, 'stardust-gl.js'));
const { FS, VS, DESK, GROUND } = require(path.join(DIR, 'stardust-fs.js'));
const { measure, fit, LIFT, FOOT, pacer } = require(path.join(DIR, 'kit.js'));
const T = require(path.join(DIR, 'times.js'));

const Z = measure(390, 844);
const trip = { route: '最后一件失物', done: 8, km: '1.5', dice: [{ n: 12 }, { n: 20 }, { n: 17 }] };
const image = { width: 400, height: 300 };
const eight = Array.from({ length: 8 }, (_, i) => ({ name: `第${i + 1}处`, image }));

test('掀开：从合着到摊开只掀一次，落平以后不再动，照片先后贴上', () => {
  assert.equal(S.opening(0).a, 180);
  const end = S.opening(2400);
  assert.deepEqual([end.a, end.v, end.up], [LIFT, 1, 0]);
  assert.ok(end.cards.every((c) => c[4] === 1 && Math.abs(c[2]) < 1e-9), '三样都贴平了');
  const mid = S.opening(1500).cards;
  assert.ok(mid[0][4] > 0 && mid[1][4] === 0);
  assert.equal(end.inked, 0, '章还没盖');
});

test('飞进来：从镜头边外面进来，一路往下，碰到桌面那一刻正好到底，只在桌面上弹一下', () => {
  const at = Array.from({ length: 54 }, (_, i) => M.drop(i * 20)), F = fit(Z, FOOT);
  assert.ok(at[0][1] + F.shut[1] + Z.H < -Z.sh / 2, '一开始整本都在屏幕上边外面');
  assert.ok(at.every((q, i) => !i || q[3] <= at[i - 1][3]), '只往下，不回头');
  assert.ok(at.slice(5, 40).every((q, i) => q[3] < at[i + 4][3]), '中间不停住');
  assert.ok(Math.abs(M.drop(T.pass.land)[3]) < 1e-9);
  assert.ok(M.drop(T.pass.land + 45)[3] > 4);
  assert.ok([0, 1, 3, 4].every((i) => Math.abs(M.drop(T.pass.open[0])[i]) < 1e-9));
});

test('盖章：没碰到纸不出印，碰到那一刻印模贴着纸、箔最亮；用的是表里星尘自己的两拍', () => {
  const { hit, gone } = T.press.look.stardust;
  assert.notEqual(hit, T.press.hit);
  assert.equal(S.pressing(hit - 1).inked, 0);
  const p = S.pressing(hit);
  assert.deepEqual([p.inked, p.flash, p.tool.h, p.tool.x], [1, 1, 1, 0]);
  assert.equal(S.pressing(gone + 1).tool, null);
  assert.deepEqual(S.cues().press, [[hit, 'slam']]);
  const was = T.press.look;
  delete T.press.look;
  try { assert.deepEqual([S.pressing(T.press.hit - 1).inked, S.pressing(T.press.hit).inked], [0, 1]); } finally { T.press.look = was; }
});

test('连翻：六张一张不少，前面几张露出来的都是盖着章的，最后停在路和照片那一页', () => {
  const { flip, rest } = T.pass, n = flip.length, end = flip[n - 1][0] + flip[n - 1][1];
  assert.equal(S.passing(flip[0][0], Z.H).low, -n);
  const seen = new Set();
  for (let t = flip[0][0]; t < end; t += 10) {
    const p = S.passing(t, Z.H);
    p.leaves.forEach((q) => { assert.ok(q.i >= -n && q.i < 0 && q.t > -30 && q.t < 200); seen.add(q.i); });
    assert.ok(p.cards.every((c) => c[4] === 0), '翻着的时候照片还没来');
    assert.ok(p.leaves.filter((q) => q.rest).length <= 1);
  }
  assert.equal(seen.size, n);
  const p = S.passing(end, Z.H);
  assert.deepEqual([p.leaves, p.low, p.v, p.a], [undefined, undefined, 1, LIFT]);
  assert.ok(S.passing(rest[1], Z.H).cards.every((c) => c[4] === 1));
  assert.deepEqual(S.passing(T.pass.ms, Z.H), S.passing(rest[1], Z.H), '等盖章的时候书不动');
});

test('再翻三张：第一张带着刚盖的印翻过去，翻完停在清点', () => {
  const { flip, turn } = T.tally;
  assert.equal(M.riffle(flip[0][0] + 100, flip, 0, Z.H).leaves[0].i, 0);
  const end = M.riffle(turn[1], flip, 0, Z.H);
  assert.deepEqual([end.low, end.leaves.length, end.leaves[0].rest], [3, 1, true]);
  assert.ok(Math.abs(end.leaves[0].t - M.FLAT) < 1e-9);
});

test('桌面：落下以后才荡开，盖到底以后才扬尘；钟由外面给，减弱动态时不动', () => {
  const { land } = T.pass, { shut } = T.home;
  assert.deepEqual(S.desk('pass', land, land, false), [-1, -1, land / 1e3, 1]);
  assert.ok(S.desk('pass', land + 100, 0, false)[0] > 0 && S.desk('home', shut, 0, false)[1] === -1 && S.desk('home', shut + 100, 0, false)[1] > 0);
  assert.deepEqual(S.desk('press', 0, 9e3, true).slice(2), [0, 0]);
});

test('底下给按钮留了地方：小屏摊开以后，书的下沿在按钮上面', () => {
  for (const [w, h] of [[390, 844], [320, 568], [430, 932]]) {
    const z = measure(w, h), F = fit(z, FOOT), k = fit(z);
    assert.ok(F.s <= k.s);
    const { pose } = require(path.join(DIR, 'kit.js')), y = pose(1, 0, z).go([0, z.H + z.E, -13], F.s)[1] + F.open[1] + h / 2;
    assert.ok(y <= h - 84, `${w} ${y}`);
  }
});

test('合上：封面盖到底，书最后停在票的后面', () => {
  for (const [w, h] of [[390, 844], [320, 568]]) {
    const z = measure(w, h), F = fit(z), k = M.ticket(w, h);
    assert.equal(S.closing(0, z, F).a, LIFT);
    assert.ok(Math.abs(S.closing(T.home.shut, z, F).a - 180) < 1e-9);
    const e = S.closing(T.home.go[1], z, F);
    assert.ok(Math.abs(F.shut[0] + e.mv.x) < w / 2 && F.shut[1] + e.mv.y + h / 2 > k.y && F.shut[1] + e.mv.y + h / 2 < k.y + k.h);
    assert.equal(e.dark, undefined, '桌面不先暗下去，直接化成票夹的底');
  }
});

test('同一个时刻算出来一模一样，可以倒着拨', () => {
  const one = (t) => JSON.stringify([S.opening(t), S.passing(t * 2, Z.H), M.riffle(t, T.tally.flip, 0, Z.H), S.pressing(t), M.drop(t), S.closing(t, Z, fit(Z))]);
  const a = [100, 700, 1500].map(one);
  assert.deepEqual([1500, 700, 100].map(one).reverse(), a);
});

const inside = (q) => q.x >= 0 && q.y >= 0 && q.x + q.w <= Z.W + 1e-6 && q.y + q.h <= Z.H + 1e-6;
test('清点：东西都在页里，一样样先后落，在结束前落完', () => {
  const { list } = B.layout({ trip, stops: eight, clues: ['带子走到头，又自己倒了回去'], items: [{ image }, { image }] }, Z, 7);
  assert.equal(list.length, 1 + 3 + 2, '背包有东西就不再放站点图');
  assert.ok(list.every(inside));
  assert.ok(list.every((q, i) => !i || q.at >= list[i - 1].at));
  assert.ok(list[list.length - 1].at + 270 + T.tally.items[0] - B.FROM <= T.tally.items[1]);
  assert.equal(new Set(list.map((q) => q.id)).size, list.length);
});

test('清点：没有的不占位子，剩下的自己占满', () => {
  const ids = (o) => B.layout({ trip, stops: [], ...o }, Z, 7).list.map((q) => q.id);
  assert.deepEqual(ids({}), ['die-0', 'die-1', 'die-2']);
  assert.deepEqual(ids({ stops: [{ image }, { image: null }, { image }] }).slice(0, 2), ['stop-0', 'stop-1']);
  assert.deepEqual(B.layout({ trip: { ...trip, dice: [] }, stops: [] }, Z, 7).list, []);
  const few = B.layout({ trip, stops: eight.slice(0, 2) }, Z, 7).list[0], many = B.layout({ trip, stops: eight }, Z, 7).list[0];
  assert.ok(few.w > many.w);
});

test('数着的那行字：站数从 1 数到头，公里跟着涨，没有公里就只数站', () => {
  const { title } = B.layout({ trip, stops: eight }, Z, 7);
  assert.equal(title(0), '');
  assert.match(title(B.FROM), /^走过 1 站.0\.2 公里$/);
  assert.match(title(B.FROM + 600), /^走过 8 站.1\.5 公里$/);
  assert.equal(title(B.TILL + 160), '');
  assert.equal(B.layout({ trip: { ...trip, km: '' }, stops: eight }, Z, 7).title(B.FROM), '走过 1 站');
});

test('线索断行：一个字不丢，标点不站在行首', () => {
  for (const t of ['带子走到头，又自己倒了回去', '那天她早来了一个钟头。后来再也没有人告诉她，带子到了。', '对岸']) {
    const { L } = B.setClue(t, 200, 40, Z.W);
    assert.equal(L.join(''), t);
    assert.ok(L.every((s) => !/^[，。！？；、]/.test(s)));
  }
});

test('着色器：一次最多用两张贴图，用到的变量在手机的下限以内', () => {
  for (const [k, src] of [...Object.entries(FS), ...Object.entries(DESK)]) {
    assert.equal((src.match(/uniform sampler2D/g) || []).length <= 2, true, k);
    const n = [...(VS + src).matchAll(/uniform (?:float|vec2|vec3|vec4|mat3) \w+(?:\[(\d)\])?/g)].reduce((s, m) => s + (/mat3/.test(m[0]) ? 3 : Number(m[1] || 1)), 0);
    assert.ok(n < 128, `${k} ${n}`);
  }
  assert.ok(LATHE.filter((q) => q[2]).length < 20, '整片的层数少，才不会一格画好几遍屏幕');
});

test('桌面那张网：屏幕上一点换回桌面，再照镜头投回来还是那一点', () => {
  const { pose } = require(path.join(DIR, 'kit.js')), F = fit(Z), P = pose(1, 0, Z), h = -13 * 1.7, H = ground(P.M, [195, 422, 1250, F.s], F.open);
  for (const [x, y] of [[-195, -422], [0, 0], [195, 422], [80, -300]]) {
    const [a, b, w] = [0, 1, 2].map((i) => H[i] * x + H[3 + i] * y + H[6 + i]), q = P.go([a / w, b / w, h], F.s);
    assert.ok(Math.abs(q[0] + F.open[0] - x) < .01 && Math.abs(q[1] + F.open[1] - y) < .01);
  }
  assert.ok(GROUND.includes('uH'));
});

test('回来的票：停在票夹现在那一页那张票的位置，大小一样，升上来不回头', () => {
  const css = require('node:fs').readFileSync(path.resolve(__dirname, '../../subpackageMember/signup/index.wxss'), 'utf8');
  assert.match(css, /\.wc, \.wm \{[^}]*left: 86\.5rpx; width: 577rpx; height: 865rpx/);
  assert.match(css, /top: max\(calc\(50vh - 414rpx\), 290rpx\)/);
  for (const [w, h] of [[390, 844], [320, 568]]) {
    const k = M.ticket(w, h), at = (t) => M.rising(t, w, h);
    assert.ok(Math.abs(k.w - 577 * w / 750) < 1e-9 && Math.abs(k.y - Math.max(h / 2 - 414 * w / 750, 290 * w / 750)) < 1e-9);
    assert.equal(at(T.home.rise[0]), null);
    const end = at(T.home.rise[1]);
    assert.deepEqual([end.x, end.y, end.w, end.h, end.r], [w / 2, k.y + k.h / 2, k.w, k.h, 0]);
    let y = Infinity;
    for (let t = T.home.rise[0] + 10; t <= T.home.ms; t += 20) { assert.ok(at(t).y <= y + 1e-9); y = at(t).y; }
    assert.equal(at(T.home.gone).wall, 1, '书没了的时候底已经全在');
  }
});

test('连着掉帧才轻一档，轻了不升回去；偶尔一格、切后台回来那一格不算', () => {
  let level = 0;
  const pace = pacer({ slow: 24, run: 8, most: 1, get: () => level, set: (n) => { level = n; } }), run = (n, ms) => { for (let i = 0; i < n; i += 1) pace(ms); };
  run(7, 40); pace(16); run(7, 40); pace(5000);
  assert.equal(level, 0);
  run(8, 40);
  assert.equal(level, 1);
  run(50, 40); run(200, 16);
  assert.equal(level, 1);
});

/* ---------- 城市 ---------- */
const C = require(path.join(DIR, 'city.js'));
const CB = require(path.join(DIR, 'city-bag.js'));
const CG = require(path.join(DIR, 'city-gl.js'));

test('城市：掀开接在落下后面，停住的时候章还没来', () => {
  assert.deepEqual([C.opening(0).q, C.opening(0).dy], [0, 0]);
  const p = C.opening(1);
  assert.ok(Math.abs(p.q - 1) < 1e-6 && p.tool === 0 && p.seal === 0);
  assert.ok(p.slip.every((v) => v === 0));
});

test('城市：碰到纸才有印，表上说章走了就真的走了，最后停在原来那个样子', () => {
  const { hit, gone, ms } = T.press;
  assert.equal(C.pressing(hit - 1).seal, 0);
  assert.equal(C.pressing(hit).seal, 1);
  assert.ok(C.pressing(gone - 40).tool > 0 && C.pressing(gone).tool === 0);
  assert.deepEqual(C.pressing(ms), { ...CG.rest, pop: undefined });
});

test('城市：清点的东西都在页里、都在结束前落完；没有的不占位子', () => {
  const full = CB.layout({ trip, stops: eight, clues: ['带子走到头，又自己倒了回去'], items: [{ image }, { image }] }, Z, 7);
  assert.deepEqual(full.list.map((q) => q.id), ['item-0', 'item-1', 'clue', 'die-0', 'die-1', 'die-2'], '有背包东西就放东西，不再放车票');
  assert.ok(full.list.every((q) => q.x >= -1 && q.x + q.w <= Z.W + 1 && q.y + q.h <= Z.H + 1));
  assert.ok(full.list.every((q) => q.at + 270 + T.tally.items[0] - CB.FROM <= T.tally.items[1]));
  const few = CB.layout({ trip, stops: [{ image }, { image }] }, Z, 7);
  assert.deepEqual(few.list.map((q) => q.id), ['stop-0', 'stop-1', 'die-0', 'die-1', 'die-2']);
  const said = ({ title }) => Array.from({ length: 200 }, (_, i) => title(i * 10)), a = said(full), b = said(few), c = said(CB.layout({ trip, stops: [], walk: eight }, Z, 7));
  assert.ok(a.includes('2 件道具') && a.includes('3 颗骰子') && !a.some((t) => /车票/.test(t)), '页上放的是东西，就数东西');
  assert.ok(b.some((t) => /^8 张车票.1\.5 公里$/.test(t)) && b.includes('3 颗骰子'), '站点图不全，也要把站数完再数别的'); assert.ok(c.some((t) => /^8 枚章.1\.5 公里$/.test(t)));
});

test('两本给出来的手感名字都认得，时刻都在自己那一段里', () => {
  const { TABLE } = require('../../pages/playrun/core/haptic.js');
  for (const cues of [S.cues(), C.cues()]) {
    for (const [name, list] of Object.entries(cues)) assert.ok(list.every(([t, feel]) => t >= 0 && t <= T[name].ms && (!TABLE || TABLE[feel])), name);
  }
});
