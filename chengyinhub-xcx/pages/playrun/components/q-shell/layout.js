'use strict';
// 外壳的尺寸。原型按 390×844 定的数，换到别的屏幕按这里算。全部 px，纯函数。
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const len = (s) => Array.from(String(s || '')).length;

/** win {w,h,dpr,safe} chrome {contentTop,actionTop,actionRight}（utils/nav-safe-area.js） */
function frame(win, chrome) {
  const w = win.w, h = win.h, safe = win.safe || 0, roomy = clamp((h - 568) / 276, 0, 1);
  const side = w < 350 ? 20 : 28, goBottom = Math.max(safe + 10, 20), goH = 52;
  return { w, h, dpr: Math.min(win.dpr || 1, 3), safe, side, qTop: Math.round(chrome.contentTop + 2 + roomy * 17), qMax: Math.round(h * 0.3),
    headTop: chrome.actionTop, headRight: chrome.actionRight, goBottom, goH, goTop: h - goBottom - goH, bottom: h - Math.max(safe + 4, 16), readTop: Math.round(chrome.contentTop + 6 + roomy * 3) };
}
/** 题面字号：短的照原型 20，越长越小，再长就在自己那一块里滚 */
function stem(q, body, f) {
  const n = len(q) + len(body), fs = n <= 40 ? 20 : n <= 70 ? 18 : n <= 110 ? 16.5 : 15;
  return { fs, lh: Math.round(fs * (n <= 40 ? 1.62 : 1.5) * 10) / 10, max: f.qMax };
}
const NOH = '，。、；：？！）」』》”’…—,.;:?!)';
/** 最后一行别只剩一个字：从上一行让一个字下来（网页是 text-wrap: pretty，小程序没有）。只管整句中文，夹着字母数字的量不准，不动 */
function tail(text, w, fs) {
  const c = Array.from(String(text || '')), per = Math.floor(w / fs + 0.01);
  if (c.length <= per || per < 4 || c.some((x) => x < '\u2000')) return c.join('');
  let at = 0;
  while (c.length - at > per) { let n = at + per; while (n > at + 1 && NOH.includes(c[n])) n -= 1; at = n; }
  const real = c.slice(at).filter((x) => !NOH.includes(x)).length;
  if (real > 1 || at < 2) return c.join('');
  return `${c.slice(0, at - 1).join('')}\n${c.slice(at - 1).join('')}`;
}
/** 反馈那一两行：照原型 14.5；三行以上铺一层底、往下盖，手一碰题就收起来 */
function note(text, f) {
  const per = Math.floor((f.w - f.side * 2) / 14.5), rows = Math.ceil(len(text) / Math.max(1, per));
  return { long: rows > 2, max: Math.round(f.h * 0.4) };
}
const MSG = 44;
// 题面底边往下多少才是题组件的 top。原型各题自己定的，组件里又各自加了一段，这里减掉，画出来才和原型同高：
// 竹简 y0+47；排序的工具要让开两行话，是 y0+62（组件自己加 38）；选字、连线 y0+46；分类 y0+61（组件加 10）；选图 y0+58（组件加 8）
const BELOW = { choice: 47, order: 24, spell: 46, match: 46, image: 50, sorting: 51 };
/** 给题组件的那块地方。qh = 题面真正占的高 */
function area(f, qh, kind) { return { w: f.w, h: f.h, top: Math.ceil(f.qTop + Math.min(qh, f.qMax) + (BELOW[kind] || 8 + MSG)), bottom: f.bottom, dpr: f.dpr }; }
/** 整块都归题组件，只让开返回和提示那一行；高的屏再空一点，标题和原型同高（112） */
const whole = (f) => ({ w: f.w, h: f.h, top: Math.round(f.headTop + 44 + clamp((f.h - 568) / 276, 0, 1) * 13), bottom: f.bottom, dpr: f.dpr });
/** 多选、证据表要交的按钮占着最下面，题组件让到它上面 */
const under = (a, f, q) => (q && (q.multi || q.kind === 'table') ? Object.assign(a, { bottom: Math.min(a.bottom, f.goTop - 14) }) : a);
const msgTop = (f, qh) => Math.round(f.qTop + Math.min(qh, f.qMax) + 10);

/** 读回复：成品图移到上面缩好，字接在下面。th = 回复那几段的真实高 */
function read(f, at, th) {
  const top = f.readTop, floor = f.goTop - 20;
  if (!at || !(at.w > 0) || !(at.h > 0)) return { img: null, textTop: top, textMax: floor - top, textBottom: Math.min(floor, top + th) };
  const need = th ? Math.min(th, (floor - top) * 0.5) + 24 : 0, k = clamp(Math.min((floor - top - need) / at.h, (f.w - 24) / at.w), 0.3, 1);
  const x = (f.w - at.w * k) / 2, y = th ? top : Math.max(top, (floor - at.h * k) / 2), textTop = Math.round(y + at.h * k + 24);
  return { img: { x: x - at.x, y: y - at.y, k }, textTop, textMax: Math.max(0, floor - textTop), textBottom: Math.min(floor, textTop + th) };
}
/** 飞回故事：home 是故事里放成品图的位置，页面没给就按原型那张卡的位置 */
function home(f, at, to) {
  const t = to && to.w > 0 ? to : { x: f.side, y: 156, w: f.w - f.side * 2 };
  return { x: t.x - at.x, y: t.y - at.y, k: t.w / at.w };
}
/** 答对时宠物站哪：回复下面有地方就站在「继续」上面；没地方就站到它右边，按钮让开（buddy.js good） */
function stand(f, textBottom) {
  const by0 = clamp((f.goTop - 8 - textBottom) / 150, 0.5, 0.92), low = by0 <= 0.7, by = low ? 0.5 : by0;
  return { low, by: Math.round(by * 100) / 100, right: 4, bottom: low ? f.goBottom - 4 : Math.round(f.h - f.goTop - by * 9), goRight: low ? 98 : f.side };
}
const move = (m) => 'translate(' + m.x.toFixed(1) + 'px,' + m.y.toFixed(1) + 'px) scale(' + m.k.toFixed(4) + ')';

module.exports = { frame, stem, tail, note, area, whole, under, msgTop, read, home, stand, move, clamp, MSG };
