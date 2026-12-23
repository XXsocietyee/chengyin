/* 连线里的阿蓬。一行一行对上时它不出来，只在没咬住和全部合上时出来。 */
(() => {
  const M = () => JN.test.match.G();
  BUDDY.set('match', {
    ok: ['一次就全认对了！', '我连缝都找不着了。', '我在边上使劲来着。'],
    ok2: ['这回咬紧了。', '我就说它们认识。'],
    bad: ['它俩好像不熟。', '没咬住，再来。', '我还以为要成了。'],
    wait: {ok: 1.5, bad: 1.7},
    /* 最下面一行字到屏幕底还剩多少：不够一颗头，就缩小了贴着底边 */
    spot() { const g = M(), n = g.S.find(s => s.slot === g.SN - 1).i + g.N, l = [g.F.l[n], g.SN === g.N ? g.F.l[g.N - 1] : []], y = ((g.SN - .5) * g.H + Math.max(l[0].length, l[1].length) * g.F.lh / 2) * g.sc + g.top + g.oy; PET.p.el.classList.toggle('mt-s', 844 - y < 46); return {right: 4, bottom: 0}; },
    /* 欢呼完，转过身去看一眼合好的那一整张 */
    onok(p, x, first) { if (!DICE.still()) setTimeout(() => JN.X() === x && x.ph === 'read' && p.a.set('walkq', 1300), first ? 2700 : 1800); }
  });

  /* 演示的手指：按住一条，拖到那一行，往左推到咬住。整张会为那行回复上下让，手指跟着它走 */
  const {drag, calm, alive, sl} = QUIZ;
  QUIZ.DO.match = async (ok, id) => {
    const G = M(), cv = G.x.live.querySelector('canvas'); if (!await calm(id, () => G.split && G.S.every(s => Math.abs(s.x - 17) < 4))) return; await sl(250);
    const push = async (s, k) => { const x = 300 + s.x, y0 = s.slot + .5, y1 = k + .5, P = []; [[x, y0], [x, y1], [x - 19, y1], [x - 34, y1]].forEach(([a, b], i) => Object.defineProperty(P, i, {get: () => [(a + G.ox - 195) * G.sc + 195, b * G.H * G.sc + G.top + G.oy]})); await drag(cv, P, 620 + 150 * Math.abs(k - s.slot), id); };
    const free = k => calm(id, () => !G.R[k].t, 4000);
    if (!ok) { const k = G.R.findIndex(r => !r.ok), s = G.S.find(s => !s.done && s.i !== k); if (s && await free(k)) await push(s, k); return; }
    for (let k = 0; k < G.N; k++) for (let n = 0; n < 3 && !G.R[k].ok; n++) { if (!await free(k)) return; await push(G.S.find(s => s.i === k), k); await calm(id, () => G.R[k].ok && G.R[k].said, 1500); if (!alive(id)) return; }
  };
})();
