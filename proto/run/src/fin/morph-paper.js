/* 「纸本」的变法。morph-a
   进：票是一封三乘三折好的信。封面往左翻，露出写着字的那一面；右、上、下三折依次从背后翻出来，字越露越多，
   再走近，铺满，折痕抚平，留下故事页的标题和第一行，位置和故事页一样。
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
  /* 故事页开场的样子：标题和第一行，直接用故事页自己的样式排，位置也照它那样居中 */
  const page = (r, T, c) => { const g = S.g, i = S.ci || 0, ch = (S.route || g.chapters || [])[i] || {}, bl = ch.blocks || [], n = bl.findIndex(b => b.k === 'node'), ls = bl.slice(0, n < 0 ? 2 : n).filter(b => b.k === 'text').flatMap(b => String(b.text).split(/\n+/)).map(t => t.trim()).filter(Boolean);
    const chh = h('div', {class: 'chh'}, h('div', {class: 'chh__k', text: '第' + chapterNo(i) + '章 · ' + (g.name || '')}), h('div', {class: 'chh__t', text: ch.name || g.name || ''})), ln = h('p', {class: 'ln', text: ls[0] || g.name || ''}), inn = h('div', {class: 'rd__in'}, chh, h('div', {class: 'grp'}, ln)), e = h('div', {class: 'rd mo-t', 'data-noink': '1'}, inn); r.append(e);
    const b = e.getBoundingClientRect(), k = b.width / c.W || 1, A = chh.getBoundingClientRect(), B = ln.getBoundingClientRect(), dy = (b.top + b.height / 2 - (A.top + B.bottom) / 2) / k; inn.style.transform = `translateY(${dy.toFixed(1)}px)`; return {e, ln, rest: ls.slice(1), k}; };
  /* 铺开以后直接到故事页：标题和第一行已经写好了，别再从头写一遍。中间隔着掷骰的话不算 */
  let landed = -1e9; const _oc = openChapter; openChapter = function () { const r = _oc.apply(this, arguments); if (performance.now() - landed > 900 || !SCR) return r; landed = -1e9; const t = SCR.querySelector('.chh'), l = SCR.querySelector('.ln.cin-f') || SCR.querySelector('.grp .ln'); if (t) { t.style.transition = 'none'; t.classList.add('on'); } if (l) { const rt = revealText; revealText = function (e) { if (e !== l) return rt.apply(this, arguments); revealText = rt; e._revealed = true; return 0; }; } return r; };
  /* 回票夹：护照合好、停下的那一刻才接（BOOK.CLOSE 毫秒，整段 1800，我从 200 算起），它合得快我就接得早 */
  const from = u => { const a = Math.max(0, ((typeof BOOK === 'object' && BOOK.CLOSE || 260) - 200) / 1600); return u < a ? -1 : clamp((u - a) / (1 - a), 0, 1); };
  return {R, mat, front, copy, url, cv, bg, page, from, land: () => { landed = performance.now(); }};
})();

