// 在网页定稿那一页里跑：把同一份 trip 喂给它，任意一刻画一帧。画法一行不改，只把背景的钟换成给定的数
window.webBook = async ({ trip, photos, W, H }) => {
  document.querySelectorAll('.sb').forEach((e) => { e.style.display = 'none'; });
  FIN.size(W, H); FIN.fake(null); RP.set(0, 'survival', '');
  const n = photos.length, seed = [...String(trip.id)].reduce((q, c) => (Math.imul(q, 31) + c.charCodeAt(0)) | 0, 7) >>> 0, T = {
    ...FIN.trip(), id: trip.id, look: 'survival', pal: '', name: trip.route, city: '', date: trip.date, mins: 0, km: trip.km, seed, pet: null, ends: [trip.from, trip.to],
    stops: trip.stops.map((name, i) => ({ i, name, place: name, x: 0, y: i * 40, done: true })), dice: trip.dice.map((d) => ({ v: d.n })), items: [], clues: [], photos };
  S.stops = photos.map((u) => ({ n: { name: '' }, u })); STPIC.of = (s) => s.u;
  const fill = TALLY.fill; TALLY.fill = (t, o) => { const b = fill({ ...t, stops: T.stops.slice(0, n), photos }, o); (b.list || []).forEach((q) => { if (q.it) q.it.die = null; }); return b; };   // 小程序只有这几样东西
  const X = BOOK2.look.survival, paint = X.paint; let clk = 0, F = null;
  X.paint = (t, z, kit, f) => paint(t, z, { ...kit, pick: () => Promise.all(photos.map((u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; }))) }, f);
  const film = X.film; X.film = (me, o) => { F = o.F; film(me, o); };
  const uni = BOOK_BG.uni; BOOK_BG.uni = (o) => uni({ ...o, clk });
  const c = { live: 0, rm: false, vib() {}, hand: FIN.hand(), W, H };
  const box = h('div', { class: 'fin-l on', 'data-look': 'survival', 'data-pal': '' }), r = h('div', { class: 'fin-s fin-home' }); ph().append(box); box.append(r);
  c.book = await BOOK2.film(T, c); c.book.mount(box);
  [...ph().children].forEach((e) => { if (e !== box) e.style.display = 'none'; }); for (let e = ph(); e && e !== document.body; e = e.parentNode) { e.style.borderRadius = 0; e.style.boxShadow = 'none'; }
  const st = document.createElement('style'); st.textContent = '.bk-n,.bk-o{display:none!important}'; document.head.append(st);   // 标题归页面，不归这一块画布
  const home = await FIN.scenes.home.build(r, T, c), base = { pass: 0, press: BOOK_T.pass.ms, tally: BOOK_T.pass.ms + BOOK_T.press.ms, home: BOOK_T.pass.ms + BOOK_T.press.ms + BOOK_T.tally.ms };
  r.style.visibility = 'hidden';
  window.webFrame = (name, t, idle = 0) => { clk = base[name] + t + idle; const m = Math.min(t, BOOK_T[name].ms); r.style.visibility = name === 'home' ? '' : 'hidden'; if (name === 'home') home.frame(m, BOOK_T.home.ms); else { c.book[name](m); c.book.root.style.visibility = ''; } };
  // 只留票夹：小程序那边的票由页面摆，拿这一层盖上去看接得准不准
  window.webTicket = (on) => { c.book.root.style.display = on ? 'none' : ''; r.style.background = on ? 'none' : r.style.background; };
  return { F: { s: F.s, s0: F.s0, open: F.open, shut: F.shut }, title: F.title };
};
