/* 「纸本」的变法。morph-a
   进：票是一封三乘三折好的信。封面往左翻，右边一折翻出来，下面、上面两大折翻开，再走近，铺满，折痕抚平。
   出：合上的护照高正好是票的一半，封面往上一翻，展开就是那张票。
   每一片折成几条，位置都在这里自己算（MO.mat），不用嵌套的立体，画的先后也自己排；小程序和 App 照着公式搬。 */
const MO = (() => {
  const R = Math.PI / 180;
  /* 视图：v = {cx, cy 屏幕上的中心, p 透视, s 远近, rx, ry 镜头歪多少}；片：原点 o=[x,y,z]，横轴 ax，竖轴 ay（都是单位向量） */
  const mat = (v, o, ax, ay) => {
    const cx = Math.cos(v.rx * R), sx = Math.sin(v.rx * R), cy = Math.cos(v.ry * R), sy = Math.sin(v.ry * R), s = v.s;
    const cam = (a, w) => { const x = a[0] * cy + a[2] * sy, z = -a[0] * sy + a[2] * cy, y = a[1] * cx - z * sx, q = a[1] * sx + z * cx; return [x * s, y * s, q * s, w]; };
    const X = cam(ax, 0), Y = cam(ay, 0), O = cam(o, 1), P = v.p, pr = a => { const w = a[3] - a[2] / P; return [a[0] + v.cx * w, a[1] + v.cy * w, 0, w]; }, x = pr(X), y = pr(Y), q = pr(O);
    return {css: 'matrix3d(' + [...x, ...y, 0, 0, 1, 0, ...q].map(n => +n.toFixed(6)).join(',') + ')', x, y, q};
  };
  /* 看见的是正面还是反面 */
  const front = (m, w, h) => { const f = (a, b) => { const k = m.q[3] + m.x[3] * a + m.y[3] * b; return [(m.q[0] + m.x[0] * a + m.y[0] * b) / k, (m.q[1] + m.x[1] * a + m.y[1] * b) / k]; }, A = f(0, 0), B = f(w, 0), C = f(0, h); return (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0; };
  /* 和元素一模一样的一份（里面的画布也抄过来），剪成 x y w h 那一块 */
  const copy = (el, x, y, w, hh) => { const b = el.cloneNode(true), ca = el.querySelectorAll('canvas'), cb = b.querySelectorAll('canvas'); ca.forEach((c, i) => { try { cb[i].getContext('2d').drawImage(c, 0, 0); } catch (e) {} }); const q = h('div', {class: 'mo-c'}, b); b.style.borderRadius = '0'; q.style.cssText = `width:${w}px;height:${hh}px`; b.style.setProperty('left', -x + 'px', 'important'); b.style.setProperty('top', -y + 'px', 'important'); return q; };
  /* 当场转成图：toBlob 会被浏览器排到空闲时才做，点下去要干等 */
  const url = (c, t) => new Promise(r => { const u = c.toDataURL(t || 'image/jpeg', .9), i = new Image(); i.onload = i.onerror = () => r(u); i.src = u; });
  const cv = (w, hh) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(hh); return c; };
  const bg = (u, w, hh, x, y, css) => { const e = h('i', {}); e.style.cssText = `background-image:url(${u});background-size:${w}px ${hh}px;background-position:${-x}px ${-y}px;` + (css || ''); return e; };
  return {R, mat, front, copy, url, cv, bg};
})();

