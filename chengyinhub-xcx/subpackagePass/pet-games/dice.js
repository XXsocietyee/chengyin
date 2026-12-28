/* 比大小：你掷一下它掷一下，先赢两把算赢，不会打平。照原型 play3d.js 的 dice：六面骰，从 1 比到 6。
   骰子的滚法在 ../die.js 的 cube，位置和朝向就存在 state 里，停稳了自己往下走。
   点数：两边都老老实实掷。撞上了它换一个：你 1 它换大，你 6 它换小，你 2～5 它有 LET 的机会换小。这样你每把赢的机会是 (15 + 1 + 4×LET) / 36 = 0.4775，和原来一样。 */
const K = require('./_kit.js'), LET = .2975;
const cube = new Proxy({}, { get: (_, k) => K.cube[k] });
const face = s => 1 + Math.floor(K.rnd(s) * 6);
/* n 你的，m 它老实掷出来的；a 换大换小，b 换成那一边的第几个，都是 0～1 */
function other(n, m, a, b) { if (m !== n) return m; const low = n === 6 || n > 1 && a < LET; return low ? 1 + Math.floor(b * (n - 1)) : n + 1 + Math.floor(b * (6 - n)); }
const roll = (s, n) => { cube.roll(s.die, n, () => K.rnd(s)); K.buzz(s, 'tick'); };
/* 做动作都不写多久：网页在小游戏里动作不会自己回到待机，等下一个动作才换 */
/* 走到 to 才停；减弱动态直接到 */
const walk = (s, to, max, dt) => { if (s.reduced) { s.pet.d = to[0]; s.pet.x = to[1]; return true; } return K.go(s, to[1], to[0], dt, max); };
function you(s) { s.st = 'you'; s.a = s.b = s.at = 0; s.idle = 0; }
const land = {
  mine(s) { s.a = s.die.n; s.at = s.t; K.tone(s, 440, .15, .14); K.later(s, 500, 'go'); },
  his(s) { s.b = s.die.n; s.at = s.t; s.st = 'show'; const w = s.a > s.b; if (w) s.me++; else s.him++; K.act(s, w ? 'sad' : 'cheer'); K.say(s, w ? 'lose' : 'win'); K.tone(s, w ? 700 : 200, .3, .16); K.later(s, 1500, 'more'); }
};
module.exports = Object.assign(K.define('dice', {
  pu: 4.2,
  init(s) { const D = K.C.distRow(s.cam, .72); Object.assign(s, { D, home: [D + 2, -(s.cam.wide(D + 2) / 2 - 2.4)], me: 0, him: 0, die: cube.spawn(D, 0), way: '' }); s.pet.d = s.home[0]; s.pet.x = s.home[1]; you(s); },
  on: {
    go(s) { s.st = 'him'; s.way = 'to'; },
    more(s) { if (s.me > 1 || s.him > 1) K.end(s, s.me > 1, { word: s.me + ' : ' + s.him }); else you(s); }
  },
  input(s, ev) { if (ev.type === 'btn' && s.st === 'you') { s.st = 'roll'; roll(s, face(s)); } },
  step(s, dt) {
    /* 它站到骰子跟前掷，掷完就往回走；转身时脚下不停，速度留着，同网页 */
    const c = s.die; if (s.way === 'to' && walk(s, [-c.p[2] - 2.2, c.p[0]], 22, dt)) { K.act(s, 'idle'); K.hop(s, 1); const m = face(s); roll(s, other(s.a, m, K.rnd(s), K.rnd(s))); s.way = 'back'; }
    else if (s.way === 'back' && walk(s, s.home, 16, dt)) { s.way = ''; s.pet.flip = false; if (/^walk/.test(s.pet.act)) K.act(s, 'idle'); }
    const r = cube.step(c, dt, s.reduced); if (r === 'hit') { K.buzz(s, 'bounce'); K.puff(s, -c.p[2], c.p[0], 1); } else if (r) land[s.st === 'roll' ? 'mine' : 'his'](s);
  },
  view(s) {
    const c = s.die, d = -c.p[2], word = (id, n, x, on) => ({ id, text: String(n), d: s.D + 14, x, u: 8, hv: 5, on: on ? 1 : 0 });
    return {
      things: [Object.assign({ id: 'die', img: 'x:cube', die: { p: c.p, q: c.q }, blob: cube.blob(c) }, K.C.put(s.cam, d, c.p[0], 0, 3, 3))], /* 停稳的下一格数才立起来，同网页 */ words: [].concat(s.a && (s.b || s.t > s.at) ? word('me', s.a, -6.7, s.a > s.b && s.b) : [], s.b && s.t > s.at ? word('him', s.b, 6.7, s.b > s.a) : []),
      prog: { n: s.me, of: 2, him: s.him }, btn: s.st === 'you' ? { text: '掷' } : null, hint: s.st === 'you' ? K.hint(s, 'btn', []) : null
    };
  }
}), { other, LET });
