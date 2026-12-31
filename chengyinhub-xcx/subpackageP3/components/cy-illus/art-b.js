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
function scallop(cx, cy, r, n, amp) { var d = ''; for (var i = 0; i <= n * 2; i++) { var a = Math.PI * 2 * i / (n * 2) - Math.PI / 2, rr = r + (i % 2 ? amp : -amp * .2); d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1); } return d + 'Z'; }
function star5(cx, cy, r, fill, sw) { var d = ''; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + Math.PI * i / 5, rr = i % 2 ? r * .46 : r; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1); } return '<path d="' + d + 'Z" fill="' + (fill || K) + '" stroke="' + K + '" stroke-width="' + (sw == null ? 3 : sw) + '" stroke-linejoin="round"/>'; }
function dot(cx, cy, r, c, cls) { return '<circle class="' + (cls || 'cf') + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + c + '" stroke="' + K + '" stroke-width="2.5" style="transform-origin:' + cx + 'px ' + cy + 'px"/>'; }
var D = {
  clue: ground(28) +
    '<g class="note"><path d="M40 74l26-6 6 26-26 6z" ' + F(C.paper) + '/><path d="M46 80l14-3M48 88l14-3" ' + LN + ' stroke-width="3"/><path d="M58 68l10-2 2 8" fill="' + C.coral + '" stroke="' + K + '" stroke-width="3.5" stroke-linejoin="round"/></g>' +
    '<g class="mg"><path d="M74 74 102 102" stroke="' + K + '" stroke-width="15" stroke-linecap="round"/><path d="M78 78l20 20" stroke="' + C.goldD + '" stroke-width="7" stroke-linecap="round"/><path d="M80 80l5 5" ' + HI2 + '/>' +
    '<circle cx="50" cy="50" r="31" ' + F(C.gold) + '/><path d="M50 19a31 31 0 0 1 0 62z" fill="' + C.goldD + '" opacity=".85"/><circle cx="50" cy="50" r="31" ' + LN + '/>' +
    '<circle cx="50" cy="50" r="22" fill="' + C.sky + '"/><path d="M50 28a22 22 0 0 1 0 44z" fill="' + C.skyD + '" opacity=".55"/><circle cx="50" cy="50" r="22" ' + LN + ' stroke-width="3.5"/>' +
    '<path class="glint" d="M36 46c2-7 7-12 14-14" ' + HI + '/><path class="glint2" d="M60 36l2-2" ' + HI + '/></g>' + star4(96, 30, 7, C.lime, 'found') + star4(22, 26, 5, W, 'found f2'),
  badge: ground(26) +
    '<g class="rib"><path d="M46 64 34 108l14-7 6 10 6-46z" ' + F(C.coral) + '/><path d="M46 64l-4 16 12 2 2-16z" fill="' + C.coralD + '" opacity=".7"/><path d="M74 64l12 44-14-7-6 10-6-46z" ' + F(C.coral) + '/><path d="M74 64l4 16-12 2-2-16z" fill="' + C.coralD + '" opacity=".7"/></g>' +
    '<g class="md"><path d="' + scallop(60, 50, 29, 12, 3.5) + '" ' + F(C.gold) + '/><path d="M60 21a29 29 0 0 1 0 58z" fill="' + C.goldD + '" opacity=".8"/><path d="' + scallop(60, 50, 29, 12, 3.5) + '" ' + LN + '/>' +
    '<circle cx="60" cy="50" r="19" ' + F(W) + ' stroke-width="3.5"/><circle cx="60" cy="50" r="19" fill="' + C.paperD + '" opacity=".5" clip-path="inset(0 0 0 50%)"/><path d="M46 46c2-6 7-10 13-11" ' + HI + '/>' + star5(60, 50, 11, K) + '</g>' +
    '<g class="burst">' + star4(98, 26, 7, C.lime) + star4(20, 40, 5, C.lime) + dot(102, 56, 3, C.sky) + dot(24, 70, 3, C.coral) + '</g>',
};
var NAMES = {
  clue: '线索',
  badge: '勋章',
};
// ---- 原型逐字结束 ----