MORPH.of.paper = (() => {
  const {R, mat, front, copy, url, cv, bg} = MO, {seg, mix, E} = FIN, LT = [-.36, -.52, .775];
  const css = (r, n) => getComputedStyle(r).getPropertyValue(n).trim();
  const kindOf = T => T.pal in PAPER ? T.pal : 'white';
  /* 信纸的里面：和故事那一屏同一种纸。整张 3×3 折，三排共用一张图，翻着用 */
  const inner = (k, w, hh, W) => { const c = cv(w, hh), x = c.getContext('2d'); x.drawImage(paperTexture(k, Math.round(w), Math.round(hh), true), 0, 0); if (PAPER[k].ruled) { x.translate((w - W) / 2 - 10, 0); drawRules(x, W + 20, hh); } return c; };
  /* 信纸的背面：信封里衬那种细线花纹，两组波纹叠出来，每条路线不一样 */
  const lining = (r, T, k, w, hh) => { const c = cv(w * 1.5, hh * 1.5), x = c.getContext('2d'), rd = rng(T.seed % 9973 + 5), P = PAPER[k]; x.scale(1.5, 1.5); x.drawImage(paperTexture(k, Math.round(w), Math.round(hh), true), 0, 0); x.fillStyle = P.light ? 'rgba(96,58,20,.13)' : 'rgba(255,220,150,.09)'; x.fillRect(0, 0, w, hh);
    const a1 = 5 + rd() * 5, l1 = 34 + rd() * 26, a2 = 3 + rd() * 4, l2 = 90 + rd() * 60, col = [css(r, '--acc'), css(r, '--acc2')]; for (let g = 0; g < 2; g++) { x.strokeStyle = col[g]; x.globalAlpha = P.light ? [.5, .3][g] : [.62, .36][g]; x.lineWidth = .8; const st = g ? 9 : 7.5; for (let y = -30; y < hh + 30; y += st) { x.beginPath(); for (let i = 0; i <= w; i += 6) { const q = y + Math.sin(i / l1 + (g ? 2.4 : 0) + y * .021) * a1 * (g ? -1 : 1) + Math.sin(i / l2 + y * .009) * a2 * 3; i ? x.lineTo(i, q) : x.moveTo(i, q); } x.stroke(); } }
    x.globalAlpha = 1; return c; };
  /* 图印在纸上：四边露出没印到的纸，边不齐，纸纹透上来 */
  const print = (T, k, w, hh) => { const c = cv(w * 2, hh * 2), x = c.getContext('2d'), rd = rng(T.seed % 7919 + 3), pt = paperTexture(k, Math.round(w), Math.round(hh), true), m = 11; x.scale(2, 2);
    x.drawImage(pt, 0, 0, w, hh); x.globalCompositeOperation = 'destination-out'; x.beginPath(); const P = []; const run = (ax, ay, bx, by) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2.4); for (let i = 0; i < n; i++) P.push([mix(ax, bx, i / n) + (rd() - .5) * .9, mix(ay, by, i / n) + (rd() - .5) * .9]); }; run(m, m, w - m, m); run(w - m, m, w - m, hh - m); run(w - m, hh - m, m, hh - m); run(m, hh - m, m, m); P.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill();
    x.globalCompositeOperation = 'destination-over'; x.globalAlpha = .13; x.drawImage(pt, 0, 0, w, hh); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,248,230,${(.05 + rd() * .16).toFixed(3)})`; const s = Math.pow(rd(), 3) * 1.6 + .3; x.fillRect(m + rd() * (w - 2 * m), m + rd() * (hh - 2 * m), s, s); }
    if (!PAPER[k].light) { x.strokeStyle = 'rgba(226,184,98,.85)'; x.lineWidth = 1.5; x.strokeRect(1.4, 1.4, w - 2.8, hh - 2.8); x.strokeStyle = 'rgba(226,184,98,.38)'; x.lineWidth = .7; x.strokeRect(m - 3.5, m - 3.5, w - 2 * m + 7, hh - 2 * m + 7); }   /* 黑纸烫一道金边，不然和黑底分不开 */ return c; };
  const piece = (w, hh, ...kids) => { const e = h('div', {class: 'mo-p'}, ...kids); e.style.width = w + 'px'; e.style.height = hh + 'px'; return e; };
  const dark = () => h('b', {class: 'mo-d'});
  /* 一条纸迎不迎光：0 平着，越背光越暗 */
  const shade = n => clamp((1 - Math.max(0, n[0] * LT[0] + n[1] * LT[1] + n[2] * LT[2]) / LT[2]) * .62, 0, .62);

  /* 三张纸只烘一次。票夹停稳以后先叫一次 warm(root, T, ctx)，点下去就不用等 */
  const kept = {}; const bake = (root, T, c) => { const k = kindOf(T), w1 = c.hand.ticket.w, h1 = c.hand.ticket.h, id = [T.id, k, w1, h1, c.W].join(); return kept[id] || (kept[id] = Promise.all([url(inner(k, w1 * 3, h1, c.W)), url(lining(root, T, k, w1 * 3, h1)), url(print(T, k, w1, h1), 'image/webp')])); };
  async function build(root, T, c, w) {
    const k = kindOf(T), tk = c.hand.ticket, w1 = tk.w, h1 = tk.h, W3 = w1 * 3, r = h('div', {class: 'mo-r'}); root.append(r); const cx = tk.x + w1 / 2, cy = tk.y + h1 / 2;
    const [uIn, uLn, uPr] = await bake(root, T, c);
    const inBg = (x, y, s) => bg(uIn, W3, h1, x, y, s), lnBg = (x, y, s) => bg(uLn, W3, h1, x, y, s), all = [], add = e => (r.append(e), all.push(e), e);
    /* 画的先后 = 加进来的先后：叠着的纸边 → 折好的一叠 → 三排的里面 → 上折 → 下折 → 右折 → 封面 */
    const edge = [3, 2, 1].map(i => { const e = add(piece(w1, h1, lnBg(w1, 0), dark())); e.z = -i * 2.2; e.lastChild.style.opacity = .12 + i * .1; return e; }), pack = add(piece(w1 + 3, h1, lnBg(w1 - 1.5, 0))), mid = add(piece(W3, h1 + 3, inBg(0, -1.5)));
    const fold = (dir, len, across, N, fr, bk) => { const st = len / N; return Array.from({length: N}, (_, i) => { const hz = dir === 'x', e = piece(hz ? st + 2.4 : across, hz ? across : st + 2.4), f = fr(i * st, st), b = bk(i * st, st), d = [0, 1].map(j => h('b', {class: 'mo-d', style: `background:linear-gradient(${(hz ? 90 : 180) + (j ? 180 : 0)}deg,#120c04,rgba(18,12,4,.6) 50%,rgba(18,12,4,0))`})); e.append(f, b, ...d); e.f = f; e.b = b; e.d = d; e.i = i; return add(e); }); };
    const shT = add(piece(W3, h1, h('i', {style: 'background:linear-gradient(rgba(30,16,0,.5),rgba(30,16,0,0))'}))), top = fold('y', h1, W3, 6, (d, s) => lnBg(0, d), (d, s) => inBg(0, d, 'transform:scaleY(-1)'));
    const shB = add(piece(W3, h1, h('i', {style: 'background:linear-gradient(rgba(30,16,0,0),rgba(30,16,0,.5))'}))), bot = fold('y', h1, W3, 6, (d, s) => lnBg(0, h1 - d - s, 'transform:scaleY(-1)'), (d, s) => inBg(0, d));
    const right = fold('x', w1, h1, 6, (d, s) => lnBg(d, 0, 'transform:scaleX(-1)'), (d, s) => lnBg(w1 * 2 + d, 0)), shL = add(piece(w1, h1, h('i', {style: 'background:linear-gradient(90deg,rgba(20,10,0,.62),rgba(20,10,0,0))'})));
    const face = () => { const e = copy(w.card, 0, 0, w1, h1), p = h('i', {style: `width:${w1}px;height:${h1}px;background:url(${uPr}) 0 0/100% 100%`}); e.append(p); return e; };
    const left = fold('x', w1, h1, 8, (d, s) => { const e = h('i', {}), f = face(); f.style.left = -d + 'px'; e.append(f); return e; }, (d, s) => lnBg(w1 - d - s, 0, 'transform:scaleX(-1)')), flat = add(piece(w1, h1, copy(w.card, 0, 0, w1, h1), h('i', {style: `background:url(${uPr}) 0 0/100% 100%`})));
    /* 折痕：两条竖的两条横的 */
    const cr = [-1, 1].flatMap(s => [['x', s], ['y', s]]).map(([d, s]) => { const e = piece(d === 'x' ? 26 : W3, d === 'x' ? h1 * 3 : 26); e.append(h('i', {style: `background:linear-gradient(${d === 'x' ? 90 : 180}deg,${PAPER[k].light ? 'rgba(60,34,6,0),rgba(60,34,6,.16) 46%,rgba(40,20,0,.34) 50%,rgba(255,250,235,.5) 53%,rgba(255,250,235,0)' : 'rgba(0,0,0,0),rgba(0,0,0,.4) 46%,rgba(0,0,0,.7) 50%,rgba(255,226,170,.2) 53%,rgba(255,226,170,0)'})`})); e.o = d === 'x' ? [s * w1 / 2 - 13, -h1 * 1.5, .1] : [-W3 / 2, s * h1 / 2 - 13, .1]; return add(e); });
    /* 最后那一屏：和故事后面的纸同一张，同一个位置 */
    const last = h('canvas', {class: 'mo-f', width: c.W, height: c.H}); { const g = last.getContext('2d'), t = paperTexture(k, c.W + 20, c.H + 20); g.drawImage(t, -10, -10); if (PAPER[k].ruled) { g.translate(-10, -10); drawRules(g, c.W + 20, c.H + 20); g.setTransform(1, 0, 0, 1, 0, 0); } const l = g.createLinearGradient(0, 0, c.W, c.H); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(.5, PAPER[k].light ? 'rgba(255,255,255,.05)' : 'rgba(255,240,200,.03)'); l.addColorStop(1, 'rgba(0,0,0,.04)'); g.fillStyle = l; g.fillRect(0, 0, c.W, c.H); r.append(last); }

    const X = [1, 0, 0], Y = [0, 1, 0], show = (e, on) => { const v = on ? 'visible' : 'hidden'; if (e._v !== v) { e._v = v; e.style.visibility = v; } return on; };
    let V = null, br = 0, b0 = 0; const lay = (e, o, ax, ay) => { const m = mat(V, o, ax || X, ay || Y); e.style.transform = m.css; return m; };
    /* 一折翻过去。hinge 折线在哪，sg 盖着的时候朝哪边（+1 右／下，-1 左／上）；p 0 盖着、1 摊平；尖上跟着慢半拍，所以是弯的 */
    const turn = (es, ax, hinge, sg, p, z, lag) => { const a = p * 180, k = lag * Math.sin(Math.PI * clamp(p, 0, 1)), N = es.length, st = (ax === 'x' ? w1 : h1) / N, nl = i => { const f = (a + k * (.42 - i / N)) * R, D = Math.sin(f); return ax === 'x' ? [-D * sg, 0, Math.cos(f)] : [0, -D * sg, Math.cos(f)]; }; let q = hinge, zz = z; for (const e of es) { show(e, 1); const f = (a + k * (.42 - (e.i + .5) / N)) * R, C = Math.cos(f) * sg, D = Math.sin(f); let m;
        if (ax === 'x') m = sg > 0 ? lay(e, [q, -h1 / 2, zz], [C, 0, D], Y) : lay(e, [q + C * st, -h1 / 2, zz + D * st], [-C, 0, -D], Y); else m = sg > 0 ? lay(e, [-W3 / 2, q, zz], X, [0, C, D]) : lay(e, [-W3 / 2, q + C * st, zz + D * st], X, [0, -C, -D]);
        const fr = front(m, 20, 20); if (e._f !== fr) { e._f = fr; e.f.style.visibility = fr ? 'inherit' : 'hidden'; e.b.style.visibility = fr ? 'hidden' : 'inherit'; } const at = [e.i, e.i + 1].map(i => shade(fr ? nl(i) : nl(i).map(v => -v))); if (sg < 0) at.reverse(); at.forEach((v, j) => { v = v.toFixed(2); if (e.d[j]._o !== v) e.d[j].style.opacity = e.d[j]._o = v; }); q += C * st; zz += D * st; } };
    const hide = es => es.forEach(e => show(e, 0));

    function frame(u) {
      const g = u <= HOLD + 1e-6 ? 1 : 1 - seg(u, HOLD, HOLD + .08), wob = br * g;
      const up = seg(u, 0, .1, E.out2), op = clamp(seg(u, .1, .39, E.io) + wob, 0, 1), rt = seg(u, .25, .415, E.io), bo = seg(u, .37, .64, E.io), tp = seg(u, .47, .73, E.io), out = seg(u, .14, .44, E.io), near = seg(u, .7, .95, E.io), fl = seg(u, .78, .97, E.io), sm = .7;
      V = {cx: cx + 34 * seg(u, .1, .225, E.out2) * (1 - seg(u, .27, .44, E.io)), cy: mix(cy, c.H * .5, out * (1 - near)), p: 1100, s: mix(mix(1 + .03 * up, sm, out), 1, near), rx: (up * 9 + out * 6) * (1 - near) + wob * 9, ry: (-7 * up + 4 * out) * (1 - near) + wob * 22};
      const cols = u < .42, z0 = 3;
      if (show(flat, u > 0 && u <= .1)) { lay(flat, [-w1 / 2, -h1 / 2, z0 + 2]); flat.lastChild.style.opacity = up; flat.style.borderRadius = mix(tk.r, 2, up) + 'px'; }
      edge.forEach(e => { if (show(e, cols && u > .06 && op < .75)) { lay(e, [-w1 / 2 + e.z * -.9, -h1 / 2 + e.z * -.9, e.z]); e.style.opacity = seg(u, .06, .1) * (1 - seg(op, .5, .75)); } });
      if (show(pack, cols && u > .1)) lay(pack, [-w1 / 2 - 1.5, -h1 / 2, 0]);
      if (cols && u > .1) { turn(right, 'x', w1 / 2, -1, rt, z0 * .5, 70); turn(left, 'x', -w1 / 2, 1, op, z0, 84); } else { hide(right); hide(left); }
      if (show(shL, cols && op > 0 && op < .62)) { const q = clamp(Math.cos(op * Math.PI) + .35, .05, 1); lay(shL, [-w1 / 2, -h1 / 2, z0 * .6], [q, 0, 0]); shL.style.opacity = (1 - op * 1.6) * .9; }
      if (show(mid, !cols)) lay(mid, [-W3 / 2, -h1 / 2 - 1.5, 0]);
      if (!cols) { const rest = (1 - fl) * .035; turn(top, 'y', -h1 / 2, 1, clamp(tp * (1 - rest), 0, 1), z0 * .4, 62); turn(bot, 'y', h1 / 2, -1, clamp(bo * (1 - rest), 0, 1), z0 * .8, 66); } else { hide(top); hide(bot); }
      const sha = (e, p, up1) => { if (show(e, !cols && p > .001 && p < .6)) { const q = clamp(Math.cos(p * Math.PI) + .3, .05, 1); lay(e, [-W3 / 2, up1 ? -h1 / 2 : h1 / 2 - h1 * q, z0 * (up1 ? .3 : .7)], X, [0, q, 0]); e.style.opacity = (1 - p * 1.65) * .85; } }; sha(shT, tp, 1); sha(shB, bo, 0);
      cr.forEach((e, i) => { const on = i === 0 ? op > .9 : i === 2 ? rt > .9 : i === 1 ? tp > .9 : bo > .9; const v = i % 2 ? on : on && !cols && tp > .95; if (show(e, v && fl < 1)) { lay(e, e.o); e.style.opacity = (1 - fl) * (i % 2 ? .9 : .7); } });
      last.style.opacity = seg(u, .88, .995).toFixed(3); w.card.style.visibility = u > .004 ? 'hidden' : '';
    }
    return {frame, wait(n) { b0 = b0 || n; const t = (n - b0) / 1000; br = (Math.sin(t * 1.9) * .055 + Math.sin(t * 4.3) * .014) * Math.min(1, t); }};
  }
  const HOLD = .225;

  /* 出：护照的封面往上翻开，里外合起来就是那张票 */
  async function out(root, T, c, w) {
    const tk = c.hand.ticket, bk = c.hand.book, r = h('div', {class: 'mo-r'}), w1 = tk.w, hf = tk.h / 2, k0 = bk.w / w1; root.append(r); const uPr = (await bake(root, T, c))[2];
    const half = y => { const e = copy(w.card, 0, y, w1, hf); e.append(h('i', {style: `width:${w1}px;height:${hf}px;background:url(${uPr}) 0 ${-y}px/${w1}px ${tk.h}px`})); return e; };
    const low = piece(w1, hf, half(hf), dark()), fl = piece(w1, hf), cv0 = typeof BOOK === 'object' && BOOK.closed ? await BOOK.closed(T) : h('div', {}), fr = h('i', {}, cv0), bc = h('i', {style: 'transform:scaleY(-1)'}, half(0)), d = dark(), cr = piece(w1, 26, h('i', {style: 'background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.42) 48%,rgba(255,250,235,.4) 54%,rgba(255,250,235,0))'}));
    if (!cv0.children.length && !cv0.style.background) cv0.style.cssText = 'position:absolute;inset:0;border-radius:10px;background:#5b2018'; Object.assign(cv0.style, {position: 'absolute', left: 0, top: 0, margin: 0, transformOrigin: '0 0', transform: `scale(${1 / k0},${hf / bk.h})`, width: bk.w + 'px', height: bk.h + 'px'});
    fl.append(fr, bc, d); r.append(low, fl, cr); w.card.style.visibility = 'hidden'; const X = [1, 0, 0];
    return {frame(u) {
      const p = seg(u, .06, .62, E.io), go = seg(u, 0, .66, E.io), ink = 1 - seg(u, .66, .94, E.io), V = {cx: mix(bk.x, tk.x + w1 / 2, go), cy: mix(bk.y - bk.h / 2, tk.y + hf, go), p: 1100, s: mix(k0, 1, go), rx: Math.sin(Math.PI * p) * 10, ry: 0}, a = p * 180 * R, kh = mix(bk.h / k0 / hf, 1, go), C = Math.cos(a) * kh, D = Math.sin(a) * kh, end = u > .97;
      low.style.transform = mat(V, [-w1 / 2, 0, 0], X, [0, kh, 0]).css; const m = mat(V, [-w1 / 2, 0, 1.2], X, [0, C, D]), f = front(m, 20, 20); fl.style.transform = m.css; fr.style.visibility = f ? 'inherit' : 'hidden'; bc.style.visibility = f ? 'hidden' : 'inherit'; d.style.opacity = shade(f ? [0, -D, C] : [0, D, -C]); low.lastChild.style.opacity = .55 * (1 - seg(p, .1, .7));
      [low, bc].forEach(e => { e.querySelector('.mo-c>i').style.opacity = ink; }); cr.style.transform = mat(V, [-w1 / 2, -13, 1.4], X, [0, 1, 0]).css; cr.style.opacity = seg(p, .9, 1) * ink; const q = mix(3, tk.r, 1 - ink) + 'px'; low.style.borderRadius = `0 0 ${q} ${q}`; bc.style.borderRadius = `${q} ${q} 0 0`; bc.style.overflow = 'hidden';
      low.style.visibility = !end && p > .02 ? 'visible' : 'hidden'; fl.style.visibility = cr.style.visibility = end ? 'hidden' : 'visible'; w.card.style.visibility = end ? '' : 'hidden'; if (end) w.set({});
    }}; }
  return {ms: 2300, hold: HOLD, build, out, warm: bake};
})();
