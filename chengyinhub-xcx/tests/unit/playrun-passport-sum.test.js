'use strict';
// 护照多出来的几页（城市、纸本）：数、得到的、路线卡。每一面都有墨、字不出边不叠着、按钮那一块空着；清点的骰印两两不碰
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const DIR = path.join(__dirname, '../../subpackagePass/run-passport');
const Kit = require(path.join(DIR, 'kit.js')), FIT = require(path.join(DIR, 'sum-fit.js'));
const LOOK = { 城市: require(path.join(DIR, 'city-sum.js')), 纸本: require(path.join(DIR, 'paper-sum.js')) };
const CITY = require(path.join(DIR, 'city-bag.js')), PAPER = require(path.join(DIR, 'paper-bag.js'));
const SAMPLES = require('../playrun/passport-samples.js');
const SIZES = [[390, 844], [320, 568]];

// 记下写了什么字、贴了什么图、各在哪个框里。字宽：汉字一个字宽，数字 .556，和系统黑体差不多
const wide = (s) => [...String(s)].reduce((v, ch) => v + (ch.charCodeAt(0) > 255 ? 1 : /[.,]/.test(ch) ? .278 : /[A-Z]/.test(ch) ? .72 : .556), 0);
function pen(w, h) {
  const c = { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)), text: [], pics: [], ink: 0 }, stack = []; let m = [1, 0, 0, 1, 0, 0], font = 10, align = 'left', line = 'alphabetic', op = 'source-over';
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], by = ([a, b, d, e, f, g]) => { const [p, q, r, s, t, u] = m; m = [p * a + r * b, q * a + s * b, p * d + r * e, q * d + s * e, p * f + r * g + t, q * f + s * g + u]; };
  const frame = (l, t, r, b) => { const P = [[l, t], [r, t], [l, b], [r, b]].map((p) => at(...p)), X = P.map((p) => p[0]), Y = P.map((p) => p[1]); return { l: Math.min(...X), r: Math.max(...X), t: Math.min(...Y), b: Math.max(...Y) }; };
  const px = (u, v) => ({ data: new Uint8ClampedArray(Math.max(1, u * v) * 4) }), ramp = () => ({ addColorStop() {} });
  const own = { save: () => stack.push([m, font, align, line, op]), restore: () => { [m, font, align, line, op] = stack.pop(); }, setTransform: (...n) => { m = n; }, getTransform: () => ({ a: m[0], b: m[1] }), translate: (a, b) => by([1, 0, 0, 1, a, b]), scale: (a, b) => by([a, 0, 0, b, 0, 0]), rotate: (t) => by([Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]),
    measureText: (s) => ({ width: wide(s) * font, actualBoundingBoxAscent: font * .8, actualBoundingBoxDescent: font * .1 }), getImageData: (a, b, u, v) => px(u, v), createImageData: px, createLinearGradient: ramp, createRadialGradient: ramp, stroke() { c.ink += 1; }, fill() { c.ink += 1; }, strokeRect() { c.ink += 1; },
    fillText(s, a, b) { const n = wide(s) * font, l = align === 'center' ? a - n / 2 : align === 'right' ? a - n : a, y = line === 'middle' ? b + font * .36 : b; c.ink += 1; c.text.push({ s: String(s), size: font * Math.hypot(m[2], m[3]), op, ...frame(l, y - font * .74, l + n, y + font * (/,/.test(s) ? .13 : .02)) }); },
    drawImage(im, ...a) { const [X, Y, w1, h1] = a.length > 2 ? a.slice(-4) : [a[0], a[1], im.width, im.height], f = frame(X, Y, X + w1, Y + h1); c.ink += 1; (im.text || []).filter((q) => q.op === 'source-over').forEach((q) => { const kx = w1 / im.was[0], ky = h1 / im.was[1]; c.text.push({ ...q, size: q.size * ky * Math.hypot(m[2], m[3]), ...frame(X + q.l * kx, Y + q.t * ky, X + q.r * kx, Y + q.b * ky) }); }); if (im.url || (im.pics && im.pics.length)) c.pics.push(f); } };
  const set = { font: (v) => { font = Number(/([\d.]+)px/.exec(v)[1]); }, textAlign: (v) => { align = v; }, textBaseline: (v) => { line = v; }, globalCompositeOperation: (v) => { op = v; } };
  const x = new Proxy(own, { get: (t, k) => (k in t ? t[k] : k === 'font' ? `${font}px x` : () => {}), set: (t, k, v) => { if (set[k]) set[k](v); return true; } });
  c.was = [c.width, c.height]; c.getContext = () => x; Object.defineProperty(c, 'was', { get: () => [Math.max(c.w0, c.width), Math.max(c.h0, c.height)] }); c.w0 = c.width; c.h0 = c.height;
  let W = c.width, H = c.height; Object.defineProperty(c, 'width', { get: () => W, set: (v) => { W = v; if (v > 1) c.w0 = v; } }); Object.defineProperty(c, 'height', { get: () => H, set: (v) => { H = v; if (v > 1) c.h0 = v; } });
  return c;
}
const image = (width = 750, height = 1000) => ({ url: 'x', width, height });
const lamps = [[1, 1, 0], [0, 1, 1]];
async function draw(look, fn, side, data, [sw, sh], up) {
  const { W, H } = Kit.measure(sw, sh), c = pen(W, side === 'wide' && up == null ? H * 2 : H), made = [], make = (w, h) => { const q = pen(w, h); made.push(q); return q; };
  await LOOK[look][fn](side, data, { x: c.getContext('2d'), W, H, seed: 5, no: 0, date: '2026.12.23', route: '最后一件失物', make, rest: async () => {}, k: 2, lamps, up }); return { c, W, H, made };
}
const inside = ({ c, W, H }, who, h = H) => c.text.forEach((q) => { assert.ok(q.l >= W * .015 && q.r <= W * .985 && q.t >= 0 && q.b <= h, `${who} 「${q.s}」出边了 ${[q.l, q.t, q.r, q.b].map((v) => v.toFixed(1))} / ${W.toFixed(0)}×${h.toFixed(0)}`); assert.ok(q.size >= W * .0235 - .01, `${who} 「${q.s}」太小`); });
const apart = ({ c }, who) => c.text.forEach((a, i) => c.text.slice(i + 1).forEach((b) => { if (a.s === b.s && Math.abs(a.l - b.l) < 1 && Math.abs(a.t - b.t) < 1) return; assert.ok(Math.min(a.r, b.r) - Math.max(a.l, b.l) <= 1 || Math.min(a.b, b.b) - Math.max(a.t, b.t) <= 1, `${who} 「${a.s}」和「${b.s}」叠了`); }));

