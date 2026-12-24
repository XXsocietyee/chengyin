/* 断行：不许留一个字单独成行，标点跟着上一个字算一个。放不下一行时先找句子断，再找逗号断，再匀开；数字和外文单词不拆。
   per 是一行最多几个字宽。作者写什么句子都走这一条；算法是小程序 core/lines.js 那一份，字宽是画布量的。 */
const WRAP = (() => { let on = 0; const pen = () => { if (on) return; on = 1; TALKING.usePen(document.createElement('canvas').getContext('2d'), getComputedStyle(ph()).getPropertyValue('--ui').trim() || 'sans-serif'); };
  const lines = (t, per) => { pen(); return TALKING.lines(t, per); };
  return Object.assign((t, per) => lines(t, per).join('\n'), {lines, pen, len: t => { pen(); return TALKING.len(t); }, SAY: 13}); })();
/* 左上角的返回：和故事页同一个，一直在最上面，场景怎么推近、怎么震都不带着它。点了回到故事，不是退出主题 */
const BACK = (fn, label) => { const t = SCR && SCR.querySelector('.tophd__t'), e = h('div', {class: 'tophd dz-back'}, circleBtn('back', () => { vibrate(8); fn(); }, label || '返回故事'), h('div', {class: 'tophd__t', text: t ? t.textContent : ''})); document.querySelectorAll('.dz-back').forEach(q => q.remove()); ph().insertBefore(e, $('.sb', ph())); ph().classList.add('dz-bk'); return () => { if (!e.isConnected) return; e.remove(); if (!document.querySelector('.dz-back')) ph().classList.remove('dz-bk'); }; };
/* 掷骰这一场：你和阿蓬的较量。它那颗已经掷好，亮在脚边；你把自己的拎起来扔出去，够到它就赢。【较量组】
   DICE.open({need, say, bonus:[{k:'hp'|'pic'|'side', src, n}], from:矩形, first:是不是开局, end:是不是结尾}) → Promise<{n,total,ok,re}>
   外面靠这些：DICE.cur.st（in / wait / roll / sum / show / ask / done）、DICE.cur.cast()、DICE.force。 */
