/* 进游戏的先后，只在这里管。enter 进场 → dice 掷开局骰子 → points 分点 → opening 第一章的开场 → words 第一章的字先出来 → story 故事页。
   别的文件不决定下一步去哪，只报「这一步完了」：STEPS.done('dice')。没开掷骰的主题（RUNS[id].dice === false）少中间两步，先后一样。
   走到哪记在本机，退出再进接着没走完的那一步；S.opened 也由这里统一记。圣诞颂歌不走这里。 */
const STEPS = (() => {
  const ALL = ['enter', 'dice', 'points', 'opening', 'words', 'story'], key = () => 'cy-step-' + S.g.id, on = () => !!S && !S.g.xmas, rolls = () => RUN.R().dice !== false, order = () => rolls() ? ALL : ALL.filter(k => k !== 'dice' && k !== 'points');
  let at = null, off = null;   // off：上一步最后那一格，等下一步露面了才撤
  const save = () => { const {start} = S.run || {}, {hp, sta, luck} = ST(); try { localStorage.setItem(key(), JSON.stringify({at, start, st: {hp, sta, luck}, clues: S.clues})); } catch (_) {} };
  const load = () => { try { return JSON.parse(localStorage.getItem(key())); } catch (_) { return null; } };
  const clear = id => { try { localStorage.removeItem('cy-step-' + id); localStorage.removeItem('cy-at-' + id); } catch (_) {} };
  const cover = f => { const o = off; off = f || null; o && o(); };
  /* 每一步怎么开始。返回的 Promise 在这一步的画面露出来以后完成 */
  const STEP = {
    dice: () => OPENING.start(),
    points: () => OPENING.share(),
    opening: async () => { DOCK.leave(); themeOpening(); const me = S, k = SCR && SCR.querySelector('.op2__black'), bk = BACK(quit, '返回票夹'); off1 = bk; if (k) k.style.background = 'none';   /* 上一步的画面直接化成地图，中间不黑 */
      if (k) for (let i = 0; i < 200 && S === me && k.isConnected && !k.classList.contains('off'); i++) await sleep(20); },
    words: async () => { DOCK.leave(); off1 && off1(); off1 = null; openChapter(); },
    story: () => { DOCK.leave(); if (!SCR || !SCR.querySelector('.rd')) { off1 && off1(); off1 = null; const o = ECHO.saved(); o ? ECHO.resume(o) : openChapter(); } }
  };
  let off1 = null;
  const go = async k => { at = k; S.opened = ALL.indexOf(k) >= ALL.indexOf('opening'); save(); const f = off, me = S; off = null; await STEP[k](); f && f(); return S === me; };
  /* 这一步完了。keep：把自己最后那一格留着，下一步露面以后叫它才撤 */
  const done = (k, keep) => { if (!on() || k !== at) return null; const o = order(); if (keep) off = keep; return go(o[o.indexOf(k) + 1]); };
  /* 票夹里点了「开始游戏」：从没走完的那一步接着来，看过的不重放 */
  function begin(w) {
    const o = load(); at = 'enter'; if (!o || !order().includes(o.at) || o.at === 'enter') return FIN.enter(w, {});
    if (o.start) { S.run = {...S.run, start: o.start}; Object.assign(ST(), o.st); S.clues = o.clues || S.clues; }
    /* 掷过了、还没分完就退出：照当时拨到的那一份算，不再掷 */
    const to = o.at === 'points' ? 'opening' : o.at; return FIN.enter(w, {to, run: () => go(to)});
  }
  /* 半路退出：回到票夹 */
  function quit() { if (!on()) return; save(); off1 && off1(); off1 = null; cover(null); DOCK.drop(); document.querySelectorAll('#ph>.gate').forEach(e => e.remove()); WALLET.show({trip: FIN.trip()}); }
  addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || !on() || !SCR) return; if (at === 'opening' && SCR.matches('.op')) { e.preventDefault(); quit(); } else if (DICE.cur && DICE.cur.o.first) { e.preventDefault(); DICE.cur.back(); } });
  const _st = startGame; startGame = function () { at = null; off = null; off1 && off1(); off1 = null; DOCK.drop(); return _st.apply(this, arguments); };
  const _hm = showHome; showHome = function () { at = null; off = null; off1 && off1(); off1 = null; DOCK.drop(); return _hm.apply(this, arguments); };
  const _fn = finale; finale = function () { if (on()) clear(S.g.id); return _fn.apply(this, arguments); };
  return {ALL, begin, done, quit, clear, save, rolls, from: k => go(k), get at() { return at; }, set at(k) { at = k; }};
})();

