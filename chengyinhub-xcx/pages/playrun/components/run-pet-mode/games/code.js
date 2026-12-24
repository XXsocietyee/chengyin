/* 敲：它敲一串长短，你照着敲回去。三串都对就赢，错三次就输。照原型 play3d.js 的 code。 */
const K = require('./_kit.js'), D = 20;
const shape = (s, i) => { let w = 0, x = 0; s.seq.forEach((q, j) => { const L = q ? 3 : 1.5; if (j < i) x += L; w += L; }); return x - w / 2 + (s.seq[i] ? 1.5 : .75); };
function show(s) { s.st = 'show'; s.k = 0; s.t0 = 0; s.lit = s.seq.map(() => 0); K.later(s, 420, 'beat', 0); }
function next(s) { s.seq = Array.from({ length: 3 + s.round + s.lv }, () => K.rnd(s) < .42 ? 1 : 0); if (s.seq.indexOf(1) < 0) s.seq[1] = 1; if (s.seq.indexOf(0) < 0) s.seq[0] = 0; show(s); }
module.exports = K.define('code', {
  pu: 3.4,
  init(s) { Object.assign(s, { round: 0, life: 3, seq: [], k: 0, st: 'show', t0: 0, lit: [], pop: null, down: 0 }); K.place(s, D, .9, .92); K.side(s, 14); next(s); },
  on: {
    beat(s, i) { if (i >= s.seq.length) return K.later(s, 350, 'you'); const T = s.seq[i] ? 420 : 130; K.act(s, 'poke'); K.hop(s, 0); s.lit[i] = 1; s.pop = { i, t: s.t }; s.down = 1; K.tone(s, 660, T / 1000, .16); K.buzz(s, s.seq[i] ? 'stomp' : 'tick'); K.squash(s, -3); K.later(s, T, 'rise'); K.later(s, T + 170, 'beat', i + 1); },
    rise(s) { s.down = 0; },
    you(s) { s.lit = s.seq.map(() => 0); s.st = 'you'; s.idle = 0; K.act(s, 'sniff'); },
    show, next, win(s) { K.end(s, true); }, lose(s) { K.end(s, false); }
  },
  input(s, ev) {
    if (s.st !== 'you') return;
    if (ev.type === 'down') { s.t0 = s.t || 1; s.down = 1; K.tone(s, 660, .1, .16); K.buzz(s, 'press'); return; }
    if (ev.type === 'cancel') { s.t0 = 0; s.down = 0; return; }
    if (ev.type !== 'up' || !s.t0) return;
    const long = s.t - s.t0 > 240 ? 1 : 0; s.t0 = 0; s.down = 0; if (long) K.tone(s, 660, .18, .14);
    if (long !== s.seq[s.k]) { s.st = 'bad'; s.life--; K.act(s, 'sad', 1000); K.tone(s, 150, .4, .2); K.buzz(s, 'stomp'); return s.life ? K.later(s, 1000, 'show') : K.later(s, 700, 'lose'); }
    s.pop = { i: s.k, t: s.t }; s.lit[s.k++] = 2; K.squash(s, -1.6);
    if (s.k >= s.seq.length) { s.st = 'ok'; s.round++; K.act(s, 'cheer', 900); K.hop(s, 2); K.tone(s, 988, .3, .14); K.buzz(s, 'right'); K.later(s, 950, s.round >= 3 ? 'win' : 'next'); }
  },
  /* 停手五秒，它再敲一遍给你听 */
  step(s) { if (s.st === 'you' && !s.t0 && s.idle >= K.IDLE) show(s); },
  view(s) {
    /* 亮起来的那一格先胀大再缩回去 */
    const y = s.prop.top + 2.2, d = s.prop.d, big = i => s.pop && s.pop.i === i && !s.reduced ? 1 + .35 * Math.exp(-(s.t - s.pop.t) / 111) : 1;
    return {
      things: [K.propView(s, { press: s.down, mv: { down: s.down, open: s.round / 3 } })], prog: { n: s.round, of: 3 }, left: s.life,
      marks: s.seq.map((q, i) => Object.assign({ long: q, on: s.lit[i], bad: s.st === 'bad' && i === s.k ? 1 : 0, now: s.st === 'you' && i === s.k ? 1 : 0 }, K.C.put(s.cam, d, K.clamp(s.prop.x, -.9, .9) + shape(s, i), y - .42 * (big(i) - 1), (q ? 2.3 : .85) * big(i), .84 * big(i)))),
      hint: s.st === 'you' && !s.t0 && s.k === 0 && !s.round ? { kind: 'tap', at: [K.spotAt(s, d, s.prop.x, s.prop.top * .62)], u: +((s.t % 1400) / 1400).toFixed(3), still: s.reduced } : null
    };
  }
});
