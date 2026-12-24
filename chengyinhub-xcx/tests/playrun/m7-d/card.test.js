const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const dir = path.resolve(__dirname, '../../../pages/playrun/components/run-card');
const draw = require(dir + '/draw.js');
const model = require(dir + '/model.js');
const share = require(dir + '/share.js');
const mini = require(dir + '/die-mini.js');
const tint = require(dir + '/tint.js');
const skins = require(dir + '/face.js');
const { states, pets, pet } = require(dir + '/demo.js');
const { boxOf: cellOf } = require(dir + '/../run-pet/clips.js');
const { petArt } = require(dir + '/../../skins/assets-manifest.js');
const { recorder } = require('./recorder.js');
const { LOOKS: L4, PALS: P5 } = require(dir + '/../../core/look.js');
const LOOKS = L4;
const PALS = P5;
const skin = (l, p) => draw.skinOf(skins.cardBase(l, p), skins.dieBase(l, p));
const planOf = (name, l, p, more) => draw.layout(recorder().ctx, model.normalize(Object.assign({}, states[name].data, more), { pal: p || 'default' }), skin(l || 'stardust', p || 'default'));
let seed = 7;
const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
const roll = (kind, need) => { const n = 1 + rnd(20); const total = kind === 'start' ? n : n + rnd(12); return { kind, n, total, need, ok: total >= need, lucky: rnd(9) === 0 }; };
const some = (n) => [roll('start', 11), roll('mid', 16), roll('end', 22)].slice(3 - n);
const R = (q) => q.size * 18.5 / 40;

