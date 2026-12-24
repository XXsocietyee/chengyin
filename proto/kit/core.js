/* 外壳：每种题共用。题只管「手做什么、东西怎么回应」，其余（题面、提示、反馈、回复、回到故事、看稿面板）都在这里。
   用法见 kit/README.md。 */
(function () {
  var W = 390, H = 844, X = null, raf = 0, vt = 0, KD = {}, ORD = [], rm = matchMedia('(prefers-reduced-motion: reduce)');
  var P = function () { return document.getElementById('ph'); }, SS = function () { return (0, eval)('S'); };
  var JN = window.JN = { snd: true, fast: false, quiet: false, W: W, H: H, D: 2, kinds: KD, order: ORD, X: function () { return X; } };
  var U = JN.u = {
    cl: function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; }, sm: function (a, b, x) { x = U.cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix: function (a, b, t) { return a + (b - a) * t; },
    el: function (t, k, x) { var e = document.createElement(t); if (k) e.className = k; if (x != null) e.textContent = x; return e; },
    hx: function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }, lum: function (h) { var a = U.hx(h); return (a[0] * .3 + a[1] * .59 + a[2] * .11) / 255; },
    mx: function (a, b, t) { a = U.hx(a); b = U.hx(b); return '#' + a.map(function (v, i) { return ('0' + Math.round(U.mix(v, b[i], t)).toString(16)).slice(-2); }).join(''); },
    rect: function (e) { var p = P().getBoundingClientRect(), k = p.width / P().offsetWidth, r = e.getBoundingClientRect(); return { x: (r.left - p.left) / k, y: (r.top - p.top) / k, w: r.width / k, h: r.height / k }; },
    pt: function (e) { var p = P().getBoundingClientRect(), k = p.width / P().offsetWidth; return [(e.clientX - p.left) / k, (e.clientY - p.top) / k]; },
    vib: function (p) { try { navigator.vibrate && navigator.vibrate(p); } catch (_) {} }
  };
  var el = U.el, NS = 512, FB, WN;
  U.noise = function () { if (FB) return { fb: FB, wn: WN, n: NS }; var s = 7, r = function () { s = (s * 16807) % 2147483647; return s / 2147483647; }, i, x, y, amp = .5, sum = 0; FB = new Float32Array(NS * NS); WN = new Float32Array(NS * NS); for (i = 0; i < NS * NS; i++) WN[i] = r();
    for (var c = 8; c <= 256; c *= 2) { var g = new Float32Array(c * c), q = NS / c; for (i = 0; i < g.length; i++) g[i] = r(); for (y = 0; y < NS; y++) { var gy = y / q, y0 = gy | 0, fy = gy - y0; fy = fy * fy * (3 - 2 * fy); var y1 = (y0 + 1) % c; for (x = 0; x < NS; x++) { var gx = x / q, x0 = gx | 0, fx = gx - x0; fx = fx * fx * (3 - 2 * fx); var x1 = (x0 + 1) % c; FB[y * NS + x] += amp * U.mix(U.mix(g[y0 * c + x0], g[y0 * c + x1], fx), U.mix(g[y1 * c + x0], g[y1 * c + x1], fx), fy); } } sum += amp; amp *= .56; }
    for (i = 0; i < FB.length; i++) FB[i] = U.cl((FB[i] / sum - .5) * 2.1 + .5); return { fb: FB, wn: WN, n: NS }; };
  U.fb = function (x, y) { return FB[((y | 0) & 511) * NS + ((x | 0) & 511)]; }; U.wn = function (x, y) { return WN[((y | 0) & 511) * NS + ((x | 0) & 511)]; };

  /* 焦点框只给键盘。脚本把焦点挪过去时，浏览器分不清刚才是手指还是键盘，一律画框；这里记住最后用的是哪样，core.css 照它收框。
     在输入框里打字不算走键盘（手机键盘也会发 keydown），Tab 才算 */
  var by = document.documentElement;
  addEventListener('pointerdown', function (e) { if (e.isTrusted) delete by.dataset.key; }, true);
  addEventListener('keydown', function (e) { if (!e.isTrusted || /^(Shift|Control|Alt|Meta)$/.test(e.key) || e.key !== 'Tab' && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; by.dataset.key = 1; }, true);

  // ---- 声音。都要用户碰过屏幕以后才会响 ----
  var ac, loops = {}, A = JN.a = {
    on: function () { if (!JN.snd || JN.fast) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch (_) { return null; } },
    /* 持续的摩擦声 / 水声 / 电流声：v 0~1 是手的快慢 */
    rub: function (id, v, o) { if (!A.on()) return; o = o || {}; var L = loops[id], t = ac.currentTime; if (!L) { if (!v) return; var s, f = ac.createBiquadFilter(), g = ac.createGain(); if (o.hum) { s = ac.createOscillator(); s.type = 'sawtooth'; s.frequency.value = o.hum; } else { var n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), q = b.getChannelData(0), l = 0; for (var i = 0; i < n; i++) { l = l * .6 + (Math.random() * 2 - 1) * .4; q[i] = l; } s = ac.createBufferSource(); s.buffer = b; s.loop = true; } f.type = o.type || 'bandpass'; f.Q.value = o.q || .7; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(ac.destination); s.start(); L = loops[id] = { f: f, g: g }; } v = U.cl(v); L.g.gain.setTargetAtTime(v * (o.gain || .2), t, .04); L.f.frequency.setTargetAtTime((o.lo || 700) + v * ((o.hi || 2600) - (o.lo || 700)), t, .05); },
    tock: function (f, v) { if (!A.on()) return; var t = ac.currentTime, o = ac.createOscillator(), a = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .5, t + .09); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.0001, t + .13); o.connect(a); a.connect(ac.destination); o.start(t); o.stop(t + .15); },
    bell: function (f, at, v) { if (!A.on()) return; var t = ac.currentTime + (at || 0); [1, 2.76, 5.4].forEach(function (m, i) { var o = ac.createOscillator(), a = ac.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(v / (1 + i * 2.6), t + .008); a.gain.exponentialRampToValueAtTime(.0001, t + 2.4 / (1 + i)); o.connect(a); a.connect(ac.destination); o.start(t); o.stop(t + 2.5); }); },
    hush: function () { for (var k in loops) loops[k].g.gain.setTargetAtTime(0, ac.currentTime, .04); }
  };

  // ---- 主题颜色：从故事页当前的变量里取 ----
  function hexOf(v, d) { var e = el('i'); e.style.color = v; P().append(e); var m = getComputedStyle(e).color.match(/[\d.]+/g); e.remove(); return m && (m[3] == null || +m[3] > .5) ? '#' + m.slice(0, 3).map(function (x) { return ('0' + Math.round(+x).toString(16)).slice(-2); }).join('') : d; }
  function theme(R) { var ps = getComputedStyle(P()), lk = P().dataset.look, ink = hexOf(ps.getPropertyValue('--ink'), '#F2F2F0'), bg = hexOf(ps.getPropertyValue('--bg'), '#0A0A0A'), acc = hexOf(ps.getPropertyValue('--acc'), ink), lt = U.lum(bg) > .5; return { mat: lk, bg: bg, ink: ink, acc: acc, lt: lt, k: lt ? U.mx(ink, '#0c0a08', .55) : U.mx(ink, '#ffffff', .25), gold: lt ? '#B8842B' : '#EDBB5C', face: getComputedStyle(R.querySelector('.ln') || R).fontFamily, veil: lk === 'cyber' ? bg + 'e0' : lk === 'survival' ? bg + (lt ? 'a6' : '99') : 'transparent' }; }

  // ---- 每一帧：题里调 x.kick(fn)，fn(dt 秒, 现在) 返回 true 就继续 ----
  var mc = new MessageChannel(); mc.port1.onmessage = function () { if (JN.hold) { raf = 0; return; } vt += .033; tick(); };
  /* 检查用：JN.fast=true 用虚拟时间自动跑；再设 JN.hold=true 就停住，JN.adv(秒) 手动往前走，截到哪一刻都行 */
  JN.adv = function (s) { JN.hold = true; for (var i = 0, n = Math.round(s / .0165); i < n; i++) { vt += .0165; raf = 1; tick(); } };
  function kick() { if (raf || !X) return; raf = 1; if (JN.fast) { if (JN.hold) raf = 0; else mc.port2.postMessage(0); } else requestAnimationFrame(tick); }
  function tick() { raf = 0; if (!X) return; var T = x_now(), dt = Math.min(.05, Math.max(.001, T - X.lt)); X.lt = T; var go = false; X.loop.slice().forEach(function (f) { if (f(dt, T)) go = true; else { var i = X && X.loop.indexOf(f); if (i >= 0) X.loop.splice(i, 1); } }); if (X && (go || X.loop.length)) kick(); }
  function x_now() { return JN.fast ? vt : performance.now() / 1000; }
  JN.now = x_now;

  /* 抓住故事里正在读的那几行：每个字的位置、字体、颜色。题从这些字里长出来 */
  function grab(R) { var o = [], c = el('canvas').getContext('2d'), ln = -1, ly = -1e9; R.querySelectorAll('.jn-st .ln').forEach(function (p, pi) { var cs = getComputedStyle(p), a = +cs.opacity, z = parseFloat(cs.fontSize), f = cs.fontWeight + ' ' + z + 'px ' + cs.fontFamily; c.font = f; var m = c.measureText('国'), as = m.fontBoundingBoxAscent, col = cs.color; var w = document.createTreeWalker(p, 4), n; while (n = w.nextNode()) { for (var i = 0; i < n.data.length && o.length < 500; i++) { if (!n.data[i].trim()) continue; var g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + 1); var q = U.rect(g); if (!q.w || q.y + q.h < 96 || q.y > 840) continue; if (Math.abs(q.y - ly) > 4) { ln++; ly = q.y; } o.push({ c: n.data[i], x: q.x, w: q.w, y: q.y + as * q.h / (as + m.fontBoundingBoxDescent), h: q.h, t: q.y, f: f, z: z, col: col, a: a, ln: ln, p: pi }); } } }); return o; }
  function shown(me, on) { me.R.querySelectorAll('.jn-st .ln').forEach(function (p) { p.style.visibility = on ? '' : 'hidden'; }); }
  function open(k, d, s, cb) {
    var card = SCR.querySelector('.nx[data-i="' + s.i + '"]'), R = SCR.querySelector('.rd'), root = el('section', 'jn jn-' + k.id), C = theme(R), q = el('p', 'jn-q', d.q), msg = el('div', 'jn-m'), live = el('div', 'jn-l'), txt = el('div', 'jn-r'), go = el('button', 'jn-go', '继续'), hb = el('button', 'jn-h', '提示'); msg.setAttribute('role', 'status'); U.noise(); root.dataset.mat = C.mat;
    [['--i', C.ink], ['--k', C.k], ['--b', C.bg], ['--h', C.gold], ['--v', C.veil], ['--f', C.face]].forEach(function (a) { root.style.setProperty(a[0], a[1]); });
    root.append(live, q, msg, txt, hb, go); SCR.append(root); P().classList.add('jn-on', 'jn-hd'); var st0 = grab(R); R.style.transition = 'opacity .3s'; R.style.setProperty('opacity', 0, 'important');
    var me = X = { kind: k, data: d, st: s, root: root, live: live, C: C, mat: C.mat, ph: 'open', loop: [], lt: x_now(), rm: rm.matches, D: 2, W: W, H: H, now: x_now };
    me.alive = function () { return X === me; };
    me.kick = function (fn) { if (X !== me) return; if (fn && me.loop.indexOf(fn) < 0) me.loop.push(fn); if (!raf) me.lt = x_now(); kick(); };
    me.after = function (sec, fn) { setTimeout(function () { if (X === me) fn(); }, JN.fast ? 1 : sec * 1000); };
    me.say = function (t, bad) { msg.textContent = t || ''; msg.classList.toggle('n', !!bad); };
    /* 答错：记一次错，说一句话（不给就用题里的 no）。东西自己要先让人看出错，再过 delay 秒才说 */
    me.wrong = function (t, delay) { SS().wrong++; s._missed = true; me.after(delay == null ? .7 : delay, function () { if (me.ph === 'play') me.say(t || d.no || '', 1); }); };
    /* 答对并且题自己的收尾演完以后调：o.img 是成品 canvas（2 倍图），o.at 是它现在在手机里的位置 {x,y,w,h}，o.text 是回复，o.result 是卡片上那行字 */
    me.win = function (o) { if (X !== me || me.ph === 'read' || me.ph === 'end') return; me.ph = 'read'; me.o = o; A.hush(); me.say(''); read(me); };
    me.y0 = Math.ceil(U.rect(q).y + U.rect(q).h); // 题面底边；y0+8 ~ y0+50 留给反馈那一两行
    msg.style.top = me.y0 + 10 + 'px'; me.q = q; me.msg = msg; me.card = card; me.R = R; me.txt = txt; me.go = go; me.cb = cb;
    hb.hidden = !(d.h && d.h.length); hb.onclick = function () { s.hintLv = Math.min((s.hintLv || 0) + 1, d.h.length); SS().hints++; me.say(d.h[s.hintLv - 1]); }; go.onclick = done; root.classList.add('in'); me.story = st0; shown(me, false); if (k.entry || rm.matches || !st0.length || !JN.entry || !JN.entry[k.id]) { me.ph = 'play'; k.open(me); return me; } root.classList.add('ent'); JN.enter(me, JN.entry[k.id], function () { if (X !== me) return; root.classList.remove('ent'); me.ph = 'play'; k.open(me); }); return me;
  }
  function read(me) {
    var o = me.o, at = o.at, m = el('div', 'jn-o'); me.root.classList.add('read'); (o.text || '').split('\n').filter(Boolean).forEach(function (t, i) { var p = el('p', '', t); p.style.transitionDelay = (.45 + i * .28) + 's'; me.txt.append(p); });
    if (o.img) { m.append(o.img); m.style.cssText = 'left:' + at.x + 'px;top:' + at.y + 'px;width:' + at.w + 'px;height:' + at.h + 'px'; me.root.insertBefore(m, me.txt); me.out = m; var th = me.txt.scrollHeight, top = 112, rm_ = 844 - 116 - top - (th ? th + 24 : 0), k = Math.max(.5, Math.min(1, rm_ / at.h, 366 / at.w)), dx = (W - at.w * k) / 2 - at.x, dy = (o.text ? top : Math.max(top, (844 - 116 - at.h * k) / 2)) - at.y; void m.offsetWidth; m.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')'; me.txt.style.top = (o.text ? top + at.h * k + 24 : top) + 'px'; me.live.style.visibility = 'hidden'; } else me.txt.style.top = '122px';
    void me.txt.offsetWidth; me.root.classList.add('show'); me.go.focus({ preventScroll: true }); JN.onwin && JN.onwin();
  }
  // 成品飞回故事卡
  function done() {
    var me = X; if (!me || me.ph !== 'read') return; me.ph = 'end'; var s = me.st, card = me.card, R = me.R, S = SS(), o = me.o; s.done = true; s.result = o.result || '已完成'; S.si = Math.max(S.si, s.i + 1); S.trace++; if (!s._missed && !s.hintLv) S.right++; card.style.display = ''; shown(me, true); card._paint && card._paint(); me.cb && me.cb(o.choice); var im = null; if (o.img) { im = el('img', 'jnim'); im.alt = o.alt || o.result || ''; im.width = o.img.width; im.height = o.img.height; im.style.height = 'auto'; im.src = o.img.toDataURL(); card.querySelector('.nx__b').insertBefore(im, card.querySelector('.nx__r')); } card.style.animation = 'none'; card.classList.remove('enter'); card.style.opacity = ''; R.scrollTo = function () {};
    var go = function () { R.scrollTop += U.rect(card).y - 156; if (im) { var r = U.rect(im), a = o.at, k = r.w / a.w; im.style.visibility = 'hidden'; me.out.style.transform = 'translate(' + (r.x - a.x) + 'px,' + (r.y - a.y) + 'px) scale(' + k + ')'; } R.style.setProperty('opacity', 1); me.root.classList.add('end'); setTimeout(function () { if (im) im.style.visibility = ''; me.root.remove(); }, JN.fast || rm.matches ? 1 : 620); P().classList.remove('jn-hd', 'jn-on'); R.style.transition = ''; me.kind.close && me.kind.close(me); X = null; var pin = 1, free = function () { pin = 0; delete R.scrollTo; }, t9 = performance.now(), keep = function () { if (!pin || !R.isConnected) return; var d = U.rect(card).y - 156; if (Math.abs(d) > 1) R.scrollTop += d; setTimeout(keep, performance.now() - t9 < 2600 ? 60 : 250); }; ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(function (n) { document.addEventListener(n, free, { once: true, passive: true, capture: true }); }); keep(); R.dispatchEvent(new Event('scroll')); JN.onshut && JN.onshut(); }; im && im.decode ? im.decode().then(go, go) : go();
  }
  function leave() { var me = X; if (!me || me.ph === 'end') return; X = null; A.hush(); SS()._sheetOpen = false; me.kind.close && me.kind.close(me); shown(me, true); me.card.style.display = ''; me.R.style.setProperty('opacity', 1); me.root.classList.add('end'); P().classList.remove('jn-hd', 'jn-on'); setTimeout(function () { me.root.remove(); }, JN.fast ? 1 : 400); }
  JN.leave = leave; JN.done = done;

  JN.kind = function (k) { KD[k.id] = k; ORD.push(k.id); };
  var old = playStop; playStop = function (s, cb) { return s.n._jn && KD[s.n._jn.k] && SCR.querySelector('.nx[data-i="' + s.i + '"]') ? open(KD[s.n._jn.k], s.n._jn, s, cb) : old(s, cb); };
  document.addEventListener('click', function (e) { if (X && X.ph !== 'end' && e.target.closest('.scr>.tophd .cb')) { e.stopPropagation(); e.preventDefault(); leave(); } }, true);
  /* 打开某条路线到某一站，把那一站换成要看的题。n 是 GAMES 下标 0~4，i 是站序号从 0 开始 */
  Object.defineProperty(window, 'OVR', { configurable: true, get: function () { return OVR; } }); /* 页面用 let 声明 OVR，window.OVR 原本读不到，灯管颜色就不跟配色走 */
  JN.reset = function (look, pal, n, i, d) { if (X && X.kind.close) X.kind.close(X); X = null; A.hush && ac && A.hush(); document.querySelectorAll('#ph .jn,#ph>.gfull,#ph>.pvpop').forEach(function (e) { e.remove(); }); P().classList.remove('jn-on', 'jn-hd'); PICK = n; OVR = { style: look, pal: pal || null }; startGame(GAMES[n]); var z = SS(); i = Math.min(z.stops.length - 1, i); var s = z.stops[i]; s.n = Object.assign({}, s.n, { name: d.n || s.n.name, _jn: d }); for (var j = 0; j < i; j++) { z.stops[j].done = true; z.stops[j].result = '已完成'; } if (i) { z.si = i; z.ci = s.ci; } openChapter(); tell(s, d); JN.at(); };
  /* 这一站自己的故事文字（真实路线里就有，原来放在弹层里），接在前文后面，题从最后一句里长出来 */
  function tell(s, d) { var k = SCR.querySelector('.nx[data-i="' + s.i + '"]'), t = typeof d.s === 'string' && d.s || d.r && window.JNST && JNST[d.r + '_' + d.i] || !d.r && s.n.story || ''; if (!k || !t) return; var b = el('div', 'jn-st'); t.split(/\n+/).filter(function (x) { return x.trim(); }).slice(-3).forEach(function (x) { var l = el('p', 'ln', x.trim()); l._revealed = true; b.append(l); }); k.before(b); k.style.display = 'none'; }
  JN.at = function () { var rd = SCR.querySelector('.rd'), x = SS().stops.find(function (q) { return !q.done; }), k = x && rd.querySelector('.nx[data-i="' + x.i + '"]'); if (!k) return; var q = rd.querySelector('.jn-st'), l = q && q.lastElementChild; if (l) { rd.scrollTop += U.rect(l).y + U.rect(l).h - 500; rd.dispatchEvent(new Event('scroll')); return; } k.classList.add('in'); k.classList.remove('enter'); k.style.animation = 'none'; rd.scrollTop = k.offsetTop - 420; rd.dispatchEvent(new Event('scroll')); };
  JN.start = function () { var s = SS().stops.find(function (x) { return !x.done && SCR.querySelector('.nx[data-i="' + x.i + '"]'); }); if (s && !X) openStop(s, null, true); };
  JN.find = function (route, stop, kind) { return FS.find(function (d) { return +d.r === route && +d.i === stop && (!kind || d.k === kind); }); };
})();