// ---- D-118 补画(2026-11-12,业主「可以一起优化 整个app要统一风格的」):v2 原型没画的另外 15 枚,按同一套光影 / 调色盘 / 4.5 描边 / 120 网格补成风格 B ----
// 做法与上面一致:地影 + 一件主体(纸色 / 金 / 天蓝 / 珊瑚 / 紫 / 柠檬绿,下半深一档,左上白高光)。M(元素, 亮, 暗) = 填色 + 右半深色 + 描边。
// 不进 SPLIT / MOTION:顶层 <g> 各自走通用弹出(.ib__g--g),与已有 B 图同一进场;没有待机往复(这 15 枚多是空态 / 小图标)。
var LN3 = 'fill="none" stroke="' + K + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
function M(el, c, dk) { return '<' + el + ' ' + F(c) + '/>' + (dk ? '<' + el + ' fill="' + dk + '" opacity=".55" clip-path="inset(0 0 0 52%)"/>' : '') + '<' + el + ' ' + LN + '/>'; }
function R(x, y, w, h, r, c, dk) { return M('rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '"', c, dk); }
function Cr(x, y, r, c, dk) { return M('circle cx="' + x + '" cy="' + y + '" r="' + r + '"', c, dk); }
function Pa(d, c, dk) { return M('path d="' + d + '"', c, dk); }
function S4(cx, cy, r, c) { return '<path d="M' + cx + ' ' + (cy - r) + 'Q' + (cx + r * .16) + ' ' + (cy - r * .16) + ' ' + (cx + r) + ' ' + cy + 'Q' + (cx + r * .16) + ' ' + (cy + r * .16) + ' ' + cx + ' ' + (cy + r) + 'Q' + (cx - r * .16) + ' ' + (cy + r * .16) + ' ' + (cx - r) + ' ' + cy + 'Q' + (cx - r * .16) + ' ' + (cy - r * .16) + ' ' + cx + ' ' + (cy - r) + 'Z" fill="' + c + '" stroke="' + K + '" stroke-width="3" stroke-linejoin="round"/>'; }
function Hi(d) { return '<path d="' + d + '" ' + HI + '/>'; }
function Ln(d, w) { return '<path d="' + d + '" ' + (w ? LN3 : LN) + '/>'; }
var D2 = {
  stamp: ground(32) + '<g>' + R(26, 20, 68, 80, 4, C.paper, C.paperD) + R(36, 30, 48, 42, 3, C.sky, C.skyD) + '<circle cx="50" cy="44" r="6" fill="' + C.gold + '" stroke="' + K + '" stroke-width="3"/><path d="M36 72l16-16 12 10 8-6 12 12z" fill="' + C.lime + '" stroke="' + K + '" stroke-width="3.5" stroke-linejoin="round"/>' + Ln('M38 84h30M38 91h18', 1) + '</g><g>' + Cr(86, 84, 15, C.coral, C.coralD) + Ln('M79 84h14M86 77v14', 1) + '</g>',
  gem: ground(30) + '<g>' + Pa('M28 46l14-22h36l14 22-32 52z', C.vio, C.vioD) + '<path d="M42 24h36l-18 22z" fill="' + W + '" opacity=".4"/>' + Ln('M28 46h64M42 24l18 22 18-22M60 46v52', 1) + Hi('M38 40l6-9') + '</g>' + S4(98, 30, 7, C.lime),
};
var NAMES2 = {
  stamp: '邮戳 / 延伸任务',
  gem: '藏品',
};
var LIST2 = Object.keys(D2);
LIST2.forEach(function (k) { D[k] = D2[k]; NAMES[k] = NAMES2[k]; });
// 每枚图里需要单独动的子部件(原型 icons.css 里有动画的选择器);'*' = 组里每个子元素各自一层(纸屑 / 爆星各自转)。
var SPLIT = {
  clue: { mg: ['glint'] },
  badge: { burst: '*' },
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
  badge: { enter: [620, 950, 1390], idleAt: 900, T: 5200, steps: [0, 520, 1170, 1820, 2600, 3120, 3770, 4420] },
};
module.exports.MOTION = MOTION;
