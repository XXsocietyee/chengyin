/* 选图一次答对：原地转一圈。网页同时用五张转身的图；手机上同时在用的图最多两张，
   所以一张一张取，每张只留前两格，拼成一小张再放。取不齐就不转，和网页一样。
   const t = createTurns({ sheets, clock, make(w, h) → 画布 });
   t.load(names)   开始取；t.want() 现在要取的那一张（给 actor.warm），取完是 null
   t.pull()        每帧叫一次：到了就拼进去
   t.at(ms, {acts, ms, cw})  转到 ms 毫秒时画什么：{name, frame, flip, prev, mix}，转完是 null
   t.free() */
const { COLS, FADE, boxOf, WIDE } = require('./clips.js');
const TURN = 'turn', FPS = 20;
function createTurns(o) {
  let list = [], got = {}, cv = null, n = 0;
  const cell = name => got[name] * 2;
  function put(name, im) {
    const w = im.width / COLS, h = im.height / 2, b = boxOf(w, h), k = w / b.w, W = Math.round(WIDE.w * k), H = Math.round(WIDE.h * k), dx = (WIDE.w - b.w) / 2 * k, dy = (WIDE.foot - b.foot) * k; if (!cv) { cv = o.make(W * COLS, H * 2); if (!cv) return; }   // 两种格子混着拼：都放进方格子，脚对脚
    const c = cv.getContext('2d'), i = n * 2; for (let f = 0; f < 2; f++) c.drawImage(im, f * w, 0, w, h, (i + f) % COLS * W + dx, Math.floor((i + f) / COLS) * H + dy, w, h);
    got[name] = n++;
  }
  /* 背对着那一格的正中间左右翻：前一半照走的方向，后一半翻过来；正脸不翻 */
  const one = (t, x) => { const i = Math.min(x.acts.length - 1, Math.floor(t / x.ms)), a = x.ms, b = (x.acts.length - 1) * x.ms, mid = (a + b) / 2, side = t < a || t >= b ? false : (t < mid) === !x.cw; return { i, frame: cell(x.acts[i]) + (Math.floor((t - i * x.ms) / 1000 * FPS) % 2), flip: side }; };
  return {
    load(names) { this.free(); list = names.filter((k, i, l) => l.indexOf(k) === i).slice(0, COLS); },
    want: () => list.find(k => got[k] == null) || null,
    pull() { list.forEach(k => { const im = got[k] == null && o.sheets.get(k); if (im) put(k, im); }); },
    get ready() { return !!cv && list.length > 0 && list.every(k => got[k] != null); },
    at(t, x) {
      if (t >= x.acts.length * x.ms) return null; const s = one(t, x), t0 = s.i * x.ms, p = s.i ? one(t0 - 1, x) : null;
      return { name: TURN, frame: s.frame, flip: s.flip, prev: p ? { name: TURN, frame: p.frame, flip: s.flip } : null, mix: p ? Math.min(1, (t - t0) / FADE) : 1 };
    },
    image: () => cv,
    free() { if (cv) cv.width = cv.height = 1; cv = null; got = {}; n = 0; list = []; }
  };
}
module.exports = { createTurns, TURN };
