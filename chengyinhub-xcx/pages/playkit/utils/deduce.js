'use strict';
/* r17 #18 推理 kit 家族(卷宗 / 证言 / 街道序列)的纯函数:组件与单测共用。
   判定不在这里 —— 答案从不下发(服务端 DeductionKits),这里只摆题面、拼提交形状。 */
const { toList } = require('./kit-list.js');

const KIND = { person: '人', object: '物', place: '地', time: '时', motive: '因' };
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const DIR_ZH = { N: '北', NE: '东北', E: '东', SE: '东南', S: '南', SW: '西南', W: '西', NW: '西北' };

/** 「{b1}在{b2}…」→ 文字段与空格段;空格段带上已填的卡(fill: blankId → chipId)。 */
function segs(panel, fill, chipById) {
  const out = [];
  const blanks = {};
  toList(panel && panel.blanks).forEach((b) => { blanks[b.id] = b; });
  String((panel && panel.text) || '').split(/(\{[A-Za-z0-9_-]+\})/).forEach((part) => {
    const m = /^\{(.+)\}$/.exec(part);
    if (!m || !blanks[m[1]]) { if (part) out.push({ k: 's' + out.length, t: part }); return; }
    const chip = chipById[(fill || {})[m[1]]];
    out.push({ k: 's' + out.length, b: m[1], label: chip ? chip.label : '', kind: chip ? chip.kind : ((blanks[m[1]].accepts || [])[0] || '') });
  });
  return out;
}

function complete(panel, fill) {
  return toList(panel && panel.blanks).every((b) => fill && fill[b.id]);
}

/** 交卷形状:逐句交 {panelId, fill};成组确认(confirmInSets>0)把填满的未定稿句一起交 {fills}。 */
function casebookPayload(panels, fills, current, sets) {
  if (!(sets > 0)) return { panelId: current.id, fill: Object.assign({}, fills[current.id]) };
  const out = {};
  toList(panels).forEach((p) => { if (!p.locked && complete(p, fills[p.id])) out[p.id] = Object.assign({}, fills[p.id]); });
  return { fills: out };
}

/** 方位角 → 最近的方向(4 向或 8 向) */
function dirOf(deg, n) {
  const step = n === 8 ? 45 : 90;
  const i = Math.round((((Number(deg) % 360) + 360) % 360) / step) % (360 / step);
  return DIRS[i * (step / 45)];
}

function rose(n) { return (n === 8 ? DIRS : ['N', 'E', 'S', 'W']).map((id) => ({ id, label: DIR_ZH[id] })); }

/** 方向模式交原始读数(服务端按容差复核);点选与传感器兜底交序列。 */
function streetPayload(steps, raw) {
  return raw ? { bearings: steps.map((s) => Math.round(s.deg)) } : { seq: steps.map((s) => s.id) };
}

module.exports = { KIND, DIR_ZH, segs, complete, casebookPayload, dirOf, rose, streetPayload };
