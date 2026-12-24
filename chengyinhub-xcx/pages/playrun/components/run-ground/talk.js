/* 气泡放哪、怎么断行。纯函数。数值照原型 .pm__bub 和 dice.js 里 head() 那一句：最宽 270，中线在头右边 18，离头顶 12，不高过 112。
   宠物模式用 pop，玩小游戏时用 small，照 hands.css 101、145 行和 pet.js 的 head()：最宽 250，中线对着头，离头顶 10，不高过 188。
   不许盖住脸：头顶上放不下时，挪到身子旁边空的那一侧。 */
const { len } = require('../run-pet/bubble.js');
const EDGE = 14, LINE = 1.5, STOP = /[，。！？、；：…）」』”,.!?]/;
/* 每种气泡：最宽、左右和上下留白、最大的字、最高到哪、离头多远、往右偏多少 */
const KIND = {
  '': { wide: 270, px: 18, py: 13, size: 16, top: 112, gap: 12, dx: 18 },
  pop: { wide: 250, px: 16, py: 11, size: 16, top: 188, gap: 10, dx: 0 }, small: { wide: 250, px: 14, py: 9, size: 15, top: 188, gap: 10, dx: 0 }
};
function split(text, em) { const a = Array.from(text), out = []; let s = ''; a.forEach(c => { if (s && len(s + c) > em && !STOP.test(c)) { out.push(s); s = c; } else s += c; }); if (s) out.push(s); return out; }
function fit(text, max, top) {
  for (const size of [16, 15, 14, 13, 12]) { if (size > top) continue; const em = max / size, all = len(text); if (all <= em) return { size, lines: [text] }; for (let e = Math.max(3, all / 2); e <= em - .6; e += .5) { const l = split(text, e); if (l.length <= 2 && l.every(q => len(q) <= em)) return { size, lines: l }; } }
  const l = split(text, max / 12 - 1), b = Array.from(l[1] || ''); while (b.length && len(b.join('') + '…') > max / 12) b.pop(); return { size: 12, lines: [l[0], b.join('') + '…'] };
}
function bubble(text, o) {
  const { wide: WIDE, px: PX, py: PY, size: BIG, gap, dx } = KIND[o.kind || ''], TOP = Math.max(KIND[o.kind || ''].top, o.kind && o.roof || 0);   // roof：宠物模式里「故事 / 它」那一排的下沿
  let max = Math.min(WIDE, o.W - EDGE * 2) - PX * 2, f = fit(text, max, BIG); const size = () => [Math.ceil(Math.max(...f.lines.map(len)) * f.size) + PX * 2 + 2, Math.ceil(f.lines.length * f.size * LINE) + PY * 2]; let [w, h] = size(), top = o.top - h - gap, cx = Math.max(w / 2 + EDGE, Math.min(o.W - w / 2 - EDGE, o.x + dx));
  /* 脸在身子上半截。压到了就放旁边 */
  const eye = o.top + o.body * .05;
  if (top < TOP) {
    top = TOP; const half = o.body * .3, right = o.W - o.x >= o.x, room = (right ? o.W - o.x : o.x) - half - EDGE;
    if (TOP + h > eye && room > 96) { f = fit(text, Math.min(max, room - PX * 2), BIG); [w, h] = size(); cx = right ? o.W - EDGE - w / 2 : EDGE + w / 2; }
    else if (TOP + h > eye) top = o.top + o.body * .5; /* 它占满了屏幕：盖在肚子上，脸露出来 */
  }
  return { lines: f.lines, size: f.size, w, h, left: Math.round(cx - w / 2), top: Math.round(top), tail: Math.round(Math.max(22, Math.min(w - 22, o.x - (cx - w / 2)))) };
}
module.exports = { bubble };
