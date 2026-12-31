'use strict';
// 照片题的图先取好：故事里看得见这一站的卡、上一站答完时，故事页就叫 want。开题时 pics.js 来拿，同一个地址不再发一次。
// 取图用现成的 core/assets.js；一次最多同时取三张，最多留一道题的四张。离开这一局 stop，没取完的也不取了。
const { createAssets } = require('../../../core/assets.js');

const ONCE = 3, KEEP = 4, WAIT = 60000;
let box = null, line = [], busy = 0, owner, wanted = [];

function pump() {
  while (box && busy < ONCE && line.length) {
    const from = box; busy += 1;
    from.image(line.shift()).then(() => { if (box === from) { busy -= 1; pump(); } });
  }
}
/** 地址就是题里那一份，一个字不改 */
function want(urls, key) {
  if (key !== owner) stop();
  owner = key;
  const canvas = !box && typeof wx !== 'undefined' && wx.createOffscreenCanvas ? wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 }) : null;
  if (!box) { if (!canvas || typeof canvas.createImage !== 'function') return; box = createAssets({ canvas, base: '', limit: KEEP, wait: WAIT }); }
  const next = [...new Set(urls.filter(Boolean).slice(0, KEEP))];
  wanted.forEach(u => { if (!next.includes(u)) box.drop(u); });
  wanted = next;
  line = next.filter(u => !box.has(u));
  pump();
}
/** 题来拿：取好的、还在路上的都交出去，以后归题管。没有就是 null */
function take(url) {
  if (!box) return null;
  line = line.filter((u) => u !== url);
  return box.give(url);
}
function stop(key) {
  if (arguments.length && owner !== key) return;
  owner = undefined;
  wanted = []; line = []; busy = 0;
  if (box) box.free();
  box = null;
}

module.exports = { want, take, stop };