MORPH.of.paper = (() => {
  const {R, mat, front, copy, url, cv, bg, page} = MO, {seg, mix, E} = FIN, LT = [-.36, -.52, .775];
  const css = (r, n) => getComputedStyle(r).getPropertyValue(n).trim();
  const kindOf = T => T.pal in PAPER ? T.pal : 'white';
  /* 信纸的里面：和故事那一屏同一种纸。整张 3×3 折，三排共用一张图，翻着用 */
  const inner = (k, w, hh, W) => { const c = cv(w, hh), x = c.getContext('2d'); x.drawImage(paperTexture(k, Math.round(w), Math.round(hh), true), 0, 0); if (PAPER[k].ruled) { x.translate((w - W) / 2 - 10, 0); drawRules(x, W + 20, hh); } return c; };
  /* 信上的字，一排一张透明的图：标题和第一行照故事页的位置描，后面几句接着往下写，右上角一个邮戳。坐标以整张信的正中为原点 */
  const write = async (r, T, w, hh, c) => { const P = page(r, T, c), bx = P.e.getBoundingClientRect(), z = Math.min(1.5, 1365 / w), ink = getComputedStyle(P.ln).color, rows = [0, 1, 2].map(i => { const q = cv(w * z, hh * z), x = q.getContext('2d'); x.scale(z, z); x.translate(w / 2, hh * (1.5 - i)); return x; }), all = f => rows.forEach(x => { x.save(); f(x); x.restore(); });
    const tw = document.createTreeWalker(P.e, NodeFilter.SHOW_TEXT), rg = document.createRange(); let n; while ((n = tw.nextNode())) { const s = getComputedStyle(n.parentElement), chs = [...n.data].map((q, i) => { rg.setStart(n, i); rg.setEnd(n, i + 1); const b = rg.getBoundingClientRect(); return [q, (b.left - bx.left) / P.k - c.W / 2, (b.top - bx.top) / P.k - c.H / 2]; }); all(x => { x.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; x.fillStyle = s.color; x.globalAlpha = .72; chs.forEach(([q, a, b]) => x.fillText(q, a, b + x.measureText(q).fontBoundingBoxAscent)); }); }
    const s = getComputedStyle(P.ln), fs = parseFloat(s.fontSize), lh = fs * 1.95, x0 = 30 - c.W / 2, mw = c.W - 60; let y = (P.ln.getBoundingClientRect().bottom - bx.top) / P.k - c.H / 2 + lh * .9; const m = rows[0]; m.font = `${s.fontWeight} ${fs}px ${s.fontFamily}`;
    P.rest.slice(0, 6).forEach(t => { let l = ''; const put = () => { const q = l; if (q) all(x => { x.font = m.font; x.fillStyle = ink; x.globalAlpha = .5; x.fillText(q, x0, y); }); y += lh; l = ''; }; [...t].forEach(q => { if (m.measureText(l + q).width > mw && !'，。、；：！？）」』》…—'.includes(q)) put(); l += q; }); put(); y += lh * .35; });
    const sl = await SEAL.print(T, {color: css(r, '--acc') || ink, px: 420}).catch(() => 0), sx = c.W / 2 - 92, sy = -c.H / 2 + Math.min(168, c.H * .2); all(x => { x.translate(sx, sy); x.rotate(-.2); x.globalAlpha = .6; if (sl) x.drawImage(sl, -66, -66, 132, 132); x.strokeStyle = css(r, '--acc') || ink; x.lineWidth = 1.5; x.globalAlpha = .42; for (let i = 0; i < 5; i++) { x.beginPath(); for (let a = 0; a <= 150; a += 4) { const q = -30 + i * 15 + Math.sin(a / 11) * 3.4; a ? x.lineTo(-74 - a, q) : x.moveTo(-74, q); } x.stroke(); } });
    P.e.remove(); return Promise.all(rows.map(x => url(x.canvas, 'image/webp'))); };
  /* 图印在纸上：四边露出没印到的纸，边不齐，纸纹透上来 */
  const print = (T, k, w, hh) => { const c = cv(w * 2, hh * 2), x = c.getContext('2d'), rd = rng(T.seed % 7919 + 3), pt = paperTexture(k, Math.round(w), Math.round(hh), true), m = 11; x.scale(2, 2);
    x.drawImage(pt, 0, 0, w, hh); x.globalCompositeOperation = 'destination-out'; x.beginPath(); const P = []; const run = (ax, ay, bx, by) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2.4); for (let i = 0; i < n; i++) P.push([mix(ax, bx, i / n) + (rd() - .5) * .9, mix(ay, by, i / n) + (rd() - .5) * .9]); }; run(m, m, w - m, m); run(w - m, m, w - m, hh - m); run(w - m, hh - m, m, hh - m); run(m, hh - m, m, m); P.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill();
    x.globalCompositeOperation = 'destination-over'; x.globalAlpha = .13; x.drawImage(pt, 0, 0, w, hh); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,248,230,${(.05 + rd() * .16).toFixed(3)})`; const s = Math.pow(rd(), 3) * 1.6 + .3; x.fillRect(m + rd() * (w - 2 * m), m + rd() * (hh - 2 * m), s, s); }
    if (!PAPER[k].light) { x.strokeStyle = 'rgba(226,184,98,.85)'; x.lineWidth = 1.5; x.strokeRect(1.4, 1.4, w - 2.8, hh - 2.8); x.strokeStyle = 'rgba(226,184,98,.38)'; x.lineWidth = .7; x.strokeRect(m - 3.5, m - 3.5, w - 2 * m + 7, hh - 2 * m + 7); }   /* 黑纸烫一道金边，不然和黑底分不开 */ return c; };
  const piece = (w, hh, ...kids) => { const e = h('div', {class: 'mo-p'}, ...kids); e.style.width = w + 'px'; e.style.height = hh + 'px'; return e; };
  const dark = () => h('b', {class: 'mo-d'});
  /* 一条纸迎不迎光：0 平着，越背光越暗 */
  const shade = n => clamp((1 - Math.max(0, n[0] * LT[0] + n[1] * LT[1] + n[2] * LT[2]) / LT[2]) * .62, 0, .62);

  /* 纸和字只烘一次。票夹停稳以后先叫一次 warm(root, T, ctx)，点下去就不用等 */
  const kept = {}; const bake = (root, T, c) => { const k = kindOf(T), w1 = c.hand.ticket.w, h1 = c.hand.ticket.h, id = [T.id, k, w1, h1, c.W, c.H, S.ci].join(); return kept[id] || (kept[id] = Promise.all([url(inner(k, w1 * 3, h1, c.W)), url(print(T, k, w1, h1), 'image/webp'), write(root, T, w1 * 3, h1, c)])); };
  async function build(root, T, c, w) {
    const k = kindOf(T), tk = c.hand.ticket, w1 = tk.w, h1 = tk.h, W3 = w1 * 3, r = h('div', {class: 'mo-r'}); root.append(r); const cx = tk.x + w1 / 2, cy = tk.y + h1 / 2;
    const [uIn, uPr, uTx] = await bake(root, T, c);
    /* 写着字的那一面：第 row 排，从 x y 起的一块 */
    const inBg = (row, x, y, s) => { const e = h('i', {}); e.style.cssText = `background:url(${uTx[row]}) ${-x}px ${-y}px/${W3}px ${h1}px no-repeat,url(${uIn}) ${-x}px ${-y}px/${W3}px ${h1}px;` + (s || ''); return e; }, all = [], add = e => (r.append(e), all.push(e), e);
    const grad = (hz, j) => h('b', {class: 'mo-d', style: `background:linear-gradient(${(hz ? 90 : 180) + (j ? 180 : 0)}deg,#120c04,rgba(18,12,4,.6) 50%,rgba(18,12,4,0))`});
    /* 画的先后 = 加进来的先后：叠着的纸边 → 上、下、右三折（都从背后出来）→ 正中 → 封面 */
    const edge = [3, 2, 1].map(i => { const e = add(piece(w1, h1, bg(uIn, W3, h1, w1, 0), dark())); e.z = -i * 2.2; e.lastChild.style.opacity = .12 + i * .1; return e; });
    const fold = (hz, len, across, N, bk) => { const st = len / N; return Array.from({length: N}, (_, i) => { const e = piece(hz ? st + 2.4 : across, hz ? across : st + 2.4), d = [grad(hz, 0), grad(hz, 1)]; e.append(...bk(i * st, st), ...d); e.d = d; e.i = i; return add(e); }); };
    const top = fold(0, h1, W3, 4, (d, s) => [inBg(0, 0, h1 - d - s + 1.5)]), bot = fold(0, h1, W3, 4, d => [inBg(2, 0, d - 1.5)]), right = fold(1, w1, h1 + 3, 3, d => [inBg(1, w1 * 2 + d, -1.5)]), mid = add(piece(w1 + 3, h1 + 3, inBg(1, w1 - 1.5, -1.5))), shL = add(piece(w1, h1, h('i', {style: 'background:linear-gradient(90deg,rgba(20,10,0,.62),rgba(20,10,0,0))'})));
    const face = () => { const e = copy(w.card, 0, 0, w1, h1), p = h('i', {style: `width:${w1}px;height:${h1}px;background:url(${uPr}) 0 0/100% 100%`}); e.append(p); return e; };
    const left = fold(1, w1, h1, 7, (d, s) => { const e = h('i', {}), f = face(); f.style.left = -d + 'px'; e.append(f); return [e, inBg(1, w1 - d - s, 0, 'transform:scaleX(-1)')]; }), flat = add(piece(w1, h1, copy(w.card, 0, 0, w1, h1), h('i', {style: `background:url(${uPr}) 0 0/100% 100%`})));
    /* 折痕：两条竖的两条横的 */
    const cr = [-1, 1].flatMap(s => [['x', s], ['y', s]]).map(([d, s]) => { const e = piece(d === 'x' ? 26 : W3, d === 'x' ? h1 * 3 : 26); e.append(h('i', {style: `background:linear-gradient(${d === 'x' ? 90 : 180}deg,${PAPER[k].light ? 'rgba(60,34,6,0),rgba(60,34,6,.16) 46%,rgba(40,20,0,.34) 50%,rgba(255,250,235,.5) 53%,rgba(255,250,235,0)' : 'rgba(0,0,0,0),rgba(0,0,0,.4) 46%,rgba(0,0,0,.7) 50%,rgba(255,226,170,.2) 53%,rgba(255,226,170,0)'})`})); e.o = d === 'x' ? [s * w1 / 2 - 13, -h1 * 1.5, .1] : [-W3 / 2, s * h1 / 2 - 13, .1]; return add(e); });
    /* 最后那一屏：和故事后面的纸同一张，同一个位置，上面是故事页的标题和第一行 */
    const last = h('canvas', {class: 'mo-f', width: c.W, height: c.H}); { const g = last.getContext('2d'), t = paperTexture(k, c.W + 20, c.H + 20); g.drawImage(t, -10, -10); if (PAPER[k].ruled) { g.translate(-10, -10); drawRules(g, c.W + 20, c.H + 20); g.setTransform(1, 0, 0, 1, 0, 0); } const l = g.createLinearGradient(0, 0, c.W, c.H); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(.5, PAPER[k].light ? 'rgba(255,255,255,.05)' : 'rgba(255,240,200,.03)'); l.addColorStop(1, 'rgba(0,0,0,.04)'); g.fillStyle = l; g.fillRect(0, 0, c.W, c.H); r.append(last); }
    const pg = page(r, T, c).e;

    const X = [1, 0, 0], Y = [0, 1, 0], show = (e, on) => { const v = on ? 'visible' : 'hidden'; if (e._v !== v) { e._v = v; e.style.visibility = v; } return on; };
    let V = null, br = 0, b0 = 0; const lay = (e, o, ax, ay) => { const m = mat(V, o, ax || X, ay || Y); e.style.transform = m.css; return m; };
    const lit = (e, a, b) => [a, b].forEach((v, j) => { v = v.toFixed(2); if (e.d[j]._o !== v) e.d[j].style.opacity = e.d[j]._o = v; });
    /* 封面：从上面往左翻。p 0 盖着、1 摊平；尖上跟着慢半拍，所以是弯的 */
    const cover = (es, p, z, lag) => { const a = p * 180, k = lag * Math.sin(Math.PI * p), N = es.length, st = w1 / N, nl = i => { const f = (a + k * (.42 - i / N)) * R; return [-Math.sin(f), 0, Math.cos(f)]; }; let q = -w1 / 2, zz = z; for (const e of es) { show(e, 1); const f = (a + k * (.42 - (e.i + .5) / N)) * R, C = Math.cos(f), D = Math.sin(f), m = lay(e, [q, -h1 / 2, zz], [C, 0, D], Y), fr = front(m, 20, 20);
        if (e._f !== fr) { e._f = fr; e.children[0].style.visibility = fr ? 'inherit' : 'hidden'; e.children[1].style.visibility = fr ? 'hidden' : 'inherit'; } lit(e, ...[e.i, e.i + 1].map(i => shade(fr ? nl(i) : nl(i).map(v => -v)))); q += C * st; zz += D * st; } };
    /* 背后那三折：绕着折线从后面翻出来，过了一半才露面。sg 往哪边出来（+1 右／下，-1 上） */
    const back = (es, hz, hinge, sg, p, lag) => { const a = p * 180, k = lag * Math.sin(Math.PI * p), N = es.length, st = (hz ? w1 : h1) / N, at = i => (a + k * (.42 - i / N)) * R; let q = hinge, zz = -.6; for (const e of es) { const f = at(e.i + .5), C = -Math.cos(f), D = -Math.sin(f), o = sg > 0 ? [q, zz] : [q - C * st, zz + D * st], x = sg > 0 ? [C, D] : [C, -D]; const m = hz ? lay(e, [o[0], -h1 / 2 - 1.5, o[1]], [x[0], 0, x[1]], Y) : lay(e, [-W3 / 2, o[0], o[1]], X, [0, x[0], x[1]]); q += C * st * sg; zz += D * st;
        if (show(e, p > .3 && front(m, 20, 20))) { const v = [e.i, e.i + 1].map(i => { const g = at(i), n = [Math.sin(g) * sg, -Math.cos(g)]; return shade(hz ? [n[0], 0, n[1]] : [0, n[0], n[1]]); }); sg < 0 && v.reverse(); lit(e, ...v); } } };
    const hide = es => es.forEach(e => show(e, 0));

    function frame(u) {
      const g = u <= HOLD + 1e-6 ? 1 : 1 - seg(u, HOLD, HOLD + .08), wob = br * g;
      const up = seg(u, 0, .08, E.out2), op = clamp(seg(u, .07, .37, E.io) + wob, 0, 1), rt = seg(u, .13, .37, E.io), tp = seg(u, .17, .47, E.io), bo = seg(u, .22, .54, E.io), out = seg(u, .1, .42, E.io), near = seg(u, .52, .84, E.io), fl = seg(u, .6, .88, E.io), sm = .9, on = u > .08;
      V = {cx: cx + 34 * seg(u, .08, .2, E.out2) * (1 - seg(u, .24, .42, E.io)), cy: mix(cy, c.H * .5, out), p: 1100, s: mix(mix(1 + .03 * up, sm, out), 1, near), rx: (up * 8 + out * 5) * (1 - near) + wob * 9, ry: (-7 * up + 3 * out) * (1 - near) + wob * 22};
      const z0 = 3, rest = 1 - (1 - fl) * .035;
      if (show(flat, u > 0 && !on)) { lay(flat, [-w1 / 2, -h1 / 2, z0 + 2]); flat.lastChild.style.opacity = up; flat.style.borderRadius = mix(tk.r, 2, up) + 'px'; }
      edge.forEach(e => { if (show(e, u > .05 && rt < .5)) { lay(e, [-w1 / 2 + e.z * -.9, -h1 / 2 + e.z * -.9, e.z]); e.style.opacity = seg(u, .05, .08) * (1 - seg(rt, .2, .5)); } });
      if (show(mid, on)) { lay(mid, [-w1 / 2 - 1.5, -h1 / 2 - 1.5, 0]); cover(left, op, z0 * (1 - fl), 84); back(right, 1, w1 / 2, 1, rt * rest, 70); back(top, 0, -h1 / 2 + 1.5, -1, tp * rest, 62); back(bot, 0, h1 / 2 - 1.5, 1, bo * rest, 66); } else [left, right, top, bot].forEach(hide);
      if (show(shL, on && op > 0 && op < .62)) { const q = clamp(Math.cos(op * Math.PI) + .35, .05, 1); lay(shL, [-w1 / 2, -h1 / 2, z0 * .6], [q, 0, 0]); shL.style.opacity = (1 - op * 1.6) * .9; }
      cr.forEach((e, i) => { if (show(e, (i % 2 ? tp > .97 && bo > .97 : tp > .97 && bo > .97 && op > .97) && fl < 1)) { lay(e, e.o); e.style.opacity = (1 - fl) * seg(u, .55, .6) * .85; } });
      last.style.opacity = seg(u, .82, .96).toFixed(3); pg.style.opacity = seg(u, .8, .96).toFixed(3); w.card.style.visibility = u > .004 ? 'hidden' : '';
      if (u >= 1) MO.land();
    }
    return {frame, wait(n) { b0 = b0 || n; const t = (n - b0) / 1000; br = (Math.sin(t * 1.9) * .055 + Math.sin(t * 4.3) * .014) * Math.min(1, t); }};
  }
  const HOLD = .185;

  /* 出：护照的封面往上翻开，里外合起来就是那张票 */
  async function out(root, T, c, w) {
    const tk = c.hand.ticket, bk = c.hand.book, r = h('div', {class: 'mo-r'}), w1 = tk.w, hf = tk.h / 2, k0 = bk.w / w1; root.append(r); const uPr = (await bake(root, T, c))[1];
    const half = y => { const e = copy(w.card, 0, y, w1, hf); e.append(h('i', {style: `width:${w1}px;height:${hf}px;background:url(${uPr}) 0 ${-y}px/${w1}px ${tk.h}px`})); return e; };
    const low = piece(w1, hf, half(hf), dark()), fl = piece(w1, hf), cv0 = typeof BOOK === 'object' && BOOK.closed ? await BOOK.closed(T) : h('div', {}), fr = h('i', {}, cv0), bc = h('i', {style: 'transform:scaleY(-1)'}, half(0)), d = dark(), cr = piece(w1, 26, h('i', {style: 'background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.42) 48%,rgba(255,250,235,.4) 54%,rgba(255,250,235,0))'}));
    if (!cv0.children.length && !cv0.style.background) cv0.style.cssText = 'position:absolute;inset:0;border-radius:10px;background:#5b2018'; Object.assign(cv0.style, {position: 'absolute', left: 0, top: 0, margin: 0, transformOrigin: '0 0', transform: `scale(${1 / k0},${hf / bk.h})`, width: bk.w + 'px', height: bk.h + 'px'});
    fl.append(fr, bc, d); r.append(low, fl, cr); w.card.style.visibility = 'hidden'; const X = [1, 0, 0];
    return {frame(u) { u = MO.from(u); r.style.opacity = u < 0 ? 0 : 1; u = Math.max(0, u);   /* 护照还没停稳：先不露面，免得看见两本 */
      const p = seg(u, 0, .7, q => mix(E.out2(q), E.io(q), .5)), go = seg(u, 0, .74, q => mix(E.out2(q), E.io(q), .5)), ink = 1 - seg(u, .7, .94, E.io), V = {cx: mix(bk.x, tk.x + w1 / 2, go), cy: mix(bk.y - bk.h / 2, tk.y + hf, go), p: 1100, s: mix(k0, 1, go), rx: Math.sin(Math.PI * p) * 10, ry: 0}, a = p * 180 * R, kh = mix(bk.h / k0 / hf, 1, go), C = Math.cos(a) * kh, D = Math.sin(a) * kh, end = u > .97;
      low.style.transform = mat(V, [-w1 / 2, 0, 0], X, [0, kh, 0]).css; const m = mat(V, [-w1 / 2, 0, 1.2], X, [0, C, D]), f = front(m, 20, 20); fl.style.transform = m.css; fr.style.visibility = f ? 'inherit' : 'hidden'; bc.style.visibility = f ? 'hidden' : 'inherit'; d.style.opacity = shade(f ? [0, -D, C] : [0, D, -C]); low.lastChild.style.opacity = .55 * (1 - seg(p, .1, .7));
      [low, bc].forEach(e => { e.querySelector('.mo-c>i').style.opacity = ink; }); cr.style.transform = mat(V, [-w1 / 2, -13, 1.4], X, [0, 1, 0]).css; cr.style.opacity = seg(p, .9, 1) * ink; const q = mix(3, tk.r, 1 - ink) + 'px'; low.style.borderRadius = `0 0 ${q} ${q}`; bc.style.borderRadius = `${q} ${q} 0 0`; bc.style.overflow = 'hidden';
      low.style.visibility = !end && p > .02 ? 'visible' : 'hidden'; fl.style.visibility = cr.style.visibility = end ? 'hidden' : 'visible'; w.card.style.visibility = end ? '' : 'hidden'; if (end) w.set({});
    }}; }
  return {ms: 2100, hold: HOLD, build, out, warm: bake};
})();
