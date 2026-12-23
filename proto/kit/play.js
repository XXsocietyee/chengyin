/* 每种题的几种玩法共用的底座：四个主题的画风、排字、手势、进场出场、演示手。
   一种玩法 = PLAY({of:题型, id, name, refs, init, step, draw, down, move, up, hand, …})，用法见 kit/README2.md，做完的样子看 kinds/choice/play/。 */
(function () {
  var U = JN.u, A = JN.a, W = 390, H = 844, D = 2, cl = U.cl, mix = U.mix, sm = U.sm, ez = JN.ez, G = null;
  var T = JN.pt = { cl: cl, mix: mix, sg: function (t, a, b) { return cl((t - a) / (b - a)); }, eo: ez.eo, ei: ez.ei, io: ez.io, back: function (x) { x = cl(x) - 1; return 1 + 2.3 * x * x * x + 1.3 * x * x; } };
  T.spring = function (s, to, k, c, dt) { var n = Math.ceil(dt / .009), h = dt / n; while (n--) { s.v += ((to - s.x) * k - s.v * c) * h; s.x += s.v * h; } return s.x; };

  // ---- 画风：同一个形状，四个主题画出来是四种东西 ----
  // 星尘 黑白瑞士海报；纸本 两三色套印（错版、网点、大色块）；末世 工业喷漆字（重、磨损、警示橙）；城市 发光管线
  var tex = {};
  function texture(m) { if (tex[m]) return tex[m]; if (m !== 'paper' && m !== 'survival') return null; U.noise(); var c = U.el('canvas'), x = c.getContext('2d'), w = c.width = 390, h = c.height = 844, d = x.createImageData(w, h), i, X, Y, a; for (Y = 0; Y < h; Y++) for (X = 0; X < w; X++) { i = (Y * w + X) * 4; if (m === 'paper') a = sm(.62, .98, U.wn(X, Y) * .66 + U.fb(X * 2, Y * 2) * .4) * 150; else { var s = U.fb(X * 2.6 + 90, Y * 2.2), g = U.wn(X, Y), b = U.fb(X * .55 + 31, Y * .4 + 12); /* 硬边的小块崩漆，成片地少、边上散一点 */ a = s * .82 + g * .1 + b * .22 > .875 ? 235 : g > .965 && b > .5 ? 170 : 0; } d.data[i + 3] = a; } x.putImageData(d, 0, 0); if (m === 'survival') { var q = 77, R = function () { q = q * 16807 % 2147483647; return q / 2147483647; }; x.strokeStyle = '#000'; for (i = 0; i < 34; i++) { X = R() * w; Y = R() * h; var l = 24 + R() * 90, k = -.5 + R() * .34; x.lineWidth = .5 + R() * .9; x.globalAlpha = .55 + R() * .4; x.setLineDash([6 + R() * 22, 1 + R() * 5, 3 + R() * 9, 2]); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + l, Y + l * k); x.stroke(); } } return tex[m] = c; }
  var PACK = JN.pack = function (C, mat) {
    var ink = C.k, bg = C.bg, lt = C.lt, m = function (t) { return U.mx(bg, ink, t); }, S = { mat: mat, ink: ink, bg: bg, lt: lt, C: C };
    if (mat === 'stardust') { S.ff = '"Helvetica Neue",Helvetica,"PingFang SC",sans-serif'; S.w = 600; S.pal = [m(1), m(.62), m(1), m(.62), m(1), m(.62)]; S.bl = [[m(1), bg], [m(.13), m(1)], [m(.55), bg], [m(1), bg], [m(.24), m(1)], [m(.8), bg]]; S.hot = ink; S.k = 1; S.c = .72; }
    if (mat === 'paper') { S.ff = 'Georgia,"Times New Roman","Songti SC","STSong",serif'; S.w = 700; var p = lt ? ['#E5482D', '#2857C5', '#F0B429', '#1F7A5C', '#EE8FAE', '#1C1A18'] : ['#FF6A4A', '#6F9BFF', '#FFC94A', '#54BE97', '#FFAEC8', '#F6EFE2']; S.pal = p; S.bl = [[p[0], '#FFF6E6'], [p[1], '#FFF6E6'], [p[2], '#1C1A18'], [p[3], '#FFF6E6'], [p[4], '#1C1A18'], [p[5], lt ? '#FFF6E6' : '#1C1A18']]; S.hot = p[0]; S.k = 1.1; S.c = 1.25; }
    if (mat === 'survival') { S.ff = '"DIN Condensed","Arial Narrow","Avenir Next Condensed","PingFang SC",sans-serif'; S.w = 700; S.hv = .055; var o = lt ? '#D9480F' : '#FF6B1A', b = lt ? '#23282A' : '#DDE0D6', k = lt ? '#EEF0EA' : '#141819'; S.pal = [o, b, m(.5), b, o, m(.5)]; S.bl = [[b, k], [o, '#141819'], [m(.34), ink], [b, k], [m(.2), ink], [o, '#141819']]; S.hot = o; S.k = 1.5; S.c = 1.15; }
    if (mat === 'cyber') { S.ff = '"Avenir Next","PingFang SC",sans-serif'; S.w = 600; S.pal = lt ? ['#E0146E', '#0A7FD6', '#7A3CE0', '#0B9A6B', '#D86A00', '#C01FB0'] : ['#FF4FA3', '#39E0FF', '#FFE45C', '#7CFF9B', '#FF8A3D', '#B68CFF']; S.bl = S.pal.map(function (c) { return [U.mx(lt ? '#ffffff' : '#07080f', c, .13), c]; }); S.hot = S.pal[0]; S.k = 2; S.c = .9; S.glow = lt ? 5 : 15; }
    S.font = function (z, w) { return (w || S.w) + ' ' + z + 'px ' + S.ff; };
    return S;
  };
  // 排字：中文按字断，英文和数字整段不断，句读不落行首
  var mc = U.el('canvas').getContext('2d'), NOH = '，。、；：？！）」』》”’…—,.;:?!)';
  T.fit = function (S, t, w, h, max, min) { var tk = t.match(/[A-Za-z0-9À-ɏ’'.%\-]+|\s+|[^\s]/g) || [t], z, L; for (z = max; ; z -= 1) { mc.font = S.font(z); L = []; var s = '', q = 0; tk.forEach(function (k) { var a = mc.measureText(k).width; if (s && q + a > w && NOH.indexOf(k) < 0) { L.push([s, q]); s = ''; q = 0; if (/^\s+$/.test(k)) return; } s += k; q += a; }); if (s) L.push([s, q]); /* 末行只剩一两个字就把上一行匀一点下来 */ if ((L.length * z * 1.26 <= h && L.every(function (l) { return l[1] <= w + z * .6; })) || z <= min) break; }
    if (L.length > 1) { var all = L.reduce(function (n, l) { return n + l[1]; }, 0), tw = Math.min(w, Math.max(all / L.length * 1.08 + z * .5, z * 3)), B = [], n = L.length; for (; tw <= w + 1; tw += z * .5) { B = []; s = ''; q = 0; mc.font = S.font(z); tk.forEach(function (k) { var a = mc.measureText(k).width; if (s && q + a > tw && NOH.indexOf(k) < 0) { B.push([s, q]); s = ''; q = 0; if (/^\s+$/.test(k)) return; } s += k; q += a; }); if (s) B.push([s, q]); if (B.length <= n) break; } if (B.length === n) L = B; }
    return { L: L, z: z, lh: z * 1.26, w: Math.max.apply(0, L.map(function (l) { return l[1]; })), h: L.length * z * 1.26 }; };
  T.text = function (c, S, f, x, y, o) { o = o || {}; var col = o.col || S.ink, al = o.al || 'c', n = f.L.length; c.save(); c.translate(x, y); if (o.r) c.rotate(o.r); c.scale(o.sx == null ? 1 : o.sx, o.sy == null ? 1 : o.sy); if (o.a != null) c.globalAlpha *= o.a; if (f.z < 34 && (S.mat === 'survival' || S.mat === 'paper') && c.getTransform) { var tm = c.getTransform(), bw = f.L.reduce(function (q, l) { return Math.max(q, l[1]); }, 0) * Math.abs(tm.a) / D, bh = f.lh * n * Math.abs(tm.d) / D, bx = tm.e / D - (al === 'c' ? bw / 2 : 0); (S.kp = S.kp || []).push([bx - 3, tm.f / D - bh / 2 - 2, bw + 6, bh + 4]); } c.font = S.font(f.z); c.textBaseline = 'middle'; c.lineJoin = 'round'; f.L.forEach(function (l, i) { var X = al === 'c' ? -l[1] / 2 : 0, Y = (i - (n - 1) / 2) * f.lh + f.z * .04, dx = o.off ? o.off(i, l) : 0; X += dx;
      if (S.hv) { c.strokeStyle = col; c.lineWidth = f.z * S.hv; c.strokeText(l[0], X, Y); }
      if (S.glow && !o.flat) { c.save(); c.shadowColor = o.gc || col; c.shadowBlur = S.glow * D * .7; c.fillStyle = col; c.fillText(l[0], X, Y); c.shadowBlur = 0; if (!S.lt) { c.fillStyle = U.mx(/^#/.test(col) ? col : S.ink, '#ffffff', .62); c.fillText(l[0], X, Y); } c.restore(); }
      else { c.fillStyle = col; c.fillText(l[0], X, Y); } }); c.restore(); };
  // 色块 / 形状：path(c) 自己画轮廓
  T.shape = function (c, S, path, i, o) { o = o || {}; var b = o.bl || S.bl[i % 6], fill = b[0]; c.save(); if (o.a != null) c.globalAlpha *= o.a; if (S.mat === 'paper') { c.save(); c.translate(2.4, 1.8); c.fillStyle = fill; c.beginPath(); path(c); c.fill(); c.restore(); if (o.key !== 0) { c.strokeStyle = S.lt ? '#1C1A18' : '#F6EFE2'; c.lineWidth = 1.3; c.beginPath(); path(c); c.stroke(); } } else if (S.mat === 'cyber') { c.fillStyle = fill; c.beginPath(); path(c); c.fill(); c.shadowColor = b[1]; c.shadowBlur = S.glow * D * .8; c.strokeStyle = b[1]; c.lineWidth = 2.2; c.beginPath(); path(c); c.stroke(); } else { c.fillStyle = fill; c.beginPath(); path(c); c.fill(); if (S.mat === 'survival') { c.strokeStyle = fill; c.lineWidth = 1.5; c.setLineDash([3, 2, 7, 1]); c.stroke(); } } c.restore(); };
  // 线：P 是点列
  T.line = function (c, S, P, w, col, o) { o = o || {}; if (P.length < 2) return; var go = function (dx, dy) { c.beginPath(); P.forEach(function (p, i) { i ? c.lineTo(p[0] + dx, p[1] + dy) : c.moveTo(p[0] + dx, p[1] + dy); }); c.stroke(); }; c.save(); if (o.a != null) c.globalAlpha *= o.a; c.lineJoin = 'round'; c.lineCap = o.cap || (S.mat === 'survival' ? 'butt' : 'round'); c.lineWidth = w; c.strokeStyle = col; if (o.dash) c.setLineDash(o.dash); if (S.mat === 'cyber' && !o.flat) { c.shadowColor = col; c.shadowBlur = S.glow * D * .8; go(0, 0); c.shadowBlur = 0; if (!S.lt && w > 2) { c.strokeStyle = U.mx(col, '#ffffff', .7); c.lineWidth = w * .38; go(0, 0); } } else go(0, 0); c.restore(); };
  // 圆角折线取密点，带累计长度
  T.path = function (pts, r) { var o = [], i, a, b, c0, push = function (x, y) { var q = o[o.length - 1]; o.push([x, y, q ? q[2] + Math.hypot(x - q[0], y - q[1]) : 0]); }, seg = function (p, q) { var n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4)); for (var k = o.length ? 1 : 0; k <= n; k++) push(mix(p[0], q[0], k / n), mix(p[1], q[1], k / n)); }; var cur = pts[0]; for (i = 1; i < pts.length - 1; i++) { a = pts[i - 1]; b = pts[i]; c0 = pts[i + 1]; var la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c0[0] - b[0], c0[1] - b[1]), R = Math.min(r[i] == null ? r : r[i], la / 2, lc / 2), p = [b[0] + (a[0] - b[0]) / la * R, b[1] + (a[1] - b[1]) / la * R], q = [b[0] + (c0[0] - b[0]) / lc * R, b[1] + (c0[1] - b[1]) / lc * R]; seg(cur, p); for (var k = 1; k <= 8; k++) { var t = k / 8; push((1 - t) * (1 - t) * p[0] + 2 * (1 - t) * t * b[0] + t * t * q[0], (1 - t) * (1 - t) * p[1] + 2 * (1 - t) * t * b[1] + t * t * q[1]); } cur = q; } seg(cur, pts[pts.length - 1]); o.len = o[o.length - 1][2]; return o; };
  T.at = function (P, l) { l = Math.max(0, Math.min(P.len, l)); var a = 0, b = P.length - 1; while (b - a > 1) { var m = (a + b) >> 1; if (P[m][2] <= l) a = m; else b = m; } var p = P[a], q = P[b], t = (l - p[2]) / Math.max(.001, q[2] - p[2]); return [mix(p[0], q[0], t), mix(p[1], q[1], t)]; };
  T.cut = function (P, a, b) { if (b - a < .5) return []; var o = [T.at(P, a)]; for (var i = 0; i < P.length; i++) if (P[i][2] > a && P[i][2] < b) o.push(P[i]); o.push(T.at(P, b)); return o; };

  // ---- 一局 ----
  function shuf(o, q) { var s = 7, i, j, t; Array.from(q).forEach(function (c) { s = (s * 31 + c.charCodeAt(0)) % 2147483647; }); o = o.slice(); for (i = o.length - 1; i > 0; i--) { s = s * 16807 % 2147483647; j = s % (i + 1); t = o[i]; o[i] = o[j]; o[j] = t; } return o; }
  function open(M, x) {
    var g = G = { M: M, x: x, S: PACK(x.C, x.mat), Z: JN.gait(x.mat), t0: x.now(), pt: x.now(), ph: 'in', sh: 0, fl: 0, busy: 0, idle: 0, parts: [], d: x.data, top: x.y0, st: x.story }, ch = M.of === 'choice', raw = !ch ? [] : x.data.keep ? x.data.o : shuf(x.data.o, x.data.q), judge = raw.some(function (o) { return o[1]; });
    if (ch) g.o = raw.slice(0, 6).map(function (o, i) { return { t: o[0], ok: !judge || !!o[1], re: o[2] || '', i: i, src: x.data.o.indexOf(o) }; }); else g.o = []; g.n = g.o.length; g.vote = ch && !judge;
    var ln = g.st.reduce(function (m, q) { return Math.max(m, q.ln); }, -1); g.end = g.st.filter(function (q) { return q.ln === ln; }); g.nl = ln + 1; if (g.end.length) { g.ey = g.end[0].y; g.ex0 = g.end[0].x; g.ex1 = g.end[g.end.length - 1].x + g.end[g.end.length - 1].w; }
    var v = g.v = U.el('canvas', 'pl-c'); v.width = W * D; v.height = H * D; g.c = v.getContext('2d'); x.live.append(v); x.root.classList.add('ent', 'pl', 'pl-' + M.id); g.finger = U.el('i', 'pl-f'); x.live.append(g.finger);
    /* step 里换阶段，等这一步走完才算数：不然同一步后面的 if 会拿着上一阶段的旧时间直接跳过悬念和庆祝 */ g.set = function (p) { if (g.stp) { g.pend = p; return; } g.ph = p; g.pt = x.now(); }; g.t = function () { return x.now() - g.pt; };
    g.ask = function () { x.root.classList.remove('ent'); };
    g.judge = function (o) { if (g.ph !== 'play') return; g.pick = o || null; g.set('judge'); x.root.classList.add('hot'); x.msg.classList.remove('mute'); x.say(''); U.vib(8); M.onjudge && M.onjudge(g, o); };
    /* inl=true：回应已经写在东西自己身上，题面下面那行就不重复显示（读屏仍读得到）。say：不给就用这一项的回应，再不然用题里的 no */
    g.bad = function (inl, say) { var o = g.pick; if (o && ch) { o.dead = 1; o.dt = x.now(); } g.set('bad'); g.sh = g.Z.shake ? 9 : 4; g.fl = g.Z.blink ? 1 : 0; U.vib([30, 40, 30]); x.msg.classList.toggle('mute', !!inl); x.wrong(say || o && o.re || x.data.no || '', inl ? 0 : .15); };
    g.good = function () { g.set('good'); g.sh = g.Z.shake ? 5 : 0; g.fl = g.Z.blink ? 1 : 0; U.vib([12, 30, 40]); };
    g.back = function () { g.set('play'); g.idle = 0; x.root.classList.remove('hot'); };
    /* 收尾：把现在画面上 r 这一块当成品，交给外壳显示回应、再落回故事卡。o2 可给 {text,result,choice,img} */
    g.finish = function (r, o2) { o2 = o2 || {}; var c = U.el('canvas'), a = c.getContext('2d'), o = g.pick || {}; r.x = r.x || 0; r.w = r.w || W; c.width = r.w * D; c.height = r.h * D; a.drawImage(v, -r.x * D, -r.y * D); g.over = 1; x.win({ img: o2.img || c, at: r, text: o2.text != null ? o2.text : [o.re, x.data.ok].filter(Boolean).join('\n'), result: o2.result || (g.vote ? '选了 · ' : '答对 · ') + (o.t || x.data.n || '').split(/——|（/)[0], choice: o2.choice != null ? o2.choice : o.src }); };
    g.skip = x.rm || !g.end.length ? 1 : 0; M.init(g);
    (M.keys ? M.keys(g) : g.o.map(function (o) { return [o.t, o.i]; })).forEach(function (k) { var b = U.el('button', 'pl-k', k[0]); b.type = 'button'; b.onclick = function () { play(g, k[1]); }; x.live.append(b); });
    var id = null; v.onpointerdown = function (e) { if (G !== g || id !== null || g.auto) return; A.on(); g.idle = -1; if (g.ph !== 'play') return; id = e.pointerId; try { v.setPointerCapture(id); } catch (_) {} M.down(g, U.pt(e)); e.preventDefault(); };
    v.onpointermove = function (e) { if (G === g && e.pointerId === id && g.ph === 'play') M.move(g, U.pt(e)); };
    v.onpointerup = v.onpointercancel = function (e) { if (e.pointerId !== id) return; id = null; if (G === g && g.ph === 'play') M.up(g, e.type === 'pointercancel'); g.idle = 0; };
    if (x.rm || !g.end.length) { g.t0 = -9; g.set('play'); g.ask(); g.skip = 1; }
    x.kick(function (dt) { return loop(g, dt); });
  }
  function loop(g, dt) {
    if (G !== g) return false; var x = g.x, M = g.M, S = g.S, c = g.c, now = x.now(), t = now - g.t0; if (g.over) return false;
    if (g.auto) hand(g, now); g.now = now; g.T = t; g.dt = dt;
    if (g.ph === 'in' && t >= M.inT) { g.set('play'); g.ask(); }
    if (g.ph === 'play' && g.idle >= 0 && !g.auto) { g.idle += dt; g.tz = g.idle % 5.2 > 3.4 && !x.rm ? (g.idle % 5.2 - 3.4) / 1.8 : 0; } else g.tz = 0;
    g.stp = 1; g.pend = null; try { M.step(g, dt, now); } finally { g.stp = 0; } if (g.pend) g.set(g.pend); if (g.over || G !== g) return G === g && !g.over; g.sh *= Math.exp(-dt * 9); g.fl *= Math.exp(-dt * 5);
    var q = S.mat === 'paper' && !g.held && !g.auto ? Math.floor(now * 15) : -1; if (q >= 0 && q === g.qf && !x.rm) return true; g.qf = q;
    c.setTransform(D, 0, 0, D, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H); if (g.sh > .3) c.translate((Math.random() - .5) * g.sh * 1.6, (Math.random() - .5) * g.sh); if (g.fl > .06 && Math.sin(now * 80) > .2) c.globalAlpha = .35;
    M.draw(g, c, S); wear(g, c); return true;
  }
  /* 做旧只磨大块颜色；小字（<34px）由 T.text 自己报位置，那里几乎不磨。还想护住别处就给 g.clear=[[x,y,w,h],…] */
  function wear(g, c) { var S = g.S, x = texture(S.mat), K = (S.kp || []).concat(g.clear || []); S.kp = []; if (!x) return; var m = S.mat === 'paper', j = m ? (g.qf % 3) * 7 : 0, put = function (a) { c.globalAlpha = a; c.drawImage(x, -j, 0, W, H); if (j) c.drawImage(x, W - j, 0, W, H); }; c.save(); c.setTransform(D, 0, 0, D, 0, 0); c.globalCompositeOperation = 'destination-out'; if (K.length) { c.save(); c.beginPath(); K.forEach(function (r) { c.rect(r[0], r[1], r[2], r[3]); }); c.clip(); put(m ? .16 : .1); c.restore(); K.forEach(function (r) { c.beginPath(); c.rect(0, 0, W, H); c.rect(r[0], r[1], r[2], r[3]); c.clip('evenodd'); }); } put((m ? .5 : .66) * (g.skip ? 1 : U.cl((g.T - .25) / .7))); c.restore(); }
  // ---- 演示手：走的是和真手一样的入口 ----
  function play(g, i) { if (g.auto || g.ph === 'judge' || g.ph === 'good' || g.over) return; g.auto = { i: i, k: -1 }; g.idle = -1; }
  function ch(g) { return g.M.of === 'choice'; }
  function hand(g, now) { var a = g.auto; if (g.ph !== 'play') { if (g.ph === 'judge' || g.ph === 'good') { g.auto = null; g.finger.classList.remove('on'); } return; }
    if (a.k < 0) { a.list = g.M.hand(g, ch(g) ? g.o.find(function (o) { return o.i === a.i; }) : a.i); a.k = 0; a.t = now; a.dn = 0; } var s = a.list[a.k]; if (!s) { g.auto = null; g.finger.classList.remove('on'); return; } var t = now - a.t; if (t < 0) return; if (typeof s === 'function') { /* 临到那一刻才算手势；末尾写 'again' = 做完再问一遍 */ s = s(g); if (!s) { a.k++; return; } if (s[s.length - 1] === 'again') { s.pop(); a.list.splice(a.k, 0, s); } else a.list[a.k] = s; } var e = s[s.length - 1][0], i = 1; while (i < s.length - 1 && s[i][0] < t) i++; var p = s[i - 1], q = s[i], u = ez.io((t - p[0]) / Math.max(.01, q[0] - p[0])), P = [mix(p[1], q[1], u), mix(p[2], q[2], u)];
    g.finger.style.transform = 'translate(' + P[0] + 'px,' + P[1] + 'px)'; if (!a.dn) { a.dn = 1; g.finger.classList.add('on'); g.M.down(g, P); } else g.M.move(g, P); if (t >= e) { g.M.up(g); a.k++; a.dn = 0; a.t = now + .35; if (a.k >= a.list.length) { g.auto = null; g.finger.classList.remove('on'); } } }

  // ---- 例题：真实站点，故事、题目、选项、回应本来就是一套 ----
  function qa(l, game, at) { return { label: l, game: game, at: at, get data() { var s = GAMES[game], n; try { n = nodeOf(s, at); } catch (_) {} var k = n.kit; return { n: n.name, q: k.title, s: n.story, o: k.options.map(function (o) { return [o.t, o.ok ? 1 : 0, o.fb || '']; }), ok: n.pass || '', no: '再看一眼。', h: (n.hints || []).map(function (x) { return x && x.text || x; }) }; } }; }
  var nc = {}; function nodeOf(g, at) { if (!nc[g.name]) { var a = []; g.chapters.forEach(function (c) { (c.blocks || []).forEach(function (b) { if (b.k === 'node') { var n = (c.nodes || g.nodes || {})[b.id]; if (n) a.push(n); } }); }); nc[g.name] = a; } return nc[g.name][at]; }
  function fs(l, game, at, r, i) { return { label: l, game: game, at: at, data: JN.find(r, i, 'choice') }; }
  var EX = function () { return [qa('东方华尔街', 1, 0), qa('石库门的由来', 0, 2), qa('1871 年的海底电报', 2, 1), qa('张小泉与古井', 3, 2), fs('第十六号密页（6 项）', 4, 1, 9913101, 8), fs('“那算了”（长句）', 3, 1, 9914701, 3), fs('只有两句，怎么选都行', 2, 2, 9915101, 2)]; };
  /* M.of 是哪种题；例题、表单、make 默认用那种题自己的（M.examples/M.fields/M.make 可以换） */
  window.PLAY = function (M) { M.of = M.of || 'choice'; var b = JN.kinds[M.of] || {}; M.inT = M.inT || 1.5; JN.kind({ id: M.of + '-' + M.id, of: M.of, name: M.name, entry: true, examples: M.examples || (M.of === 'choice' ? EX() : b.examples), refs: M.refs || [], fields: M.fields || b.fields, make: M.make || b.make, open: function (x) { open(M, x); }, close: function () { if (G && M.end) M.end(G); G = null; },
    /* 看稿页的「看答对 / 看答错」：choice 自动挑一项；别的题由 M.right(g) / M.wrong(g) 返回要交给 hand 的东西 */
    demo: function (ok) { var g = G, o; if (!g) return; if (ch(g)) { o = g.o.find(function (q) { return !q.dead && q.ok === ok; }); if (o) play(g, o.i); } else play(g, ok ? M.right(g) : M.wrong(g)); } }); };
  JN.play = { G: function () { return G; }, hand: function (i) { play(G, i); } };
})();
