/* 进游戏、出游戏：骨架。【finale 组长】别人不改这个文件，缺什么找组长。约定写在 FIN.md。
   一屏一个文件，自己登记：FIN.scene('map', {build(root, trip, ctx) → {frame(t, dur)}})
   frame 是 t 的纯函数：给它任何一个时间，画出来的都一样；往回拨也一样。这样能截图、能快进，小程序和 App 也能照搬。 */
const FIN = (() => {
  const scenes = {}, scene = (k, o) => { scenes[k] = o; }, now = () => FIN.clk == null ? performance.now() : FIN.clk, frame1 = f => FIN.clk == null ? requestAnimationFrame(f) : (FIN._f = f), rm = () => DICE.still();
  const W = () => ph().offsetWidth, H = () => ph().offsetHeight;
  const E = {lin: u => u, in2: u => u * u, in3: u => u * u * u, out2: u => 1 - (1 - u) * (1 - u), out3: u => 1 - Math.pow(1 - u, 3), io: u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2, back: u => 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2), spring: (u, z = 7, w = 13) => u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-z * u) * Math.cos(w * u)};
  /* 一段：t 从 a 到 b 走成 0～1，再过一条曲线 */
  const seg = (t, a, b, e) => (e || E.lin)(clamp((t - a) / Math.max(1e-6, b - a), 0, 1));
  const mix = (a, b, u) => a + (b - a) * u, hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const put = (el, o) => { el.style.transform = `translate3d(${(o.x || 0).toFixed(2)}px,${(o.y || 0).toFixed(2)}px,${(o.z || 0).toFixed(2)}px) rotateZ(${(o.rz || 0).toFixed(3)}deg) rotateX(${(o.rx || 0).toFixed(3)}deg) rotateY(${(o.ry || 0).toFixed(3)}deg) scale(${(o.s == null ? 1 : o.s).toFixed(4)})`; if (o.o != null) el.style.opacity = o.o.toFixed(3); };

  /* ---------- 这一趟：只有数据，各屏只读它，不读 S ---------- */
  let fake = null; const p2 = n => String(n).padStart(2, '0');
  function trip() { DSKIN.vars();
    const g = S.g, f = S.run || {}, st = ST(), R = RUN.R(), end = S.ending || g.chapters.find(c => c.end) || null, d = new Date(), t1 = Date.now(), mins = Math.max(1, Math.round((t1 - S.t0) / 60000));
    const lines = end ? end.blocks.filter(b => b.k === 'text').map(b => b.text).join('\n').split('\n').map(x => x.trim()).filter(Boolean) : [], die = (r, need) => r && {v: r.n /* 掷出来的那一面，不印加成后的数 */, need, ok: !!r.ok, lucky: !!r.lucky};
    const T = {id: String(g.id), name: g.name, city: g.city || '', look: S.fam, pal: S.pal, cover: FIN.cover || g.cover, date: g.date /* 样例主题自己写死的，没有才取今天 */ || `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}`, mins, km: g.km || 0, seed: hash(g.id),
      stops: S.stops.map(s => ({i: s.i, name: s.n.name, geo: s.n.geo || null, pic: stampPic(s), at: s.at || '', done: !!s.done})),
      end: end ? {name: end.name.replace(/^结局\s*·\s*/, ''), ok: !f.end || !!f.end.ok, last: lines[lines.length - 1] || '', text: lines /* 结局原文，一行一段，护照最后一页用 */} : null,
      said: ECHO.lastSaid(), side: ECHO.sideSaid(), dice: [die(f.start, R.need), die(f.mid, R.mid), die(f.end, R.end)].filter(Boolean),
      items: st.items.map(i => ({id: i.id, n: (ITEMS[i.id] || {}).n || ''})), clues: (S.clues || []).map(c => ({t: c.t})), photos: (S.photos || []).map(p => p.src), pet: 'peng', stampOf: i => { return FIN_STAMP(S.stops[i % S.stops.length], T); }};
    /* 坐标 → 米。没有坐标的站，排成一条慢慢拐的线，不编地形 */
    const geo = T.stops.every(s => s.geo), k = Math.cos((geo ? T.stops[0].geo[0] : 0) * Math.PI / 180); T.stops.forEach((s, i) => { s.x = geo ? s.geo[1] * k * 111320 : Math.sin(i * 1.25 + T.seed % 7) * 120; s.y = geo ? -s.geo[0] * 110540 : -i * 110; });
    if (fake) { const q = fake; if (q.stops) { const a = T.stops; T.stops = Array.from({length: q.stops}, (_, i) => { const b = a[i % a.length], u = i / Math.max(1, q.stops - 1) * (a.length - 1), j = Math.min(a.length - 2, Math.floor(u)), v = u - j; return {...b, i, x: q.stops > a.length ? mix(a[j].x, a[j + 1].x, v) + (i % 2 ? 26 : -26) : a[Math.round(u)].x, y: q.stops > a.length ? mix(a[j].y, a[j + 1].y, v) : a[Math.round(u)].y}; }); } ['dice', 'items', 'clues', 'photos', 'said', 'side', 'name', 'city', 'end', 'pet'].forEach(n => { if (n in q) T[n] = q[n]; }); }
    return T;
  }

  /* ---------- 各屏之间怎么接：位置都在这里，谁也不自己量别人的 ---------- */
  const hand = () => { const w = W(), hh = H(), k = Math.min(1, w / 390, hh / 800), tw = Math.min(300, 300 * w / 390, (hh - 148 - 100) / 1.5), th = tw * 1.5, tt = Math.max(hh / 2 - th * .478, 148), bt = hh < 700 ? 142 : 156, bb = hh - 30 - 54 - 16; return {
    title: {x: w / 2, y: bt - 30, size: hh < 700 ? 30 : 38},                // 护照和清点的标题：永远在这一个位置（中心点）
    k,                                                                   // 小屏整体缩多少
    ticket: {x: (w - tw) / 2, y: Math.min(tt, hh - th - 100), w: tw, h: th, r: 28 * tw / 300},   // 票夹正中那张票
    start: {x: w / 2 - 119.5, y: hh - 30 - 54, w: 239, h: 54},              // 「开始游戏」，也是每一屏底下那个按钮的位置
    stack: {x: w / 2, y: hh * .43, w: 92 * k, h: 112 * k},                  // 地图收尾：邮票都飞到这儿叠成一摞（中心点）
    card: {x: w / 2, y: hh * .43, w: 280 * k, h: 392 * k},                  // 纪念卡停稳的位置（中心点）
    book: {x: w / 2, y: (bt + bb) / 2, w: w - 24, h: (bb - bt) / 2}};   // 合上的护照（中心点）；翻开是上下两页，书脊在中心线
  };

  /* 地图收尾那一摞：第 i 张（共 n 张）歪多少。map 结尾和 keep 开头都用它，才接得上；最上面一张是最后一站，几乎不歪 */
  const pile = (i, n) => i === n - 1 ? {x: 0, y: 0, rz: -1.5} : {x: ((i * 53) % 11 - 5) * 1.1, y: ((i * 29) % 9 - 4) * 1.1, rz: ((i * 37) % 23 - 11) * 1.25};

  /* ---------- 顺序和时长。wait：停在这一段末尾等玩家按 ---------- */
  const plan = T => rm() ? [['map', 1100], ['pass', 500], ['tally', 700, '回到票夹'], ['home', 500]] : [['map', RMAP.LEAD + RMAP.MS], ['pass', BOOK_T.pass.ms, '盖章'], ['press', BOOK_T.press.ms], ['tally', BOOK_T.tally.ms, '回到票夹'], ['home', BOOK_T.home.ms]];   // 减弱动态：直接摊开、直接盖好
  let run = null;
  const kill = () => { if (run) { run.dead = 1; if (typeof LIFT === 'object' && LIFT.cur) LIFT.cur.kill(); run.off && run.off(); (run.P || []).forEach(p => p.s && p.s.free && p.s.free()); run.el.remove(); run = null; } };
  /* 出游戏。o.from：从哪一段看起 */
  async function out(o = {}) {
    kill(); await STPIC.check(); const T = trip(), el = h('div', {class: 'fin-l', 'data-look': T.look, 'data-pal': T.pal, role: 'group', 'aria-label': '这一趟'}), P = plan(T).map(([k, ms, wait]) => ({k, ms, wait})); let at = 0; P.forEach(p => { p.a = at; at += p.ms; }); const me = run = {el, T, P, t: 0, end: at, rate: 1, hold: null, done: {}}; ph().insertBefore(el, $('.sb', ph()));
    const bt = h('button', {class: 'fin-b', type: 'button'}), hd = hand(), ctx = {hand: hd, W: W(), H: H(), rm: rm(), press: () => go(), live: !o.still, vib: p => vibrate(p)}; Object.assign(bt.style, {left: hd.start.x + 'px', top: hd.start.y + 'px'});
    const go = () => { if (!me.hold) return; const k = me.hold; me.hold = null; me.done[k.k] = 1; me.rate = 1; vibrate(12); bt.classList.remove('on'); }; bt.onclick = e => { e.stopPropagation(); const s = me.hold && me.hold.s; s && s.before ? s.before(go) /* 手里还拿着东西、纸还没落平，先收拾好 */ : go(); };
    /* 点一下就跳到下一个要按的地方；等着按的时候，点别处不算 */
    el.addEventListener('click', () => { if (me.hold || !me.draw) return; const c = P.find(p => me.t < p.a + p.ms && (p.wait && !me.done[p.k] || p === P[P.length - 1])); if (c) me.t = c.a + c.ms - .4; });
    /* 返回：Esc、左边往右划，回到故事最后那一屏，它一直在底下没动 */ const leave = () => { if (me.dead) return; /* 先放下手里的东西，再离开护照 */ if (typeof LIFT === 'object' && LIFT.cur) return LIFT.cur.close(); kill(); ph().classList.remove('light-sb'); /* 进来时按过的那个按钮是藏起来的，退回去要还给他，不然走不下去 */ SCR && SCR.querySelectorAll('.ec-go').forEach(e => { e.style.visibility = ''; }); me.fin && me.fin(); }, key = e => { if (e.key === 'Escape') { e.preventDefault(); leave(); } }; me.back = leave; addEventListener('keydown', key, true); me.off = () => removeEventListener('keydown', key, true);
    let x0 = null; el.addEventListener('pointerdown', e => { const b = el.getBoundingClientRect(), k = el.offsetWidth / b.width; if ((e.clientX - b.left) * k < 22) x0 = e.clientX; }); el.addEventListener('pointermove', e => { if (x0 != null && e.clientX - x0 > 56) { x0 = null; leave(); } }); ['pointerup', 'pointercancel'].forEach(q => el.addEventListener(q, () => { x0 = null; }));
    for (const p of P) { const s = scenes[p.k]; if (!s) continue; const r = h('div', {class: 'fin-s fin-' + p.k}); r.style.visibility = 'hidden'; el.append(r); p.r = r; try { p.s = await s.build(r, T, ctx, me) || {frame() {}}; } catch (e) { console.error('fin ' + p.k, e); p.s = {frame() {}}; } if (me.dead) return; }
    el.append(bt); el.classList.add('on');
    /* 画 t 这一刻：前一段画完停在末尾，由下一段决定什么时候把它盖住（s.keep = 下一段开始后还留多久） */
    me.draw = t => { me.t = t; let top = null; P.forEach((p, i) => { if (!p.s) return; const q = t - p.a, keep = p.s.keep || (rm() && p.k === 'map' ? 420 : 0) /* 减弱动态是一屏淡进一屏：地图留在护照底下，不然会透出故事页 */, on = q >= 0 && (q < p.ms + keep || i === P.length - 1); p.r.style.visibility = on ? '' : 'hidden'; if (on) { top = p; p.s.frame(clamp(q, 0, p.ms), p.ms, Math.max(0, q - p.ms)); } }); const bright = !!(top && top.s.light); ph().classList.toggle('light-sb', bright); const w = P.find(p => p.wait && Math.abs(t - p.a - p.ms) < .5 && !me.done[p.k]); if (w) { bt.textContent = w.wait; bt.classList.add('on'); } else bt.classList.remove('on'); };
    if (o.still) { me.draw(o.t || 0); return me; }
    me.t = o.from ? (P.find(p => p.k === o.from) || P[0]).a : 0; let l = now();
    await new Promise(res => { me.fin = res; const f = () => { if (me.dead) return res(); const n = now(), dt = Math.min(50, n - l); l = n; if (!me.hold) { const w = P.find(p => p.wait && !me.done[p.k] && p.a + p.ms >= me.t - .5), nx = Math.min(me.end, me.t + dt * me.rate); if (w && nx >= w.a + w.ms) { me.t = w.a + w.ms; me.hold = w; me.rate = 1; } else me.t = nx; } else me.idle = (me.idle || 0) + dt; me.draw(me.t); P.forEach(p => { if (p.s && p.s.live && (me.hold === p /* 停在末尾时画面归下一段的第一格，等着的还是这一段 */ || p.r.style.visibility !== 'hidden')) p.s.live(n, me.hold === p); }); if (me.t >= me.end) return res(); requestAnimationFrame(f); }; requestAnimationFrame(f); });
    if (me.dead) return; await WALLET.show({done: true, trip: T}); if (me.dead) return; /* 票夹画好了再撤，不闪黑；底下那一屏不再慢慢淡，不然撤开时会看见故事页 */ ph().querySelectorAll(':scope>.scr.fade-out').forEach(e => e.remove()); SCR && SCR.classList.remove('fade-in'); if (run === me) kill(); else el.remove();
  }

  /* ---------- 进游戏：票夹 → 票变成这个主题的开场，落在掷骰的那块地上。先后归 STEPS 管，这里只演进场，演完报一声。
     o.to、o.run：接着上次，直接去那一步，这时只有一下很短的淡入 ---------- */
  async function enter(w, o = {}) {
    kill(); const T = trip(), quick = !!o.to, dice = quick ? o.to === 'dice' || o.to === 'points' : STEPS.rolls(), dk = await DOCK.make(dice), still = rm() || quick, el = h('div', {class: 'fin-l on', 'data-look': T.look, 'data-pal': T.pal}), hd = hand(), me = run = {el, T, t: 0}; ph().insertBefore(el, $('.sb', ph()));
    const dr = !quick && DREAM.get(T.look), tc = dr && DREAM.hands(el), c = {hand: hd, W: W(), H: H(), rm: still, dock: dk, touch: tc, vib: p => vibrate(p)}, m = dr && !rm() ? dr.build(el, T, c, w) : MORPH.build(el, T, c, w), D = quick && !dice ? 220 : still ? 400 : (dr || MORPH).ms || 2000, HOLD = still ? 1 : (dr || MORPH).hold || .55, LAND = dr && !rm() ? dr.land || .8 : 1;
    let ready = dr ? 0 : 1, rate = 1, opened = 0, shown = 0, l = now(), u = 0; me.m = m && m.then ? await m : m; if (me.dead) return DOCK.drop(); if (dr) Promise.resolve(FIN.slow ? sleep(Math.min(FIN.slow, 6000)) : 0).then(() => { ready = 1; }); if (tc) tc.tap = () => { rate = 5; }; else el.addEventListener('click', () => { rate = 5; });
    /* 途中按返回：倒着放回票夹，0.6 秒；底下已经换成第一屏就不归这里管 */
    let rev = 0; me.back = () => { if (opened || rev) return !!rev; return rev = 1, true; };
    me.draw = v => { w.around(seg(v, 0, .3, E.out2)); me.m.frame(v, now()); ph().classList.toggle('light-sb', v > .6 && !!(PAL_LIGHT[T.look] || {})[T.pal]); };
    /* LAND 这一刻整屏必须盖满：底下换成真的那一屏，之后这一层可以透开。下一步是开场的话，等它画出来了才透开 */
    const land = () => { if (opened) return; opened = now(); w.kill && w.kill(); DOCK.land(); const q = quick ? o.run() : STEPS.done('enter'); Promise.resolve(q).then(() => { shown = 1; }); };
    const end = await new Promise(res => { const f = () => { if (me.dead) return res(); const n = now(), dt = Math.min(50, n - l); l = n; tc && tc.tick(n); let nx = rev ? u - dt * Math.max(.0002, me.u0 / 600) : u + dt / D * rate; if (rev && nx <= 0) return res('back'); if (!rev) me.u0 = nx; if (!ready && nx > HOLD) { nx = HOLD; me.m.wait && me.m.wait(n); } if (dr && nx >= LAND) { land(); if (!shown || n - opened < 100) nx = Math.min(nx, LAND); } u = Math.min(1, nx); me.draw(u); if (u >= 1) return res(); frame1(f); }; frame1(f); });
    tc && tc.off(); if (me.dead) return; if (end === 'back') { el.remove(); run = null; w.kill && w.kill(); DOCK.drop(); return WALLET.show(); }
    if (!opened) { land(); for (let i = 0; i < 400 && !shown; i++) await sleep(16); el.style.pointerEvents = 'none'; const ms = dice ? 160 : 480; el.animate([{opacity: 1}, {opacity: 0}], {duration: ms, easing: 'linear', fill: 'forwards'}); await sleep(ms + 10); } el.remove(); if (run === me) run = null;
  }

  /* ---------- 看稿和截图用 ---------- */
  /* 换屏幕大小：FIN.size(320, 568) */
  const size = (w, hh) => { const p = ph(), b = p.parentElement; p.style.width = w + 'px'; p.style.height = hh + 'px'; b.style.width = `calc(${w}px * var(--fit,1))`; b.style.height = `calc(${hh}px * var(--fit,1))`; };
  /* 阿蓬：把某个动作第 t 毫秒那一帧画到 cv（480×508）上。换宠物只换图 */
  const CL = {idle: [32, 12, 1], walk: [16, 20], cheer: [14, 15], sad: [16, 10, 1], talk: [24, 15], walkf: [16, 20], walkr: [16, 20], walks: [16, 20], walkb: [16, 20], walkq: [16, 20], sniff: [24, 15], poke: [20, 18], sleep: [16, 8, 1]}, IM = {}, sheet = k => IM[k] || (IM[k] = Object.assign(new Image(), {src: 'pet/' + k + '.webp'})), pet = (cv, k, t) => { const im = sheet(k); if (!im.complete || !im.naturalWidth) return; const [n, fps, pp] = CL[k]; let f = Math.floor(t / 1000 * fps); if (pp) { const L = 2 * n - 2; f %= L; if (f >= n) f = L - f; } else f %= n; if (cv._f === k + f) return; cv._f = k + f; const x = cv.getContext('2d'); x.clearRect(0, 0, 480, 508); const g = im.naturalWidth > 3840 ? 560 : 0;   /* 新图一格 560，取正中 480×508，脚的位置不变 */ x.drawImage(im, f % 8 * (g || 480) + (g && 40), (f >> 3) * (g || 508) + (g && 26), 480, 508, 0, 0, 480, 508); };
  const petReady = ks => Promise.all(ks.map(k => { const i = sheet(k); return i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }); }));
  const _st = startGame; startGame = function () { kill(); return _st.apply(this, arguments); };
  /* 第 i 站几点到的：样例里定死，从晚上八点零九起 */ const hour = i => { const m = 9 + i * 11; return 20 + Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
  return {hour, pile, scene, scenes, E, seg, mix, hash, put, trip, hand, plan, out, enter, kill, size, pet, petReady, slow: 0, fake: o => { fake = o; }, get run() { return run; }};
})();
