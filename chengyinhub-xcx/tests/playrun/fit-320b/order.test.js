'use strict';
// node tests/playrun/fit-320b/order.test.js：排序在 320×568、390×844 上放不放得下。量字框和位置，不碰画布。
const assert = require('node:assert');
const DIR = '../../../pages/playrun/components/q-order/';
const { layout, inset, LX, MAT } = require(`${DIR}layout.js`);
const { createModel } = require(`${DIR}model.js`);
const pet = require(`${DIR}pet.js`);
const cue = require('../../../pages/playrun/components/q-shell/cue.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const { area, note } = require('./area.js');

const LOOKS = Object.keys(MAT);
const Z = '她把录音机抱到窗台上喇叭朝着河等对岸的灯灭了又亮才按下去一直听到天快亮为止';
const text = (n, len) => Array.from({ length: n }, (_, i) => Z.repeat(2).slice(i, i + len));
const px = (font, s) => Array.from(s).reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 0.56 : 1) * parseFloat(font.split(' ')[1]), 0);
let count = 0;
const t = (name, fn) => { fn(); count += 1; console.log(`✓ ${name}`); };
const each = (fn) => [320, 390].forEach((w) => LOOKS.forEach((k) => fn(w, k, `${w} ${k}`)));
const lay = (w, k, labels, bare, rows) => layout(labels, area(w, 'order', rows), k, 'x', px, bare);

function rig(L, over) {
  const log = [];
  const ids = Array.from({ length: L.n }, (_, i) => `i${i}`);
  const m = createModel(Object.assign({ lay: L, ids, on: (n, d) => log.push([n, d]) }, over));
  let T = 0;
  const run = (s) => { for (let i = Math.round(s / 0.0165); i > 0; i -= 1) { T += 0.0165; m.tick(0.0165, T); } };
  run(2.6);
  return { m, g: m.g, run, log, ids, of: (n) => log.filter((x) => x[0] === n).map((x) => x[1]) };
}
// 从头捋到尾，ids 里 bad 那几条的上缝断开
function wrong(L, bad) {
  const r = rig(L);
  r.m.run();
  r.run(1);
  r.m.receipt({ ok: false, wrong: bad(r.ids), seq: 1 });
  r.run(6);
  return r;
}

