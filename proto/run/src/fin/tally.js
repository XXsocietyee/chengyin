/* 清点那两页上的东西：上页贴邮票，下页放线索、照片、道具、骰子。没有的不出现，剩下的自己占满。【F3b】
   TALLY.fill(T, {w, h, rm}) → {top, bottom, frame(t, dur), title(t)}。frame 是 t 的纯函数 */
const TALLY = (() => {
  const {seg, mix, E} = FIN, NOUN = {paper: ['枚', '邮票'], stardust: ['枚', '星图徽章'], survival: ['枚', '天气徽章'], cyber: ['张', '车票']};
  /* n 个 a×b 的东西放进 w×h：挑一个让它最大的行列数 */
  const grid = (n, w, hh, a, b, gap, max) => { let best = null; for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), k = Math.min((w - gap * (c - 1)) / c / a, (hh - gap * (r - 1)) / r / b, max); if (!best || k > best.k * 1.02) best = {k, c, r}; } const {k, c, r} = best, out = []; for (let i = 0; i < n; i++) { const row = Math.floor(i / c), m = row === r - 1 ? n - c * (r - 1) : c, gx = Math.min(gap * 2.2, m > 1 ? (w - m * a * k) / (m - 1) : 0), gy = Math.min(gap * 1.6, r > 1 ? (hh - r * b * k) / (r - 1) : 0); out.push({x: w / 2 + (i % c - (m - 1) / 2) * (a * k + gx), y: hh / 2 + (row - (r - 1) / 2) * (b * k + gy), k}); } return out; };
  const size = es => { const b = h('div', {}); b.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden'; b.append(...es); ph().append(b); const z = es.map(e => [e.offsetWidth || 60, e.offsetHeight || 60]); b.remove(); return z; };
  const die = d => { const e = h('span', {class: 'dz-die tl-die' + (d.lucky ? ' lucky' : d.ok ? '' : ' no'), role: 'img', 'aria-label': '掷出 ' + d.v}); e.innerHTML = DICE.D20; e.append(h('b', {text: String(d.v)})); return e; };
  function fill(T, o) {
    const {w, h: hh} = o, r = rng(T.seed + 41), pad = Math.round(w * .045), top = h('div', {class: 'tl-p'}), bottom = h('div', {class: 'tl-p'}), all = [], beats = [], t0 = o.rm ? 0 : 640, t9 = o.rm ? 1 : 2080, n = T.stops.length;
    const put = (box, e, a, b, x, y, k, rot, at) => { const m = h('div', {class: 'tl-i'}); m.style.cssText = `width:${a}px;height:${b}px;left:${(x - a / 2).toFixed(1)}px;top:${(y - b / 2).toFixed(1)}px`; m.append(e); box.append(m); all.push({m, k, rot, at, dx: (r() - .5) * 26}); };
    /* 上页 */
    const st = T.stops.map((_, i) => T.stampOf(i)), sz = size(st), aw = Math.max(...sz.map(s => s[0])), ah = Math.max(...sz.map(s => s[1])), g = grid(n, w - pad * 2.4, hh - pad * 2, aw, ah, 7, 1.5), dt = Math.min(110, 620 / n);
    st.forEach((e, i) => put(top, e, sz[i][0], sz[i][1], pad * 1.2 + g[i].x, pad + g[i].y, g[i].k, (r() - .5) * 7, t0 + i * dt)); const [u, nn] = NOUN[T.look] || NOUN.paper; beats.push([t0, i => `${i} ${u}${nn}`, n, dt]);
    /* 下页：四堆，有几堆摆几堆 */
    const piles = []; let at = t0 + n * dt + 130; const rest = [T.photos, T.clues, T.items, T.dice].filter(a => a && a.length).length, step = rest ? Math.max(150, (t9 - at) / rest) : 0;
    const pile = (list, unit, wt, make) => { if (!list || !list.length) return; piles.push({wt, make, n: list.length, at}); beats.push([at, i => `${i} ${unit}`, list.length, Math.min(90, step / 2 / list.length)]); at += step; };
    pile(T.photos, '张照片', 1.1, (x, y, a, b, s) => { const l = T.photos.slice(-3), k = Math.min(b * .92, a / (1 + (l.length - 1) * .34) * 1.12), pw = k / 1.18; l.forEach((q, i) => { const e = h('div', {class: 'tl-ph'}, h('img', {src: q, alt: ''})); put(bottom, e, pw, k, x + (i - (l.length - 1) / 2) * pw * .36, y + (i % 2 ? -3 : 3), 1, (i - (l.length - 1) / 2) * 7 + (r() - .5) * 5, s + i * 70); }); });
    pile(T.clues, '条线索', 1.5, (x, y, a, b, s) => { const l = T.clues.slice(-3), cw = Math.min(a, 188), ch = Math.min(b * .86, 78); l.forEach((q, i) => { const last = i === l.length - 1, e = h('div', {class: 'tl-cl'}, last ? h('span', {text: q.t}) : ''); put(bottom, e, cw, ch, x + (i - (l.length - 1) / 2) * 5, y - (l.length - 1 - i) * 6 + (l.length - 1) * 3, 1, last ? -1.6 : (i ? 3.4 : -4.6), s + i * 70); }); });
    pile(T.items, '件道具', 1.3, (x, y, a, b, s) => { const l = T.items.slice(0, 6), es = l.map(q => itemTile(q.id)), z = grid(l.length, a, b, 58, 58, 4, 1.3); es.forEach((e, i) => { e.classList.add('tl-it'); put(bottom, e, 58, 58, x - a / 2 + z[i].x, y - b / 2 + z[i].y, z[i].k, (r() - .5) * 10, s + i * 70); }); });
    pile(T.dice, '颗骰子', 1.1, (x, y, a, b, s) => { const z = grid(T.dice.length, a, b, 60, 60, 0, 1.15); T.dice.forEach((d, i) => put(bottom, die(d), 60, 60, x - a / 2 + z[i].x, y - b / 2 + z[i].y + (i % 2 ? 5 : -4), z[i].k, (r() - .5) * 34, s + i * 80)); });
    /* 两堆以内一行；三堆、四堆分两行：纸一行，立体的一行 */
    const rows = piles.length > 2 ? [piles.slice(0, piles.length - 2), piles.slice(-2)] : piles.length ? [piles] : [], rh = (hh - pad * 2) / (rows.length || 1);
    rows.forEach((q, j) => { const sum = q.reduce((s, p) => s + p.wt, 0), gap = 12, W = w - pad * 2 - gap * (q.length - 1); let x = pad; q.forEach(p => { const a = W * p.wt / sum; p.make(x + a / 2, pad + rh * (j + .5), a, rh - 8, p.at); x += a + gap; }); });
    /* 站数刚好让每样都排得宽时，最后几样会超过 t9：整体压紧，保证 t9 前都放好 */
    const last = Math.max(0, ...all.map(q => q.at)), sq = !o.rm && last > t9 - 230 ? (t9 - 230 - t0) / (last - t0) : 1; if (sq < 1) { all.forEach(q => { q.at = t0 + (q.at - t0) * sq; }); beats.forEach(b => { b[0] = t0 + (b[0] - t0) * sq; b[3] *= sq; }); }
    const title = t => { if (o.rm || t >= t9) return T.name; let s = T.name; for (const [a, f, m, d] of beats) if (t >= a) s = f(Math.min(m, 1 + Math.floor((t - a) / d))); return s; };
    return {top, bottom, title, frame(t) { for (const q of all) { const v = o.rm ? 1 : seg(t, q.at, q.at + 230), d = E.out3 ? E.out3(v) : v, back = o.rm ? 0 : Math.sin(seg(t, q.at + 150, q.at + 420) * Math.PI) * .035; q.m.style.opacity = o.rm ? 1 : Math.min(1, v * 3); q.m.style.transform = `translate3d(${(q.dx * (1 - d)).toFixed(2)}px,${(-34 * (1 - d)).toFixed(2)}px,0) rotate(${(q.rot + (1 - d) * q.dx * .5).toFixed(2)}deg) scale(${(q.k * (mix(1.55, 1, d) - back)).toFixed(4)})`; } }};
  }
  return {fill};
})();
