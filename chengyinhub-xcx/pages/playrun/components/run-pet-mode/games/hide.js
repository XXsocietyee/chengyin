/* 藏：它在三样东西后面跑来跑去，停下来你猜在哪。三次猜对两次就赢。照原型 play3d.js 的 seek。 */
const K = require('./_kit.js'), V0 = [21, 28, 36];
/* 柱子之间的空当；躲在后面的那一位离得远，左右也按远近放大，屏幕上才对得齐 */
const bx = (s, i) => (i - 1) * s.gap, px = (s, i) => bx(s, i) * s.back / s.d;
function run(s) { const L = [0, 1, 2].filter(i => i !== s.at); s.goal = L[Math.floor(K.rnd(s) * 2)]; s.left--; }
function begin(s) { K.act(s, 'poke', 500); s.st = 'run'; s.left = [3, 5, 7][s.lv] + s.round; K.later(s, 300, 'run'); }
module.exports = K.define('hide', {
  pu: c => Math.min(3.4, c.wide(K.C.distRow(c, .6)) * .315 * .62),
  init(s, leg) { const d = K.C.distRow(s.cam, .6), w = s.cam.wide(d); Object.assign(s, { d, gap: w * .315, back: d + 2.6, cover: K.T.O[leg.cover] ? leg.cover : 'column', at: 1, goal: 1, round: 0, got: 0, st: 'run', left: 0, peek: 0, pick: -1, ok: 0, w: [0, 0, 0] }); s.pet.d = s.back; begin(s); },
  on: {
    run,
    tell(s) { if (s.ok) { s.got++; K.act(s, 'cheer', 1200); K.hop(s, 3); K.say(s, 'found'); K.tone(s, 784, .3, .16); K.buzz(s, 'right'); } else { K.act(s, 'poke', 1200); K.hop(s, 1); K.say(s, 'miss'); K.tone(s, 170, .3, .16); K.buzz(s, 'lose'); } },
    more(s) { if (s.round >= 3 || s.got >= 2) return K.end(s, s.got >= 2); s.pet.x = px(s, s.at); s.pick = -1; begin(s); }
  },
  input(s, ev) {
    if (ev.type !== 'down' || s.st !== 'pick') return; const i = K.clamp(Math.floor(ev.x / (s.cam.w / 3)), 0, 2);
    s.st = 'show'; s.round++; s.pick = i; s.ok = i === s.at ? 1 : 0; s.w[i] = 1; s.peek = s.at === 2 ? -1 : 1; K.buzz(s, 'press'); K.tone(s, 210, .1, .14); K.later(s, 260, 'tell'); K.later(s, 1700, 'more');
  },
  step(s, dt) {
    if (s.st === 'run' && s.goal !== s.at && K.go(s, px(s, s.goal), s.back, dt, V0[s.lv] + s.round * 3)) {
      s.at = s.goal; s.pet.v = 0; K.tone(s, 300, .05, .07);
      if (s.left > 0) K.later(s, 90 + K.rnd(s) * 160, 'run'); else { s.st = 'pick'; s.idle = 0; s.touched = 0; s.pet.x = px(s, s.at); K.act(s, 'idle'); K.tone(s, 587, .16, .13); }
    }
    if (s.st === 'show') s.pet.x += (px(s, s.at) + s.peek * s.gap * .45 * s.back / s.d - s.pet.x) * Math.min(1, dt * 8);
    s.w = s.w.map(v => v * Math.exp(-dt * 6));
  },
  view(s) {
    const o = K.T.O[s.cover], g = K.T.fit(o, s.cover), z = Math.min(s.gap * .62 / (o.w > 5 ? o.w * .55 : o.w), 13 / o.h), show = s.st === 'pick' && K.demoing(s);
    /* 藏好以后再退远一点，直到整个身子比柱身窄：不然胳膊露在外面，等于告诉了答案 */
    const deep = Math.max(s.back, s.cam.tall * s.cam.d1 * 1.35 / ((s.cover === 'column' ? 2.2 : o.w * .7) * z * s.cam.f / s.d)), pet = K.petView(s);
    if (s.st === 'pick') pet.pos = K.C.at(s.cam, deep, bx(s, s.at) * deep / s.d);
    return {
      pet, things: [0, 1, 2].map(i => Object.assign({ id: 'c' + i, img: 'o:' + s.cover, side: 'l r'[i], shadow: [s.gap * .36 / z, s.gap * .2 / z], pick: s.pick === i ? (s.ok ? 'ok' : 'bad') : '', rot: +(Math.sin(s.t / 34) * (s.w[i] * .035 + (show && Math.floor(s.t / 420) % 4 === i ? .012 : 0))).toFixed(4) }, K.C.put(s.cam, s.d, bx(s, i) + g.dx * z, g.y * z, g.w * z, g.h * z))),
      prog: { n: s.got, of: 3, need: 2 }, tries: 3 - s.round,
      hint: s.st === 'pick' ? K.hint(s, 'tap', [0, 1, 2].map(i => K.spotAt(s, s.d - .5, bx(s, i), o.h * z * .5))) : null
    };
  }
});
