'use strict';
// 证据表排版。纯函数，单位是页面像素。measure(字, 字号, 重) → 宽。
// 上面几条规则，下面一张表：表头不动，行放不下时在表里上下拖。
const { wrap } = require('../../q-choice/engine/type.js');
const { lead: edge } = require('../../q-kit/lead.js');

const SIDE = 12;        // 表离屏幕边
const PAD = 13;         // 表的里边距
const GAP = 9;          // 两列之间
const ROW = 44;         // 一行至少这么高，手指点得准
const CHIPS = 38;       // 规则收成一排编号时多高
const LEAST = 150;      // 行至少露出这么多，不然规则收成一排编号
const FOOT = 30;        // 表下面留给「全部恢复」
const SIZES = [17, 16, 15, 14, 13, 12];

function columns(o, z, wide) {
  const m = (t, h) => o.measure(t, z, h);
  const lim = o.columns.map((c, i) => {
    const all = o.rows.map((r) => m(r.cells[i])).concat(m(c, 1));
    return { min: Math.min(z * 3.1, Math.max(...all, z)) + 1, want: Math.max(...all, z) + 1 };
  });
  const least = lim.reduce((s, l) => s + l.min, 0);
  const over = lim.reduce((s, l) => s + l.want - l.min, 0);
  const room = wide - GAP * (lim.length - 1);
  if (least >= room) return lim.map((l) => l.min * room / least);
  if (least + over <= room) return lim.map((l) => l.want + (room - least - over) / lim.length);
  return lim.map((l) => l.min + (room - least) * (l.want - l.min) / over);
}

/** o = {columns, rows, rules, W, top, bottom, measure, dice} */
function layout(o) {
  const x = SIDE;
  const w = o.W - SIDE * 2;
  const lead = o.dice === false ? PAD : edge(o.W, o.dice, true) - x;   // 开了掷骰的，从第一列的字上往右划，安卓不会当成返回
  const wide = w - PAD - lead;
  const rz = o.W < 350 ? 13 : 14;
  const rlh = Math.round(rz * 1.5);
  const kw = o.rules.reduce((s, r) => Math.max(s, o.measure(r.k, rz, 1)), 0) + 8;
  const line = (t) => o.measure(t, rz);
  const rules = o.rules.map((r) => {
    const full = wrap(r.t, w - 8 - kw, line);
    let short = r.t;
    if (full.length > 1) { while (short && line(`${short}…`) > w - 8 - kw) short = short.slice(0, -1); short += '…'; }
    return { k: r.k, full, short };
  });
  const all = rules.reduce((s, r) => s + r.full.length * rlh + 4, 0);
  const room = o.bottom - FOOT - o.top;
  const fold = all > room * 0.34;          // 规则太占地方：每条先只露一行，点了展开
  let rulesH = !rules.length ? 0 : (fold ? rules.length * (rlh + 4) : all) + 12;

  let best = null;
  for (let i = 0; i < SIZES.length; i += 1) {
    const z = SIZES[i];
    const lh = Math.round(z * 1.36);
    const cw = columns(o, z, wide);
    const cut = (t, c, h) => wrap(t, cw[c], (s) => o.measure(s, z, h));
    const hz = z < 14 ? z - 1 : z;
    const hlh = Math.round(hz * 1.3);
    const head = o.columns.map((t, c) => wrap(t, cw[c], (s) => o.measure(s, hz, 1)));
    const headH = Math.max(...head.map((l) => l.length)) * hlh + 14;
    const rows = o.rows.map((r) => {
      const cells = r.cells.map((t, c) => cut(t, c));
      return { id: r.id, cells, h: Math.max(ROW, Math.max(...cells.map((l) => l.length)) * lh + 16) };
    });
    const sum = rows.reduce((s, r) => s + r.h, 0);
    const broken = rows.concat({ cells: head }).some((r) => r.cells.some((l) => l.length > 2));
    best = { z, lh, hz, hlh, cw, head, headH, rows, sum };
    if (rulesH + headH + sum + 8 <= room && !broken) break;
  }
  const chip = fold && room - rulesH - best.headH - 8 < Math.min(LEAST, best.sum);
  if (chip) { rulesH = CHIPS; const each = w / rules.length; rules.forEach((r, i) => { r.x = x + each * i; r.w = each; }); }
  // 还有富余就把行撑开一点，最多撑一半
  const spare = room - rulesH - best.headH - best.sum - 8;
  if (spare > 0) best.rows.forEach((r) => { const more = Math.min(18, spare / best.rows.length); r.h += more; best.sum += more; });
  const cx = [];
  best.cw.reduce((s, v) => { cx.push(s); return s + v + GAP; }, x + lead);
  let y = 0;
  best.rows.forEach((r) => { r.y = y; y += r.h; });
  const y0 = o.top + rulesH;
  const view = Math.min(best.sum, room - rulesH - best.headH - 8);
  return Object.assign(best, { x, w, cx, rules, rz, rlh, kw, fold, chip, y0, view, max: Math.max(0, best.sum - view), body: y0 + best.headH, top: o.top });
}

module.exports = { layout, SIDE, PAD, GAP, FOOT, CHIPS };
