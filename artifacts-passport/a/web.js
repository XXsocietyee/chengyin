// 在网页版那一页里跑：把同一份 trip 喂给它，任意一刻画一帧。原来的画法一行不改，只接出它自己的 shot。
// 末世那一支的 pass、home 还是旧时刻（从地图接过来），这里照 finale/book-turn 的 book.js 用新时刻驱动它
window.webBook = async ({ trip, look, photos, W, H, times }) => {
  ['.sb'].forEach((q) => document.querySelectorAll(q).forEach((e) => { e.style.display = 'none'; }));
  FIN.size(W, H); FIN.fake(null); RP.set(0, look, '');
  const n = photos.length, T = {
    id: trip.id, name: trip.route, city: '', look, pal: '', cover: '', date: trip.date, mins: 0, km: trip.km, seed: seedOf(trip.id), pet: null, ends: [trip.from, trip.to],
    stops: Array.from({ length: trip.done }, (_, i) => ({ i, name: '', x: 0, y: 0, done: true })), dice: trip.dice.map((d) => ({ v: d.n })), items: [], clues: [], photos: look === 'paper' ? photos.slice().reverse() : photos };
  while (T.stops.length < trip.total) T.stops.push({ i: 0, name: '', x: 0, y: 0, done: false });
  S.stops = photos.map((u) => ({ n: { name: '' }, u })); STPIC.of = (s) => s.u;
  const fill = TALLY.fill; TALLY.fill = (t, o) => { const b = fill({ ...t, stops: T.stops.slice(0, n), photos }, o); (b.list || []).forEach((q) => { if (q.it) q.it.die = null; }); return b; };
  const plain = { code: 'vec3 bg(vec2 q){return texture2D(uT,q+0.).rgb;}vec3 bgd(vec3 c){return c;}' };
  const X = BOOK2.look[look]; let hook = null;
  BOOK_T.tally.items[0] = times.tally.items[0];
  if (X) {
    const paint = X.paint, film = X.film;
    X.paint = (t, z, kit, f) => paint(t, z, { ...kit, pick: async () => Promise.all(photos.map((u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; }))) }, f);
    X.film = (me, o) => { hook = o; film(me, o); };
    BOOK_BG.LOOK.survival = plain; let fs = null;
    Object.defineProperty(X, 'fs', { get: () => fs, set: (v) => { fs = v && { ...v, desk: BOOK_BG.desk(look, v.desk.replace('uniform float uDk;', 'uniform  float uDk;')) }; } });
  } else { BOOK_BG.LOOK.paper = plain; }
  const me = await BOOK2.film(T, { live: 0, rm: false, vib() {} });
  const box = h('div', { class: 'fin-l on', 'data-look': look, 'data-pal': '' }); ph().append(box); me.mount(box); [...ph().children].forEach((e) => { if (e !== box) e.style.display = 'none'; }); for (let e = ph(); e && e !== document.body; e = e.parentNode) { e.style.borderRadius = 0; e.style.boxShadow = 'none'; }
  document.querySelectorAll('.bk-n,.bk-o').forEach((e) => { e.style.display = 'none'; });
  const k = FIN.hand().ticket;
  if (!X) { window.webFrame = (name, t) => me[name](t, k); return { ticket: k }; }
  const { hk, shot, F, B, lie } = hook, Z = B.Z, E = FIN.E, seg = FIN.seg, mix = FIN.mix, K = BOOK_T, jolt = (t, a, q) => (t > a ? Math.exp(-(t - a) / q) : 0);
  const RAD = Math.PI / 180, draw = me.X.draw; let bg = {}; me.X.draw = (n_, m, u, x) => draw(n_, m, n_ === 'desk' ? { ...u, ...bg } : u, x);
  const POSE = window.kitPose, mul = (a, b) => a.map((r) => b[0].map((_, i) => r[0] * b[0][i] + r[1] * b[1][i] + r[2] * b[2][i]));
  const raw = (o) => { const f = hk.tune; hk.tune = null; shot(o); hk.tune = f; };
  Object.assign(F, window.miniF);   // 小程序给的摆法没有给底下的按钮留高，两边用同一个
  window.webFrame = (name, t) => {
    bg = BOOK_BG.uni({ still: 1 });
    if (keep.dust) keep.dust.style.display = 'none';
    if (name === 'press') return me.press(t);
    if (name === 'tally') { me.tally(t); const u = seg(t, ...K.tally.turn), e = u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 2.6) / 2; return shot({ leaf: u > 0 ? { t: (180 - 7 - .6) * e, k: 1.15 * Math.sin(Math.PI * 2 * Math.pow(u, .9)) / Z.H } : null, lay: lie(t - (K.tally.items[0] - 640)) }); }
    if (name === 'pass') {
      const P = K.pass, s = window.miniOpen(t), o = { ...X.at(s), sheet: 'wait', sw: window.miniSway(s) };
      if (t >= P.open[0]) { raw(o); return dust(s); }
      const q = BOOK_BG.drop(t), P0 = POSE(0, 0, Z), c = Math.cos(q[2]), n_ = Math.sin(q[2]), R = mul(P0.R, [[c, -n_, 0], [n_, c, 0], [0, 0, 1]]), j = jolt(t, P.land, 55);
      bg = { ...BOOK_BG.uni({ still: 1, fall: q }), uM: P0.M, uTr: [0, 0, 0] };
      return raw({ ...o, cam: { R, M: new Float32Array([0, 1, 2].flatMap((i) => [R[0][i], R[1][i], R[2][i]])), s: F.s0, eye: 1250, tr: R.map((_, i) => -(P0.R[i][0] * q[0] + P0.R[i][1] * q[1] + P0.R[i][2] * q[3])), c: [...F.shut] }, mv: { x: 0, y: 5 * j * Math.cos((t - P.land) / 22), k: 1 - .007 * j } });
    }
    const O = K.home; if (t >= O.gone) return 0; me.home(Math.min(t, 1700), k); const c0 = seg(t, 0, O.shut), q = 1 - Math.pow(c0, 2.3) * (1.45 - .45 * c0), g = t - O.shut, j = jolt(t, O.shut, 75), a = mix(180, 7, q) - (g > 0 ? 2.2 * Math.sin(seg(g, 0, 150) * Math.PI) : 0), go = E.io(seg(t, ...O.go)), s = mix(1, k.w / Z.sw, go), off = [k.x + k.w / 2 - Z.sw / 2 - F.shut[0] * s, k.y + k.h * .40 - Z.sh / 2 - F.shut[1] * s];
    return shot({ q, v: 1 - E.io(seg(t, 0, O.shut + 40)), a, drop: [0, 1, 2].map(() => { const z = Math.max(0, Math.min(1, (a - 12) / 58)); return [0, 1 - z * z * (3 - 2 * z)]; }), leaf: { t: 180 - a - .6, k: 0 }, lay: a < 120 ? lie(9e9) : null, dark: seg(t, O.go[0], O.go[1], E.io), mv: { x: (off[0] - F.shut[0] * (1 - s)) * go, y: off[1] * go + 8 * j * Math.cos(Math.max(0, g) / 26), k: s * (1 - .012 * j) } });
  };
  // 翻开时的灰是单看那一段才有的，时刻照 X.over 自己的
  const keep = { s: { querySelector: (z) => (z === '.bk-gl' ? me.root.querySelector('.bk-gl') : null), append() {} } }, tool = B.tool; B.tool = null;
  const dust = (s) => { X.over(keep, s, B, F); }; void tool; void RAD;
  return { ticket: k };
};
window.seedOf = (s) => [...String(s)].reduce((q, c) => (Math.imul(q, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