/* 落点：掷骰的那块地。进场一开始就在票夹底下摆好（天、地、阿蓬、它脚边的骰子），进场的最后一格画的就是它，画完撤掉，露出来的是同一处。
   DOCK.make() → {cv 这一刻的样子，每帧更新；die 骰子在屏幕上的位置和大小，没有骰子是 null；show(v) 骰子露不露}；DOCK.land()：露出来；DOCK.drop()：半路不进了，收掉 */
const DOCK = (() => {
  let cur = null;
  async function make(dice) {
    drop(); const old = SCR, el = h('div', {class: 'scr dock'}), wc = h('canvas', {class: 'world'}), ch = S.route[0] || {}, W = ph().offsetWidth, H = ph().offsetHeight, D = Math.min(2, 1365 / H), cv = h('canvas', {width: Math.round(W * D), height: Math.round(H * D)}), x = cv.getContext('2d'); el.append(wc); ph().insertBefore(el, old && old.isConnected ? old : $('.sb', ph()));
    const w = new World(wc, S.fam, {img: ch.img || S.g.cover, mode: 'read', chapter: 0}), me = cur = {el, old, w, cv, W, H, die: null, show() {}}; SCR = el; S.world = w; w.nextShoot = 1e9; w.t = 0; w.dt = .001; try { w.draw(); } catch (_) {} w.flashAt = w.glowAt = 1e9; w.start();   /* 天在动，但不要流星、不打闪 */ el._cleanup = () => { w.stop(); if (S && S.world === w) S.world = null; };
    let go; me.landed = new Promise(r => { go = r; }); me.go = go;
    if (dice) { ph().classList.add('dz-pre'); OPENING.prep(me); for (let i = 0; i < 60 && cur === me && DICE.cur && DICE.cur.g3 && !DICE.cur.die; i++) await sleep(16); const d = DICE.cur; if (d && d.die && d.X) { /* 骰子这时可能还在往下落，按它停稳的地方算 */ const X = d.X, a = X.proj(d.die.home[0], d.die.r, d.die.home[1]); me.die = {x: a.x, y: a.y, r: DIE._.RAD * X.f() / X.dist(X.Y(.93), X.hz())}; me.show = v => { if (d.die && d.die.vis && !d.late) d.die.vis(v); }; } }
    /* 每一帧把底下那一屏照样画一张。三维那层画完当帧才读得到，所以排在它后面 */
    const f = () => { if (cur !== me || me.on) return; paint(); requestAnimationFrame(f); }, paint = me.paint = () => { x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = getComputedStyle(ph()).getPropertyValue('--bg').trim() || '#000'; x.fillRect(0, 0, cv.width, cv.height); [...el.querySelectorAll('canvas')].concat(DICE.cur && DICE.cur.o.first ? [...DICE.cur.el.querySelectorAll('.pm__3d,.dz__bare,canvas')].slice(0, 1) : []).forEach((c, i) => { try { if (c.width && c.classList.contains('dz__bare')) { const k = cv.height / H; x.drawImage(c, c.offsetLeft * k, c.offsetTop * k, c.offsetWidth * k, c.offsetHeight * k); } else if (c.width) x.drawImage(c, 0, 0, cv.width, cv.height); } catch (_) {} if (c === wc) shade(x, me); }); };
    requestAnimationFrame(f); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return me;
  }
  /* 顶上那一条压暗，和 stage.js 里的一样 */
  const shade = (x, me) => { const q = STAGE.top; if (!q || !me.el.querySelector('.st-shade')) return; const k = me.cv.height / me.H, g = x.createLinearGradient(0, 96 * k, 0, 190 * k); g.addColorStop(0, `rgba(${q.to},${q.a})`); g.addColorStop(1, `rgba(${q.to},0)`); x.fillStyle = g; x.fillRect(0, 0, me.cv.width, 190 * k); };
  function land() { const me = cur; if (!me || me.on) return; me.on = 1; me.show(1); ph().classList.remove('dz-pre'); if (me.old && me.old !== me.el) { me.old._cleanup && me.old._cleanup(); me.old.remove(); } me.go(); }
  const leave = () => { ph().classList.remove('dz-pre'); cur = null; };
  function drop() { const me = cur; if (!me) return; leave(); if (DICE.cur && DICE.cur.o.first) DICE.cur.kill(); me.el._cleanup(); me.el.remove(); if (SCR === me.el) SCR = me.old && me.old.isConnected ? me.old : null; }
  return {make, land, leave, drop, get cur() { return cur; }};
})();
