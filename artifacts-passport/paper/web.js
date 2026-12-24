// 在网页版那一页里跑：同一份 trip 喂给它，任意一刻画一帧。原来的画法一行不改，只把钟交到手里
window.webBook = async ({ trip, photos, W, H, pal, cover }) => {
  const st = document.createElement('style'); st.textContent = '.sb,.bk-n,.bk-o,.wlt-t,.wlt-go{display:none!important}'; document.head.append(st);
  FIN.size(W, H); FIN.fake(null); RP.set(0, 'paper', pal || '');
  // FIN.run 是背景看的钟
  let run = { t: 0, idle: 0 }; Object.defineProperty(FIN, 'run', { get: () => run });
  const seed = [...String(trip.id)].reduce((q, c) => (Math.imul(q, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
  const T = { id: trip.id, name: trip.route, city: '', look: 'paper', pal: pal || '', cover, date: trip.date, mins: 0, km: trip.km, seed, pet: null, ends: [trip.from, trip.to], stops: Array.from({ length: trip.total }, (_, i) => ({ i, name: trip.stops[i], x: 0, y: 0, done: i < trip.done })), dice: trip.dice.map((d) => ({ v: d.n })), items: [], clues: [], photos: photos.slice().reverse() };
  S.stops = photos.map((u) => ({ n: { name: '' }, u })); STPIC.of = (s) => s.u;
  const f0 = TALLY.fill; TALLY.fill = (t, o) => { const b = f0({ ...t, stops: T.stops.slice(0, photos.length), photos }, o); (b.list || []).forEach((q) => { if (q.it) q.it.die = null; }); return b; };
  const me = await BOOK2.film(T, { live: 0, rm: false, vib() {} }), E = FIN.E, { seg } = FIN, O = BOOK_T.home;
  TALLY.fill = f0;
  const box = h('div', { class: 'fin-l on', 'data-look': 'paper', 'data-pal': pal || '' }), top = h('div', { class: 'fin-l on', 'data-look': 'paper', 'data-pal': pal || '' });
  [...ph().children].forEach((e) => { e.style.display = 'none'; }); ph().append(box, top); me.mount(box); top.style.background = 'none';
  for (let e = ph(); e && e !== document.body; e = e.parentNode) { e.style.borderRadius = 0; e.style.boxShadow = 'none'; }
  const k = FIN.hand().ticket, w = await WALLET.make(top, { trip: T, done: true, bare: true }); w.around(1);
  // 票和章的图，两边用同一份
  const bare = top.querySelector('.wlt-b'), seal = top.querySelector('.wlt-m'), r = document.createElement('canvas'); r.width = bare.width; r.height = bare.height; { const x = r.getContext('2d'), q = r.width / k.w * k.r, a = r.width, b = r.height; x.beginPath(); x.moveTo(q, 0); x.arcTo(a, 0, a, b, q); x.arcTo(a, b, 0, b, q); x.arcTo(0, b, 0, 0, q); x.arcTo(0, 0, a, 0, q); x.clip(); x.drawImage(bare, 0, 0); }
  window.webFrame = (name, t, clk) => {
    run.t = clk; top.style.visibility = name === 'home' ? '' : 'hidden'; w.card.style.visibility = name === 'home' ? '' : 'hidden'; me[name](t, k); if (name !== 'home') { w.stamp(0, 0); return; }
    top.style.background = t < O.gone ? 'none' : '#050505'; const u = E.out3(seg(t, ...O.rise)), g = t - O.hit, j = g > 0 ? Math.exp(-g / 85) : 0; w.set({ y: (H - k.y + 30) * (1 - u) + 8 * j * Math.cos(g / 27), rz: 3 * (1 - u), s: 1 - .02 * j }); w.stamp(seg(t, O.hit - 330, O.hit), seg(t, O.hit - 420, O.hit - 180));
  };
  return { k, card: r.toDataURL(), seal: seal.toDataURL(), at: [1 - 80 / 330, 80 / 330, 184 / 330] };
};
