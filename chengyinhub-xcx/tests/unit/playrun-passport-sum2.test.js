'use strict';
// 末世、星尘多出来的三种页（数、得到的、路线卡）和清点页的骰印。这里只量摆在哪；画出来像不像在 artifacts-all/sum2 里看图
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../subpackagePass/run-passport'), need = (n) => require(path.join(DIR, n));
const Kit = need('kit.js'), L = need('sum-lay.js'), SV = need('survival-bag.js'), ST = need('stardust-bag.js');
const BOOK = { 末世: need('survival-sum.js'), 星尘: need('stardust-sum.js') }, SIZES = [[390, 844], [320, 568], [375, 667], [430, 932]];
const FULL = { km: '128.4', minutes: 718, done: 11, total: 12, steps: 23456, score: 1280, best: 1280, hp: 14, stamina: 12, luck: 11 };

// 假画布：记下字和图落在哪。面上那张 seen，别的画布不管
function sheet(seen) {
  const stack = []; let m = [1, 0, 0, 1, 0, 0], size = 10, align = 'left', erase = false;
  const by = (n) => { const [a, b, c, d, e, f] = m; m = [a * n[0] + c * n[1], b * n[0] + d * n[1], a * n[2] + c * n[3], b * n[2] + d * n[3], a * n[4] + c * n[5] + e, b * n[4] + d * n[5] + f]; };
  const box = (l, t, r, b) => { const P = [[l, t], [r, t], [l, b], [r, b]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]), X = P.map((p) => p[0]), Y = P.map((p) => p[1]); return { l: Math.min(...X), r: Math.max(...X), t: Math.min(...Y), b: Math.max(...Y) }; };
  const wide = (s) => [...String(s)].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? 1 : /[.,/:]/.test(c) ? .32 : .62), 0) * size;
  const x = {
    save: () => stack.push([m, size, align, erase]), restore: () => { [m, size, align, erase] = stack.pop(); }, translate: (a, b) => by([1, 0, 0, 1, a, b]), scale: (a, b) => by([a, 0, 0, b, 0, 0]), rotate: (t) => by([Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]),
    measureText: (s) => ({ width: wide(s) }), fillText(s, a, b) { const w = wide(s), l = align === 'center' ? a - w / 2 : align === 'right' ? a - w : a; if (!erase) seen.push({ text: String(s), size, ...box(l, b - size * .76, l + w, b + size * .08) }); },
    drawImage(i, ...a) { const [p, q, w, h] = a.slice(-4); if (!erase) seen.push({ image: i, ...box(p, q, p + w, q + h) }); }, getImageData: (a, b, w, h) => ({ width: w, height: h, data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i * 7) % 200)) }),
  };
  return new Proxy(x, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { if (k === 'font') size = Number(/([\d.]+)px/.exec(v)[1]); else if (k === 'textAlign') align = v; else if (k === 'globalCompositeOperation') erase = v === 'destination-out'; return true; } });
}
const can = (w, h) => { const c = { width: Math.round(w), height: Math.round(h) }; c.getContext = () => sheet([]); return c; };
async function face(book, fn, side, data, [sw, sh], up) {
  const { W, H } = Kit.measure(sw, sh), seen = [], left = []; await BOOK[book][fn](side, data, { x: sheet(seen), W, H, up, k: 1, D: 2, seed: 7, date: '2026.12.23', route: '最后一件失物', make: (w, h) => { const c = can(w, h); left.push(c); return c; }, rest: async () => {} });
  assert.ok(left.every((c) => c.width === 1), '自己要来的画布要收'); return { W, H, seen, T: seen.filter((s) => s.text) };
}
const inside = ({ W, H, seen }, who, tall = H) => { assert.ok(seen.length, `${who} 是空的`); seen.forEach((s) => assert.ok(s.l >= -.5 && s.r <= W + .5 && s.t >= -.5 && s.b <= tall + .5, `${who} 出边 ${s.text || '图'} ${JSON.stringify([s.l, s.t, s.r, s.b])}`)); seen.filter((s) => s.text).forEach((s) => assert.ok(s.size >= W * L.LEAST - .01, `${who} 「${s.text}」太小 ${s.size / W}`)); };
const pick = (keys, bits) => Object.fromEntries(keys.filter((_, i) => bits >> i & 1).map((k) => [k, FULL[k]]));

