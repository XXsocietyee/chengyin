/* 分类里的阿蓬。这道题是「划一条线，再用手拉成两半」：有一句分错，两半就拽不开。
   它唯一多做的一件事：答错探出头来，也帮着拽两下，没拽动。 */
(() => {
  const g = () => JN.test.sorting.G();
  BUDDY.set('sorting', {
    ok: ['我就说能分开。', '一拉就开，痛快！', '哇，好利索。'],
    ok2: ['这回松手了。', '你看，拉开了吧。'],
    bad: ['我也拽不动……', '嘿哟！还粘着呢。', '咦，拉不开。'],
    wait: {ok: 1.5, bad: 1.75}, /* 对：星星落回去再欢呼。错：线退完、心碎完再探头 */
    /* 题下面有空就多探一点，没空就只露个头，不碰最后一句 */
    spot() { return {right: 4, bottom: Math.round(clamp(794 - g().L.bot, 0, 40))}; },
    onbad(p) { if (DICE.still() || ST().hp < 2 || p.el.querySelector('.is-act')) return; const v = [0, 9, 1, 11, -3, 0]; p.el.querySelector('canvas').animate(v.map(x => ({transform: `translateX(${x}px) rotate(${x * .5}deg)`})), {duration: 900, delay: 420, easing: 'ease-in-out'}); }
  });

  /* 看答对 / 看答错：手指从线头划到底，再按住往外拉。线画到一半也接得上：先退回去，再往下走 */
  QUIZ.DO.sorting = async (ok, id) => {
    const Q = JN.test.sorting, {drag, calm, alive, sl} = QUIZ; await sl(400);
    for (let turn = 0; turn < 12; turn++) {
      if (!await calm(id, () => g() && (g().ph === 'draw' || g().ph === 'pull') && JN.X().ph === 'play')) return;
      const G = g(), R = G.L.rows, n = R.length, cv = G.x.live.querySelector('.so-c'), V = ok ? Q.right() : Q.wrong(Math.max(G.lock, n - 1)), miss = S.wrong, rd = G.round;
      if (G.ph === 'draw' || (G.k <= .01 && R.some((r, i) => r.side !== V[i]))) {
        const y = G.lock ? R[G.lock - 1].y1 + 9 : G.L.top + G.L.hh, P = [[G.tip[0], Math.min(G.tip[1], G.L.bot)]]; if (P[0][1] > y + 8) P.push([G.tip[0], y]);
        for (let i = G.lock; i < n; i++) { const r = R[i], half = r.w / 2, m = Math.min(62, 154 - half), x = r.cx + V[i] * clamp(half - m + 25, 56, 155); P.push([x, r.y0 - 9], [x, r.y1 + 6]); }
        P.push([P[P.length - 1][0], R[n - 1].y1 + 22]); await drag(cv, P, 500 + 380 * (n - G.lock), id); if (!alive(id)) return; await sl(260);
        for (let i = G.lock; i < n && G.full; i++) if (R[i].side !== V[i]) { const c = [R[i].cx + R[i].off, (R[i].y0 + R[i].y1) / 2]; await drag(cv, [c, c], 60, id); if (!alive(id)) return; await sl(200); }
      }
      if (!alive(id) || G.ph !== 'pull') continue;
      const far = 32 * (n + 1 - G.k) + 40, y0 = G.L.top + 40; await drag(cv, [[212, y0], [372, y0 + Math.sqrt(Math.max(0, far * far - 25600))]], 1300, id);
      if (!await calm(id, () => S.wrong > miss || g().round !== rd || JN.X().ph === 'read', 3500) || JN.X().ph === 'read' || (!ok && S.wrong > miss)) return;
    }
  };
})();
