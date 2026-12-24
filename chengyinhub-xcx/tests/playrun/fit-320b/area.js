'use strict';
// 外壳在 320×568、390×844 上真给题组件的那块地方。qh 是题面占的高，一行 32.4。
const { resolveMenuChrome } = require('../../../utils/nav-safe-area.js');
const S = require('../../../pages/playrun/components/q-shell/layout.js');

const SIZE = { 320: [568, 20, 0], 390: [844, 47, 34] };
function frame(w) {
  const [h, bar, safe] = SIZE[w];
  const menu = { left: w - 94, right: w - 7, top: bar + 4, bottom: bar + 36, width: 87, height: 32 };
  return S.frame({ w, h, dpr: 2, safe }, resolveMenuChrome({ windowWidth: w, windowHeight: h, statusBarHeight: bar, pixelRatio: 2 }, menu));
}
const area = (w, kind, rows = 1) => S.area(frame(w), rows * 32.4, kind);
/** 反馈那块的底边，已经减掉外壳把题往下推的那一段。chars = 提示几个字 */
function note(w, kind, chars, rows = 1) {
  const n = S.note('提'.repeat(chars), frame(w), rows * 32.4, kind);
  return n.top + n.h - n.push;
}
module.exports = { area, note, frame };
