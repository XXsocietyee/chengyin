/* 排序里的阿蓬。捋完的工具掉在右下角，等着被拿起来再捋一遍，所以答错时它从左下角探头，气泡朝右。
   几条排得太满、底下没剩多少地方时，只露一点头，不说话，免得挡住最后一条。 */
(() => {
  const G = () => JN._od.G(), low = g => 844 - (g.top + g.H + 7 * (g.n - 1)), /* 缝全开时，最后一条下面还剩多高 */ tight = g => low(g) < 70;
  BUDDY.set('order', {
    ok: ['一条缝都没有！', '顺了顺了！', '我早就看出来了。'],
    ok2: ['这回接上了。', '排着排着就顺了。'],
    bad: ['有谁站错队了。', '好像漏风了。', '别急，再捋捋。'],
    /* 答错：缝裂开、心碎完再出来。一次答对：先走过来站好，等星星落进那一排再欢呼 */
    wait: {bad: 1.75, get ok() { return JN.X().st._missed ? .8 : 1.8; }},
    spot() { const g = G(); if (!g) return {}; document.getElementById('ph').classList.toggle('od-tight', tight(g)); return {right: 272, bottom: tight(g) ? Math.min(0, 844 - (g.top + g.H + (g.sag || 0)) - (DICE.still() ? 58 : 46)) : 0}; },
    /* 工具被拿回去再捋，它就不垂头了，抬起来看着 */
    onbad(p, x, n) { const g = G(), old = x.root.querySelector('.od-tip'); old && old.remove();
      if (g && tight(g) && n > 1 && x.data.h && (x.st.hintLv || 0) < x.data.h.length) { const b = h('button', {class: 'od-tip', text: PET.SAY.hint, onclick: () => { b.remove(); x.root.querySelector('.jn-h').click(); }}); x.root.append(b); if (!DICE.still()) b.animate([{opacity: 0, transform: 'translateX(-10px) scale(.9)'}, {opacity: 1, transform: 'none'}], {duration: 260, easing: 'ease-out'}); setTimeout(() => b.remove(), 7000); }
      if (!g || !g.over || tight(g)) return; const t = setInterval(() => { if (G() !== g || x.ph !== 'play' || p.a.state !== 'sad') return clearInterval(t); if (!g.over) { clearInterval(t); p.a.set('idle', 1500); } }, 100); }
  });
})();
