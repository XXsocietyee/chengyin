/* 剧情选择里的阿蓬：没有对错，它就不欢呼、不说话。
   最后一句写完、字都显出来以后，它慢慢走进来，低头闻闻刚写的字，坐在旁边陪你看完。没地方站就不来。 */
(() => {
  const SLOW = 1150, TALL = 112, WIDE = 114, cl = document.getElementById('ph').classList, X = () => JN.X && JN.X(); let t1 = 0, t2 = 0;
  /* 写好的那张最后停在哪：读终点，不量半路，慢手机上它可能还在滑 */
  const end = x => { const v = x.out.style.transform.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number), a = x.o.at; return {x: a.x + v[0], y: a.y + v[1], m: v[2]}; };
  /* 结局页常常排满了字。每一行字、「继续」的上沿都能当地面，找右边头顶最空的一块；要读的字（结局、写过的句子）都算挡着（写过的四周多留 6，末世的石膏片比字大一圈），没写的那几句已经退掉了，不算 */
  function floor(x) {
    const P = document.getElementById('ph').getBoundingClientRect(), k = 390 / P.width, r = document.createRange(), L = []; [...x.txt.children].forEach(e => { r.selectNodeContents(e); for (const q of r.getClientRects()) if (q.width > 1) L.push([(q.left - P.left) * k, (q.right - P.left) * k, (q.top - P.top) * k, (q.bottom - P.top) * k]); });
    const z = JN.story.z(), o = x.out && end(x), m = o ? o.m : 1; if (o && z) z.runs.forEach(q => q.s >= q.L && q.lines.forEach(l => L.push([o.x + l.x * m - 6, o.x + (l.x + l.w) * m + 6, o.y + (l.y - z.top) * m - 6, o.y + (l.y + q.lh - z.top) * m + 6])));
    const G = [748, ...L.filter(l => l[1] > 300).map(l => l[2] + 3)]; let best = null;
    G.forEach(y => { for (let by = .86; by >= .5; by -= .04) if (y - TALL * by > 100 && !L.some(l => l[1] > 368 - WIDE * by && l[3] > y - TALL * by && l[2] < y - 4)) { if (!best || by > best.by + .01) best = {y, by}; break; } });
    return best;
  }
  function come(x) {
    const p = PET.p; if (X() !== x || x.ph !== 'read' || !p || !p.el.isConnected || p.el.classList.contains('is-tuck')) return;
    const f = floor(x); if (!f) return; const e = p.el, still = DICE.still();
    e.style.setProperty('--by', f.by.toFixed(2)); e.style.setProperty('--sb', 844 - f.y + 'px'); cl.remove('by-in'); e.style.transition = 'none'; cl.add('by-ok'); void e.offsetWidth; e.style.transition = ''; void e.offsetWidth; cl.add('by-in');
    if (still) return p.a.set('idle'); p.a.set('walk', SLOW + 80); t2 = setTimeout(() => X() === x && p.a.set('sniff', 1600), SLOW);
  }
  const w = JN.onwin; JN.onwin = () => { w && w(); const x = X(); if (!x || x.kind.id !== 'story') return; clearTimeout(t1); clearTimeout(t2); t1 = setTimeout(come, DICE.still() ? 0 : 1050 + 280 * Math.max(0, x.txt.children.length - 1), x); };
  /* 演示的手指：一句一句写到结局，不回头 */
  QUIZ.DO.story = async (ok, id) => {
    const seen = new Set(); while (QUIZ.alive(id) && JN.X().ph === 'play') {
      const z = JN.story.z(); if (!await QUIZ.calm(id, () => z.st === 'go' || JN.X().ph !== 'play') || z.st !== 'go') return;
      const r = z.m.o.find(o => !seen.has(o.to)) || z.m.o[0], m = z.m; seen.add(r.to);
      for (const l of r.lines) { if (!QUIZ.alive(id) || z.st !== 'go' || z.m !== m) break; await QUIZ.drag(z.pad, [[l.x + 4, l.y + r.lh / 2], [l.x + l.w + 6, l.y + r.lh / 2]], Math.max(500, l.w * 4.2), id); }
      if (!await QUIZ.calm(id, () => z.m !== m || JN.X().ph !== 'play')) return;
    }
  };
})();