test('place：同样的点数永远同样的样子，不改传进来的数组', () => {
  for (let i = 0; i < 200; i += 1) { const a = some(3); const s = JSON.stringify(a); assert.deepEqual(draw.place(a), draw.place(JSON.parse(s))); assert.equal(JSON.stringify(a), s); }
});
test('place：1、2、3 颗各 1000 组，互不重叠、不出卡、不压字；最险的那颗最大', () => {
  [1, 2, 3].forEach((n) => { for (let i = 0; i < 1000; i += 1) {
    const q = draw.place(some(n));
    assert.equal(q.length, n);
    q.forEach((a, x) => {
      assert.ok(a.x - R(a) >= 0 && a.x + R(a) <= draw.W, 'x');
      assert.ok(a.y - R(a) >= draw.WORDS.y + (draw.WORDS.h + draw.WORDS.fit) / 2 && a.y + R(a) <= draw.FOOT.y1, 'y ' + (a.y - R(a)) + ' ' + (a.y + R(a)));
      q.slice(x + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > R(a) + R(b), 'overlap'));
    });
    const gap = (d) => Math.abs(mini.value(d.die) - d.die.need);
    const big = q.filter((a) => a.top);
    assert.equal(big.length, 1);
    q.forEach((a) => assert.ok(gap(big[0]) <= gap(a)));
  } });
  assert.deepEqual(draw.place([]), []);
  assert.equal(draw.place(null).length, 0);
});
test('少了骰子就重新分布：一颗在中间一带，两颗分两边', () => {
  const one = draw.place(some(1))[0];
  assert.ok(Math.abs(one.x - 150) <= 30.01);
  const two = draw.place(some(2));
  assert.ok(two[0].x < 150 && two[1].x > 150);
});
test('最长标题、地名、结局名、一句话：每一行都在卡里，互不相压，日期和编号留全', () => {
  LOOKS.forEach((l) => {
    const p = planOf('最长', l);
    const by = {};
    p.rows.forEach((r) => { by[r.id] = r; assert.ok(r.x >= 22 && r.x + r.w <= 278.5, r.id); });
    assert.ok(by.title.x + by.title.w <= by.end.x); assert.ok(by.place.x + by.place.w <= by.no.x);
    assert.ok(by.place.text.endsWith('2026.12.23')); assert.equal(by.no.text, '失物 2101');
    assert.ok(p.words.w <= draw.WORDS.w && p.words.h <= draw.WORDS.fit);
    assert.equal(p.words.lines.map((x) => x.text).join(''), states.最长.data.said.text);
  });
});
test('没写过话用结局最后一句；都没有就空着，不编', () => {
  assert.equal(planOf('没写过话').words.text, states.圆满.data.closing);
  assert.equal(planOf('没写过话', 'paper', 'red', { closing: '' }).words, null);
  const d = draw.layout(recorder().ctx, model.normalize(null), skin('cyber', 'red'));
  assert.deepEqual([d.words, d.dice, d.rows, d.pet, d.photo], [null, [], [], null, null]);
});
test('{pet} 换成名字，没有名字也不露花括号', () => {
  assert.equal(model.fillPet('{pet}，已领走', '某某'), '某某，已领走');
  assert.equal(model.fillPet('{pet}来了', ''), '来了');
});
test('五种屏：标题、卡、按钮都在一屏里，互不相压，按钮 ≥ 44，胶囊下面不留大空', () => {
  const out = [];
  [[320, 568, 60, 0], [360, 640, 68, 0], [375, 667, 60, 0], [390, 844, 90, 34], [430, 932, 102, 34]].forEach(([w, h, top, bottom]) => [[3, 1], [3, 0], [2, 1], [1, 1], [0, 0]].forEach(([n, head]) => {
    const f = model.fitScreen({ width: w, height: h, top, bottom, actions: n, kicker: head, take: head });
    assert.ok(f.headTop >= top); assert.ok(f.cardTop >= f.headTop + f.head + (head ? 6 : 0)); assert.ok(f.cardTop + f.cardH + 6 <= f.actsTop);
    assert.ok(f.bottom <= h - Math.max(12, bottom)); assert.ok(f.cardLeft >= 16 && f.btnH >= 44);
    if (n === 3 && head) { assert.ok(f.headTop - top <= 22); out.push(w + '×' + h + ' 卡 ' + f.scale.toFixed(2) + ' 倍'); }
  }));
  console.log('# ' + out.join('，'));
});
test('对比度（算的）：卡上每行字 ≥ 4.5，骰子的数 ≥ 3，按钮字 ≥ 4.5，四主题 × 五配色', () => {
  let low = 99;
  LOOKS.forEach((l) => PALS.forEach((p) => {
    const c = skin(l, p);
    c.face.forEach((g) => ['ink', 'mute', 'acc'].forEach((k) => { const v = tint.contrast(c[k], g); low = Math.min(low, v); assert.ok(v >= 4.5, [l, p, k, v.toFixed(2)].join(' ')); }));
    assert.ok(tint.contrast(c.pageInk, c.bg) >= 4.5);
    assert.ok(tint.contrast(tint.mix(c.bg, c.pageInk, c.kick), c.bg) >= 4.5, l + p);
    assert.ok(tint.contrast(c.pageInk, tint.mix(c.bg, c.pageInk, 0.08)) >= 4.5);
    assert.ok(tint.contrast(c.mid, c.acc) >= 4.5);
  }));
  console.log('# 最低 ' + low.toFixed(2));
});
test('五个宠物：脚踩同一条线，不挡字、不挡骰子；没有图就没有这一格', () => {
  pets.forEach((id) => ['cheer', 'sad'].forEach((mood) => {
    const b = planOf('圆满', 'stardust', 'red', { pet: pet(id, mood) }).pet;
    assert.equal(b.img, petArt(id, mood, 'small').url); assert.deepEqual([b.sheet.cols, b.sheet.rows], [8, 2]); const art = petArt(id, mood, 'small'), cell = cellOf(art.w, art.h), u = b.h / cell.h; assert.ok(Math.abs(b.w / b.h - art.w / art.h) < 0.01, '压扁了'); assert.ok(Math.abs(u - draw.PET.h / draw.PET.body / 508) < 1e-9, '方格的那几张个头要一样');
    assert.ok(Math.abs(b.y + (draw.PET.sole[mood] * 508 + cell.foot - 470) * u - draw.PET.foot) < 0.01); assert.ok(b.x + b.w <= draw.W + 1e-6 && b.y >= 0, '出卡');
    assert.ok(draw.PET.foot <= draw.WORDS.y);
  }));
  assert.equal(planOf('没有宠物').pet, null);
  assert.equal(model.normalize({ pet: { id: 'mian', name: 'x', img: '' } }).pet, null);
});
test('分享图和屏幕是同一份排版：每行字、每颗骰子的数和颜色逐项对，四主题 × 五配色', () => {
  LOOKS.forEach((l) => PALS.forEach((p) => {
    const plan = planOf('幸运', l, p);
    const r = recorder();
    draw.paintFront(r.ctx, plan, { photo: { width: 900, height: 1200 }, pet: { width: 3840, height: 1016 } }, null);
    plan.rows.forEach((row) => {
      const hit = r.texts.filter((t) => t.color === row.color && Math.abs(t.y - (row.y + row.h / 2)) < 0.01 && t.x >= row.x - 0.01 && t.x <= row.x + row.w);
      assert.equal(hit.map((t) => t.text).join(''), row.text);
    });
    plan.dice.forEach((q) => { const t = r.texts.find((x) => x.text === String(mini.value(q.die)) && Math.hypot(x.x - q.x, x.y - q.y) < 2); assert.ok(t); assert.equal(t.color, plan.skin.dice[mini.tone(q.die)].num); });
    plan.words.lines.forEach((w) => Array.from(w.text).forEach((c) => assert.ok(r.texts.some((t) => t.text === c && t.y >= plan.words.y - 20), c)));   // 真笔迹一个字一个字画
    assert.equal(r.images.filter((i) => !i.img.getContext).length, 2);
    assert.deepEqual(r.images[1].at.map((v) => +v.toFixed(2)), [plan.pet.x, plan.pet.y].map((v) => +v.toFixed(2)));
  }));
});

