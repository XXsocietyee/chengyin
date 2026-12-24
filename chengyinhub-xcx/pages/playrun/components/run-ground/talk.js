/* 气泡放哪、怎么断行。纯函数。数值照原型 .pm__bub 和 dice.js 里 head() 那一句：最宽 270，中线在头右边 18，离头顶 12，不高过 112。
   宠物模式用 pop，玩小游戏时用 small，照 hands.css 101、145 行和 pet.js 的 head()：最宽 250，中线对着头，离头顶 10，不高过 188。
   断行、拆句在 core/lines.js，宽是量出来的；最多四行，字不小于 13。微信里字调大了跟着大。
   不许盖住脸：头顶上放不下时，挪到身子旁边空的那一侧。 */
const { fill, big } = require('../../core/lines.js');
const EDGE = 14, LINE = 1.5;
/* 每种气泡：最宽、左右和上下留白、最大的字、最高到哪、离头多远、往右偏多少 */
const KIND = {
  '': { wide: 270, px: 18, py: 13, size: 16, top: 112, gap: 12, dx: 18 },
  pop: { wide: 250, px: 16, py: 11, size: 16, top: 188, gap: 10, dx: 0 }, small: { wide: 250, px: 14, py: 9, size: 15, top: 188, gap: 10, dx: 0 }
};
function bubble(text, o) {
  const { wide, px, py, size, gap, dx } = KIND[o.kind || ''], TOP = Math.max(o.kind ? Math.min(KIND[o.kind].top, o.H * .223) /* 矮屏跟着矮，不压到头上 */ : KIND[''].top, o.kind && o.roof || 0) /* roof：宠物模式里「故事 / 它」那一排的下沿 */, max = Math.min(wide * big(), o.W - EDGE * 2), q = { px, py, lh: LINE, weight: 500 }, eye = o.top + o.body * .05;   // 脸在身子上半截，不能压过 eye
  const high = Math.max(o.top - gap - TOP, eye - TOP), half = o.body * .3, right = o.W - o.x >= o.x, room = Math.min(max, (right ? o.W - o.x : o.x) - half - EDGE);
  /* keep：正在显示的这一句。它一跳头顶就矮一截，能不动就不动，最多缩一点，不拆第二遍；头一回排给它跳起来留一点 */
  const was = o.keep && o.keep.w <= max ? o.keep : null, easy = was ? null : fill(text, size, { ...q, max, high: high - o.body * .1 });
  let f = was && was.h <= high ? was : easy && !easy.rest && easy.h <= high ? easy : fill(text, size, { ...q, max, high }); if (was && f.rest) f = was;
  let top = Math.max(TOP, o.top - f.h - gap), cx = Math.max(f.w / 2 + EDGE, Math.min(o.W - f.w / 2 - EDGE, o.x + dx));
  /* 头顶上放不下：放身子旁边；旁边也窄（它占满了屏幕）就盖在肚子上，脸露出来 */
  if (was && was.h > high && was.w <= room) { top = TOP; cx = right ? o.W - EDGE - f.w / 2 : EDGE + f.w / 2; }   // 已经排在旁边的，再排还在旁边
  if (!was && (f.h > high || f.rest)) {
    const g = room > 96 ? fill(text, size, { ...q, max: room, high: o.H - TOP - EDGE }) : null;
    if (g && (f.h > high || !g.rest)) { f = g; top = TOP; cx = right ? o.W - EDGE - f.w / 2 : EDGE + f.w / 2; }
    else if (f.h > high) { top = o.top + o.body * .5; f = fill(text, size, { ...q, max, high: Math.max(60, o.H - EDGE - top) }); cx = Math.max(f.w / 2 + EDGE, Math.min(o.W - f.w / 2 - EDGE, o.x + dx)); }
  }
  return { ...f, px, py, left: Math.round(cx - f.w / 2), top: Math.round(top), tail: Math.round(Math.max(22, Math.min(f.w - 22, o.x - (cx - f.w / 2)))) };
}
module.exports = { bubble };