t('1 没有大词：字占满整条，字号不比有大词时小，行数不比它多；没给这个字段照旧', () => {
  each((w, k, m) => [[4, 14], [6, 22], [8, 40]].forEach(([n, len]) => {
    const labels = text(n, len);
    const a = lay(w, k, labels, false);
    const b = lay(w, k, labels, true);
    assert(b.tw > a.tw + 40 && b.tx + b.tw <= b.W - 10, `${m} 字栏 ${a.tw} → ${b.tw}`);
    b.L.flat().forEach((s) => assert(px(b.font, s) <= b.tw + 0.5, `${m} ${s} 出界`));
    assert(b.fs > a.fs || (b.fs === a.fs && b.rows <= a.rows), `${m} ${n}×${len} 字号 ${a.fs} → ${b.fs}，行 ${a.rows} → ${b.rows}`);
    assert(b.rows * b.lh <= b.h, `${m} 字比条高`);
  }));
  const kit = { type: 'sort', items: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }] };
  assert.deepStrictEqual([kit, { ...kit, hasWord: true }, { ...kit, hasWord: false }].map((q) => C.question(q, 'paper', {}).hasWord), [false, true, false]);
});
t('1 没有大词：工具平时整个待在第一条上面，不压字；叠到字上就淡下去', () => each((w, k, m) => {
  const L = lay(w, k, text(6, 22), true);
  const r = rig(L);
  assert(r.g.tool.y <= L.top && r.g.tool.y - L.tall >= area(w, 'order').top - 8, `${m} 工具 ${r.g.tool.y - L.tall}～${r.g.tool.y}，条从 ${L.top}`);
  assert.strictEqual(r.m.faint(), 1);
  r.m.note(note(w, 'order', 40));
  r.run(2);
  assert(r.g.tool.y < L.top + 14 || r.m.faint() < 0.3, m); // 390 上条离提示远，坐低了也碰不到字
  const e = wrong(L, (ids) => ids.slice(1));
  assert(e.g.tool.y <= L.top + 1, `${m} 错了以后工具在 ${e.g.tool.y}`);
}));
t('2 两行、四行的提示：工具整个坐到底板下面；提示收了回原位；抓一下不算捋', () => each((w, k, m) => [30, 80].forEach((chars) => [false, true].forEach((bare) => {
  const L = lay(w, k, text(8, 40), bare);
  const r = rig(L);
  const y0 = r.g.tool.y;
  const n = note(w, 'order', chars);
  r.m.note(n);
  r.run(2);
  assert(r.g.tool.y - L.tall >= n, `${m} 工具顶 ${r.g.tool.y - L.tall}，底板到 ${n}`);
  const seat = r.g.tool.y;
  const p = [LX + L.cx, seat - 12];
  assert(r.m.down(p), `${m} 坐低了也抓得住`);
  r.m.note(0);
  r.run(1);
  assert.strictEqual(r.of('answer').length, 0, `${m} 只是抓住就交了`);
  for (let i = 1; i <= 20; i += 1) { r.m.drag([p[0], p[1] + i * 20]); r.run(0.03); }
  assert.strictEqual(r.of('answer').length, 1, `${m} 往下捋要交`);
  const q = rig(L);
  q.m.note(n);
  q.run(2);
  q.m.note(0);
  q.run(2);
  assert(Math.abs(q.g.tool.y - y0) < 0.5, `${m} 没回原位`);
}))));
t('3 缝全开：最下面一条不出屏幕，每道缝还看得出；地方够时照原样开', () => each((w, k, m) => [1, 2, 3].forEach((rows) => {
  const a = area(w, 'order', rows);
  const L = lay(w, k, text(8, 40), false, rows);
  const all = wrong(L, (ids) => ids.slice(1));
  const low = Math.max(...all.g.s.map((s) => s.y + s.oy + L.h));
  assert(low <= a.h - 5.9, `${m} 题面 ${rows} 行，最下面到 ${low}，屏高 ${a.h}`);
  assert(all.g.sag / 7 >= Math.min(MAT[k].gap, 2.9), `${m} 缝只有 ${all.g.sag / 7}`);
  const one = wrong(L, (ids) => [ids[3]]);
  assert(one.g.sag >= MAT[k].gap - 0.2, `${m} 只断一处时缝 ${one.g.sag}`);
  if (w === 390 && rows === 1) assert(all.g.sag > Math.min(40, 7 * MAT[k].gap - 0.5), `${m} 390 上缝 ${all.g.sag}`);
})));
t('3 放不下宠物：tight，不说话，只露到最后一条下面', () => {
  const a = area(320, 'order');
  const L = lay(320, 'paper', text(8, 40));
  const box = { top: L.top, h: L.h, n: 8, sag: wrong(L, (ids) => ids.slice(1)).g.sag };
  const s = pet.spot(a, box);
  assert.strictEqual(s.tight, true);
  assert.strictEqual(cue.bad(pet, { area: a, box, nth: 1, hp: 5 }).line, '');
  const four = lay(390, 'paper', text(4, 10));
  assert.strictEqual(pet.spot(area(390, 'order'), { top: four.top, h: four.h, n: 4, sag: 21 }).tight, false);
});
t('4 每一条的最后一行都不止一个字，字还是那些字', () => each((w, k, m) => {
  let small = 0;
  for (let n = 4; n <= 8; n += 1) {
    for (let len = 10; len <= 40; len += 1) {
      [false, true].forEach((bare) => {
        const labels = text(n, len).map((s) => `${s}。`);
        const L = lay(w, k, labels, bare);
        if (L.fs > 14.6) return;
        small += 1;
        L.L.forEach((l, i) => {
          assert.strictEqual(l.join(''), labels[i]);
          assert(l.length < 2 || Array.from(l[l.length - 1].replace(/。/g, '')).length > 1, `${m} ${n}×${len} 末行「${l[l.length - 1]}」`);
          l.forEach((s) => assert(px(L.font, s.replace(/。$/, '')) <= L.tw + 0.51, `${m} 「${s}」出界`)); // 行尾标点照旧可以挂出去
        });
      });
    }
  }
  assert(small > 10, `${m} 只量到 ${small} 份小字`);
}));
t('合成一张以后：首尾两行不碰四周的边', () => each((w, k, m) => {
  const L = lay(w, k, text(8, 40));
  const free = (L.h - L.rows * L.lh + L.lh - L.fs) / 2;
  if (k === 'cyber' || k === 'stardust') assert(free + inset(L, 0) >= 7 && free - inset(L, 7) >= 7, `${m} 离边 ${free + inset(L, 0)}`);
  assert(Math.abs(inset(L, 0) - inset(L, 1)) < L.h - L.rows * L.lh, `${m} 上下两条挤到一起`);
}));
t('5 成品图给 least：照它缩，条上的字正好 9 px 上下', () => {
  let def = null;
  const was = global.Component;
  global.Component = (d) => { def = d; };
  require(`${DIR}index.js`);
  global.Component = was;
  assert.strictEqual(def.properties.note.value, 0);
  const jobs = [];
  each((w, k, m) => {
    const L = lay(w, k, text(8, 40));
    const game = { word: '', stage: { dpr: 2, canvas: { width: 0, height: 0 } }, cut: {}, at: {}, layout: L };
    jobs.push(new Promise((ok) => {
      const me = { game, on: true, setData() {}, where: () => ({}), triggerEvent: (n, d) => ok(d) };
      def.methods.finish.call(me, 1);
    }).then(({ least }) => assert(least * L.fs >= Math.min(9, L.fs) && least * L.fs < 9.02, `${m} ${least} × ${L.fs}`)));
  });
  Promise.all(jobs).then(() => { assert.strictEqual(jobs.length, 8); console.log(`${count} 项全过`); }).catch((e) => { console.error(e); process.exit(1); });
});
