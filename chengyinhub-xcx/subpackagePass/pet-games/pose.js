/* 拍：它没个正形，等它看镜头那一下按快门。拍到三张赢，按满七次还不够就输。照原型 play3d.js 的 pose。 */
const K = require('./_kit.js'), MESS = ['sniff', 'sad', 'walkb', 'walks', 'sleep', 'talk', 'walkq'];
function loop(s) { const k = MESS[Math.floor(K.rnd(s) * MESS.length)]; s.st = 'mess'; s.t0 = s.t; if (/^walk/.test(k)) K.pose(s, k, 1); else K.act(s, k); K.lean(s, (K.rnd(s) - .5) * 1.4); K.later(s, [620, 480, 360][s.lv] + K.rnd(s) * 520, 'turn'); }
module.exports = K.define('pose', {
  pu: 5,
  init(s) { Object.assign(s, { good: 0, shots: 0, pics: [], t0: 0, st: 'mess' }); K.place(s, 30, 2.9, 1); s.pet.d = 15.5; s.pet.x = 0; loop(s); },
  on: {
    loop, turn(s) { if (K.rnd(s) < .5) return loop(s); s.st = 'yes'; K.pose(s, 'cheer', 5); K.hop(s, 0); K.tone(s, 1040, .09, .09); K.later(s, [950, 700, 520][s.lv], 'loop'); },
    after(s) { if (s.good >= 3) return K.end(s, true, { keep: true }); if (s.shots >= 7) return K.end(s, false); if (s.pics.length > 3) s.pics.shift(); loop(s); }
  },
  input(s, ev) {
    if (ev.type !== 'btn' || s.st === 'shot') return; const ok = s.st === 'yes', p = s.pet; s.st = 'shot'; s.tm = []; s.shots++; if (ok) s.good++;
    s.pics.push({ id: s.shots, ok: ok ? 1 : 0, t: s.t, rot: (K.rnd(s) - .5) * .3, act: p.act, frame: p.frame, ms: s.t - s.t0 });
    K.fx(s, 'flash'); K.tone(s, 1500, .04, .2); K.tone(s, 300, .08, .16); K.buzz(s, 'hit'); K.say(s, ok ? 'shot' : 'oops'); K.later(s, 1100, 'after');
  },
  step() {},
  view(s) {
    const c = s.over ? K.C.make(s.cam.w, s.cam.h, K.C.END) : s.cam;   // 玩完换了镜头，相片还在原处、一样大
    return {
      finder: !s.over, prog: { n: s.good, of: 3 }, left: 7 - s.shots, btn: { text: '拍' },
      /* 相片：pic 是按下那一刻的样子，frame 是 null 时用 ms 去动作表里算是第几帧 */
      things: [K.propView(s)].concat(s.pics.map((p, i) => { const e = s.reduced ? 1 : 1 - Math.pow(1 - K.clamp((s.t - p.t) / 520, 0, 1), 3); return Object.assign({ id: 's' + p.id, img: 'x:shot', key: p.id, pic: { act: p.act, frame: p.frame, ms: p.ms }, ok: p.ok, rot: +(-p.rot * e).toFixed(3) }, K.C.put(c, 11.5, (-2.35 + i * 2.35) * e, 5 + 2.3 * e, 1.8, 2.04)); })),
      hint: s.st === 'yes' ? K.hint(s, 'btn', []) : null
    };
  }
});
