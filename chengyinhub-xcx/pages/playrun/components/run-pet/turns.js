/* 选图一次答对：原地转一圈。直接从五张原图里取格子，和网页一样；五张到齐才转，取不齐就不转。
   不先拼进离屏画布：安卓上拼好的那一小张底是黑的，转起来是一个黑方框。
   五张只在转的这一下里同时留着：一张一张取，转完马上放。
   const t = createTurns({ sheets });
   t.load(names)   记下要哪几张；t.pull() 每帧叫一次：到一张取下一张
   t.at(ms, {acts, ms, cw})  转到 ms 毫秒时画什么：{name, frame, flip, prev, mix}，转完是 null
   t.free() */
const { FADE } = require('./clips.js');
const FPS = 20, MOST = 5;
function createTurns(o) {
  let list = [];
  /* 背对着那一格的正中间左右翻：前一半照走的方向，后一半翻过来；正脸不翻 */
  const one = (t, x) => { const i = Math.min(x.acts.length - 1, Math.floor(t / x.ms)), a = x.ms, b = (x.acts.length - 1) * x.ms, mid = (a + b) / 2, side = t < a || t >= b ? false : (t < mid) === !x.cw; return { i, name: x.acts[i], frame: Math.floor((t - i * x.ms) / 1000 * FPS) % 2, flip: side }; };
  return {
    load(names) { this.free(); list = names.filter((k, i, l) => l.indexOf(k) === i).slice(0, MOST); },
    pull() { const i = list.findIndex(k => !o.sheets.ready(k)); if (list.length) o.sheets.hold(i < 0 ? list : list.slice(0, i + 1)); },
    get ready() { return list.length > 0 && list.every(k => o.sheets.ready(k)); },
    at(t, x) {
      if (t >= x.acts.length * x.ms) return null; const s = one(t, x), t0 = s.i * x.ms, p = s.i ? one(t0 - 1, x) : null;
      return { name: s.name, frame: s.frame, flip: s.flip, prev: p ? { name: p.name, frame: p.frame, flip: s.flip } : null, mix: p ? Math.min(1, (t - t0) / FADE) : 1 };
    },
    free() { if (list.length) o.sheets.hold([]); list = []; }
  };
}
module.exports = { createTurns };
