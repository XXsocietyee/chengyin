'use strict';
// 指认：图下面写名字，最下面留一块写这个人的名字、身份说明和证词。这里只算地方，px。
const { rowsOf } = require('../q-shell/layout.js');

const NAME = 24;       // 每张图下面的名字要占多高
const HEAD = 24;       // 名字
const LINE = 21;
const FS = 14.5;
const AIR = 6;

const side = (a) => (a.w < 350 ? 20 : 28);
const lines = (list, w) => list.filter(Boolean).reduce((n, t) => n + rowsOf(t, w, FS), 0);

/** 那块多高：身份说明一定整段放得下；证词有地方就一起放，放不下在里面滚 */
function high(people, a) {
  const w = a.w - side(a) * 2, H = a.bottom - a.top;
  const must = Math.max(...people.map((p) => lines([p.identity], w)));
  const all = Math.max(...people.map((p) => lines([p.identity].concat((p.testimony || []).map((t) => `「${t}」`)), w)));
  const spare = Math.floor((H * 0.42 - HEAD) / LINE);
  return HEAD + Math.max(must, Math.min(all, spare)) * LINE;
}
const top = (people, a) => a.bottom - high(people, a) - AIR;
const box = (people, a) => `left:${side(a)}px;top:${a.bottom - high(people, a)}px;width:${a.w - side(a) * 2}px;height:${high(people, a)}px`;
/** 读屏：一次把这个人说完 */
const read = (p) => [p.name, p.identity].concat(p.testimony || []).filter(Boolean).join('，');

module.exports = { NAME, high, top, box, read };