for (const book of Object.keys(BOOK)) {
  test(`${book} · 数：每种缺项都有字、不出边、不太小，几行字不叠，距离最大`, async () => {
    for (const size of SIZES) {
      for (const [side, ks] of [['up', ['km', 'minutes', 'done']], ['down', ['steps', 'score', 'best', 'hp', 'stamina', 'luck']]]) for (let n = 1; n < 1 << ks.length; n += 1) {
        const sum = { ...pick(ks, n), ...(n & 4 && side === 'up' ? { total: 12 } : {}) }, f = await face(book, 'paintSum', side, sum, size), who = `${size[0]} ${side} ${Object.keys(sum)}`; inside(f, who);
        const D = [...new Map(f.T.map((s) => [`${s.text}|${s.t.toFixed(0)}|${s.l > f.W / 2}`, s])).values()]; D.forEach((a, i) => D.slice(i + 1).forEach((b) => { if (a.text !== b.text) assert.ok(a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1, `${who} 「${a.text}」压着「${b.text}」`); }));
        if (sum.km) { const big = Math.max(...f.T.map((s) => s.size)); assert.ok(f.T.filter((s) => s.size === big).every((s) => s.text === FULL.km), who); }
      }
      for (let n = 1; n < 8; n += 1) for (const up of [true, false]) if (n !== 4) inside(await face(book, 'paintSum', 'wide', pick(['km', 'minutes', 'done'], n), size, up), `${size[0]} 整跨页 ${n} ${up}`);
    }
  });
  test(`${book} · 数：HP、体力、幸运在同一行，不和别的混`, async () => {
    for (const keys of [['score', 'best', 'hp', 'stamina', 'luck'], ['score', 'hp', 'stamina'], Object.keys(FULL).slice(4)]) { const { x } = { x: sheet([]) }, q = L.pack(x, L.lines('down', pick(keys, 255)), { x: 0, y: 0, w: 320, h: 190 }, 'x'), low = q.filter((v) => ['hp', 'stamina', 'luck'].includes(v.k)); assert.equal(new Set(low.map((v) => v.y)).size, 1); assert.ok(q.every((v) => low.includes(v) || v.y !== low[0].y)); }
  });
  test(`${book} · 数：没读到的不写，0 照写；两半一起画和分开画一样`, async () => {
    const said = async (side, sum, up) => (await face(book, 'paintSum', side, sum, SIZES[0], up)).T.map((s) => s.text).join('');
    assert.doesNotMatch(await said('down', { steps: 5230 }), /undefined|NaN|HP|解谜/); assert.match(await said('down', { hp: 0 }), /HP.*0/); assert.match(await said('up', { minutes: 120 }), /2小时|2.*小时/); assert.doesNotMatch(await said('up', { minutes: 120 }), /分/);
    const all = await said('wide', { km: '3.2', minutes: 45 }), two = await said('wide', { km: '3.2', minutes: 45 }, true) + await said('wide', { km: '3.2', minutes: 45 }, false); assert.equal(all, two);
  });
  test(`${book} · 得到的：几枚徽章几张卡几样奖励都排得下，名字和领没领都在`, async () => {
    const im = can(300, 300), B = (n, image) => Array.from({ length: n }, (_, i) => ({ name: ['第一把钥匙', '雨夜归还', '守灯人', '旧城区失物守护者'][i % 4], image })), G = (n) => Array.from({ length: n }, (_, i) => ({ name: ['旧书店八折券', '失物招领处纪念卡第一版', '书签'][i % 3], kind: ['coupon', 'card', 'item'][i % 3], taken: !(i % 2) }));
    for (const size of SIZES) for (const image of [im, null]) {
      for (const [b, c] of [[1, 0], [0, 1], [3, 0], [0, 3], [2, 2], [3, 3]]) { const f = await face(book, 'paintGot', 'up', { badges: B(b, image), badgeTotal: 12, cards: B(c, image) }, size), t = f.T.map((s) => s.text).join(''); inside(f, `${size[0]} 上 ${b} ${c}`); if (b) assert.ok(t.includes(`${b}/12`)); [...B(b), ...B(c)].forEach((v) => assert.ok([...v.name].every((ch) => t.includes(ch)), v.name)); }
      for (const n of [1, 2, 3, 4]) { const f = await face(book, 'paintGot', 'down', { rewards: G(n) }, size), t = f.T.map((s) => s.text).join(''); inside(f, `${size[0]} 下 ${n}`); if (book === '星尘') assert.ok(t.includes('已领')); if (n > 1) assert.ok(t.includes('没领')); }
      for (const got of [{ badges: B(1, image), badgeTotal: 1 }, { badges: B(5, image), badgeTotal: 9 }, { cards: B(1, image) }, { rewards: G(1) }, { rewards: G(4) }]) for (const up of [true, false]) inside(await face(book, 'paintGot', 'wide', got, size, up), `${size[0]} 整 ${JSON.stringify(Object.keys(got))} ${up}`);
    }
  });
  test(`${book} · 路线卡：横图竖图、话长话短都不出边，图不压字，句子用满整行，不给按钮让地方`, async () => {
    const long = '你把它还给了那个一直在等的人。门关上以后，灯还亮着，桌上多了一张没有署名的车票，日期写的是明天，背面只有一句谢谢你，别等我。';
    for (const size of SIZES) for (const [w, h] of [[300, 380], [380, 300], [300, 300], [200, 500]]) for (const card of [{ said: long, title: '最后一件失物' }, { said: '雨停了。' }, { title: '最后一件失物' }, {}]) {
      const f = await face(book, 'paintCard', 'wide', { image: can(w, h), ...card }, size), S = f.H * 2, who = `${size[0]} ${w}×${h} ${JSON.stringify(card)}`; inside(f, who, S);
      if (card.said === long) assert.ok(Math.max(...f.T.map((t) => t.r)) > f.W * .75 && Math.max(...f.T.map((t) => t.b)) > S * .87, `${who} 底下还空着`); const I = f.seen.filter((q) => q.image); assert.ok(I.length); f.T.forEach((t) => I.forEach((q) => assert.ok(t.t >= q.b - 1, `${who} 图压着字`)));
      if (card.said) assert.ok(f.T.map((t) => t.text).join('').includes('。')); const p = L.card({ width: w, height: h }, card, f.W, S, () => null).pic, k = Math.max(p.w / w, p.h / h); assert.ok(p.w / (w * k) > .87 && p.h / (h * k) > .87, `${who} 裁多了`);
    }
  });
}

