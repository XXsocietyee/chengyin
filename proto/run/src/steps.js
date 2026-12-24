/* 进游戏的先后，只在这里管。enter 进场 → dice 掷开局骰子 → points 分点 → opening 第一章的开场 → words 第一章的字先出来 → story 故事页。
   别的文件不决定下一步去哪，只报「这一步完了」：STEPS.done('dice')。没开掷骰的主题（RUNS[id].dice === false）少中间两步，先后一样。
   走到哪记在本机，退出再进接着没走完的那一步；S.opened 也由这里统一记。圣诞颂歌不走这里。 */
const STEPS = (() => {
  const ALL = ['enter', 'dice', 'points', 'opening', 'words', 'story'], key = () => 'cy-step-' + S.g.id, on = () => !!S && !S.g.xmas, rolls = () => RUN.R().dice !== false, order = () => rolls() ? ALL : ALL.filter(k => k !== 'dice' && k !== 'points');
  let at = null, off = null;   // off：上一步最后那一格，等下一步露面了才撤
  const save = () => { const {start} = S.run || {}, {hp, sta, luck} = ST(); try { localStorage.setItem(key(), JSON.stringify({at, start, st: {hp, sta, luck}, clues: S.clues})); } catch (_) {} };
  const load = () => { try { return JSON.parse(localStorage.getItem(key())); } catch (_) { return null; } };
  const clear = id => { try { localStorage.removeItem('cy-step-' + id); localStorage.removeItem('cy-at-' + id); } catch (_) {} };
  const drop = () => { const o = off; off = null; o && o(); };
  /* 每一步怎么开始。返回的 Promise 在这一步的画面露出来以后完成 */
  const STEP = {
    dice: () => OPENING.start(),
    points: () => OPENING.share(),
    opening: async () => { if (!DOCK.cur) { await DOCK.make(0); DOCK.land(); } HEAVEN.take(DOCK.cur); DOCK.leave(); themeOpening(); const me = S, k = SCR && SCR.querySelector('.op2__black'), bk = BACK(quit, '返回票夹'); off1 = bk; if (k) k.style.background = 'none';   /* 上一步的画面直接化成地图，中间不黑 */
      if (k) for (let i = 0; i < 200 && S === me && k.isConnected && !k.classList.contains('off'); i++) await sleep(20); },
    words: async () => { if (DOCK.cur) { HEAVEN.take(DOCK.cur); HEAVEN.dim(.45); DOCK.leave(); } off1 && off1(); off1 = null; const fly = HEAVEN.title(); openChapter(); fly && fly(); },
    story: () => { if (DOCK.cur) { if (S.ci === 0) HEAVEN.take(DOCK.cur); DOCK.leave(); } HEAVEN.dim(1); if (!SCR || !SCR.querySelector('.rd')) { off1 && off1(); off1 = null; const o = ECHO.saved(); o ? ECHO.resume(o) : openChapter(); } }
  };
  let off1 = null;
  const go = async k => { at = k; S.opened = ALL.indexOf(k) >= ALL.indexOf('opening'); save(); const f = off, me = S; off = null; await STEP[k](); f && f(); return S === me; };
  /* 这一步完了。keep：把自己最后那一格留着，下一步露面以后叫它才撤 */
  const done = (k, keep) => { if (!on() || k !== at) return null; const o = order(); if (keep) off = keep; return go(o[o.indexOf(k) + 1]); };
  /* 票夹里点了「开始游戏」：从没走完的那一步接着来，看过的不重放 */
  function begin(w) {
    const o = load(); at = 'enter'; if (!o || !order().includes(o.at) || o.at === 'enter') return FIN.enter(w, {});
    if (o.start) { S.run = {...S.run, start: o.start}; if (o.at === 'points') OPENING.resume(o.start); Object.assign(ST(), o.st); S.clues = o.clues || S.clues; }
    /* 掷过了、没点「出发」就退出：回到分点那一屏，点数和拨过的分法都在，不再掷，纸条不再放一遍 */
    const to = o.at; return FIN.enter(w, {to, run: () => go(to)});
  }
  /* 半路退出：回到票夹 */
  function quit() { if (!on()) return; save(); off1 && off1(); off1 = null; drop(); HEAVEN.off(); DOCK.drop(); document.querySelectorAll('#ph>.gate').forEach(e => e.remove()); WALLET.show({trip: FIN.trip()}); }
  addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || !on() || !SCR) return; if (at === 'opening' && SCR.matches('.op')) { e.preventDefault(); quit(); } else if (DICE.cur && DICE.cur.o.first) { e.preventDefault(); DICE.cur.back(); } });
  const _st = startGame; startGame = function () { at = null; off = null; off1 && off1(); off1 = null; HEAVEN.off(); DOCK.drop(); return _st.apply(this, arguments); };
  const _hm = showHome; showHome = function () { at = null; off = null; off1 && off1(); off1 = null; HEAVEN.off(); DOCK.drop(); return _hm.apply(this, arguments); };
  const _fn = finale; finale = function () { if (on()) clear(S.g.id); return _fn.apply(this, arguments); };
  return {sky: el => HEAVEN.into(el), cover: () => HEAVEN.gate(), FLY: 620, ALL, begin, done, quit, clear, save, rolls, from: k => go(k), get at() { return at; }, set at(k) { at = k; }};
})();

/* 落点：掷骰的那块地。进场一开始就在票夹底下摆好（天、地、阿蓬、它脚边的骰子），进场的最后一格画的就是它，画完撤掉，露出来的是同一处。
   DOCK.make() → {cv 这一刻的样子，每帧更新；die 骰子在屏幕上的位置和大小，没有骰子是 null；show(v) 骰子露不露}；DOCK.land()：露出来；DOCK.drop()：半路不进了，收掉 */