/* 三维的库没下来时，play3d.js 只剩一个空壳：补上别处要用的几样，故事照走 */
if (!PLAY3.pic) Object.assign(PLAY3, {pic: () => '', GROUND: {}, groundOf: () => ''});
const DICE = (() => {
  const CLIP = {idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 0], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0]}, BOX = 560;
  /* 和宠物模式同一套帧，同一条时间线（PET.actors 负责画） */
  function actor() {
    const cv = h('canvas', {width: BOX, height: BOX}), x = cv.getContext('2d'); let k = 'idle', t0 = performance.now(), end = 0, key = '';
    const o = {cv, get state() { return k; }, set(n, ms) { if (n === k && !ms) return; const now = performance.now(); if (n !== k) { k = n; t0 = now; } end = ms ? now + ms : 0; PET.sheet(n); }, get busy() { return end > performance.now(); },
      draw(now) { if (end && now > end) { end = 0; o.set('idle'); } const im = PET.sheet(k), s = im.complete && im.naturalWidth ? k : 'idle', q = PET.sheet(s); if (!q.complete || !q.naturalWidth) return; const [n, fps, pp] = CLIP[s]; let f = o.fix != null ? o.fix : Math.floor(Math.max(0, now - t0) / 1000 * fps); if (o.fix == null) { if (still()) f = s === 'idle' ? 12 : Math.min(4, n - 1); else if (pp) { const L = 2 * n - 2; f %= L; if (f >= n) f = L - f; } else f %= n; } const id = s + f; if (id === key) return; key = id; x.clearRect(0, 0, BOX, BOX); PET.blit(x, q, f); }};
    PET.actors.add(o); return o;
  }
  const still = () => ph().classList.contains('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches, now = () => performance.now(), look = () => ph().dataset.look || 'stardust';
  const D20 = '<svg viewBox="0 0 40 40" aria-hidden="true"><path class="a" d="M20 1.500 36.500 11v18L20 38.500 3.500 29V11Z"/><path class="b" d="M20 9 30.500 27h-21Z"/><path class="c" d="M20 1.500V9M36.500 11 20 9 3.500 11M36.500 11l-6 16M3.500 11l6 16M36.500 29l-6-2M3.500 29l6-2M20 38.500 30.500 27h-21Z" fill="none" stroke-width="1.100" stroke-linejoin="round"/></svg>';

  /* ---------- 时间表（毫秒）。悬念放在滚的时候；落定以后一两拍算完，手不用干等。差得远就快，差一两点才慢。
     滚多久归 die.js（我只把 tense 0~1 递过去），比出高下和输赢归 win.js ---------- */
  const BEAT = {
    fly: 600,                                    // 从故事里飞过来
    ready: {first: 780, mid: 90, end: 140},      // 落地后多久能拎
    hold: [180, 300],                            // 落定以后先不说话：远 → 近。够看清一个数，近的时候多吸半口气
    pour: {sure: 150, far: 220, near: 320},      // 加成一股脑飞进去，从第一颗出发到最后一颗出发一共多久；越往后越密
    wing: {sure: 220, far: 230, near: 250},      // 一颗飞多久
    breath: 400, leap: 320, rest: 90,           // 会越过门槛的那一颗：先停一口气，飞得慢一点；它后面的一把收掉
    fool: [620, 280],                            // 落在幸运面上：先让它得意，再全场停一口气，然后才翻成金的
    short: 160                                   // 全用完还差一点：看一眼，交给 win.js 去够
  };
  /* 阿蓬的短句（草稿，发布者填的 say 优先） */
  const SAY = {fool: n => '才 ' + n + '？', end: '这回，我可不让你。', edge: '别停那儿！', wait: '等等……', ask: '认输？', re: '还来？'};
  let cur = null; const LATE = 6000;   // 骰子最多等这么久
  /* ---------- 晃手机 ----------
     晃一下就是一掷：方向和力气取自最先那一下，后面往回甩的不算。没到掷的力气，也会让肚子里那盏灯跟着晃。
     iPhone 要玩家先碰过屏幕才肯给，所以在他第一次碰骰子、松手的那一刻要；不给就只能推，不提示。电脑上按 S 算晃一下。 */
  const SHAKE = (() => {
    const DM = window.DeviceMotionEvent, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1, need = ios && !!DM && typeof DM.requestPermission === 'function';   // 新的 Chrome 也有这个函数，但不用问就给
    let asked = !need, on = false, g = [0, 0, 0], tries = 0, live = 0, off = 0; const J = SHAKER.make(), touch = ios || matchMedia('(pointer:coarse)').matches;
    const fire = (x, pw) => { const c = cur; if (c && c.shake) c.shake([x * (.35 + 1.35 * pw), -(.75 + 1.75 * pw)]); };
    const hear = e => { const c = cur, a = e.acceleration, b = e.accelerationIncludingGravity; let v; if (off && e.isTrusted) return; if (a && a.x != null) v = [a.x, a.y, a.z || 0]; else if (b && b.x != null) { g = g.map((q, i) => q * .85 + [b.x, b.y, b.z][i] * .15); v = [b.x - g[0], b.y - g[1], b.z - g[2]]; } else return; if (e.isTrusted) live = 1; if (ios && e.isTrusted) v = v.map(q => -q); if (!c || c.st !== 'wait' || c.busy && c.busy()) return J.reset();
      if (c.slosh && Math.hypot(...v) > 1.2) c.slosh(-v[0] * .05, -v[1] * .05); const r = J.push(performance.now(), v); if (J.live && c.jolt) c.jolt(v); if (r === 'start') c.shaking && c.shaking(1); else if (r === 'stop') c.shaking && c.shaking(0); else if (r) fire(r.x, r.pw); };
    /* 电脑上的「摇一下」：喂一段来回摇的数，和真机走同一个 hear。half 是几个半程 */
    const sim = half => { const t0 = performance.now(), n = half || 7, P = 150; const go = () => { const t = performance.now() - t0, k = t < n * P ? Math.sin(t / P * Math.PI) * 24 : 0; hear({acceleration: {x: k * .8, y: k * .55, z: k * .2}}); if (t < n * P + 420) requestAnimationFrame(go); }; go(); };
    const listen = () => { if (on || !DM) return; on = true; addEventListener('devicemotion', hear); }; if (DM && !need) listen();
    addEventListener('keydown', e => { if (e.key !== 's' && e.key !== 'S' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName) || (e.target || {}).isContentEditable) return; if (cur && cur.st === 'wait' && cur.shake) { e.preventDefault(); sim(); } });
    /* 点「开始游戏」的那一下顺便问，掷的时候就已经能摇了 */
    addEventListener('click', e => { if (need && !asked && e.target.closest && e.target.closest('.wlt-go')) SHAKE.request(); }, true);
    return {get ask() { return !asked; }, get on() { return on; }, /* 摇得动吗：手机上要真的给了、有数来；电脑上有外面那颗「摇一下」 */ get can() { return !off && (touch ? on && !!live : true); }, set off(v) { off = v; }, get off() { return off; }, sim, request() { if (asked) return Promise.resolve(); asked = true; let q; try { q = DM.requestPermission(); } catch (_) { return Promise.resolve(); } return Promise.resolve(q).then(r => { if (r === 'granted') listen(); }, () => { if (tries++) return; asked = false; addEventListener('click', () => SHAKE.request(), {once: true}); }); }};   // 有的系统只认「点完」那一刻，头一回没认就在紧跟着的那次点击里再要一次
  })();

  PLAY3.GAMES.push({k: 'fate', n: '掷骰', run: (X, g, ui) => ui.fate(X, g)});

  /* 东西飞过去的路线，四套主题四种走法：星尘绕半圈，纸片飘着落，末世一跳一跳，城市走直角 */
  const PATH = {
    stardust: (t, dx, dy) => { const e = t * t * (3 - 2 * t), a = Math.sin(e * Math.PI) * 46 * (dx < 0 ? 1 : -1); return [dx * e + a * .9, dy * e + a * .35, e * 200]; },
    paper: (t, dx, dy) => { const e = 1 - Math.pow(1 - t, 1.6); return [dx * e + Math.sin(t * 9) * 17 * (1 - t), dy * e - Math.sin(t * Math.PI) * 34, Math.sin(t * 9 + 1) * 34 * (1 - t)]; },
    survival: (t, dx, dy) => { const s = Math.min(3, Math.floor(t * 3 + 1e-6)), u = Math.min(1, (t * 3 - s) * 2.1), e = Math.min(1, (s + u * u * (3 - 2 * u)) / 3); return [dx * e, dy * e - Math.sin(Math.min(1, u) * Math.PI) * 26, 0]; },
    cyber: (t, dx, dy) => { const L = Math.abs(dx) + Math.abs(dy) || 1, k = Math.abs(dy) * .55 / L, m = k + Math.abs(dx) / L, e = t * t * .4 + t * .6; return e < k ? [0, dy * .55 * e / k, 0] : e < m ? [dx * (e - k) / (m - k), dy * .55, 0] : [dx, dy * (.55 + .45 * (e - m) / (1 - m || 1)), 0]; }
  };

  /* 收场时阿蓬只有一只：台上那只换成故事页右下角那只，从它站的地方走过去、变小，脚下的影子跟着小。
     两边用的是同一套图，所以照着右下角那只做一个分身，先摆到台上那只的位置、同样大，再走回角落；到了同一帧换成它本人，画面不变。
     故事页还没换好就等它；一直没有那只（那一页本来就没有，或者结局把它藏着），台上的跟着这一屏淡掉。减弱动态：台上的直接收，小的淡进来 */
  const HAND = 620;
  function hand(me, r) {
    const P = ph(), cl = P.classList, X = me.X, a = me.a; let big = null; if (!X || !X.sc) return; X.sc.traverse(q => { if (q.isMesh && q.renderOrder === 10 && q.material.map && q.material.map.image === a.cv) big = q; }); if (!big) return;
    const hide = () => { me.g.hid = 1; big.parent.visible = false; };
    cl.add('dz-hand'); if (still()) hide(); const same = SCR, stay = !r || me.o.from && !me.o.end;
    const go = () => { const p = PET.p, ok = p && p.el.isConnected && p.scr === SCR && !SCR.classList.contains('ec-quiet') && (stay && SCR === same || !cl.contains('st-hold') && !cl.contains('dz-on'));
      if (!ok) { if (me.el.isConnected) return requestAnimationFrame(go); cl.remove('dz-hand'); return; }
      if (still()) { cl.remove('dz-hand'); p.el.animate([{opacity: 0}, {opacity: 1}], {duration: 240}); return; }
      const G = big.geometry.parameters, V = (x, y) => { const w = big.localToWorld(X.V(x, y, 0)); return X.proj(w.x, w.y, w.z); }, my = G.height / 2 - 64 / 330, c = V(0, my), l = V(-G.width / 2, my), t = V(0, my + G.height / 2), b = V(0, my - G.height / 2); big.updateWorldMatrix(true, false); hide();
      const e = p.el.cloneNode(true), cv = e.querySelector('canvas'), cx = cv.getContext('2d'), copy = () => { cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(p.a.cv, 0, 0); }; e.setAttribute('aria-hidden', 'true'); e.inert = true; P.append(e); e.classList.remove('is-away'); e.style.transform = 'none'; const R = P.getBoundingClientRect(), z = R.width / P.offsetWidth, q = cv.getBoundingClientRect(), cs = getComputedStyle(e), S = +cs.scale || 1, og = cs.transformOrigin.split(' ').map(parseFloat), O = [e.offsetLeft + og[0], e.offsetTop + og[1]], C = [(q.left + q.width / 2 - R.left) / z, (q.top + q.height / 2 - R.top) / z]; e.style.transform = ''; const to = getComputedStyle(e).transform, kx = 2 * Math.abs(c.x - l.x) * z / q.width, ky = Math.abs(b.y - t.y) * z / q.height;
      const tx = (c.x - O[0]) / S - kx * (C[0] - O[0]) / S, ty = ((t.y + b.y) / 2 - O[1]) / S - ky * (C[1] - O[1]) / S; p.a.set(a.state); p.a.set('walkr', HAND - 60);
      cx.drawImage(a.cv, 0, 0); let on = 0; const run = () => { if (!e.isConnected) return; if (on++) copy(); requestAnimationFrame(run); }; requestAnimationFrame(run);
      e.animate([{transform: `translate(${tx}px,${ty}px) scale(${kx},${ky})`}, {transform: to}], {duration: HAND, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'both'}).onfinish = () => { e.remove(); p.el.style.transition = 'none'; cl.remove('dz-hand'); void p.el.offsetWidth; p.el.style.transition = ''; p.el.querySelectorAll('.pt__fold').forEach(k => k.animate([{opacity: 0}, {opacity: 1}], {duration: 180})); }; };
    go();
  }

  function open(o) {
    document.querySelectorAll('.walk').forEach(w => w.remove());
    return new Promise(res => {
      const kind = o.first ? 'first' : o.end ? 'end' : 'mid', N = o.need;
      const scr = SCR, a = actor(), bub = h('div', {class: 'pm__bub off', role: 'status'}), pm = h('div', {class: 'pm dz__pm'}), foot = h('div', {class: 'dz__foot'}), row = h('div', {class: 'dz__row', 'data-noink': ''}), act = h('div', {class: 'dz__act'}), el = h('section', {class: 'walk is-pet dz is-' + kind, 'aria-label': '掷骰，阿蓬掷了 ' + N}, pm);
      pm.append(bub, foot); foot.append(row, act); ph().insertBefore(el, $('.sb', ph())); scr && scr.classList.add('in-pet'); ph().classList.add('dz-on'); const nar = el.offsetWidth < 350; el.classList.toggle('is-nar', nar); el.classList.toggle('is-low', el.offsetHeight < 620);
      let hy = 0; const say = (t, ms) => { if (!t) { TALK.stop(bub); return bub.classList.add('off'); } TALK(bub, t, {ms: ms === 0 ? 0 : ms || 1600 + t.length * 110, room: hy ? hy - 12 - (el.classList.contains('is-low') ? 98 : 112) : 0, put: () => bub.classList.remove('off'), hide: () => bub.classList.add('off')}); };
      const leg = {o: null, word: '\u2003', carry: null, m: 0, m0: 1, got: 1, done: 0, arrived: true, play: 'fate', i: 0, mark: 1, st: {}};
      const g3 = PLAY3.mount(pm, a, {leg: () => leg, start() {}, take() {}, done() {}, ballBack() {}, on: () => el.isConnected, say() {}, head: hd => { hy = hd.y; const w = bub.offsetWidth, x = clamp(hd.x + 18, w / 2 + 14, pm.offsetWidth - w / 2 - 14); bub.style.transform = `translate(${x - w / 2}px,${Math.max(el.classList.contains('is-low') ? 98 : 112, hd.y - bub.offsetHeight - 12)}px)`; bub.style.setProperty('--t', clamp(hd.x - x, -w / 2 + 22, w / 2 - 22) + 'px'); }});
      const wipe = () => { TALK.stop(bub); g3 && g3.off(); me.die && me.die.free(); me.rival && me.rival.free(); me.dye && me.dye.free(); PET.actors.delete(a); el.remove(); };
      /* o.stay：交出去以后自己最后那一格先留着，等下一步露面了再撤（STEPS 管），中间不露底 */
      const close = r => { if (me.shut) return; me.shut = 1; unback(); say(''); if (o.stay && r && !me.cut) { el.classList.add('stay'); if (cur === me) cur = null; res({r, off: () => { me.cut = 1; el.classList.add('out'); setTimeout(wipe, 520); }}); scr && scr.classList.remove('in-pet'); ph().classList.remove('dz-on'); return; } if (!o.first) hand(me, r); /* 开局按返回去票夹，没有故事页里的那只 */ el.classList.add('out'); scr && scr.classList.remove('in-pet'); ph().classList.remove('dz-on'); setTimeout(wipe, 460); SFX.play('whoosh', {v: .7}); if (cur === me) cur = null; res(r); };
      const drop0 = () => { unback(); wipe(); scr && scr.classList.remove('in-pet'); ph().classList.remove('dz-on'); cur = null; };   // 半路换一局：不给结果，直接收掉
      const unback = BACK(() => me.back(), o.first ? '返回票夹' : ''), me = cur = {kill: drop0, el, a, g3, say, close, o, st: 'in', foot, row, act,
        /* 还没掷：回到故事，小骰子还在原来的地方，点了接着掷。掷出去了、点数定了：照算 */
        back() { if (me.shut) return; const r = me.got || null; me.cut = 1; me.st = 'done'; act.replaceChildren(); if (r && o.settle) o.settle(r); me.fly ? me.fly(r) : close(r); }};
      if (!g3 && o.first) return bare();
      if (!g3) { const n = roll(), lucky = !o.first && n < 20 && n <= ST().luck, t = lucky || n === 20 ? n : n + (o.bonus || []).reduce((s, b) => s + b.n, 0); close({n, total: t, ok: lucky || n === 20 || t >= N, re: 0, lucky}); return; }   // 没有 WebGL 时直接给结果，故事照走
      if (o.wait) el.classList.add('dz-dock', 'on'); else requestAnimationFrame(() => el.classList.add('on'));
      const leadPx = Math.max(20, Math.min(34, Math.floor((pm.offsetWidth - 48) / Math.max(1, ...String(o.lead || '').split('\n').map(l => [...l].length)))));
      const lead = o.lead ? h('p', {class: 'dz__lead', 'data-noink': '', 'aria-label': o.lead.replace(/\n/g, '，')}, ...WRAP.lines(o.lead, (pm.offsetWidth - 48) / leadPx).filter(Boolean).map((l, j) => h('span', {'aria-hidden': 'true'}, ...[...l].map((t, i) => { const e = h('i', {text: t}); e.style.setProperty('--i', i + j * 5); return e; })))) : null; me.lead = lead; if (lead) { lead.style.fontSize = leadPx + 'px'; const on = () => { pm.append(lead); me.leadAt = now(); }; if (o.wait) o.wait.then(() => el.isConnected && me.st === 'in' && on()); else on(); }
      /* 这一掷用得上的东西：贴着骰子下沿排一行，一样大、一条底边，每样底下写着它给几点。心、一起做成的事（掌印）各合成一样，后面写加几 */
      const ord = {hp: 0, pic: 1, clue: 2, side: 3}, bon = (o.bonus || []).reduce((q, b) => { const l = (b.k === 'hp' || b.k === 'pic') && q.find(z => z.k === b.k); if (l) { l.n += b.n; l.c++; } else q.push({...b, c: 1}); return q; }, []).sort((a, b) => (ord[a.k] ?? 1) - (ord[b.k] ?? 1)).map(b => { const e = h('span', {class: 'dz__b is-' + b.k, role: 'img', 'aria-label': b.k === 'hp' ? 'HP ' + b.c + '，加 ' + b.n : b.k === 'pic' && b.c > 1 ? '一起做成的 ' + b.c + ' 件事，加 ' + b.n : b.t || '加 ' + b.n}), t = b.k === 'clue' && (RUN.R().clue || ''), box = h('span', {class: 'dz__i'}); if (t) box.append(h('span', {class: 'dz__slip'}, h('i', {text: WRAP(t, 7.4)}))); else if (b.k === 'pic') box.innerHTML = HPX.PAW; else if (b.src) box.append(snug(b.src)); else box.append(HPX.el('hp', 40, pm.dataset.tone === 'light')); e.append(box, h('b', {text: '+' + b.n})); b.el = e; return b; }), plus = bon.reduce((s, b) => s + b.n, 0);
      row.append(...bon.map(b => b.el)); if (bon.length) { pm.append(row); row.style.setProperty('--n', bon.length); }
      const live = h('p', {class: 'dz__live', role: 'status', 'aria-live': 'polite'}); pm.append(live); const read = t => { live.textContent = t; };
      const btn = (t, fn, c) => h('button', {class: 'dz__btn ' + (c || ''), text: t, onclick: e => { e.stopPropagation(); vibrate(8); fn(); }});
      const ui = {ask() {}, pips() {}, bar() {}, btn() {}, hold() {}, finder() {}, flash() {}, end() {}, fate(X, g) { me.X = X; me.g = g; fate(X, g); }};
      setTimeout(() => el.isConnected && g3.play('fate', 0, ui), 60);

      /* 平面骰子：三维的那颗拿不到时用。点一下，原地翻几圈，停在一个数上 */
      function flat(host, at, begin, end) {
        begin(); me.st = 'wait'; say(o.say, 0); const b = h('button', {class: 'dz__dot dz__flat', 'aria-label': '掷'}); b.innerHTML = D20; let L = [0, 0]; const pose = (y, r) => { const p = at(); L = [y, r]; b.style.transform = `translate(${p.x - 70}px,${p.y - 70 + y}px) scale(${p.r / 66 * .94}) rotate(${r}deg)`; }, stay = () => { if (!b.isConnected) return; pose(...L); requestAnimationFrame(stay); }; pose(0, 0); host.append(b); stay(); if (!still()) b.animate([{opacity: 0, translate: '0 -60px'}, {opacity: 1, translate: '0 0'}], {duration: 380, easing: 'cubic-bezier(.3,1.3,.5,1)'});
        me.cast = () => { if (me.st !== 'wait') return; me.st = 'roll'; b.disabled = true; say(''); vibrate(10); SFX.play('whoosh', {v: .8}); me.lead && me.lead.classList.add('bye'); const n = roll(), r = me.got = {n, total: n, ok: n >= N, re: 0, lucky: false}, T = still() ? 1 : 1100, t0 = now(), num = h('b'); b.append(num);
          const f = () => { if (!el.isConnected || me.cut) return; const u = Math.min(1, (now() - t0) / T), k = 1 - Math.pow(1 - u, 3); num.textContent = String(u < 1 ? 1 + Math.floor(k * 61) % 20 : n); num.style.transform = `rotate(${-(k * 1080)}deg)`; pose(-Math.abs(Math.sin(k * Math.PI * 2)) * 60 * (1 - k), k * 1080); if (u < 1) return requestAnimationFrame(f); me.st = 'done'; SFX.cue('slam'); vibrate(26); b.classList.add('done'); setTimeout(() => { if (el.isConnected && !me.cut) end(r); }, still() ? 200 : 800); }; f(); };
        b.addEventListener('click', e => { e.stopPropagation(); me.cast(); }); 
      }
      /* 连三维都没有：同一块地上，阿蓬和骰子都画成平的，后面收纸条、分点还是原来那几屏 */
      function bare() {
        const W = pm.offsetWidth, H = pm.offsetHeight, dot = {x: W / 2, y: H * .53, r: 66}, cv = a.cv; cv.className = 'dz__bare'; cv.style.cssText = `width:200px;left:${W / 2 - 130}px;top:${dot.y - 262}px`; pm.prepend(cv); host0(); el.classList.add('dz-dock', 'on'); a.set('idle');
        const later = (ms, fn) => setTimeout(() => el.isConnected && !me.cut && fn(), still() ? Math.min(ms, 120) : ms), tween = (ms, f, done) => { const t0 = now(), k = () => { if (!el.isConnected || me.cut) return; const u = still() ? 1 : Math.min(1, (now() - t0) / ms); f(u); u < 1 ? requestAnimationFrame(k) : done && done(); }; k(); }, no = () => 0, X = new Proxy({}, {get: () => no});
        const btn = (t, fn, c) => h('button', {class: 'dz__btn ' + (c || ''), text: t, onclick: e => { e.stopPropagation(); vibrate(8); fn(); }}), K = {at: () => dot, pos: {x: 0, y: 0, z: 0}, r: 2};
        const x = {bare: 1, X, K, rival: null, turn: no, HOME: [0, 0], local: () => [10, 0], ground: () => [0, 0], say, act, row, foot, pm, el, btn, later, tween, lob: (e, x, y, ms, s, done) => done(), cam: no, raw: (k, ms) => a.set(k, ms), view: no, heat: no, foe: no, close: () => close(me.r), me, still};
        if (o.was) { me.st = 'done'; me.r = me.got = o.was; return void o.wait.then(() => { if (el.isConnected && !me.cut) o.after(o.was, x); }); }
        (o.wait || Promise.resolve()).then(() => later(400, () => { const l = o.lead ? h('p', {class: 'dz__lead', 'data-noink': '', text: WRAP(o.lead, 9)}) : null; me.lead = l; if (l) { l.style.cssText = 'font-size:32px;white-space:pre'; pm.append(l); } bub.style.transform = `translate(${W / 2 - 60}px,${Math.max(104, dot.y - 312)}px)`; flat(pm, () => dot, no, r => { l && l.remove(); me.r = r; o.after(r, x); }); }));
      }
      function host0() { const K = STAGE.ink && STAGE.ink(); if (K) Object.entries(K).forEach(([k, v]) => pm.style.setProperty('--' + k, v)); }

      function fate(X, g) {
        const hz = X.hz(), D = X.dist(X.Y(.93), hz), F = X.dist(X.Y(.40), hz), px = (n, d) => n * d / X.f();
        g.pu = px((kind === 'end' ? 204 : 186) * clamp(X.H() / 844, .62, 1.05), F);   // 屏矮就跟着小，气泡才压不到角；和小程序 run-pet/space.js 同一条
        g.noCard = 1; X.hideP(1); g.own = 1;

        /* ---------- 钟：全场只用这一只。点一下就赶到下一个落点，什么都不跳过，只是快 ---------- */
        const Q = new Set(); let rush = 0;
        const later = (ms, fn) => { const q = {at: now() + ms, go() { Q.delete(q); el.isConnected && !me.cut && fn(); }}; Q.add(q); q.id = setTimeout(q.go, still() ? Math.min(ms, 120) : rush ? Math.min(ms, 40) : ms); return q; };
        const hurry = () => { if (rush) return; rush = 1; K.skip && me.st === 'roll' && K.skip(); [...Q].sort((a, b) => a.at - b.at).forEach((q, i) => { clearTimeout(q.id); q.id = setTimeout(q.go, 16 + i * 22); }); };
        const tween = (ms, f, done) => { if (still()) { f(1); return done && done(); } let t = 0, l = now(); const k = () => { if (!el.isConnected || me.cut) return; const n = now(); t += (n - l) * (rush ? 5 : 1); l = n; const u = Math.min(1, t / ms); f(u); u < 1 ? requestAnimationFrame(k) : done && done(); }; k(); };
        /* 一样东西飞到 (x,y)，后面拖一点尾巴。side：先往旁边走再往上，绕开骰子，不从数字前面过 */
        const lob = (e, x, y, ms, s1, done, side) => { const r = e.getBoundingClientRect(), p = pm.getBoundingClientRect(), z = p.width / pm.offsetWidth, x0 = (r.left - p.left + r.width / 2) / z, y0 = (r.top - p.top + r.height / 2) / z, P = PATH[look()] || PATH.stardust; e.style.zIndex = 6; tween(ms, u => { const q = side ? [P(1 - Math.pow(1 - u, 2.4), x - x0, y - y0)[0], P(Math.pow(u, 1.7), x - x0, y - y0)[1], 0] : P(u, x - x0, y - y0); if (side) e.style.opacity = 1 - Math.max(0, u - .72) * 3; const s = 1 + Math.sin(u * Math.PI) * .22 - (1 - s1) * u * u * u; e.style.transform = `translate(${q[0]}px,${q[1]}px) rotate(${q[2]}deg) scale(${s})`; }, () => { e.style.zIndex = ''; done && done(); }); };

        /* ---------- 镜头：往前压、往后退 ---------- */
        const c0 = X.ct.slice(), A = X.fw(), R = X.rt(); let cz = 0, cq = 0, cx = 0, cp = 0; const cam = (z, x) => { cq = z; cp = keep(z, x || 0); return cp; };
        /* 停稳以后骰子外沿离屏边至少 24，EDGE 多留 2（靠边时透视把它拉宽一点）：骰子停哪儿都行，是镜头在 BRING 毫秒里把它带回来。小程序 run-duel/engine/ease.js 是同一条公式、同一组数 */
        const EDGE = 26, BRING = 360; let bring = null, landed = 0;
        const keep = (z, x) => { if (!landed) return x; const [d, l] = local(K.pos), g = d - (z < 0 ? z : Math.max(z, cz)), f = X.f(), m = X.W() / 2 - EDGE - DIE._.RAD * f / g; return clamp(x, l - m * g / f, l + m * g / f); };
        /* ---------- 两颗骰子 ---------- */
        const K = me.die = DIE.make(X, {D, hidden: !!o.from || !!o.late, heat: 0, luck: o.first ? 0 : ST().luck}), RX = .25, Rd = F - 5, rx = X.W() * Rd / X.f() * RX, rival = me.rival = DIE.rest ? DIE.rest(X, {n: N, d: Rd, x: rx, scale: 1.34}) : null;
        me.dye = DIE.dye && DIE.dye(X, K.body, rival && rival.body);
        let hk = .1, ht = .1, rk = 0, rq = kind === 'end' ? 0 : .8, rt = 0; const heat = v => { ht = v; }, foe = v => { rq = v; };

        /* ---------- 阿蓬：看着、护着、不敢看。站位用 d（多远）和 x，身子用 sq（拔高、缩）和 ln（歪） ---------- */
        const HOME = [F, -X.W() * F / X.f() * .1], pose = {d: HOME[0], x: HOME[1], sq: 0, ln: 0, eye: null, v: 5, walk: 0}; let seen = '';
        X.put(HOME[0], HOME[1]); X.raw('idle'); if (kind === 'end') X.hopY = still() ? 0 : 7;
        const view = (k, f) => { const s = k + f; if (seen === s) return; seen = s; X.view(k, f); }, raw = (k, ms) => { seen = ''; pose.eye = null; X.raw(k, ms); };
        let way = 'walkf'; const eyes = x => { const d = x - g3.petBox().x; way = d < (way === 'walk' ? -22 : -40) ? 'walk' : d > (way === 'walkr' ? 32 : 52) ? 'walkr' : 'walkf'; view(way, 1); };   // 转过去和转回来差一截，骰子停在边上时不来回扭头
        /* 它可以在自己那颗后面、旁边，不许走到前面挡住它：走得比那颗近的时候，身子靠左让开 */
        const clear = (d, x) => { if (!rival || d > Rd + 2) return x; const k = Math.min(1, (Rd + 2 - d) / 2), m = cx + (d - cz) * (rx - rival.body.R - .4 - cx) / (Rd - cz) - 6.6; return x > m ? x + (m - x) * k : x; };
        const watch = () => { pose.eye = () => K.at ? K.at().x : 195; }, step = (d, x, v) => { pose.d = d; pose.x = x; pose.v = v || 5; }, home = v => { step(HOME[0], HOME[1], v); pose.sq = pose.ln = 0; };
        /* ---------- 看得出多高、多重：头和眼睛跟着骰子上去、到顶停住、跟着下来；落地那一格眨一下眼、身子一缩。站的地方一动不动，影子就不跳 ----------
           没有新图：左右靠转身那几格，上下靠把头那一块往上提（和摸它时用的是同一套） */
        const air = {n: 0, up: 0, blink: 0, hand: 0, x: 0, z: 0, v: 0, fo: 0}, REACH = {k: 'cheer', from: 0, touch: 3, to: 8, ms: 66};
        const follow = (dt, t) => {
          const on = me.st === 'roll', B = K.body, sum = me.st === 'sum'; if (!B) return; const h = on ? B.lift || 0 : 0, p = B.m.position, v = Math.hypot(p.x - air.x, p.z - air.z) / Math.max(dt, .004); air.x = p.x; air.z = p.z; air.v += (Math.min(60, v) - air.v) * (1 - Math.exp(-dt * 22));
          const q = on ? THUD.N.gather(h, air.v, air.n) : sum ? 1 : 0; air.fo += (q - air.fo) * (1 - Math.exp(-dt * (q > air.fo ? 3.2 : 5))); THUD.focus(air.fo < .004 ? 0 : air.fo);
          if (on) THUD.roll(air.n && h < .04 ? air.v / 60 : 0);
          const u = Math.min(1, h / 2.8), to = u * (2 - u), L = 1 - Math.exp(-dt * 16); air.up += ((on ? to : 0) - air.up) * L; if (!on && air.up < .002) { if (air.up) { air.up = 0; X.sh.tx = X.sh.ty = 0; } return; }
          const w = K.at(), e = g3.petBox(); X.sh.x = 0; X.sh.y = .74; X.sh.ty = .085 * air.up - (on && air.n ? .02 : 0); X.sh.tx = clamp((w.x - e.x) / 400, -.03, .03) * (on ? 1 : air.up); if (on && !air.hand) pose.sq = .03 + .06 * air.up;
          if (air.hand && on) { const f = REACH.touch + (now() - air.hand) / REACH.ms; if (f < REACH.from) { eyes(w.x); } else if (f >= REACH.to) { air.hand = 0; seen = ''; watch(); } else view(REACH.k, clamp(Math.floor(f), REACH.from, REACH.to)); }
        };
        /* 砸地：量跟这一下的力走。同一格里溅、沉、响、震、缩 */
        const thud = d => { air.n++; if (!d.wall) THUD.hit(d); THUD.say(d); if (d.wall) return; X.squash(-2.6 * d.k); if (d.k > .3) air.blink = now() + 60 + 50 * d.k; if (!d.i && rival && rival.hop) rival.hop(4); };
        const flinch = v => { if (!still()) { X.squash(-3.2 * v); X.sh.vs += (Math.random() < .5 ? -1 : 1) * .8 * v; } };

        /* 把骰子转到某一面朝着人：看见那个数是暖的，就知道是幸运 */
        let tq = null; const turn = (n, ms) => { if (!n || !X.toy || !K.body) return; if (K.turn && n <= 5 || K.turn && n === 20) return K.turn(n === 20 ? 0 : n, {ms}); const B = K.body, m = B.m, G = DIE._, T3 = X.T3, l = local(m.position), y = X.yaw(), q = G.qm([0, Math.sin(y / 2), 0, Math.cos(y / 2)], G.pose(n, Math.atan2(cx - l[1], l[0] - cz))); B.tex(null); B.face(n); tq = {a: m.quaternion.clone(), b: new T3.Quaternion(...q), t: 0, d: (still() ? 1 : ms || 320) / 1000, y: m.position.y}; };
        const local = p => { const x = p.x - c0[0], z = p.z - c0[1]; return [x * A[0] + z * A[1], x * R[0] + z * R[1]]; };
        /* ---------- 每一帧 ---------- */
        /* ---------- 引导：开场那两行读完，同一个位置换成怎么掷。一动手就退，停 4 秒再示范一次 ---------- */
        let how = null, howAt = 0, howT = 0, wv = 0, hz1 = 0; const W3 = {x: 0, y: 0, a: 0, vx: 0, vy: 0, tx: 0, ty: 0};
        const hint = () => { clearTimeout(howT); if (me.st !== 'wait' || held || how) return; const w = GUIDE.READ - (now() - (me.leadAt || 0)); if (lead && lead.isConnected && w > 0 && !still()) { howT = setTimeout(hint, w); return; } if (lead) { lead.classList.add('swap'); setTimeout(() => lead.remove(), 220); } const s = SHAKE.can; /* 路上、结尾：底下那排是加成，字就站到阿蓬和骰子中间的空地上 */
          let mid = null; if (!o.first && K.at) { const c = K.at(), a = Math.max(g3.petBox().b, rival && rival.at ? rival.at().y + rival.at().r : 0), b = c.y - c.r; mid = [(a + b) / 2, clamp((b - a - 14) * .62, 18, 30)]; } how = GUIDE.line(pm, s, mid); hz1 = s; howAt = now(); show1(); if (!s && !mid) arrow(); };
        let shown = 0; const show1 = () => { if (!how) return; howAt = now(); if (shown++ > 1) return; if (hz1) { GUIDE.wave(how); wv = still() ? 0 : now() + 300; } };
        const unhint = () => { clearTimeout(howT); wv = 0; if (lead) lead.classList.add('bye'); if (how) { const e = how; how = null; e.classList.add('bye'); setTimeout(() => e.remove(), 300); } };
        me.jolt = v => { W3.tx = clamp(v[0] * .055, -1.3, 1.3); W3.ty = .5 + clamp(v[1] * .03, -.4, .7); };
        me.shaking = on1 => { if (on1) { heard(); unhint(); cue && (cue.off(), cue = null); say(''); vibrate(10); watch(); } else { W3.tx = W3.ty = 0; howT = setTimeout(hint, 900); } };
        /* 手里的骰子：引导时跟着手机轻轻晃，真摇的时候跟着手 */
        const wobble = dt => { if (!K.body || held || me.st !== 'wait') { if (W3.x || W3.y || W3.a) lay3(0, 0, 0); return; } if (wv) { const u = (now() - wv) / 1200; if (u >= 1) { wv = 0; W3.tx = W3.ty = 0; } else if (u > 0) { const s = Math.sin(u * Math.PI * 6.6) * Math.sin(u * Math.PI); W3.tx = -s * .3; W3.ty = Math.abs(s) * .1; } } let px1 = W3.x, py1 = W3.y; for (let n = Math.max(1, Math.ceil(dt / .008)), s = dt / n; n--;) { W3.vx += ((W3.tx - px1) * 420 - W3.vx * 40) * s; W3.vy += ((W3.ty - py1) * 420 - W3.vy * 40) * s; px1 += W3.vx * s; py1 = Math.max(0, py1 + W3.vy * s); } lay3(px1, py1, -px1 * .2); };
        const lay3 = (x, y, a1) => { const m = K.body.m, q = DIE._, c = Math.sin((a1 - W3.a) / 2), f = Math.cos((a1 - W3.a) / 2); m.position.x += R[0] * (x - W3.x); m.position.z += R[1] * (x - W3.x); m.position.y += y - W3.y; if (c) m.quaternion.set(...q.qm([A[0] * c, 0, A[1] * c, f], m.quaternion.toArray())); W3.x = x; W3.y = y; W3.a = a1; if (!x && !y) W3.vx = W3.vy = W3.tx = W3.ty = 0; };
        let held = null, used = 0, charge = 0, taunt = 0; me.hot = () => [hk, rk];
        g.step = (dt, t) => {
          if (held && X.toy) K.carry(at(held.p), dt); K.step && K.step(dt); wobble(dt); if (how && !held && me.st === 'wait' && now() - howAt > GUIDE.AGAIN) { show1(); if (!still() && shown < 3) { raw('idle', 1500); X.hop(0); taunt = t + 2400; } } if (tq && (held || me.st === 'roll')) tq = null; if (tq) { tq.t = Math.min(1, tq.t + dt / tq.d); const u = tq.t, m = K.body.m; m.quaternion.copy(tq.a).slerp(tq.b, u * u * (3 - 2 * u)); m.position.y = tq.y + Math.sin(u * Math.PI) * .9; if (u === 1) { m.position.y = tq.y; tq = null; } }
          cz += (cq - cz) * (1 - Math.exp(-dt * (cq < 0 ? 5 : 3.2))); if (bring) { bring.t += dt * 1000 / BRING; const u = Math.min(1, bring.t); cx = bring.a + (cp - bring.a) * u * u * (3 - 2 * u); if (u === 1) bring = null; } else cx += (cp - cx) * (1 - Math.exp(-dt * 5)); X.ct[0] = c0[0] + A[0] * cz + R[0] * cx; X.ct[1] = c0[1] + A[1] * cz + R[1] * cx;
          charge *= Math.exp(-dt * 1.1); if (held) ht = .14 + .7 * Math.min(1, charge);
          hk += (ht - hk) * (1 - Math.exp(-dt * 13)); rk += (rq - rk) * (1 - Math.exp(-dt * 11)); if (me.free) return; if (t - rt > 32) { rt = t; if (me.st !== 'roll') K.heat && K.heat(hk); rival && rival.heat && rival.heat(clamp(rk * (me.st === 'wait' ? .9 + Math.sin(t / 420) * .1 : 1), 0, 1)); }
          if (!me.still) { const px = clear(pose.d, pose.x), p = [c0[0] + A[0] * pose.d + R[0] * px, c0[1] + A[1] * pose.d + R[1] * px], ux = p[0] - X.pos[0], uz = p[1] - X.pos[1], L = Math.hypot(ux, uz), m = Math.min(L, dt * pose.v * (1 + L)); if (L > .02) { X.pos[0] += ux / L * m; X.pos[1] += uz / L * m; } }
          follow(dt, t);
          X.sh.vq += pose.sq * 210 * dt; X.sh.vs += pose.ln * 150 * dt; if (pose.eye && !a.busy && !air.hand) { if (now() < air.blink) view('idle', 4); else eyes(pose.eye()); }
          if (me.st === 'wait' && !held && !still() && t > taunt) { taunt = t + 2300 + Math.random() * 1300; taunts[ti++ % taunts.length](); }
        };
        /* 轮到你、你还没动手时：碰碰自己那颗、探头看你、摊手。隔两三秒换一样 */
        let ti = 0; const taunts = [() => { raw('poke', 1050); rival && rival.hop && rival.hop(7); foe(1); later(500, () => foe(.8)); }, () => { raw('sniff', 1300); step(HOME[0] - 2.4, HOME[1] + .4, 3); later(1300, () => me.st === 'wait' && home(3)); }, () => { raw('talk', 1100); X.hop(0); }];

        /* ---------- 进场：开局轻快；路上从故事里飞过来；结尾它先一屁股坐下来，把自己那颗震亮 ---------- */
        if (kind === 'end' && !still()) { later(330, () => { vibrate(45); SFX.play('knock', {v: .6}); X.puff(X.pos[0], X.pos[1], 7); X.squash(-9); rival && rival.hop && rival.hop(12); foe(1); later(420, () => foe(.8)); }); } else foe(.8);
        if (o.from) later(kind === 'end' ? 420 : 0, () => arrive(o.from)); else if (o.wait) land0(); else later(BEAT.ready[kind], ready);
        const dot = () => { const d = h('i', {class: 'dz__dot'}); d.innerHTML = D20; pm.append(d); return d; };
        function arrive(r) { const c = K.at(), d = dot(), s = Math.max(.1, r.w / 140), x0 = r.x + r.w / 2, y0 = r.y + r.w / 2; pose.eye = () => d._x || x0;
          tween(BEAT.fly, u => { const e = u * u * (3 - 2 * u), x = d._x = x0 + (c.x - x0) * e, y = y0 + (c.y - y0) * e - Math.sin(u * Math.PI) * 74, z = s + (K.size - s) * u * u; d.style.transform = `translate(${x - 70}px,${y - 70}px) scale(${z}) rotate(${u * u * 380}deg)`; }, () => { d.remove(); if (!X.toy) return; K.show(); SFX.play('die', {v: .9}); SFX.play('knock', {v: .4}); vibrate(kind === 'end' ? 26 : 12); flinch(kind === 'end' ? 1 : .6); later(BEAT.ready[kind], ready); }); }
        /* 从进场接过来：画面露出来以后才开始。骰子还没到，就在这块地上等它，阿蓬照样喘气；到了从手边落下来。等不到，用平面的那颗接着掷 */
        async function land0() { if (o.was) { me.st = 'done'; me.got = o.was; K.vis(0); pose.d = HOME[0] - .4; pose.x = 0; X.put(HOME[0] - .4, 0); cam(1.2, 0); /* 直接站在分点时的位置，接上时不挪 */ if (rival && rival.body) rival.body.m.visible = rival.body.gr.visible = false; await o.wait; if (el.isConnected && !me.cut) out(o.was); return; } me.late = !!o.late; if (o.late && rival && rival.body) rival.body.m.visible = rival.body.gr.visible = false; await o.wait; if (!o.late) return later(BEAT.ready[kind], ready); const ok = await Promise.race([o.late.then(() => 1), new Promise(r => setTimeout(r, LATE))]); if (!el.isConnected || me.cut) return; me.late = false; if (!ok) return flat(pm, () => K.at ? K.at() : {x: 195, y: 560, r: 66}, () => { me.flat = 1; foe(.8); }, r => out(r)); K.vis(1); K.show(); if (rival && rival.body) { rival.body.m.visible = rival.body.gr.visible = true; rival.hop && rival.hop(6); } SFX.play('die', {v: .9}); vibrate(12); flinch(.6); later(BEAT.ready[kind], ready); }
        let cue = null, asking = null; const arrow = () => { if (cue) return; const me1 = cue = X.cue('up', () => { if (!(X.toy && !held && !asking && me.st === 'wait')) return null;
          /* 图 62 见方，画着的那一截在中心上 23、下 26：在阿蓬脚下和骰子头顶中间那一段里升，两头各让 6；地方不够就缩小，再不够就先缩没（回 null 会把它整个收掉）。小程序 run-duel/engine/ease.js 的 arrow 是同一条公式、同一组数 */
          const p = K.pos, c = K.at(), foot = g3.petBox().b, top = c.y - c.r, room = top - foot - 12, k = Math.min(1, (room - 4) / 49); if (k < .4) { me1.px = .01; return X.V(p.x, p.y, p.z); } const u = now() / 1000 * .9 % 1, y0 = X.proj(p.x, p.y, p.z).y, one = y0 - X.proj(p.x, p.y + 1, p.z).y;
          me1.px = 62 * k; return X.V(p.x, p.y + (y0 - (top - 6 - 26 * k) + u * clamp(room - 49 * k, 0, 56)) / one - u * 2.4, p.z); }); };
        /* 它问你的时候，箭头先收着：等你看完，或者点一下、拎起来，箭头才出来 */
        const heard = () => { if (!asking) return; clearTimeout(asking); asking = null; me.st === 'wait' && !held && say(''); hint(); };
        /* 贴着骰子下沿 */
        const seat = () => { if (!bon.length) return; const c = K.at ? X.proj(K.home[0], K.r, K.home[1]) : {x: 195, y: 620}, z = K.at ? K.at().r : 66; row.style.top = Math.min(X.H() - 92, c.y + Math.max(58, z) + 22) + 'px'; };
        function ready() { if (me.st !== 'in') return; me.st = 'wait'; rush = 0; taunt = now() + 2000; const t = kind === 'end' ? o.sayEnd || SAY.end : o.say; say(t, 0); raw('talk', 1300); seat(); row.classList.add('on'); if (o.first) hint(); else { asking = setTimeout(heard, 1300 + String(t || '').length * 120); turn(ST().luck, 460); } act.replaceChildren(btn('掷', () => cast(), 'sr')); read((t || '') + (plus ? '。这一掷另外加 ' + plus : '')); }

        /* ---------- 拎起、甩出去 ---------- */
        const at = p => { const x = clamp((p.x - X.W() / 2) * D / X.f(), -px(150, D), px(150, D)), y = clamp(9.6 - (p.y - hz) * D / X.f(), K.r, 9); return [X.ahead(D, x), y]; };
        const mine = p => [K.at(), X.proj(K.pos.x, K.pos.y, K.pos.z)].some(c => Math.hypot(p.x - c.x, p.y - c.y) < 96);   // 画小了，能按的地方不跟着小：原来那一圈照旧，再加上画着的这一圈
        const grab = p => { if (asking) heard(); unhint(); held = {l: p, h: [[p.x, p.y, now()]], mv: 0, p, t: now()}; charge = 0; if (K.grab) K.grab(); else X.toy.run = 0; say(''); a.set('idle'); seen = ''; watch(); step(HOME[0] - 1.6, HOME[1], 4); pose.sq = -.06; vibrate(10); SFX.cue('grab'); };
        g.down = p => { if (me.st === 'ask' && mine(p)) return again(p); if (me.st === 'wait') { if (!held && mine(p)) grab(p); else { heard(); far = !held && p.y > K.at().y ? p : null; } return; } if (me.st === 'roll' || me.st === 'sum' || o.after && me.st === 'done') hurry(); };
        let far = null; g.move = p => { if (far && !held && me.st === 'wait' && far.y - p.y > 14) { const f = far; far = null; grab(f); } if (!held) return; const m = Math.hypot(p.x - held.p.x, p.y - held.p.y); K.spin(p.x - held.p.x, p.y - held.p.y); held.mv += m; charge = Math.min(1.1, charge + m / 620); if (held.mv > (held.tk || 40)) { held.tk = held.mv + 46; SFX.play('die', {v: .16, rate: 1.25}); vibrate(3); flinch(.18); } held.p = p; held.h.push([p.x, p.y, now()]); if (held.h.length > 6) held.h.shift(); };
        g.up = p => { far = null; if (!held) return; const q0 = held, q = held.h, a0 = q[0], a1 = q[q.length - 1], dt = Math.max(16, a1[2] - a0[2]), v = p && p.off ? [0, 0] : [(a1[0] - a0[0]) / dt, (a1[1] - a0[1]) / dt]; const still1 = Math.hypot(v[0], v[1]) < .12, back0 = p && !p.off && still1 && Math.hypot(p.x - q0.l.x, p.y - q0.l.y) < 70, long = now() - q0.t > 320; held = null;
          /* 第一次碰它，松手的这一下顺便问系统要晃动。只是碰了碰就放回去；已经推出去了就等系统答完再滚 */
          if (SHAKE.ask) { const z = SHAKE.request(); if (back0) return lay(); me.hold = 1; z.then(() => { me.hold = 0; el.isConnected && cast(v); }); return; }
          back0 && long ? lay() : cast(v); };
        const lay = () => { K.drop ? K.drop() : 0; K.turn && K.turn(o.first ? 0 : ST().luck, {ms: 260}); pose.eye = null; home(4); pose.sq = 0; heat(.1); howT = setTimeout(hint, 700); };
        me.shake = v => { if (me.st === 'wait' && !held && !me.hold) { heard(); vibrate(12); cast(v); } }; me.slosh = (x, y) => K.slosh && K.slosh(x, y); me.busy = () => !!held || !!me.hold;

        /* ---------- 滚：它的眼睛一直跟着。快停的时候，要是这几个数里有的够、有的不够，它就慌了 ---------- */
        const close1 = g0 => Math.abs(g0) < 2 ? 1 : Math.abs(g0) === 2 ? .85 : Math.abs(g0) === 3 ? .4 : 0;
        function cast(v) {
          if (me.st !== 'wait') return; me.st = 'roll'; landed = 0; rush = 0; air.n = air.hand = air.spin = air.blink = 0; held = null; unhint(); if (K.body) lay3(0, 0, 0); clearTimeout(asking); asking = null; cue && cue.off(); act.replaceChildren(); say(''); v || SFX.cue('grab'); SFX.play('whoosh', {v: .8});
          raw('idle'); watch(); step(HOME[0] - 1.6, HOME[1], 5); pose.sq = .04; foe(.45);
          const n = roll(), lk = o.first ? 0 : ST().luck; me.lk = lk; me.lucky = n < 20 && n <= lk; { const t = n === 20 ? 20 : me.lucky ? n : n + plus; me.got = {n, total: t, ok: me.lucky || t >= N, re: used, lucky: me.lucky}; } const tense = n === 20 || me.lucky ? .7 : n >= N ? .5 * close1(n - N) : close1(n + plus - N), edge = q => { const b = (q || []).map(k => k + plus >= N || k <= lk); return b.includes(true) && b.includes(false); };
          /* 走近去拨的时候镜头近、个头大：身子左边留在画里 */
          const wide = g3.petBox().w * .62 * HOME[0] / X.f(), beside = (z, x, v) => step(z, Math.max(x, wide - (X.W() / 2 - 8) * z / X.f()), v);
          K.throw(v, n, (k, d) => { d = d || {}; if (!el.isConnected || rush) return; if (k === 'throw') { if (!still()) cam(-DIE._.pullBack(d.power)); } else if (k === 'hit') { thud(d); if (!d.i) cam(-1.2); } else if (k === 'spin') { const [z, x] = local(K.pos); air.spin = 1; beside(z + 5, x - 2.2, 5); } else if (k === 'reach') { if (!air.spin) { const [z, x] = local(K.pos); beside(z + 5, x - 2.2, 9); } air.hand = now() + (d.ms || REACH.touch * REACH.ms); } else if (k === 'flick') { air.hand = now(); air.n = 0; air.spin = 0; later(320, () => me.st === 'roll' && step(HOME[0] - 1.6, HOME[1], 4)); THUD.roll(0); vibrate(10); SFX.play('grab', {v: .35}); } else if (k === 'slow') { cam(.2 + .35 * tense); if (edge(d.near)) { pose.sq = .2; step(HOME[0] - 3, HOME[1], 5); } else pose.sq = .1; } }, {tense, late: DICE.late}).then(() => me.cut || land(n, tense));
        }
        me.cast = cast;

        /* 输赢两个字。输了它马上接一句 */
        let wd = null; const call = (ok, a1) => { if (wd) return; wd = GUIDE.word(pm, ok, a1, N, me.got && me.got.n === 20, me.lucky); if (!ok && o.lost && !(ST().luck > 0 && !used && !o.first)) later(420, () => say(o.lost, 0)); };
        /* ---------- 落定 → 停 → 加成 → 比 ---------- */
        function land(n, tense) {
          me.st = 'sum'; me.landed = now(); THUD.calm(); air.hand = 0; seen = ''; pose.ln = 0; if (!still()) pose.x = HOME[1] - .95;   // 滚的时候它左右倒脚，停稳了一律站回靠左那一脚，不挨着自己那颗
          landed = 1; cam(cq, cp); bring = {a: cx, t: 0}; if (still()) { cx = cp; bring = null; } let tot = n; const gap = n + plus - N, sure = n >= N, near = !sure && Math.abs(gap) < 3, tone = sure ? 'sure' : near || gap >= 0 ? 'near' : 'far';
          SFX.cue(n === 20 ? 'crit' : 'slam'); vibrate(n === 20 ? [40, 40, 40, 40, 90] : 26);
          say(''); heat(1); if (!sure && plus) { pose.sq = -.05; raw('sniff'); } else watch();
          /* 落在幸运面上：小得可怜，加成一颗没动，看着就是输。它先得意，然后停一口气，剩下的归 win.js */
          if (me.lucky) { row.classList.add('hush'); heat(0); foe(1); seen = ''; pose.eye = null; pose.sq = 0; home(7); say(SAY.fool(n), BEAT.fool[0] + 120); later(130, () => { raw('talk', BEAT.fool[0]); X.squash(3); rival && rival.hop && rival.hop(8); }); later(BEAT.fool[0] + 130, () => { view('idle', 8); later(BEAT.fool[1], () => { row.classList.add('bye'); verdict(n, n); }); }); return; }
          /* 东西一样一样飞过来，先在骰子肩上凑成一个「+几」，看清了，再一下并进去：13 旁边挂着 +4，然后变成 17 */
          const here = () => K.at ? K.at() : X.proj(K.pos.x, K.pos.y, K.pos.z), fin = () => later(!sure && gap < 0 && near && !o.first ? BEAT.short : o.first ? 0 : 90, () => verdict(n, tot)), cross = !sure && gap >= 0;
          if (!bon.length) return later(BEAT.hold[0] + (BEAT.hold[1] - BEAT.hold[0]) * (o.first ? 0 : tense), fin);
          if (n === 20) { row.classList.add('bye'); return later(BEAT.hold[0] + 80, () => verdict(n, tot + plus)); }
          let sum = 0, left = bon.length; const tag = h('span', {class: 'dz__plus', 'data-noink': '', 'aria-hidden': 'true'}); pm.append(tag); const dock = () => { const p = here(), W = pm.offsetWidth; return [clamp(p.x + p.r * 1.02, 40, W - 40), p.y - p.r * .92]; }, put = (u, s) => { const [x, y] = dock(), p = here(); tag.style.transform = `translate(${x + (p.x - x) * u}px,${y + (p.y - y) * u}px) translate(-50%,-50%) scale(${s})`; };
          const pop = () => tween(170, u => put(0, 1 + .28 * Math.sin(u * Math.PI)));
          const got = b => { b.el.classList.add('used'); b.el.style.opacity = ''; left--; sum += b.n; tag.textContent = '+' + sum; tag.classList.add('on'); pop(); SFX.bell(330 * Math.pow(2, Math.min(14, sum) * 2 / 12), 0, .09); SFX.play('tick', {v: .6}); vibrate(8); hk = .8; if (!sure) { flinch(.4); step(pose.d + .3, pose.x - .06, 7); } if (!left) later(sure ? 200 : cross ? 60 : 260, cross ? breath : merge); };
          const merge = () => { tween(still() ? 1 : 230, u => { const k = u * u * (2.2 - 1.2 * u); put(k, 1 - .55 * k); tag.style.opacity = 1 - Math.max(0, u - .8) * 5; }, () => { tag.remove(); tot = n + sum; K.face && K.face(String(tot), {ms: 260}); K.body && K.body.kick && K.body.kick(1); hk = 1.3; SFX.play('knock', {v: .7}); vibrate(cross ? 46 : 20); read('掷出 ' + n + '，加 ' + sum + '，一共 ' + tot);
            if (cross) { X.puff(K.pos.x, K.pos.z, 5); rival && rival.hop && rival.hop(9); foe(.3); step(HOME[0] + 3, HOME[1] - .8, 9); X.squash(-7); cam(0); view('idle', 10); } later(200, () => call(tot >= N, tot)); later(300, fin); }); };
          /* 这一下并进去就过了：它先慌，停一口气 */
          const breath = () => { heat(.4); foe(1); say(SAY.wait, 620); view('walkb', 1); pose.sq = -.12; later(BEAT.breath * .6, () => { view('walkq', 1); pose.sq = 0; }); later(BEAT.breath, () => { heat(1); merge(); }); };
          later(BEAT.hold[0] + (BEAT.hold[1] - BEAT.hold[0]) * (sure ? .2 : tense), () => bon.forEach((b, i) => later(i * (bon.length > 3 ? 140 : 160), () => { const [x, y] = dock(); lob(b.el, Math.min(pm.offsetWidth - 30, x + 14), y, BEAT.wing[tone] + 60, .45, () => got(b), 1); })));
        }
        /* 交给输赢组：从这里到它演完，阿蓬、两颗骰子的光都归它 */
        function verdict(n, tot) {
          const lucky = !!me.lucky, ok = lucky || tot >= N, luck = o.first ? 0 : ST().luck, again1 = !ok && !used && luck > 0; cam(0); pose.sq = pose.ln = 0; pose.eye = null; seen = ''; say(''); read((n === 20 ? '掷出 20' : lucky ? '掷出 ' + n + '，落在幸运面上' : '一共 ' + tot) + '，要 ' + N + '。' + (ok ? tot === N && n !== 20 && !lucky ? '刚好够到，过了' : '过了' : '差 ' + (N - tot) + ' 点，没过')); me.free = 1; rush = 0; if (!lucky) call(ok, n === 20 ? 20 : tot);
          me.st = again1 ? 'show' : 'done'; WIN.play({X, die: K, rival, pm, el, say, later, ok, n, luck: me.lk, landed: me.landed, total: n === 20 ? 20 : tot, need: N, crit: n === 20, lucky, kind, again: again1, line: !ok && o.lost, flip: () => call(ok, tot)}).then(async () => { if (me.cut) return; call(ok, tot); await wd.off(); wd = null; if (me.cut) return; rush = 0;
            if (!again1) return out({n, total: tot, ok, re: used, lucky}); me.free = 0; choose(n, tot); });
        }

        /* ---------- 只剩一颗星：它一步一步过来收你的骰子。再把骰子拎起来（或者点那颗星）就是再掷 ---------- */
        let take = null; const back = () => { bon.forEach((b, i) => { const m = b.el.style.transform; b.el.classList.remove('used'); if (still() || !m) { b.el.style.transform = ''; return; } const an = b.el.animate([{transform: m, opacity: 0}, {transform: 'none', opacity: 1}], {duration: 300, delay: i * 26, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards'}); b.el.style.transform = ''; }); };
        function choose(n, tot) {
          me.st = 'ask'; const L = ST().luck, star = btn('再掷', () => again(), 'pri dz__star2'), cost = h('span', {class: 'dz__cost'}, HPX.el('luck', 28, pm.dataset.tone === 'light'), h('b', {text: String(L)})); cost.insertAdjacentHTML('beforeend', '<svg class="dz__to" viewBox="0 0 12 20" aria-hidden="true"><path d="M2 3l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><b>0</b>'); star.append(cost); star.setAttribute('aria-label', '再掷一次，幸运从 ' + L + ' 变成 0');
          act.classList.add('is-ask'); act.replaceChildren(btn('认了', () => { if (me.st !== 'ask') return; me.st = 'done'; act.replaceChildren(); act.classList.remove('is-ask'); const end = () => out({n, total: tot, ok: false, re: used}); if (!o.lost) return end(); if (take) clearTimeout(take.id); say(o.lost, 0); later(1100, end); }, 'dz__quit'), star); say(SAY.ask, 0); heat(.55); seen = '';
          const n0 = now(), d1 = HOME[0] - 5.7, rv = rival && rival.at(), x1 = rv ? Math.min(HOME[1], (rv.x - rv.r - 120 - X.W() / 2) * d1 / X.f()) : HOME[1]; take = later(700, function go() { if (me.st !== 'ask') return; const s = Math.min(5, Math.floor((now() - n0) / 700)); step(HOME[0] + (d1 - HOME[0]) * s / 5, HOME[1] + (x1 - HOME[1]) * s / 5, 4); raw(s < 5 ? 'walkf' : 'idle', s < 5 ? 420 : 900); X.squash(-1.5); heat(.55 - s * .07); take = later(s < 5 ? 700 : 1500, go); });
          me.again = again;
        }
        function again(p) {
          if (me.st !== 'ask') return; me.st = 'in'; used = 1; const L = ST().luck, q = K.at ? K.at() : {x: 195, y: 560}, z = pm.getBoundingClientRect(), f = z.width / pm.offsetWidth;
          const fly = [...act.querySelectorAll('.dz__cost .hpx__g')].map(s => { const c = HPX.el('luck', 28, pm.dataset.tone === 'light', '', 'dz__star'), r = s.getBoundingClientRect(); c.classList.add('fly'); c.style.left = (r.left - z.left) / f + 'px'; c.style.top = (r.top - z.top) / f + 'px'; c.style.width = c.style.height = r.width / f + 'px'; return c; }); pm.append(...fly);
          act.replaceChildren(); act.classList.remove('is-ask'); statAdd('luck', -L, '重掷'); SFX.cue('shake'); vibrate([12, 30, 24]);
          raw('poke', 700); X.hop(1); home(9); say(SAY.re, 1100); back();
          K.reset(); K.face && K.face(null); turn(L, 240);   // 先看清手里有什么，再烧掉
          const on = () => { hk = 1; heat(.2); foe(.8); me.st = 'wait'; rush = 0; taunt = now() + 2200; act.replaceChildren(btn('掷', () => cast(), 'sr')); };
          /* 那颗星扑进骰子，一到就金色烧掉 */
          let left = fly.length; const w = p ? 200 : 340; fly.forEach((c, i) => later(i * 34, () => lob(c, q.x, q.y, w, .5, () => { c.remove(); hk = 1.2; SFX.play('tick', {v: .5}); if (--left) return; K.luck && K.luck(0, {burn: 1, ms: 600}); on(); later(700, () => me.st === 'wait' && !held && turn(20, 320)); if (p && me.dn) grab(me.dn); })));
          if (p) me.dn = p;
        }
        { const mv = g.move, up = g.up; g.move = p => { if (me.dn) me.dn = p; mv(p); }; g.up = p => { me.dn = null; up(p); }; }

        /* 开局后面还有两屏：把输赢那场的灯收掉，阿蓬和骰子还给我 */
        const calm = () => { if (WIN.leave) { WIN.leave(); return; } const w = WIN.stage; if (!w || !w.live) return; const u = [w.U.dim, w.U.ka, w.U.kb, w.U.lit, w.scr.core, w.scr.veil, w.Pu.hers, w.Pu.on].filter(Boolean); w.sag = 0; w.tick = (t, dt) => { const k = Math.exp(-dt * 7); u.forEach(q => { q.value *= k; }); if (u[0].value < .02) w.free(); }; };

        /* ---------- 交还给故事：路上那颗再飞回它原来那个字后面 ---------- */
        function out(r) {
          const ctx = {X, K, rival, turn, rx, Rd, clear, local, ground: (d, sx) => [c0[0] + A[0] * d + R[0] * sx, c0[1] + A[1] * d + R[1] * sx], say, act, row, foot, pm, el, btn, later, tween, lob, cam, pose, step, raw, view, home, heat, foe, kind, HOME, F, D, close: () => close(r), a, me, still};
          if (o.after) { if (!me.flat) calm(); me.free = 0; me.still = 1; return o.after(r, ctx); }
          if (kind !== 'mid' || !o.from || !K.at || still()) return close(r);
          fly(r);
        }
        me.fly = r => { if (!o.from || r && kind !== 'mid' || !X.toy || !X.toy.m.visible || still()) return close(r); fly(r); };
        function fly(r) {
          const p = K.at(), d = dot(), f = o.from, s0 = p.r / 66, s1 = f.w / 140; if (r) { d.classList.add(r.lucky ? 'luck' : r.ok ? 'ok' : 'no'); d.append(h('b', {text: String(r.total)})); } X.toy.m.visible = false; X.toy.sh && (X.toy.sh.visible = false); eyes(p.x);
          d.style.zIndex = 60; ph().append(d); close(r); let chip = null; setTimeout(() => { if (kind !== 'mid') return; chip = [...(SCR || el).querySelectorAll('.dz-die,.dz-dot')].pop(); if (chip) chip.style.visibility = 'hidden'; }, 0);
          /* 先往上、贴着边绕开，再收进字里：阿蓬正从左上往右下走，骰子不从它脸前面过。停在左边的从左边绕，其余从右边绕 */
          const x0 = p.x, y0 = p.y, xm = x0 + (f.x + f.w / 2 - x0) * .2, bow = x0 < X.W() * .36 ? Math.min(-30, X.W() * .12 - xm) : Math.max(40, X.W() * .8 - xm); let u0 = 0, l = now(); const run = () => { const n = now(); u0 += (n - l) / 420; l = n; const u = Math.min(1, u0), e = u * u * (3 - 2 * u), q = Math.pow(u, 1.8), ex = q * q * (3 - 2 * q), ey = 1 - Math.pow(1 - u, 2.2), x = clamp(x0 + (f.x + f.w / 2 - x0) * ex + Math.sin(u * Math.PI) * bow, 34, X.W() - 34), y = y0 + (f.y + f.w / 2 - y0) * ey - Math.sin(u * Math.PI) * 24, z = s0 + (s1 - s0) * e; d.style.transform = `translate(${x - 70}px,${y - 70}px) scale(${z}) rotate(${e * -360}deg)`; if (u < 1 && d.isConnected) return requestAnimationFrame(run); if (chip) chip.style.visibility = ''; d.remove(); }; run();
        }
      }
    });
  }
  /* 图四周的空白裁掉，几样东西才真的一样大、站在一条线上 */
  const snug = src => { const im = h('img', {src, alt: ''}), fit = () => { try { const w = im.naturalWidth, hh = im.naturalHeight; if (!w || im._s) return; im._s = 1; const c = h('canvas', {width: w, height: hh}), x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, w, hh).data; let a = w, b = hh, e = 0, f = 0; for (let i = 0; i < hh; i++) for (let j = 0; j < w; j++) if (d[(i * w + j) * 4 + 3] > 40) { a = Math.min(a, j); e = Math.max(e, j); b = Math.min(b, i); f = Math.max(f, i); } if (e <= a || f <= b || e - a > w * .94 && f - b > hh * .94) return; const q = h('canvas', {width: e - a + 1, height: f - b + 1}); q.getContext('2d').drawImage(c, a, b, q.width, q.height, 0, 0, q.width, q.height); im.src = q.toDataURL(); } catch (_) {} }; im.complete && im.naturalWidth ? fit() : im.addEventListener('load', fit, {once: true}); return im; };
  let force = null; const roll = () => { if (force) { const n = force; force = null; return n; } return 1 + Math.floor(Math.random() * 20); };
  return {open, late: 0, D20, actor, still, BEAT, SAY, SHAKE, get cur() { return cur; }, set force(n) { force = n; }, get force() { return force; }};
})();
