/* 掉心震一下：0.3 秒走五段，数照网页 proto/run/src/feel.js:46。只有故事页用；题目里不晃，四套外观都一样（2026-12-24 业主定）。
   put(样式) 每段给一次，挂在要抖的那一层上，走完给空串；走的是过渡，样式表里不用写动画。减弱动态时别叫 go。 */
const LEGS = [[38, -15.4, -4.6], [42, 13.1, -3.9], [48, -8.5, -2.5], [57, 4.6, -1.4], [115, 0, 0]];

function createQuake(put) {
  let t = 0;
  const leg = (i) => {
    if (i === LEGS.length) { put(''); return; }
    const [ms, x, y] = LEGS[i];
    put('transform:translate(' + x + 'rpx,' + y + 'rpx);transition:transform ' + ms + 'ms linear,opacity .35s;');
    t = setTimeout(() => leg(i + 1), ms);
  };
  return { go() { clearTimeout(t); leg(0); }, free() { clearTimeout(t); } };
}

module.exports = { createQuake };