function fake(o) {
  const e = { made: [], saves: 0, recs: [] };
  e.canvas = (w, h) => { const r = recorder(); const c = { width: w, height: h, getContext: () => r.ctx, createImage() { const i = { width: 900, height: 1200 }; Object.defineProperty(i, 'src', { set(v) { if (v) setTimeout(() => (/missing/.test(v) || o.dead ? i.onerror() : i.onload()), 0); } }); return i; } }; e.made.push([w, h]); e.recs.push(r); return c; };
  e.local = (s) => (o.hang ? new Promise(() => {}) : o.reject ? Promise.reject(new Error('x')) : Promise.resolve(s));
  e.save = () => { e.saves += 1; return e.saves <= (o.fail || 0) ? Promise.reject(new Error('tainted')) : Promise.resolve('/tmp/' + e.saves + '.png'); };
  return e;
}
const said = (r) => r.texts.map((t) => t.text).join('');
test('分享图：画布不超过 1365；图失败、太慢、取不到时仍是完整的一张', async () => {
  const plan = planOf('圆满');
  for (const o of [{}, { dead: true }, { hang: true }, { reject: true }]) {
    const e = fake(o);
    assert.equal(await share.front(plan, e, 30), '/tmp/1.png');
    e.made.forEach(([w, h]) => assert.ok(w <= 1365 && h <= 1365));
    assert.deepEqual(e.made[0], [900, 1260]);
    const s = said(e.recs[0]);
    ['最后一件失物', '她自己来拿', '12', '20', '21', '2026.12.23', '失物'].forEach((t) => assert.ok(s.includes(t), t));
    assert.equal(e.recs[0].images.some((i) => !i.img.getContext), !o.dead && !o.hang && !o.reject);   // 笔迹自己的小画布不算外来图
  }
});
test('分享图：导出被拒就去掉外来图重画一次；再不行才算失败', async () => {
  const plan = planOf('圆满');
  assert.equal(await share.front(plan, fake({ fail: 1 }), 30), '/tmp/2.png');
  await assert.rejects(share.front(plan, fake({ fail: 2 }), 30));
});
test('示范：落稳以后一次，五秒没碰再一次，之后不再；一碰就停；减弱动态不演', () => {
  const s = { ready: 1000, shown: 0, last: 0, touched: false, reduced: false };
  assert.equal(model.hintIn(s, 1000), 500); assert.equal(model.hintIn(s, 1500), 0);
  s.shown = 1; s.last = 1500;
  assert.equal(model.hintIn(s, 1500), 5000); assert.equal(model.hintIn(s, 6499), 1); assert.equal(model.hintIn(s, 6500), 0);
  assert.equal(model.hintIn(Object.assign({}, s, { touched: true }), 6500), -1);
  assert.equal(model.hintIn(Object.assign({}, s, { shown: 2 }), 99999), -1);
  assert.equal(model.hintIn(Object.assign({}, s, { reduced: true }), 6500), -1);
});
test('转动：弹簧停在目标，松手吸到最近一面，示范回到原位，正反面同一刻只露一面', () => {
  const m = { exports: {} };
  new Function('module', 'getDate', fs.readFileSync(dir + '/turn.wxs', 'utf8'))(m, () => new Date());
  const t = m.exports;
  let q = { ry: -540, vy: 0 };
  for (let i = 0; i < 180; i += 1) q = t.step(q.ry, q.vy, 0, 1 / 60);
  assert.ok(Math.abs(q.ry) < 0.1);
  assert.equal(t.snap(80, 0), 0); assert.equal(t.snap(100, 0), 180); assert.equal(t.snap(60, 200), 180); assert.equal(t.snap(-100, 0), -180);
  assert.equal(t.hintAngle(0), 0); assert.equal(t.hintAngle(t.HINT_MS), 0); assert.ok(t.hintAngle(t.HINT_MS / 2) > 10);
  for (let a = -540; a <= 540; a += 7) { const f = t.faces(a, 0); assert.equal(f.front.opacity + f.back.opacity, 1); }
});
test('倾斜：最多前后 7°，手指按着时听手指的；越界和坏值当没有', () => {
  const m = { exports: {} };
  new Function('module', 'getDate', fs.readFileSync(dir + '/turn.wxs', 'utf8'))(m, () => new Date());
  const t = m.exports;
  assert.equal(t.lean(1, false, 0.5), -7); assert.equal(t.lean(-1, false, 0.5), 7); assert.equal(t.lean(1, true, 0.5) + 0, 0); assert.equal(t.lean(1, true, 0), 7);
  const st = {}; const ins = { getState: () => st };
  t.tilt('0.5,-0.4', '', ins); assert.deepEqual([st.tx, st.ty], [0.5, -0.4]);
  ['', 'x,y', '9,9', null].forEach((v) => { t.tilt(v, '', ins); assert.deepEqual([st.tx, st.ty], [0, 0]); });
});
test('宠物格子：格数按素材表，超出就用默认那一格；没说高兴难过就不放', () => {
  assert.deepEqual(model.petCell({ id: 'mian', mood: 'sad', frame: 13 }, 'peng').frame, { col: 5, row: 1, cols: 8, rows: 2, w: 240, h: 254 });
  assert.equal(model.petCell({ id: 'mian', mood: 'cheer', frame: 15 }, 'peng').frame.col, 0);
  assert.equal(model.petCell({ mood: 'cheer' }, 'gudu').id, 'gudu');
  assert.equal(model.petCell({ id: 'mian' }, 'peng'), null);
});
test('背面：章节再多也不压到最后一行', () => {
  for (let n = 0; n <= 12; n += 1) { const p = model.backPlan({ map: 'x', chapters: Array(n).fill('a'), photos: [] }, true); assert.ok(p.footTop + 62 <= 404, n + ' foot'); assert.ok(p.chsTop + Math.ceil(n / p.cols) * 26 <= p.footTop, n + ''); }
});
test('卫生：没有拖动提示、没有占位文案、没有写死宠物名、组件不发请求不震动', () => {
  const all = [];
  (function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else all.push(f); }); })(dir);
  all.forEach((f) => { const s = fs.readFileSync(f, 'utf8'); assert.ok(!/左右拖动|示例文字|阿蓬|wx\.request|wx\.vibrate|@keyframes/.test(s), f); });
});
