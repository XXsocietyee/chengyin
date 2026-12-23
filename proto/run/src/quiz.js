/* 每一种题都能直接打开玩。路线里有这种题就用路线自己的，没有就用这一份。
   「看答对 / 看答错」是一根看得见的手指，走的是玩家自己也会走的那条路，不是另放一段动画。 */
const QUIZ = (() => {
  const T = [['choice', '选择'], ['image', '选图'], ['spell', '选字'], ['order', '排序'], ['match', '连线'], ['sorting', '分类'], ['story', '剧情选择']], VAR = [['choice', '原来那版'], ['choice-dot', '句号']];
  const ch = n => 'assets/chapters/' + n + '.jpg', ex = i => JN.kinds.image.examples[i].data;
  /* 选图：五条路线各一道，用的是各自章节里的图 */
  const PIC = {'del440': 0, 'del464': 0, 'del488': 0,
    'del516': 0,
    'del745': 0};
  const base = k => k.replace(/-(block|dot)$/, '');
  /* 站到这道题前面，题马上开始 */
  function open(kind, look, gi, pal, mine) {
    BUDDY.gone(); HEAL.stop();
    const g = GAMES[gi], b = base(kind), own = S.stops.findIndex(s => s.n._jn && s.n._jn.k === kind), pic = b === 'image' && own < 0 && (PIC[g.id] || PIC['9914601'])(); let i = -1, d = pic;
    if (mine) { d = mine; i = own >= 0 ? own : 1; } else if (!d) { i = own >= 0 ? own : S.stops.findIndex(s => s.n._jn && base(s.n._jn.k) === b); d = i >= 0 ? S.stops[i].n._jn : (JN.kinds[b].examples[0] || {}).data; }
    if (i < 0) i = pic ? Math.min(pic.at || 2, S.stops.length - 1) : 1; JN.reset(look, pal || null, gi, i, {...d, k: kind}); S.run = {start: {n: 15, ok: true, v: {hp: 5, sta: 8, luck: 2}}}; Object.assign(ST(), {hp: 5, sta: 8, luck: 2}); S.opened = true; paintStats(); RUN.now = 1; JN.start(); RUN.now = 0;
  }

  /* ---------- 手指 ---------- */
  let run = 0; const sl = ms => new Promise(r => setTimeout(r, ms)), io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const alive = id => id === run && JN.X();
  function finger() { let f = ph().querySelector('.qz-f'); if (!f) { f = h('i', {class: 'qz-f', 'aria-hidden': 'true'}); ph().append(f); } return f; }
  const ev = (el, t, p) => { const r = ph().getBoundingClientRect(), k = r.width / ph().offsetWidth; el.setPointerCapture = () => {}; el.releasePointerCapture = () => {}; el.dispatchEvent(new PointerEvent('pointer' + t, {pointerId: 91, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: t === 'up' ? 0 : 1, clientX: r.left + p[0] * k, clientY: r.top + p[1] * k})); };
  /* 沿着一串点走，ms 是整段的时间 */
  async function drag(el, P, ms, id) { const f = finger(), at = p => { f.style.translate = p[0] + 'px ' + p[1] + 'px'; }, L = [0]; for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); at(P[0]); f.classList.add('on'); await sl(140); if (!alive(id)) return f.classList.remove('on'); f.classList.add('dn'); ev(el, 'down', P[0]); const t0 = performance.now(), n = L.length - 1; let p = P[0];
    for (;;) { await new Promise(r => requestAnimationFrame(r)); if (!alive(id)) break; const u = Math.min(1, (performance.now() - t0) / ms), s = io(u) * L[n]; let i = 1; while (i < n && L[i] < s) i++; const a = P[i - 1], b = P[i], k = L[i] > L[i - 1] ? (s - L[i - 1]) / (L[i] - L[i - 1]) : 1; p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; at(p); ev(el, 'move', p); if (u >= 1) break; }
    await sl(60); ev(el, 'up', p); f.classList.remove('dn', 'on'); }
  const calm = async (id, f, ms = 6000) => { const t = performance.now(); while (alive(id) && !f() && performance.now() - t < ms) await sl(60); return alive(id); };

  const DO = {
    async choice(ok, id) { const Q = JN.test.choice, G = Q.G(); if (!await calm(id, () => !G.busy && !G.intro)) return; const i = G.it.findIndex(q => !!q.o[1] === ok && q.fail < 1), n = G.n, q = G.it, cv = G.x.live.querySelector('canvas'); if (i < 0) return;
      const len = (a, b) => { let d = 36; for (let j = a; j < b; j++) d += q[j].H; return d; }; if (i > 0) { const y = q[0].y0 + 14; await drag(cv, [[230, y], [230, y + len(0, i)]], 420 + 220 * i, id); } if (!alive(id)) return; if (i < n - 1) { const y = q[n - 1].y0 + q[n - 1].H - 14; await drag(cv, [[160, y], [160, y - len(i + 1, n)]], 420 + 220 * (n - 1 - i), id); } if (alive(id) && !G.busy && !G.dead) Q.auto(i); },
    async image(ok, id) { const K = JN.kinds.image._; if (!await calm(id, () => K.G() && K.G().ph === 'play', 9000)) return; const G = K.G(), a = G.x.data.a, i = ok ? a : (a + 1) % G.n; await drag(G.cv.isConnected ? G.cv : G.x.live.querySelector('canvas'), K.path(G, i, 60).map(p => [p[0], p[1]]), 1300, id); },
    async spell(ok, id) { const Q = JN.test.spell, G = Q.G(), cv = G.x.live.querySelector('canvas'); await sl(300); if (!alive(id)) return; const need = G.vs.map(v => G.x.data.text[v.i]), bad = G.bl.find(b => !b.v && !need.includes(b.t)); G.vs.forEach((v, i) => { v.ch && Q.take(i); }); for (let i = 0; i < need.length; i++) { Q.put(!ok && i === need.length - 1 && bad ? bad.t : need[i], i); await sl(260); if (!alive(id)) return; }
      const r = JN.u.rect(cv), k = r.w / cv.width, P = []; G.vs.forEach(v => { const x0 = r.x + v.x * k, y0 = r.y + v.y * k, w = G.cw * k, e = G.ch * k, n = 6; for (let j = 0; j <= n; j++) P.push([x0 + w * (j % 2 ? .97 : .03), y0 + e * (.04 + .92 * j / n)]); }); await drag(cv, P, 1100 * G.vs.length, id); if (!alive(id) || G.won) return; await sl(500); if (alive(id) && !G.said && !G.won) for (let i = 0; i < need.length; i++) Q.scrub(i); },
    async order(ok, id) { if (!await calm(id, () => JN._od.G() && JN._od.G().ph === 'play')) return; const G = JN._od.G(); if (ok) for (let k = 0; k < G.n; k++) { const s = G.s.find(s => s.i === k); if (s.slot === k) continue; const y = G.top + G.h * (s.slot + .5); await drag(G.can, [[250, y], [258, y - G.h * (s.slot - k)]], 460, id); if (!alive(id)) return; await sl(240); }
      else if (G.s.every(s => s.slot === s.i)) { const y = G.top + G.h * .5; await drag(G.can, [[250, y], [258, y + G.h]], 460, id); await sl(240); } if (!alive(id)) return; await sl(260); const t = G.tool; await drag(G.can, [[t.x, t.y - 8], [t.x, G.end + 30]], 1500, id); },
    async match(ok, id) { const Q = JN.test.match, G = Q.G(), cv = G.x.live.querySelector('canvas'); await sl(500); const px = (x, y) => [(x + G.ox - 195) * G.sc + 195, y * G.sc + G.top + G.oy];
      const mv = async (s, k) => { const y0 = (s.slot + .5) * G.H, y1 = (k + .5) * G.H, x = 300; await drag(cv, s.slot === k ? [px(x + s.x, y1), px(x + s.x - 40, y1)] : [px(x + s.x, y0), px(x + s.x, y1)], 560, id); await sl(260); if (alive(id) && !G.fin && !s.on && !s.done) Q.go(G.S.indexOf(s), k); };
      if (!ok) { const k = G.R.findIndex(r => !r.ok), s = G.S.find(s => !s.done && s.i !== k); return s && mv(s, k); } for (let k = 0; k < G.N; k++) { if (!alive(id)) return; if (G.R[k].ok) continue; const s = G.S.find(s => s.i === k); if (!await calm(id, () => !G.R[k].t || G.R[k].off, 3000)) return; await mv(s, k); if (!await calm(id, () => G.R[k].ok && G.R[k].said, 3500)) return; } },
    async sorting(ok, id) { const Q = JN.test.sorting, G = Q.G(); await sl(500); if (!alive(id)) return; let V = Q.right(); if (!ok) V = Q.wrong(Math.max(G.lock, V.length - 1)); Q.draw(V, Math.max(1, G.lock)); for (let n = G.lock + 1; n <= V.length; n++) { if (!alive(id)) return; Q.draw(V, n); await sl(200); } const rd = G.round; for (let i = 0; i < 160 && alive(id) && G.ph === 'pull' && G.round === rd; i++) { Q.pull(8); await sl(16); } if (ok && await calm(id, () => G.round !== rd || JN.X().ph === 'read', 3500) && JN.X().ph === 'play') { await calm(id, () => G.ph === 'draw', 3000); return DO.sorting(ok, id); } },
    async story(ok, id) { const z = JN.story.z(); if (!await calm(id, () => z.st === 'go')) return; const r = z.m.o[0]; for (const l of r.lines) { if (!alive(id) || z.st !== 'go') return; await drag(z.pad, [[l.x + 4, l.y + r.lh / 2], [l.x + l.w + 6, l.y + r.lh / 2]], Math.max(500, l.w * 4.2), id); } }
  };
  async function play(ok) { const id = ++run, t = performance.now(); while (id === run && !JN.X() && performance.now() - t < 5000) await sl(40); const x = JN.X(); if (id !== run || !x) return; x._auto = 1; if (!await calm(id, () => JN.X().ph === 'play', 6000)) return; const b = base(x.kind.id); if (x.kind.id !== b) { await sl(250); return alive(id) && x.kind.demo(ok); } return DO[b](ok, id); }
  const stop = () => { run++; document.querySelectorAll('.qz-f').forEach(e => e.remove()); };
  /* 自己的手一碰，手指就让开 */
  document.addEventListener('pointerdown', e => { if (e.isTrusted && e.target.closest('#ph')) stop(); }, true);
  return {T, VAR, base, open, play, stop, DO, drag, calm, alive, sl};
})();