test('个人最佳和解谜一样，后面写「分」；有步数、没步数都是', () => {
  for (const sum of [{ score: 640, best: 720 }, { steps: 6420, score: 640, best: 720, hp: 4 }, { best: 1280 }]) { const q = Object.fromEntries(L.lines('down', sum).map((v) => [v.k, v.p])); assert.deepEqual(q.best, [['个人最佳', .5], [String(sum.best), 1], ['分', .5]]); if (sum.score) assert.deepEqual(q.best.slice(2), q.score.slice(2)); }
});
test('路线卡的「保存图片」「分享」在书下面那一排：不压书、不出屏，和别的面的「分享」同一排', () => {
  const read = (n) => require('node:fs').readFileSync(require('node:path').join(__dirname, '../../subpackagePass/run-passport', n), 'utf8'), wxml = read('index.wxml'), css = read('index.wxss'), row = /\.rp__acts \{[^}]*bottom: calc\((\d+)rpx \+ env\(safe-area-inset-bottom\)\)[^}]*height: (\d+)rpx/.exec(css);
  assert.match(wxml, /class="rp__acts [^"]*"><view wx:if="\{\{pair\}\}" class="rp__pair">.*data-type="save".*data-type="share"/); assert.doesNotMatch(/\.rp__pair \{[^}]*\}/.exec(css)[0], /position/);
  for (const [sw, sh, safe] of [[320, 568, 0], [360, 640, 0], [375, 667, 0], [414, 736, 0], [375, 812, 34], [390, 844, 34], [430, 932, 34]]) { const Z = Kit.measure(sw, sh), F = Kit.fit(Z, Kit.FOOT), P = Kit.pose(1, 0, Z), low = Math.max(...[-1, 1].map((k) => P.go([k * (Z.W / 2 + Z.E), Z.H + Z.E, -13], F.s)[1])) + sh / 2 + F.open[1], top = sh - safe - (+row[1] + +row[2]) * sw / 750; assert.ok(low < top, `${sw}×${sh} 书底 ${low} 按钮顶 ${top}`); }
});