const FULL = { km: 128.4, minutes: 718, done: 12, total: 12, steps: 23456, score: 1280, best: 1500, hp: 12, stamina: 3, luck: 4 }, LOW = ['steps', 'score', 'best', 'hp', 'stamina', 'luck'];
const only = (keys) => Object.fromEntries(Object.entries(FULL).filter(([k]) => keys.includes(k)));
const some = (L) => Array.from({ length: 2 ** L.length }, (_, n) => L.filter((_, i) => n >> i & 1)).filter((q) => q.length);

for (const look of Object.keys(LOOK)) for (const size of SIZES) {
  const at = `${look} ${size.join('×')}`;
  test(`${at} 数页下半：${2 ** LOW.length - 1} 种缺法都有墨、一样不漏、不出边、不叠、不换行`, async () => {
    for (const keys of some(LOW)) { const p = await draw(look, 'paintSum', 'down', only(keys), size), T = p.c.text.map((q) => q.s); assert.ok(p.c.ink > 0); keys.forEach((k) => assert.ok(T.includes(k === 'steps' ? '23,456' : k === 'score' ? '1,280' : k === 'best' ? '1,500' : String(FULL[k])), `${keys} 少了 ${k}`)); inside(p, `${at} ${keys}`); apart(p, `${at} ${keys}`); assert.ok(p.made.every((c) => c.width === 1), '画布没收'); }
  });
  test(`${at} 下半只有一样的时候，也不比距离大`, async () => {
    const top = Math.max(...(await draw(look, 'paintSum', 'up', FULL, size)).c.text.map((q) => q.size)); for (const k of LOW) assert.ok(Math.max(...(await draw(look, 'paintSum', 'down', only(['km', k]), size)).c.text.map((q) => q.size)) < top, k);
  });
  test(`${at} 数页上半：半页和整跨页，各种缺法都有墨、不出边；有距离时它是最大的字；没走完写几分之几`, async () => {
    for (const keys of [['km', 'minutes', 'done', 'total'], ['km', 'done', 'total'], ['minutes', 'done', 'total'], ['km', 'minutes'], ['km'], ['minutes']]) for (const side of ['up', 'wide']) for (const more of [{}, ...(keys.includes('done') ? [{ done: 3 }] : []), ...(keys.includes('minutes') ? [{ minutes: 45 }, { minutes: 120 }] : []), ...(keys.includes('km') ? [{ km: '1.5' }] : [])]) {
      const s = { ...only(keys), ...more }, who = `${at} ${side} ${JSON.stringify(s)}`, both = side === 'wide' ? await Promise.all([true, false].map((up) => draw(look, 'paintSum', side, s, size, up))) : [await draw(look, 'paintSum', side, s, size)];
      both.forEach((p) => { assert.ok(p.c.text.length, `${who} 有一面没字`); inside(p, who); apart(p, who); }); const T = both.flatMap((p) => p.c.text), big = Math.max(...T.map((q) => q.size)), all = T.map((q) => q.s).join('');
      if (s.km) { assert.ok(all.includes(String(s.km))); assert.ok(T.some((q) => q.s === String(s.km) && q.size >= big - .01), `${who} 距离不是最大的`); }
      if (s.minutes === 718) assert.ok(/11.*58/s.test(all)); if (s.minutes === 45) assert.ok(all.includes('分钟')); if (s.minutes === 120) assert.ok(all.includes('小时') && !T.some((q) => q.s === '0')); if (s.done === 3) assert.ok(all.includes('3/12'));
      if (side === 'wide') { const one = await draw(look, 'paintSum', side, s, size); assert.equal(one.c.text.length, T.length, `${who} 连着画和分开画不一样`); inside(one, who, one.H * 2); }
    }
  });
  test(`${at} 路线卡：图不出边、裁掉的不多；字不压图；右下角两颗按钮那一块什么都没有`, async () => {
    const long = SAMPLES.sample('最长').trip.ending; for (const im of [image(), image(1000, 700), image(1600, 500), image(500, 1600)]) for (const said of ['', '伞还了回去，雨也停了。', long]) for (const title of ['', '最后一件失物', '旧城区第三失物招领处分部']) {
      const who = `${at} ${im.width}×${im.height} ${said.length} ${title}`, p = await draw(look, 'paintCard', 'wide', { image: im, said, title }, size), { W, H, c } = p, hold = { l: W - 200, t: H * 2 - 44 }; inside(p, who, H * 2); apart(p, who);
      assert.equal(c.pics.length, 2, '上下两面都有图'); c.pics.forEach((q) => { assert.ok(q.l >= 0 && q.r <= W && q.t >= 0 && q.b <= hold.t, `${who} 图出边了`); const v = Math.max((q.r - q.l) / im.width, (q.b - q.t) / im.height); assert.ok((q.r - q.l) / v > im.width * .86 && (q.b - q.t) / v > im.height * .86, `${who} 裁多了`); c.text.forEach((t) => assert.ok(t.t >= q.b - 1, `${who} 「${t.s}」压在图上`)); });
      c.text.forEach((t) => assert.ok(t.r <= hold.l || t.b <= hold.t, `${who} 「${t.s}」进了按钮那一块`)); const words = c.text.map((t) => t.s).join(''); if (look === '城市' || said.length < 20) { assert.ok(words.includes(said)); assert.ok(words.includes(title)); }
      for (const up of [true, false]) assert.ok((await draw(look, 'paintCard', 'wide', { image: im, said, title }, size, up)).c.ink > 0);
    }
  });
  test(`${at} 得到的：徽章几枚写全，名字、领没领一样不漏，不出边；一样东西也不留空面`, async () => {
    const B = (n, im = image(200, 200)) => Array.from({ length: n }, (_, i) => ({ name: ['最后一位客人', '雨夜里的灯', '末班车前', '旧城走遍', '一次没答错', '守夜人'][i % 6], image: i % 3 ? im : null })), R = (n) => Array.from({ length: n }, (_, i) => ({ name: ['旧书店八折券', '钟楼明信片', '黄铜钥匙扣', '旧城区第三失物招领处分部的纪念章'][i % 4], kind: ['coupon', 'card', 'item'][i % 3], taken: i % 2 === 0 }));
    for (const [side, got] of [['up', { badges: B(3), badgeTotal: 12, cards: B(2) }], ['up', { badges: B(6), badgeTotal: 24, cards: [] }], ['up', { badges: [], cards: B(4) }], ['down', { rewards: R(1) }], ['down', { rewards: R(4) }], ['wide', { badges: B(1), badgeTotal: 12 }], ['wide', { cards: B(1) }], ['wide', { rewards: R(1) }], ['wide', { rewards: R(2).slice(1) }], ['wide', { badges: B(5), badgeTotal: 5 }], ['wide', { badges: B(2), cards: B(3) }], ['wide', { rewards: R(6) }]]) {
      const who = `${at} ${side} ${Object.entries(got).map(([k, v]) => `${k}${v.length || v}`)}`, L = side === 'wide' ? await Promise.all([true, false].map((up) => draw(look, 'paintGot', side, got, size, up))) : [await draw(look, 'paintGot', side, got, size)]; L.forEach((p) => { assert.ok(p.c.ink > 0 && p.c.text.length + p.c.pics.length + p.c.ink > 1, `${who} 有一面是空的`); inside(p, who); apart(p, who); });
      const all = L.flatMap((p) => p.c.text.map((q) => q.s)).join(''); [...(got.badges || []), ...(got.cards || []), ...(got.rewards || [])].forEach((q) => assert.ok(all.includes(q.name), `${who} 少了 ${q.name}`)); if (got.badges && got.badges.length) assert.ok(all.includes(got.badgeTotal > got.badges.length ? `${got.badges.length}/${got.badgeTotal}` : `${got.badges.length}枚`), `${who} 几枚`); (got.rewards || []).forEach((q) => assert.ok(all.includes(q.taken ? '已领' : '没领')));
    }
  });
  test(`${at} 骰印：一颗、两颗、三颗，有没有线索、有没有那句话，两两不碰，不碰纸条和字，不出边`, () => {
    const { W, H } = Kit.measure(...size), dice = [{ n: 14 }, { n: 7 }, { n: 20 }], R = .46; // 六角连线宽最远到框的 .46
    for (const n of [1, 2, 3]) for (const clue of ['', '车票的背面写着：别等我', SAMPLES.sample('最长').trip.clues[0]]) for (const said of ['', '伞还了回去，雨也停了。', SAMPLES.sample('最长').trip.ending]) {
      const who = `${at} ${n} 颗 ${clue.length} ${said.length}`; let L, walls;
      if (look === '城市') { const { list } = CITY.layout({ trip: { dice: dice.slice(0, n), done: 0, date: '2026.12.23' }, stops: [], items: [{ id: 1, name: '怀表' }], clues: clue ? [clue] : [], said }, { W, H }, 5); L = list.filter((q) => /^die/.test(q.id)); walls = list.filter((q) => q.id === 'clue' || q.id === 'said'); } else { const w = PAPER.lower({ clue, dice: n, said }); L = PAPER.dice(n, w.dice, W, H); walls = [w.clue, w.said].filter(Boolean).map(([x, y, a, b]) => ({ x: x * W, y: y * H, w: a * W, h: b * H })); }
      assert.equal(L.length, n); const C = L.map((q) => [q.x + q.w / 2, q.y + q.h / 2, q.w]);
      C.forEach(([a, b, z], i) => { assert.ok(z >= W * .11, `${who} 太小 ${z}`); assert.ok(a - z * R >= 0 && a + z * R <= W && b - z * R >= 0 && b + z * R <= H, `${who} 出边了`); C.slice(i + 1).forEach(([c, d]) => assert.ok(Math.hypot(a - c, b - d) >= z * R * 2, `${who} 两颗碰到了`)); walls.forEach((w) => assert.ok(Math.hypot(a - Math.max(w.x, Math.min(a, w.x + w.w)), b - Math.max(w.y, Math.min(b, w.y + w.h))) >= z * R, `${who} 碰到纸条或字`)); });
    }
  });
}

test('没拾到的：清点页留一个浅印，不写名字；只有拾到的才数进「几件」', () => {
  const Z = Kit.measure(390, 844), items = [{ id: 1, name: '怀表' }, { id: 2, missed: true }, { id: 3, missed: true, name: '不该露' }], { list, title } = CITY.layout({ trip: { dice: [], done: 0 }, stops: [], items, clues: [], said: '好' }, Z, 5), up = list.filter((q) => q.up);
  assert.equal(up.length, 3); up.slice(1).forEach((q) => { const c = q.paint((w, h) => pen(w, h), 2); assert.equal(q.name, ''); assert.equal(c.text.length, 0); assert.ok(c.ink > 0); }); assert.doesNotMatch(JSON.stringify([500, 900, 1300, 2000].map(title)), /[23] 件/);
  assert.deepEqual(PAPER.upper({ items }).map((q) => [q.name, q.missed]), [['怀表', false], ['', true], ['', true]]);
});
test('没读到的那一项整个不出现，读到 0 照写', () => { const { up, down } = FIT.facts({ km: 2, hp: 0, luck: null, steps: undefined }); assert.deepEqual(up.map((q) => q.k), ['km']); assert.deepEqual(down.map((q) => q.parts[1][0]), ['0']); });
