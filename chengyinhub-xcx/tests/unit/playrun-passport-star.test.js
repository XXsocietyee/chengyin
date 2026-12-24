'use strict';
// 星尘、城市两本自己的数和算式：几点到哪、清点怎么摆、道具和骰子在不在页里。画出来像不像在 artifacts-passport/b 里比
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../pages/playrun/components/run-passport');
const S = require(path.join(DIR, 'stardust.js'));
const M = require(path.join(DIR, 'stardust-move.js'));
const B = require(path.join(DIR, 'stardust-bag.js'));
const { LATHE } = require(path.join(DIR, 'stardust-gl.js'));
const { FS, VS } = require(path.join(DIR, 'stardust-fs.js'));
const { measure, fit, LIFT } = require(path.join(DIR, 'kit.js'));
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

test('落下：越落越快，碰到桌面那一刻正好到底，只在桌面上弹一下', () => {
  const h = [0, 200, 400, 600].map((t) => M.drop(t)[3]);
  assert.ok(h[0] - h[1] < h[1] - h[2] && h[1] - h[2] < h[2] - h[3]);
  assert.equal(M.drop(T.pass.land)[3], 0);
  assert.deepEqual(M.drop(T.pass.open[0]).slice(0, 2).map(Math.abs), [0, 0]);
});

test('盖章：没碰到纸不出印，碰到那一刻印模贴着纸、箔最亮；表里有星尘自己的两拍就用它', () => {
  const { hit, gone } = T.press;
  assert.equal(S.pressing(hit - 1).inked, 0);
  const p = S.pressing(hit);
  assert.deepEqual([p.inked, p.flash, p.tool.h, p.tool.x], [1, 1, 1, 0]);
  assert.equal(S.pressing(gone + 1).tool, null);
  const was = T.press.look;
  T.press.look = { stardust: { hit: hit + 60, gone: gone + 140 } };
  try {
    assert.deepEqual([S.pressing(hit).inked, S.pressing(hit + 60).inked], [0, 1]);
    assert.deepEqual(S.cues().press, [[hit + 60, 'slam']]);
  } finally { if (was) T.press.look = was; else delete T.press.look; }
});

test('合上：封面盖到底，书最后停在票的后面', () => {
  for (const [w, h] of [[390, 844], [320, 568]]) {
    const z = measure(w, h), F = fit(z), k = M.ticket(w, h);
    assert.equal(S.closing(0, z, F).a, LIFT);
    assert.ok(Math.abs(S.closing(T.home.shut, z, F).a - 180) < 1e-9);
    const e = S.closing(T.home.go[1], z, F);
    assert.ok(Math.abs(F.shut[0] + e.mv.x) < w / 2 && F.shut[1] + e.mv.y + h / 2 > k.y && F.shut[1] + e.mv.y + h / 2 < k.y + k.h);
    assert.equal(e.dark, 1);
  }
});

test('同一个时刻算出来一模一样，可以倒着拨', () => {
  const one = (t) => JSON.stringify([S.opening(t), S.pressing(t), M.drop(t), S.closing(t, Z, fit(Z))]);
  const a = [100, 700, 1500].map(one);
  assert.deepEqual([1500, 700, 100].map(one).reverse(), a);
});

const inside = (q) => q.x >= 0 && q.y >= 0 && q.x + q.w <= Z.W + 1e-6 && q.y + q.h <= Z.H + 1e-6;
test('清点：东西都在页里，一样样先后落，在结束前落完', () => {
  const { list } = B.layout({ trip, stops: eight, clues: ['带子走到头，又自己倒了回去'], items: [{ image }, { image }] }, Z, 7);
  assert.equal(list.length, 8 + 1 + 3 + 2);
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
  for (const [k, src] of Object.entries(FS)) {
    assert.equal((src.match(/uniform sampler2D/g) || []).length <= 2, true, k);
    const n = [...(VS + src).matchAll(/uniform (?:float|vec2|vec3|vec4|mat3) \w+(?:\[(\d)\])?/g)].reduce((s, m) => s + (/mat3/.test(m[0]) ? 3 : Number(m[1] || 1)), 0);
    assert.ok(n < 128, `${k} ${n}`);
  }
  assert.ok(LATHE.filter((q) => q[2]).length < 20, '整片的层数少，才不会一格画好几遍屏幕');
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
  assert.equal(full.list.length, 14);
  assert.ok(full.list.every((q) => q.x >= -1 && q.x + q.w <= Z.W + 1 && q.y + q.h <= Z.H + 1));
  assert.ok(full.list.every((q) => q.at + 270 + T.tally.items[0] - CB.FROM <= T.tally.items[1]));
  const few = CB.layout({ trip, stops: [{ image }, { image }] }, Z, 7);
  assert.deepEqual(few.list.map((q) => q.id), ['stop-0', 'stop-1', 'die-0', 'die-1', 'die-2']);
  for (const { title } of [full, few]) { // 站点图不全，也要把站数完再数别的
    const said = Array.from({ length: 200 }, (_, i) => title(i * 10));
    assert.ok(said.some((t) => /^8 张车票.1\.5 公里$/.test(t)) && said.includes('3 颗骰子'));
  }
});

test('两本给出来的手感名字都认得，时刻都在自己那一段里', () => {
  const { TABLE } = require('../../pages/playrun/core/haptic.js');
  for (const cues of [S.cues(), C.cues()]) {
    for (const [name, list] of Object.entries(cues)) assert.ok(list.every(([t, feel]) => t >= 0 && t <= T[name].ms && (!TABLE || TABLE[feel])), name);
  }
});
