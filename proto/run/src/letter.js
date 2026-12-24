/* 输赢两个大字的材质：纸本、末世、城市各一样，画成一张静图铺在字的位置上（星尘用渐变，在 guide.css）。只管材质，字号、位置、动作不归这里。
   LETTER.put(b, look, ok, light)：b 是那行大字。字还是真的字，只是透明了，读屏、量位置都照旧。 */
const LETTER = (() => {
  const PAD = 26;
  /* px 字号，chars 每个字和它的左边。所有层都从同一个字形来：放粗、收细、斜着挪一点取边 */
  function kit(text, font, px, sp) {
    const D = Math.min(3, Math.max(2, window.devicePixelRatio || 1)), m = h('canvas').getContext('2d'); m.font = font; let w = 0; const at = [...text].map(c => { const x = w; w += m.measureText(c).width + sp; return [c, x]; }); w -= sp;
    const W = Math.ceil(w + PAD * 2), H = Math.ceil(px * 1.1 + PAD * 2), base = PAD + px * .92, r = rng(23);
    const cv = () => { const c = h('canvas', {width: W * D, height: H * D}), q = c.getContext('2d'); q.scale(D, D); q.font = font; q.lineJoin = q.lineCap = 'round'; return q; }, each = f => at.forEach(([c, x]) => f(c, PAD + x, base)), put = (q, s, dx = 0, dy = 0, a = 1) => { q.save(); q.globalAlpha *= a; q.drawImage(s.canvas, dx, dy, W, H); q.restore(); };
    /* 字形：d>0 放粗，d<0 收细。往一圈的方向各挪一点，取并、取交，和字体有几种粗细没关系 */
    const N = 16, base0 = cv(); each((c, x, y) => base0.fillText(c, x, y)); const form = d => { const q = cv(); put(q, base0); if (d) { q.globalCompositeOperation = d < 0 ? 'destination-in' : 'source-over'; for (let i = 0; i < N; i++) put(q, base0, Math.cos(i / N * 6.2832) * Math.abs(d), Math.sin(i / N * 6.2832) * Math.abs(d)); q.globalCompositeOperation = 'source-over'; } return q; };
    const dye = (q, c) => { q.save(); q.globalCompositeOperation = 'source-in'; q.fillStyle = c; q.fillRect(0, 0, W, H); q.restore(); return q; }, on = (q, f) => { q.save(); q.globalCompositeOperation = 'source-atop'; f(q); q.restore(); return q; }, cut = (q, f) => { q.save(); q.globalCompositeOperation = 'destination-out'; f(q); q.restore(); return q; };
    /* 朝 (-dx,-dy) 那边的一道边 */
    const edge = (q0, dx, dy, c) => dye(cut(form(q0), q => { q.globalAlpha = 1; put(q, form(q0), dx, dy); }), c);
    const fall = (st, x1 = 0, x2 = 0) => { const g = m.createLinearGradient(x1, PAD, x2, PAD + px * 1.02); st.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
    return {W, H, r, px, cv, put, form, dye, on, cut, edge, fall};
  }
  const ART = {
    /* 赢：浓墨压进纸里，面上烫金。输：同一方墨，没有金，干笔扫过去的 */
    paper(k, ok, light) { const {W, H, r, px} = k, o = k.cv(), ink = '#1a110a';
      const streak = (q, n, a) => { for (let i = 0; i < n; i++) { const y = PAD + r() * px * 1.05, x = PAD + r() * r() * -40 + r() * (W - PAD), L = 14 + r() * 46; q.globalAlpha = a * (.35 + .65 * r()); q.lineWidth = .35 + r() * .8; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + L * .5, y - 1.5 - r(), x + L, y - 2 - r() * 2); q.stroke(); } };
      if (ok || !light) { k.put(o, k.dye(k.form(3.4), light ? '#ffffff' : '#ffe9bd'), .5, 1.3, light ? .8 : .3); k.put(o, k.dye(k.form(3), ink)); } else { k.put(o, k.dye(k.form(3.2), '#fbf3e0'), 0, 0, .5); k.put(o, k.dye(k.form(2.2), '#f6ecd6')); }   // 浅底输了，地面会暗下来：字压过的地方纸是亮的
      const f = k.dye(k.form(0), ok ? k.fall([[0, '#fff0b4'], [.2, '#f3cd68'], [.44, '#dba23a'], [.54, '#fff3c4'], [.62, '#f0c659'], [.84, '#d2962f'], [1, '#f6da86']], 0, W * .22) : light ? '#2b2018' : '#cdbb9b');
      if (ok) { k.on(f, q => { for (let i = 0; i < 220; i++) { q.fillStyle = r() < .5 ? '#fff6d0' : '#a86f1c'; q.globalAlpha = .1 + r() * .16; q.fillRect(r() * W, r() * H, 1 + r() * 5, .5 + r() * .7); } }); k.cut(f, q => { for (let i = 0; i < 46; i++) { q.globalAlpha = .8; q.beginPath(); q.arc(r() * W, r() * H, .3 + r() * .55, 0, 7); q.fill(); } }); k.put(o, f); k.put(o, k.edge(0, 1, 1.3, '#4c2a06'), 0, 0, .62); k.put(o, k.edge(0, -.8, -1, '#fffbe6'), 0, 0, .9); }
      else { k.cut(f, q => { q.strokeStyle = '#000'; streak(q, light ? 150 : 210, light ? .5 : .7); }); k.put(o, f); if (light) k.put(o, k.edge(0, 1, 1.2, '#1c120a'), 0, 0, .5); }
      return o; },
    /* 赢：铁字，火光从上面照下来，棱上最亮，面上有划痕、有锈。输：冷下来的铁，淋着雨，面上一道天光 */
    survival(k, ok) { const {W, r, px} = k, o = k.cv(), side = ok ? ['#120804', '#4a2210'] : ['#05080c', '#1f2a36'];
      k.put(o, k.dye(k.form(2.4), '#04060a'), 0, 4.2, .8); for (let i = 5; i >= 0; i--) k.put(o, k.dye(k.form(1.9), i > 4 ? side[0] : i > 2 ? SOLIDM.mix(side[0], side[1], .5) : side[1]), 0, i * .8);
      k.put(o, k.dye(k.form(1.9), side[0]));
      const f = k.dye(k.form(0), k.fall(ok ? [[0, '#fff2d2'], [.2, '#ffd08a'], [.46, '#f29a4c'], [.56, '#d9803c'], [.8, '#e79a5c'], [1, '#ffc27a']] : [[0, '#eef5fb'], [.24, '#b9c6d2'], [.47, '#93a2b1'], [.52, '#dfe9f1'], [.57, '#8494a4'], [.82, '#8c9bab'], [1, '#b7c5d1']]));
      k.on(f, q => { for (let i = 0; i < 900; i++) { q.fillStyle = r() < .5 ? '#fff' : ok ? '#5a2408' : '#142030'; q.globalAlpha = .05 + r() * .1; q.fillRect(r() * W, PAD + r() * px * 1.1, .6 + r() * 1.6, .5 + r()); }
        for (let i = 0; i < 26; i++) { const x = r() * W, y = PAD + r() * px, L = 5 + r() * 20; q.lineWidth = .5 + r() * .5; q.globalAlpha = .5; q.strokeStyle = ok ? '#6b2e0c' : '#33424f'; q.beginPath(); q.moveTo(x, y); q.lineTo(x + L, y - L * .45); q.stroke(); q.globalAlpha = .5; q.strokeStyle = '#fff'; q.beginPath(); q.moveTo(x, y + .8); q.lineTo(x + L, y - L * .45 + .8); q.stroke(); }
        for (let i = 0; i < 15; i++) { const x = PAD + r() * (W - PAD * 2), y = PAD + (.25 + r() * .8) * px, s = 1.2 + r() * 2.6; q.globalAlpha = .62; q.fillStyle = ok ? '#7a3510' : '#4a5a68'; q.beginPath(); for (let a = 0; a < 7; a++) q.lineTo(x + Math.cos(a * .9) * s * (.6 + r() * .8), y + Math.sin(a * .9) * s * (.5 + r() * .6)); q.fill(); } });
      if (!ok) k.on(f, q => { for (let i = 0; i < 34; i++) { const x = PAD + r() * (W - PAD * 2), y = PAD + r() * px * .8, L = 3 + r() * 13; q.lineCap = 'round'; q.globalAlpha = .75; q.strokeStyle = '#f4faff'; q.lineWidth = .7 + r() * .6; q.beginPath(); q.moveTo(x, y); q.lineTo(x, y + L); q.stroke(); q.fillStyle = '#fff'; q.globalAlpha = .95; q.beginPath(); q.arc(x, y + L, .9 + r() * .5, 0, 7); q.fill(); } });
      k.put(o, f); k.put(o, k.edge(0, .5, 1.5, ok ? '#fffaf0' : '#ffffff'), 0, 0, .95); k.put(o, k.edge(0, -.6, -1.5, ok ? '#7c3410' : '#2b3946'), 0, 0, .7); return o; },
    /* 赢：灯管通着电，芯是白的，光晕在外面。输：左边一半还剩一点暗红，右边一半已经断了，看得见玻璃管 */
    cyber(k, ok) { const {W, H} = k, o = k.cv(), neon = (q, c, b, a) => { const s = k.dye(k.form(.6), c); q.save(); q.globalAlpha = a; q.shadowColor = c; q.shadowBlur = b * (q.canvas.width / W); q.drawImage(s.canvas, 0, 0, W, H); q.restore(); };
      const tube = c => { const q = k.cv(); c.forEach(([d, v]) => k.put(q, k.dye(k.form(d), v))); return q; };
      if (ok) { neon(o, '#1fe98a', 24, .9); neon(o, '#46ffa0', 9, .9); k.put(o, k.dye(k.form(2.6), '#02190f'), 0, 0, .94); k.put(o, tube([[.5, '#19c877'], [-.5, '#46ffa0'], [-1.1, '#a4ffd2'], [-1.8, '#f2fff9']])); return o; }
      const half = (q, l) => { q.save(); q.globalCompositeOperation = 'destination-in'; q.fillStyle = '#000'; l ? q.fillRect(0, 0, W * .5, H) : q.fillRect(W * .5, 0, W, H); q.restore(); return q; }, g = k.cv(); neon(g, '#d8281f', 13, .75); k.put(o, half(g, 1)); k.put(o, k.dye(k.form(1.9), '#0d0304'), 0, 0, .95);
      k.put(o, half(tube([[.5, '#b32620'], [-.5, '#f04a3e'], [-1.4, '#ff8a78']]), 1)); const d = tube([[.5, '#7c2c2b'], [-.5, '#cd6660'], [-1.6, '#a04844']]); k.put(d, k.edge(0, .6, 1, '#f3b3aa'), 0, 0, .75); k.put(o, half(d, 0)); return o; }
  };
  /* 画坏了就留着原来那行字，不能没有字 */
  const put = (b, look, ok, light) => { if (!ART[look]) return; try { const c = getComputedStyle(b), px = parseFloat(c.fontSize), k = kit(b.textContent, `${c.fontWeight} ${px}px ${c.fontFamily}`, px, parseFloat(c.letterSpacing) || 0), u = ART[look](k, ok, light).canvas.toDataURL(); b.style.setProperty('--art', `url(${u})`); b.style.setProperty('--aw', k.W + 'px'); b.style.setProperty('--ah', k.H + 'px'); b.classList.add('art'); } catch (e) { console.warn(e); } };
  return {put, ART};
})();