const DOCK = (() => {
  let cur = null;
  async function make(dice) {
    drop(); const old = SCR, el = h('div', {class: 'scr dock'}), wc = h('canvas', {class: 'world'}), ch = S.route[0] || {}, W = ph().offsetWidth, H = ph().offsetHeight, D = Math.min(2, 1365 / H), cv = h('canvas', {width: Math.round(W * D), height: Math.round(H * D)}), x = cv.getContext('2d'); el.append(wc); ph().insertBefore(el, old && old.isConnected ? old : $('.sb', ph()));
    const w = new World(wc, S.fam, {img: ch.img || S.g.cover, mode: 'read', chapter: 0}), me = cur = {el, old, w, cv, W, H, die: null, show() {}}; SCR = el; S.world = w; w.nextShoot = 1e9; w.t = 0; w.dt = .001; try { w.draw(); } catch (_) {} w.flashAt = w.glowAt = 1e9; w.start();   /* 天在动，但不要流星、不打闪 */ el._cleanup = () => { if (w.cv.parentNode !== el) return; w.stop(); if (S && S.world === w) S.world = null; };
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

/* 一份天气从头用到尾：掷骰那屏的天（World）接给路线地图、封面、第一章的字、故事页，同一块画布，不重开，只压暗。
   take(落点) 接过来铺在最底下；dim(v) 压到多亮；gate() 封面来了，把地图撤掉；title() 封面上的标题走成第一章的标题；into(el) 交给故事页 */
const HEAVEN = (() => {
  let w = null, shade = [];
  const box = () => w ? [w._city && w._city.box, w.cv].filter(Boolean) : [], dim = v => ph().style.setProperty('--sk', S && S.fam === 'paper' ? 1 : v);
  function take(d) { if (w || !d) return; w = d.w; const el = d.el, s0 = ph().querySelector('.scr'); ph().style.setProperty('--sk', 1); ph().classList.add('sky-on'); box().forEach(e => ph().insertBefore(e, s0)); shade = [...el.querySelectorAll('.st-shade')]; shade.forEach(e => { ph().insertBefore(e, s0); requestAnimationFrame(() => e.classList.remove('on')); setTimeout(() => e.remove(), 500); }); el.remove(); if (SCR === el) SCR = null; if (S) S.world = w; w.start(); requestAnimationFrame(() => dim(.7)); }
  function off() { ph().classList.remove('sky-on'); if (!w) return; const q = w; box().forEach(e => e.remove()); w = null; q.stop(); if (S && S.world === q) S.world = null; }
  /* 封面盖上来：地图跟着化掉，盖满以后画面上没有它 */
  function gate() { if (!w) return false; dim(.45); const el = SCR; if (el && el.matches('.op')) { SCR = null; const k = DICE.still() ? 1 : 420; el.style.pointerEvents = 'none'; el.animate([{opacity: 1}, {opacity: 0}], {duration: k, easing: 'ease-out', fill: 'forwards'}); setTimeout(() => el.remove(), k); } return true; }
  function into(el) { if (!w) return null; if (S.ci || S.inEnding) { off(); return null; } const q = w; el.classList.remove('fade-in'); el.classList.add('sky'); el.prepend(...box()); w = null; q.nextShoot = q.flashAt = q.glowAt = performance.now() / 1000 + 7; setTimeout(() => ph().classList.remove('sky-on'), 1000); return q; }
  /* 同一行字：从封面的位置走到故事页标题的位置，边走边变小，走到了换成真的那一行 */
  function title() { const a = document.querySelector('#ph>.gate .gate__c.on .gate__t'); if (!a || DICE.still()) return null; const P = ph().getBoundingClientRect(), z = P.width / ph().offsetWidth, rg = document.createRange(); rg.selectNodeContents(a); const r0 = rg.getBoundingClientRect(), s0 = getComputedStyle(a), f0 = parseFloat(s0.fontSize), c0 = s0.color, t0 = s0.textShadow; return () => { const b = SCR && SCR.querySelector('.chh__t'); if (!b) return; const s = getComputedStyle(b); rg.selectNodeContents(b); const r1 = rg.getBoundingClientRect(), bb = b.getBoundingClientRect(), k = f0 / parseFloat(s.fontSize), e = h('div', {class: 'sky-t', text: b.textContent, 'aria-hidden': 'true'}), x1 = (bb.left - P.left) / z, y1 = (bb.top - P.top) / z, x0 = (r0.left - P.left) / z - (r1.left - bb.left) / z * k, y0 = (r0.top - P.top) / z - (r1.top - bb.top) / z * k; e.style.cssText = `left:${x1}px;top:${y1}px;width:${bb.width / z}px;font:${s.font};letter-spacing:${s.letterSpacing};line-height:${s.lineHeight};color:${s.color};text-shadow:${s.textShadow}`; a.style.visibility = 'hidden'; b.style.visibility = 'hidden'; ph().insertBefore(e, $('.sb', ph()));
      e.animate([{transform: `translate(${x0 - x1}px,${y0 - y1}px) scale(${k})`, color: c0, textShadow: t0}, {transform: 'none', color: s.color, textShadow: s.textShadow}], {duration: STEPS.FLY, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'both'}); setTimeout(() => { b.style.visibility = ''; e.remove(); }, STEPS.FLY); }; }
  return {take, off, gate, into, title, dim};
})();
