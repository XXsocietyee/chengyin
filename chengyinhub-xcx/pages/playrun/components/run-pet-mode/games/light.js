/* 木头人：它背着数一二三，按住往前走；它回头你还在走就被看见。走到它跟前赢，被看见三次输。照原型 play3d.js 的 freeze。 */
const K = require('./_kit.js'), FAR = 46, SPEED = [6.4, 6, 5.6], GAP = [620, 460, 300], VARY = [160, 380, 620], LOOK = [1200, 1500, 1700], FACE = ['walkb', 'walkq', 'walks', 'walkr', 'walkf'];
const spin = (s, rev, then) => { s.st = 'turn'; (rev ? FACE.slice().reverse() : FACE).forEach((k, i) => K.later(s, i * (s.reduced ? 10 : 62), 'face', k)); K.later(s, 330, then); };
function count(s) { s.st = 'count'; s.words = []; K.later(s, 260, 'one', 0); }
module.exports = K.define('light', {
  pu: 4.6,
  init(s) { Object.assign(s, { z: 0, hold: 0, miss: 0, t0: 0, words: [] }); s.pet.d = FAR; s.pet.x = 0; K.pose(s, 'walkb', 0); count(s); },
  on: {
    count, face(s, k) { K.pose(s, k, 0); }, back(s) { spin(s, true, 'count'); },
    one(s, i) {
      if (i < 3) { s.words.push({ i, down: 0 }); K.tone(s, [392, 440, 494][i], .16, .14); return K.later(s, GAP[s.lv] + K.rnd(s) * VARY[s.lv], 'one', i + 1); }
      K.tone(s, 660, .2, .16); s.words.forEach(w => { w.down = s.t; }); spin(s, false, 'watch');
    },
    watch(s) { K.act(s, 'idle'); s.st = 'watch'; s.t0 = s.t; K.later(s, LOOK[s.lv] + K.rnd(s) * 700, 'back'); }
  },
  input(s, ev) { if (ev.type === 'hold') { if (ev.on && !s.hold) K.buzz(s, 'press'); s.hold = ev.on ? 1 : 0; } else if (ev.type === 'cancel') s.hold = 0; },
  step(s, dt) {
    if (s.st === 'watch' && s.hold && s.t - s.t0 > 180) { s.st = 'caught'; s.miss++; s.tm = []; K.act(s, 'poke'); K.hop(s, 2); K.say(s, 'seen'); K.tone(s, 180, .35, .2); K.buzz(s, 'stomp'); if (s.miss >= 3) return K.end(s, false); K.later(s, 1100, 'back'); }
    if (s.st === 'caught') s.z += (Math.max(0, s.z - 12) - s.z) * Math.min(1, dt * 2.2);
    else if (s.hold && s.st !== 'watch') { s.z += SPEED[s.lv] * dt; if (s.z > FAR - 13.5) K.end(s, true); }
    s.pet.d = FAR - s.z;
  },
  view(s) {
    const stop = s.st === 'watch' || s.st === 'caught', d = s.pet.d + 6;
    return {
      /* down：字倒下去多久了，0 是还立着 */
      things: s.words.map(w => Object.assign({ id: 'w' + w.i, img: '', text: '123'[w.i], shadow: 1, down: w.down ? s.t - w.down : 0 }, K.C.put(s.cam, d, (w.i - 1) * 9.5, 0, 7.2, 13.9))),
      prog: { n: 3 - s.miss, of: 3 }, walk: +s.z.toFixed(2), btn: { text: '按住往前走', hold: true, on: s.hold, wait: stop ? 1 : 0 }, hint: s.st === 'count' && !s.hold ? K.hint(s, 'hold', []) : null
    };
  }
});
