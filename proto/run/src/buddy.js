/* 阿蓬看着你做题。做题时它不在场；有了结果才来，对和错是两种来法：
   一次答对：从右边跑进来，站上「继续」，接住那颗星，跳两下。试过才对：走进来，站着点点头。
   答错：从底下探出半个身子，垂着头，过一会儿自己缩回去；同一道题再错，它留下来，点它就给提示；只剩一颗心，换一句话。
   收起来的阿蓬不会自己出来。
   每种题在 kinds/<id>/pet.js 里微调，不写就用这里的：
   BUDDY.set('match', {ok:[句], ok2:[句], bad:[句], wait:{ok:秒, bad:秒}, spot(x){return {right, bottom}}, onok(p, x, first), onbad(p, x, 第几次错)}) */
const BUDDY = (() => {
  const OK2 = ['这下对了。', '对，就是这个。'], ONE = '只剩一颗心了，慢慢来。'; let bt = 0, out = 0, n = 0, m = 0, m2 = 0, last = null;
  const X = () => JN.X && JN.X(), P = () => { const p = PET.p; return p && p.el.isConnected && !p.el.classList.contains('is-tuck') ? p : null; }, cl = document.getElementById('ph').classList;
  const K = {}, set = (id, o) => { K[id] = {...K[id], ...o}; }, cfg = x => K[x.kind.id] || K[x.kind.of] || {}, pick = (k, i) => { const a = cfg(X())[k] || (k === 'ok2' ? OK2 : PET.SAY[k]); return a[i % a.length]; };
  const gone = () => { clearTimeout(bt); clearTimeout(out); cl.remove('by-ok', 'by-bad', 'by-in', 'by-low'); const p = PET.p; if (p && p.el.isConnected) { p.el.classList.remove('is-low'); p.el.querySelector('.pt__bub').classList.remove('on'); p.act = null; } };
  const enter = (p, k) => { clearTimeout(bt); clearTimeout(out); cl.remove('by-ok', 'by-bad', 'by-in'); p.el.style.transition = 'none'; cl.add(k); void p.el.offsetWidth; p.el.style.transition = ''; void p.el.offsetWidth; cl.add('by-in'); };
  const hop = (p, up) => DICE.still() || p.el.querySelector('canvas').animate([{transform: 'none'}, {transform: 'scale(1.08,.9)', offset: .16}, {transform: `translateY(${-up}px) scale(.95,1.06)`, offset: .48}, {transform: 'scale(1.07,.92)', offset: .82}, {transform: 'none'}], {duration: 520, easing: 'ease-out'});
  function bad(v) {
    const p = P(), x = X(); if (!p || !x || v < 1) return; /* 一颗都不剩：摇球那一场里见 */ if (last !== x) { last = x; x._miss = 0; } x._miss++; const hint = x._miss > 1 && x.data.h && x.data.h.length && (x.st.hintLv || 0) < x.data.h.length;
    clearTimeout(bt); /* 连着错两下：只来一次，按后一下来，不然后一下的提示会被前一下挤掉 */
    bt = setTimeout(() => { if (X() !== x || x.ph !== 'play') return; const c = cfg(x), sp = c.spot && c.spot(x) || {}; ['right', 'bottom'].forEach(k => p.el.style.setProperty('--b' + k[0], sp[k] == null ? '' : sp[k] + 'px')); p.el.style.removeProperty('--by'); enter(p, 'by-bad'); p.a.set('sad', hint ? 7000 : 2800); const hold = hint ? 7000 : 2700; hint ? p.say(PET.SAY.hint, hold - 300, () => { x.root.querySelector('.jn-h').click(); p.a.set('sniff', 1500); clearTimeout(out); out = setTimeout(() => cl.remove('by-in'), 1300); }) : p.say(v === 1 ? ONE : pick('bad', n++), hold - 500); out = setTimeout(() => cl.remove('by-in'), hold); c.onbad && c.onbad(p, x, x._miss); }, DICE.still() ? 0 : (cfg(x).wait && cfg(x).wait.bad != null ? cfg(x).wait.bad : .52) * 1000);
  }
  /* 头顶在哪：看它这一格画出来的毛和角，不看图框，也不算举起来的手 */
  const eye = h('canvas', {width: 160, height: 340}).getContext('2d', {willReadFrequently: true}), head = cv => { eye.clearRect(0, 0, 160, 340); eye.drawImage(cv, -200, 0); const d = eye.getImageData(0, 0, 160, 340).data; let i = 3; while (i < d.length && d[i] < 100) i += 4; const r = JN.u.rect(cv); return {x: r.x + r.w / 2, y: r.y + (i < d.length ? (i / 640 | 0) / 560 : .33) * r.h}; };
  const GAP = 8, SIDE = 288, EDGE = 384, UP = 134, TALK = 110; /* 气泡离头顶；站在旁边时气泡最左、最右到哪；原大时，欢呼伸到最高、说话时头顶离脚多远（跳起来的另算） */
  /* 气泡每一帧都跟着头：底边离头顶 8，尾巴对着头；右边不够就往左伸 */
  function float(p, x, lo, top, ms) {
    const b = p.el.querySelector('.pt__bub'), end = performance.now() + ms; (function go(now) {
      if (X() !== x || !cl.contains('by-ok') || now > end) return; p.a.draw(now); /* 先画好这一格再量 */ const q = head(p.a.cv), e = JN.u.rect(p.el), by = +p.el.style.getPropertyValue('--by'), w = b.offsetWidth, H = b.offsetHeight, l = Math.max(lo, Math.min(q.x - w / 2, EDGE - w)), t = clamp(q.x - l, 16, w - 16), s = 1 / by, y = Math.max(top, q.y - GAP - H);
      b.style.setProperty('--t', t + 'px'); b.style.setProperty('--hx', (l - e.x) * s - t * (1 - s) + 'px'); b.style.setProperty('--hy', (y - e.y) * s - H * (1 - s) + 'px'); requestAnimationFrame(go);
    })(performance.now());
  }
  /* 正文（没有就是那张成品）到哪一行为止。按排版算，不量还在动的样子 */
  const floor = x => { const l = x.txt.lastElementChild; if (l) return Math.min(732, x.txt.offsetTop + l.offsetTop + l.offsetHeight); const v = x.out && (x.out.style.transform.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number); return v && v.length > 2 ? x.o.at.y + v[1] + x.o.at.h * v[2] : 560; };
  /* 站哪儿、多大：先站「继续」上面；放不下就站到它右边，气泡还在按钮上面；再放不下，气泡也收进右边那一条，断成两行 */
  function spot(p, x, t, first) {
    const b = p.el.querySelector('.pt__bub'), top = floor(x) + 3, fit = per => { b.textContent = WRAP(t, per); return b.offsetHeight + GAP; }, by = (foot, up, h) => (foot - top - h) / (first ? UP + up : TALK), go = (k, up, foot, lo) => ({by: k, up, foot, lo, top, t: b.textContent}), one = fit(WRAP.SAY);
    const a = by(748, 34, one); if (a >= .7) return go(Math.min(.92, a), 34, 0, 14); const c = Math.min(.7, by(748, 12, one)); if (c >= .62) return go(c, 12, 0, 14);
    const d = by(798, 8, one); if (d >= .54) return go(Math.min(.6, d), 8, 798, 14); const two = fit(5); return go(clamp(by(832, 8, two), .34, .54), 8, 832, SIDE);
  }
  function good(first) {
    const p = P(), x = X(); if (!p || !x) return; clearTimeout(bt); clearTimeout(out); p.el.querySelector('.pt__bub').classList.remove('on'); cl.remove('by-bad'); cl.add('by-ok');
    const s = spot(p, x, first ? pick('ok', m++) : pick('ok2', m2++), first), by = s.by, up = s.up, low = !!s.foot; cl.toggle('by-low', low); p.el.style.setProperty('--by', by.toFixed(3)); low && p.el.style.setProperty('--lb', (844 - s.foot - by * 8.2).toFixed(1) + 'px'); enter(p, 'by-ok'); p.el.classList.toggle('is-low', low); const still = DICE.still(), say = ms => { p.say(s.t, ms); float(p, x, s.lo, s.top, ms + 400); };
    p.a.set('walk', 700); bt = setTimeout(() => { if (X() !== x) return; if (first) { p.a.set('cheer', 2600); say(2600); hop(p, up); bt = setTimeout(() => X() === x && hop(p, up * .6), 620); } else { p.a.set('talk', 1700); say(2200); } cfg(x).onok && cfg(x).onok(p, x, first); }, still ? 0 : (cfg(x).wait && cfg(x).wait.ok != null ? cfg(x).wait.ok : .64) * 1000);
  }
  const _sa = statAdd; statAdd = function (k, d) { const v0 = ST()[k], q = _sa.apply(this, arguments); if (k === 'hp' && q < 0 && X()) { Promise.resolve().then(() => { if (PET.p) PET.p.wrong = S.wrong; }); bad(v0 + q); } return q; };
  const _w = JN.onwin; JN.onwin = () => { _w && _w(); const x = X(); if (x && x.kind.id !== 'story') good(!x.st._missed); };
  const _s = JN.onshut; JN.onshut = () => { gone(); _s && _s(); }; const _l = JN.leave; JN.leave = function () { gone(); return _l.apply(this, arguments); };
  return {bad, good, gone, set, hop};
})();
