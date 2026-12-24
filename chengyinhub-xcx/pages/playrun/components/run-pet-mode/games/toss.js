/* 投：往上一甩，落进口里才算。投进五成七就赢。照原型 play3d.js 的 toss。 */
const K = require('./_kit.js'), DS = [20, 24, 28], NEARD = 7.2;
/* 越往上离镜头越近，也小一点 */
const rise = (s, h, y) => { if (h) { h.rise = Math.round(2.4 * s.cam.f / (NEARD - .1)); h.at[0].far = K.spotAt(s, NEARD - .1, 0, y + (h.still ? 0 : h.u * 2.4)).far; } return h; };
const rest = s => K.C.EYE - (s.cam.h - 205 - s.cam.hor) * NEARD / s.cam.f;
module.exports = K.define('toss', {
  pu: 3.4,
  init(s, leg) { s.all = K.clamp(leg.count || 7, 3, 20); s.need = Math.ceil(s.all * .57); Object.assign(s, { D: DS[0], left: s.all, n: 0, s0: null, fly: null, cur: 1, px: 0, ids: 1, last: '' }); K.place(s, DS[0], 0, .95); K.side(s, 16, 1); },
  on: { cur(s) { s.cur = ++s.ids; s.last = ''; }, fin(s) { K.end(s, s.n >= s.need); } },
  input(s, ev) {
    const at = ev.t == null ? s.t : ev.t;
    if (ev.type === 'down') { if (s.cur && !s.fly) s.s0 = [[ev.x, ev.y, at]]; return; }
    if (ev.type === 'cancel') { s.s0 = null; return; }
    if (!s.s0) return;
    if (ev.type === 'move') { s.s0.push([ev.x, ev.y, at]); if (s.s0.length > 7) s.s0.shift(); return; }
    if (ev.type !== 'up' || !s.cur) return;
    const a = s.s0[0], dt = Math.max(30, at - a[2]), vy = (a[1] - ev.y) / dt, vx = (ev.x - a[0]) / dt; s.s0 = null; if (vy < .12) return;
    const ax = K.clamp(vx / Math.max(.2, vy), -1, 1) * s.D * .62; s.fly = { id: s.cur, u: 0, pw: vy < .4 ? .6 : vy > 4.2 ? 1.45 : 1, ax: Math.abs(ax) < s.prop.w * .34 ? ax * .4 : ax }; s.cur = 0; s.left--; K.tone(s, 520, .07, .1); K.buzz(s, 'press');
  },
  step(s, dt) {
    if (s.cur) { const to = s.s0 ? K.C.toX(s.cam, s.s0[s.s0.length - 1][0], NEARD) : 0, k = 1 - Math.pow(s.s0 ? .6 : .8, dt * 60); s.px += (to - s.px) * k; }
    const F = s.fly; if (!F) return; F.u += dt / .72; if (F.u < 1) return;
    s.fly = null; const ok = F.pw === 1 && Math.abs(F.ax) < s.prop.w * .5; s.last = ok ? 'ok' : 'bad';
    if (ok) { s.n++; s.prop.hop = 1; K.tone(s, K.note(s.n), .22, .16); K.tone(s, 150, .12, .16); K.buzz(s, 'hit'); K.act(s, 'cheer', 800); K.hop(s, 2); K.puff(s, s.D, F.ax, 3); } else { K.tone(s, 170, .2, .14); K.act(s, 'sad', 800); K.buzz(s, 'lose'); K.puff(s, NEARD + (s.D - NEARD) * F.pw, F.ax, 3); }
    if (s.n >= s.need || s.left <= 0 || s.n + s.left < s.need) return K.later(s, 700, 'fin');
    s.D = K.place(s, DS[Math.min(2, Math.floor(s.n / 2))], s.lv && s.n > 1 ? (s.n % 2 ? 2.5 : -2.5) : 0, .95); K.later(s, 260, 'cur');
  },
  view(s) {
    const img = K.T.itemImg(s.leg.item || s.leg.carry || 'card'), things = [K.propView(s)], [iw, ih] = K.T.itemBox(img), y0 = rest(s), c = s.cam, demo = K.demoing(s) && s.cur && !s.s0, u0 = s.t % 1400 / 1400;
    /* 拿着的那张往后仰 .25：看着高一点、亮一点 */
    const lean = y => { const e = K.C.EYE - y, H = ih * .31, a = (e - H * .969) / (NEARD + H * .247), b = (e + H * .969) / (NEARD - H * .247), k = (b - a) * NEARD / H / 2; return Object.assign({ sy: +k.toFixed(3), lit: img[0] === 'c' }, K.C.put(c, NEARD, s.px, K.C.EYE - (a + b) / 2 * NEARD - H, iw * .62, H * 2)); };
    if (s.cur) things.push(Object.assign({ id: 'i' + s.cur, img, rot: 0 }, lean(y0 + (s.reduced ? 0 : Math.sin(s.t / 420) * .08) + (demo ? Math.sin(Math.min(1, u0 * 1.6) * Math.PI) * 1.1 : 0))));
    if (s.fly) { const F = s.fly, u = Math.min(1, F.u), d = NEARD + (s.D - NEARD) * u * F.pw, y = y0 + (s.prop.mouth * .95 - y0) * u + Math.sin(u * Math.PI) * 5 * F.pw, z = .62 + u * .3, k = Math.cos(u * 9); things.push(Object.assign({ id: 'i' + F.id, img, rot: +(-u * 3).toFixed(3), sy: +(Math.abs(k) < .06 ? .06 : k).toFixed(3) }, K.C.put(c, d, F.ax * u, y - ih * z / 2, iw * z, ih * z))); }
    return { things, prog: { n: s.n, of: s.all, need: s.need }, left: s.left, last: s.last, hint: s.cur && !s.s0 ? rise(s, K.hint(s, 'up', K.spotAt(s, NEARD - .1, 0, y0 + 1), 1111), y0 + 1) : null };
  }
});
