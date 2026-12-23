/* 选图里的阿蓬。
   答错：等那一圈自己坏完再来，只在图底下那条空里露头，图底下空得多就多露一点，不压图。
   一次答对：你画了一圈，它也原地转一圈，方向跟你画的一样。 */
(() => {
  const K = () => JN.kinds.image._.G(), TURN = ['walkf', 'walk', 'walks', 'walkq', 'walkb', 'walkq', 'walks', 'walk', 'walkf'], STEP = 105;
  /* 转身的图没到齐就不转 */
  const ready = () => TURN.every(k => { const i = PET.sheet(k); return i.complete && i.naturalWidth; });
  const spin = (p, x) => {
    if (JN.X() !== x || !ph().classList.contains('by-ok') || !ready()) return;
    const Q = K().Q, cw = Q.reduce((s, a, i) => { const b = Q[(i + 1) % Q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0, n = TURN.length;
    /* 只有半圈的图，另外半圈左右翻过来；在背对着的那一格翻，正脸不翻 */
    p.el.querySelector('canvas').animate(cw ? [{scale: '1 1'}, {scale: '-1 1'}] : [{scale: '-1 1'}, {scale: '1 1'}], {delay: STEP, duration: (n - 2) * STEP, easing: 'steps(2, jump-none)'});
    TURN.forEach((k, i) => setTimeout(() => JN.X() === x && p.a.set(k, i < n - 1 ? 400 : STEP), i * STEP));
  };
  BUDDY.set('image', {
    ok: ['你眼睛真尖。', '我也是看的这张！', '圈得真圆。'],
    ok2: ['嗯，就是它。', '我就说再看看嘛。'],
    bad: ['我也看花眼了。', '凑近点，再瞧瞧。', '我刚也盯着它看。'],
    wait: {bad: 1.7},
    /* 图底下空多少就露多少，--bb 是比最少那一截多露的 */
    spot() { const G = K(), low = G && G.R ? Math.max(...G.R.map(r => r.y + r.h)) : 806; return {right: 8, bottom: clamp((806 - low) / .72, 0, 50)}; },
    /* 一直垂着头到缩回去为止，半路站直了角会顶到图。
       它还垂着头，这边已经圈对了：马上缩回去，别在答对的时候难过 */
    onbad(p) { p.a.set('sad', p.act ? 7700 : 3400); const c = ph().classList, see = () => { if (!c.contains('by-bad') || !c.contains('by-in')) return; const G = K(); if (G && G.ph === 'win') return c.remove('by-in'); setTimeout(see, 60); }; see(); },
    onok(p, x, first) { if (first && !DICE.still()) { ready(); setTimeout(spin, 1250, p, x); } }
  });
})();
