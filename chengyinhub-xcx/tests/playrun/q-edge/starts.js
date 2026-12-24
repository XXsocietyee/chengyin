'use strict';
// 每种题要往横着划的，玩家起手的那一处离屏边多远。测试和表用同一份；root 换成改以前那一份就量改前。
// 字宽按一个汉字一个字高估，走的是题组件自己的排版和模型，不画。
const path = require('path');
const HERE = path.resolve(__dirname, '../../..');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], SIZE = { 320: 693, 360: 800, 373: 829, 390: 867, 407: 904 }, WIDTHS = Object.keys(SIZE).map(Number);
const wide = (s, z) => Array.from(String(s)).reduce((a, c) => a + (c > '\u2e7f' ? z : z * 0.55), 0);
const byFont = (f, t) => wide(t, Number(/([\d.]+)px/.exec(f)[1]));
const LONG = '把录音机抱到门口，按下播放，让整条街都听见她十一年前说过的那句话';

let memo = 0;
function kinds(root = HERE) {
  const C = path.join(root, 'pages/playrun/components');
  const at = (f) => require(path.join(C, f));
  const { fakeCanvas } = require(path.join(root, 'tests/playrun/m5-1/fake-canvas.js'));
  if (!global.wx) global.wx = { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://a.png' }) };
  const S = at('q-shell/layout.js'), contract = at('q-shell/contract.js'), { Clock } = at('q-kit/clock.js');
  const frame = (w) => S.frame({ w, h: SIZE[w], dpr: 2, safe: 0 }, { contentTop: 94, actionTop: 50, actionRight: 100, mid: 66 });
  const area = (w, kind) => S.area(frame(w), 32.4, kind);
  const clocked = (m) => { let t = 0; return { get t() { return t; }, go(sec, f = 60) { for (let i = 0; i < Math.round(sec * f); i += 1) { t += 1 / f; m().step(1 / f, t); } } }; };

  const K = {
    // 剧情：接着写。起笔 = 每一行的第一个字
    story(look, w, dice, labels = ['敲门', '推门']) {
      const { Model } = at('q-story/engine/model.js'), f = S.whole(frame(w)), got = [];
      let m; const c = clocked(() => m);
      m = Model({ W: w, top: f.top + 10, bottom: f.bottom - 6, look, dice, reduced: false, data: { stepId: 'a', q: '门关着', body: '里面有人说话，声音很轻。', hints: [], options: labels.map((label, i) => ({ id: `o${i}`, label })) }, measure: (t, z) => wide(t, z), now: () => c.t, on: (n, v) => { if (n === 'answer') got.push(v); } });
      c.go(4);
      const L = m.z.m.o.flatMap((r) => r.lines);
      return { m, c, got, fits: m.z.fits, dir: '→', left: Math.min(...L.map((l) => l.x)), right: null, over: Math.max(...L.map((l) => l.x + l.w)), fs: m.z.z.o };
    },
    // 选字：擦。左右都数：最左、最右那一列字的外沿；盘 = 字块盘的左沿
    spell(look, w, dice, word = '失物招领处', holes = [1, 3, 4], pool = ['物', '领', '处', '牌', '人', '头', '山', '口']) {
      const { Play } = at('q-spell/draw.js'), demo = at('q-spell/demo.js'), RUN = { run: { enabled: true, judge: null }, stop: 2 }, clock = Clock(), log = [];
      const data = contract.question({ type: 'hangman', inputMode: 'pool', title: '补上封皮的字', slots: demo.slotsOf(word, holes), pool }, look, RUN);
      const a = area(w, 'spell'), m = Play({ canvas: fakeCanvas(10, 10), webgl: false, data, area: a, look, pal: 'default', dice, reduced: true, clock, out: { set() {}, fire: (n, d) => log.push([n, d]) } }), { B, L } = m.state(), D = B.RW / B.W;
      const l = B.x + (B.px + 18 * D) / D, r = l + B.co * B.cw / D;
      return { m, clock, log, B, L, D, word, holes, dir: '↔', left: l, right: w - r, tray: L.x, trayRight: w - L.x - L.w, tile: L.size, cell: Math.min(B.cw, B.ch) / D };
    },
    // 竹简多选：往右抽。起手 = 字的左沿
    multi(look, w, dice, labels = ['窗边的灯还亮着', '半张船票', '带子里的那句话']) {
      const { createMulti } = at('q-choice/engine/multi.js'), a = area(w, 'choice'), got = [];
      let m; const c = clocked(() => m);
      m = createMulti({ options: labels.map((label, i) => ({ id: `o${i}`, label })), mat: look, dice, W: w, top: a.top, bottom: a.bottom - 60, measure: (t, z) => wide(t, z), reduced: false, now: () => c.t, answer: (x) => got.push(x), ready() {}, changed() {}, feel() {}, settle() {} });
      c.go(4);
      const { g } = m;
      return { m, c, got, dir: '→', left: Math.min(...g.rows.map((r) => (g.mid ? (w - r.w) / 2 : g.left))), right: null, over: Math.max(...g.rows.map((r) => (g.mid ? (w + r.w) / 2 : g.left + r.w))) };
    },
    // 证据表：横着划掉。起手 = 第一列的字
    table(look, w, dice) {
      const { layout } = at('q-table/engine/layout.js'), { createModel } = at('q-table/engine/model.js'), a = S.under(area(w, 'choice'), frame(w), { kind: 'table' });
      const L = layout({ columns: ['时间', '谁', '在哪', '做了什么'], rows: Array.from({ length: 5 }, (_, i) => ({ id: String(i), cells: [`20:1${i}`, '管理员', '候船室', '抱走录音机'] })), rules: [], W: w, top: a.top, bottom: a.bottom, dice, measure: (t, z) => wide(t, z) });
      let m; const c = clocked(() => m); m = createModel({ L, memo: `q-edge${memo += 1}`, reduced: false, answer() {}, settle() {}, ready() {}, feel() {}, changed() {} }); c.go(3);
      return { m, c, L, dir: '→', left: L.cx[0], right: null, over: L.cx[3] + L.cw[3] };
    },
    // 句号：把圆拨到最底下。起手 = 圆心
    dot(look, w, dice, n = 6) {
      const { Dot } = at('q-dot/engine/model.js'), { pack } = at('q-kit/pack.js'), { colors } = at('q-kit/colors.js'), k = w / 390, got = [], T = ['窗边的灯', '半张船票', '带子里的话', '登记簿', '旧手帕', '修表的人'];
      const s = Object.assign(pack(colors(look, 'default', dice), look, 2), { mc: { font: '', measureText(t) { return { width: byFont(this.font, t) }; } } }), { lead } = root === HERE ? at('q-kit/lead.js') : { lead: () => 0 };
      const g = Dot({ S: s, small: w < 390, edge: dice === false ? 0 : 6 / k, side: lead(w, dice, true) / k, H: SIZE[w] / k, top: 112 / k, data: { q: '哪一样，只有她认得？', options: T.slice(0, n).map((label, i) => ({ id: `o${i}`, label })) }, emit: (x, v) => { if (x === 'answer') got.push(v); } });
      const go = (sec) => { for (let i = 0; i < sec * 60; i += 1) g.step(1 / 60); }; go(3);
      const xs = g.live().map((q) => g.pos(q)[0] * k);
      return { g, k, go, got, dir: '绕着往下', left: Math.min(...xs), right: w - Math.max(...xs) };
    },
    // 选图：绕着圈。起手 = 示范起笔、示范镜片落下的地方
    image(look, w, dice, n = 4) {
      const { createModel } = at('q-image/engine/model.js'), a = area(w, 'image'), got = [], xs = [], rs = [];
      let m; const c = clocked(() => m);
      m = createModel({ n, look, dice, W: w, H: SIZE[w] - a.top, y0: 38, y1: a.bottom - a.top, seed: 0, kick() {}, step() {}, feel() {}, busy() {}, settle() {}, answer: (i) => got.push(i), now: () => c.t });
      c.go(0.2); m.ready(new Array(n).fill(0.75)); c.go(1);
      const one = () => { let len = 0, lens = false; m.demo(); for (let i = 0; i < 200; i += 1) { c.go(1 / 60); const { lens: q } = m.g, p = m.line(); if (q.to && !lens) { lens = true; xs.push(q.fx); } if (p.length && !len) { rs.push(p[0].slice(0, 2)); } len = p.length; } };
      one(); one();
      return { m, c, got, starts: rs, dir: '绕着圈', left: Math.min(...xs, ...rs.map((p) => p[0])), right: Math.min(...rs.map((p) => w - p[0])) };
    },
    // 分类：从上往下划，绕到句子左边、右边。起手 = 线头；停在半路的线头也算
    sorting(look, w, dice) {
      const { createModel } = at('q-sorting/model.js'), a = area(w, 'sorting'), T = ['写给渡口老站长的信，一直没寄', '磨花了的硬币', '绣着地址的蓝格子手帕，叠得很齐', '贴了邮票的信'], got = [];
      let m; const c = clocked(() => m);
      m = createModel({ data: { step: true, bins: [{ id: 'a', label: '找得到' }, { id: 'b', label: '找不到' }], items: T.map((label, i) => ({ id: `i${i}`, label })), done: {} }, area: a, look, face: 'x', dice, measure: byFont, now: () => c.t, emit: (n, d) => { if (n === 'answer') got.push(d); } });
      c.go(0.5);
      const first = m.G.tip[0], tips = [];
      // 划到第 i 条旁边就松手，再从线头接着往另一边划
      const to = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6); for (let i = 1; i <= n; i += 1) { m.move([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n]); c.go(1 / 60); } return q; };
      [-1, 1, -1].forEach((sd, i) => { const R = m.G.L.rows; let p = m.G.tip.slice(); m.down(p); if (i) p = to(p, [p[0], R[i - 1].y1 + 14]); const q = to(p, [w / 2 + sd * (w / 2 - 14), R[i].y0 - 9]); to(q, [q[0], (R[i].y0 + R[i].y1) / 2]); m.up(); c.go(0.6); tips.push(m.G.tip[0]); });
      return { m, c, got, tips, sides: m.G.L.rows.map((r) => r.side), dir: '往下，再绕左绕右', left: Math.min(first, ...tips), right: Math.min(w - first, ...tips.map((x) => w - x)) };
    },
    // 连线：把右边那条往左推。起手 = 那条的正中
    match(look, w) {
      const { layout } = at('q-match/engine/model.js'), a = area(w, 'match'), L = layout(4, w, a.top, a.bottom);
      return { dir: '←', left: L.xs + L.half / 2, right: w - L.xs - L.half / 2 };
    },
  };
  return K;
}
module.exports = { kinds, LOOKS, WIDTHS, SIZE, LONG, wide };