/* ---------- 清点的骰印 ---------- */
// 骰子的墨怎么转都在直径 INK 的圆里
const apart = (D, who) => D.forEach((a, i) => D.slice(i + 1).forEach((b) => { const d = Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2); assert.ok(d >= (a.w + b.w) / 2 * SV.INK + .5, `${who} 碰上了 ${d} ${a.w}`); }));
test('清点：一颗两颗三颗、有没有线索、话长话短，骰印两两不碰，不出页，不压线索和那句话', () => {
  for (const size of SIZES) for (const dice of [1, 2, 3]) for (const clue of [0, 8, 60]) for (const said of [0, 8, 30, 60]) for (const seed of [1, 7, 99]) {
    const { W, H } = Kit.measure(...size), who = `${size[0]} ${dice} 颗 线索 ${clue} 话 ${said}`, items = [{ name: '旧雨伞' }];
    const a = SV.lay({ W, H, items: 1, stubs: 0, clue, dice, said, seed }), A = a.list.filter((q) => q.kind === 'die'), note = a.list.find((q) => q.kind === 'note');
    const b = ST.layout({ trip: { dice: Array(dice).fill({ n: 20 }) }, stops: [], items, clues: clue ? ['字'.repeat(clue)] : [], said: '字'.repeat(said) }, { W, H }, seed).list, B = b.filter((q) => /^die/.test(q.id)), slab = b.find((q) => q.id === 'clue'), quote = b.find((q) => q.id === 'said');
    for (const [D, block, foot, n] of [[A, note, a.say.y, '末世'], [B, slab, quote ? quote.y : H, '星尘']]) {
      assert.equal(D.length, dice); apart(D, `${n} ${who}`);
      D.forEach((q) => { const r = q.w * SV.INK / 2, x = q.x + q.w / 2, y = q.y + q.h / 2; assert.ok(x - r >= -.5 && x + r <= W + .5 && y - r >= -.5 && y + r <= Math.min(H, foot) + .5, `${n} ${who} 出去了 ${y + r} ${foot}`); assert.ok(q.w * .3 >= W * .033, `${n} ${who} 数字太小 ${q.w / W}`); if (block) assert.ok(x - r >= block.x + block.w || y - r >= block.y + block.h, `${n} ${who} 压着线索`); });
    }
  }
});
test('没拾到的：占一格，不写名字；末世的点不着；数几件不算它', async () => {
  const Z = Kit.measure(390, 844), items = [{ id: 1, name: '旧雨伞' }, { id: 2, missed: true }], b = ST.layout({ trip: { dice: [] }, stops: [], items }, Z, 7), said = Array.from({ length: 200 }, (_, i) => b.title(i * 10));
  assert.deepEqual(b.list.map((q) => [q.id, q.name, !!q.missed]), [['item-0', '旧雨伞', false], ['miss-1', '', true]]); assert.ok(said.includes('1 件东西') && !said.includes('2 件东西'));
  const a = await SV.pack({ items, stubs: [], clue: '', dice: [], said: '' }, { ...Z, k: 1, make: can, rest: async () => {}, seed: 7 }), m = a.list.find((q) => q.missed); assert.equal(m.name, ''); assert.ok(m.of, '有 of 的不进能点的那几样'); assert.equal(a.list.filter((q) => !q.of).length, 1);
});
