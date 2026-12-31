// 按 subpackageMember/components/cy-illus 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
// cy-illus 风格 B v2 精致插画(l-iconsB 2026-11-11,业主「both ok」批准)。
// 下面「原型逐字」一段从 docs/delivery/questo-ui-20261109/proto/icons/icons-b.js(原型分支 claude/questo-ui-brief-20261109)原样拷来,
// 只去掉两格缩进;改原型就重新拷这一段,别在这里手改图形。
// 小程序不能内联 <svg>、也不能给 SVG 里的子元素做动画,所以按原型 icons.css 里会动的部件把每枚图切成几层:
//   顶层元素(<g class="mg"> / 地影 / 闪光星 …)各成一层 view;层里再按会动的子部件(gem / glint / ck / hl …)切成几张同尺寸的 data URI 图。
//   每张图都是完整的 120×120 画布,叠在一起与原型逐像素一致;动作只改这些层的 transform / opacity / clip-path(index.wxss .ib--*)。
'use strict';
// ---- 原型逐字(icons-b.js 第 7–80 行)----
var K = '#121213', W = '#FFFFFF';
var C = { lime: '#CDFF71', limeD: '#9ED53A', sky: '#8EC5FF', skyD: '#3F86E8', coral: '#FF8E6B', coralD: '#E25A3A', gold: '#FFC94F', goldD: '#E39A17', vio: '#B9A3FF', vioD: '#7C62E6', paper: '#F6F3EC', paperD: '#D9D3C4', grey: '#C9CBD2', greyD: '#9A9DA8' };
var ST = 'stroke="' + K + '" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"';
function F(c) { return 'fill="' + c + '" ' + ST; }
var LN = 'fill="none" ' + ST, HI = 'fill="none" stroke="' + W + '" stroke-width="3.5" stroke-linecap="round"', HI2 = 'fill="none" stroke="rgba(255,255,255,.7)" stroke-width="3" stroke-linecap="round"';
function star4(cx, cy, r, fill, cls) { return '<path class="sp ' + (cls || '') + '" d="M' + cx + ' ' + (cy - r) + 'Q' + (cx + r * .16) + ' ' + (cy - r * .16) + ' ' + (cx + r) + ' ' + cy + 'Q' + (cx + r * .16) + ' ' + (cy + r * .16) + ' ' + cx + ' ' + (cy + r) + 'Q' + (cx - r * .16) + ' ' + (cy + r * .16) + ' ' + (cx - r) + ' ' + cy + 'Q' + (cx - r * .16) + ' ' + (cy - r * .16) + ' ' + cx + ' ' + (cy - r) + 'Z" fill="' + (fill || C.lime) + '" stroke="' + K + '" stroke-width="3" stroke-linejoin="round" style="transform-origin:' + cx + 'px ' + cy + 'px"/>'; }
function ground(w, cx) { return '<ellipse class="gd" cx="' + (cx || 60) + '" cy="107" rx="' + (w || 30) + '" ry="5" fill="' + K + '" opacity=".10"/>'; }
function dot(cx, cy, r, c, cls) { return '<circle class="' + (cls || 'cf') + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + c + '" stroke="' + K + '" stroke-width="2.5" style="transform-origin:' + cx + 'px ' + cy + 'px"/>'; }
var D = {
  clue: ground(28) +
    '<g class="note"><path d="M40 74l26-6 6 26-26 6z" ' + F(C.paper) + '/><path d="M46 80l14-3M48 88l14-3" ' + LN + ' stroke-width="3"/><path d="M58 68l10-2 2 8" fill="' + C.coral + '" stroke="' + K + '" stroke-width="3.5" stroke-linejoin="round"/></g>' +
    '<g class="mg"><path d="M74 74 102 102" stroke="' + K + '" stroke-width="15" stroke-linecap="round"/><path d="M78 78l20 20" stroke="' + C.goldD + '" stroke-width="7" stroke-linecap="round"/><path d="M80 80l5 5" ' + HI2 + '/>' +
    '<circle cx="50" cy="50" r="31" ' + F(C.gold) + '/><path d="M50 19a31 31 0 0 1 0 62z" fill="' + C.goldD + '" opacity=".85"/><circle cx="50" cy="50" r="31" ' + LN + '/>' +
    '<circle cx="50" cy="50" r="22" fill="' + C.sky + '"/><path d="M50 28a22 22 0 0 1 0 44z" fill="' + C.skyD + '" opacity=".55"/><circle cx="50" cy="50" r="22" ' + LN + ' stroke-width="3.5"/>' +
    '<path class="glint" d="M36 46c2-7 7-12 14-14" ' + HI + '/><path class="glint2" d="M60 36l2-2" ' + HI + '/></g>' + star4(96, 30, 7, C.lime, 'found') + star4(22, 26, 5, W, 'found f2'),
  key: ground(30) +
    '<g class="kb"><path d="M56 56 98 98" stroke="' + K + '" stroke-width="16" stroke-linecap="round"/><path d="M56 56 98 98" stroke="' + C.gold + '" stroke-width="8" stroke-linecap="round"/><path d="M58 52l-3 3" ' + HI2 + '/>' +
    '<path d="M84 72l12-12M94 82l12-12" stroke="' + K + '" stroke-width="12" stroke-linecap="round"/><path d="M84 72l12-12M94 82l12-12" stroke="' + C.goldD + '" stroke-width="5" stroke-linecap="round"/>' +
    '<circle cx="40" cy="40" r="24" ' + F(C.gold) + '/><path d="M40 16a24 24 0 0 1 0 48z" fill="' + C.goldD + '" opacity=".85"/><circle cx="40" cy="40" r="24" ' + LN + '/>' +
    '<g class="gem"><path d="M40 26l12 12-12 16-12-16z" ' + F(C.vio) + '/><path d="M40 26l12 12-12 16z" fill="' + C.vioD + '" opacity=".7"/><path d="M40 26l12 12-12 16-12-16z" ' + LN + ' stroke-width="3.5"/><path d="M34 36l5-5" ' + HI + '/></g><path d="M24 32c2-5 6-9 11-10" ' + HI + '/></g>' + star4(100, 28, 7, C.lime, 'click') + star4(22, 84, 5, W, 'click f2'),
  success: ground(30) +
    '<g class="tile"><rect x="26" y="24" width="68" height="68" rx="20" ' + F(C.lime) + '/><path d="M60 24h14c11 0 20 9 20 20v28c0 11-9 20-20 20H60z" fill="' + C.limeD + '" opacity=".75"/><rect x="26" y="24" width="68" height="68" rx="20" ' + LN + '/><path d="M34 40c1-5 5-9 10-10" ' + HI + '/>' +
    '<path class="ck" d="M42 60l12 12 24-26" fill="none" stroke="' + K + '" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><path class="ck" d="M42 60l12 12 24-26" fill="none" stroke="' + W + '" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>' +
    '<g class="conf"><rect class="cf" x="98" y="22" width="9" height="9" rx="2" fill="' + C.coral + '" stroke="' + K + '" stroke-width="2.5" style="transform-origin:102px 26px"/>' + dot(20, 32, 4, C.sky) + dot(104, 64, 3.5, C.gold) + '<rect class="cf" x="14" y="68" width="8" height="8" rx="2" fill="' + C.vio + '" stroke="' + K + '" stroke-width="2.5" style="transform-origin:18px 72px"/>' + star4(96, 92, 6, W) + '</g>',
};
var NAMES = {
  clue: '线索',
  key: '钥匙',
  success: '成功',
};
function S4(cx, cy, r, c) { return '<path d="M' + cx + ' ' + (cy - r) + 'Q' + (cx + r * .16) + ' ' + (cy - r * .16) + ' ' + (cx + r) + ' ' + cy + 'Q' + (cx + r * .16) + ' ' + (cy + r * .16) + ' ' + cx + ' ' + (cy + r) + 'Q' + (cx - r * .16) + ' ' + (cy + r * .16) + ' ' + (cx - r) + ' ' + cy + 'Q' + (cx - r * .16) + ' ' + (cy - r * .16) + ' ' + cx + ' ' + (cy - r) + 'Z" fill="' + c + '" stroke="' + K + '" stroke-width="3" stroke-linejoin="round"/>'; }
var D2 = {
  sparkles: '<g>' + S4(50, 58, 28, C.lime) + S4(88, 30, 13, C.gold) + S4(86, 88, 9, C.coral) + S4(24, 92, 6, W) + '</g>',
};
var NAMES2 = {
  sparkles: '闪光',
};
var LIST2 = Object.keys(D2);
LIST2.forEach(function (k) { D[k] = D2[k]; NAMES[k] = NAMES2[k]; });
// 每枚图里需要单独动的子部件(原型 icons.css 里有动画的选择器);'*' = 组里每个子元素各自一层(纸屑 / 爆星各自转)。
var SPLIT = {
  clue: { mg: ['glint'] },
  key: { kb: ['gem'] },
  success: { tile: ['ck'], conf: '*' },
};
var GENERIC = { sp: 1, cf: 1, p: 1, c: 1 };
/** 顶层元素切分:返回 [{ tag, cls, inner, full }],只认这份原型里出现的写法(自闭合 / 成对标签,不含注释与 CDATA)。 */
function elems(s) {
  var out = [], re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g, m, depth = 0, start = 0, head = null;
  while ((m = re.exec(s))) {
    var closing = m[1] === '/', self = m[4] === '/';
    if (!closing && depth === 0) { start = m.index; head = m; }
    if (closing) depth--; else if (!self) depth++;
    if (depth === 0) {
      var cm = /\sclass="([^"]*)"/.exec(head[3]);
      out.push({ tag: head[2], cls: cm ? cm[1] : '', inner: s.slice(head.index + head[0].length, m.index), full: s.slice(start, re.lastIndex), self: !closing });
    }
  }
  return out;
}
/** class → 层名:去掉 sp / cf / p / c 这类通用名后用 - 连起来(「grain g2」→ grain-g2、「p p1」→ p1、「sp found f2」→ found-f2);只剩通用名时用 sp。 */
function keyOf(cls) {
  var t = String(cls || '').split(/\s+/).filter(Boolean);
  var k = t.filter(function (x) { return !GENERIC[x]; }).join('-');
  return k || (t.indexOf('sp') >= 0 ? 'sp' : '');
}
function pushMerged(list, k, svg) {
  var last = list[list.length - 1];
  if (last && last.k === k) last.svg += svg; else list.push({ k: k, svg: svg });
}
/** 一枚图 → 层:[{ k, g(是否原型里的 <g>,决定默认进场), parts: [{ k, svg }] }];同名相邻的合并成一张图。 */
function split(name) {
  var rule = SPLIT[name] || {}, layers = [];
  elems(D[name]).forEach(function (e) {
    var k = keyOf(e.cls), g = e.tag === 'g' && !e.self, parts = [];
    var sub = g && rule[k];
    if (sub) {
      elems(e.inner).forEach(function (c, i) {
        var ck = sub === '*' ? k + '-' + i : (sub.indexOf(keyOf(c.cls)) >= 0 ? keyOf(c.cls) : '');
        pushMerged(parts, ck, c.full);
      });
    } else {
      parts.push({ k: '', svg: g ? e.inner : e.full });
    }
    var last = layers[layers.length - 1];
    if (!g && !k && last && !last.g && !last.k) { last.parts[0].svg += e.full; return; }
    layers.push({ k: k, g: g, parts: parts });
  });
  return layers;
}
function has(name) { return Object.prototype.hasOwnProperty.call(D, name); }
module.exports = { NAMES: NAMES, has: has, split: split };
// 动作时间表(毫秒,原型 icons.css 各 @keyframes 的百分比 × 周期换算)。小程序这里不新增 keyframes(棘轮 146),
// 改成组件按时间表在根上加类:进场阶段 e1…(加上就不再去掉)、待机阶段 p1…(一圈内逐个累加,周期 T 到了全部撤掉重来)。
// 每个阶段要变成什么样、过渡多久,写在 index.wxss 的 .ib--<名字>.eN / .pN 里;idleAt = 进场后多久开始待机(原型的 calc(var(--ic-d) + …))。
var MOTION = {
  clue: { idleAt: 900, T: 3600, steps: [0, 790, 1800, 2160, 2592, 2700, 2808, 3168, 3312] },
  key: { idleAt: 1100, T: 3400, steps: [1360, 1700, 1972, 2040, 2380, 2652, 2856, 3128] },
  success: { enter: [850, 1090] },
};
module.exports.MOTION = MOTION;
