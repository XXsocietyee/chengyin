/* 选择题里的阿蓬。三副样子（原来那版、街区、句号）共用：
   答错的那一项会退场，所以它说的是「少了一个」；心碎完了它才探头，低着身子，不碰最后一项、街角的起点和最底下那个圆。
   一次答对：等「继续」在脚下站稳，它也像句子一样被压扁一下，再弹起来。没有对错、怎么选都行的题，这几句也说得通。 */
BUDDY.set('choice', {
  ok: ['我也想选它！', '嘿，跟我想的一样。', '就是它，我刚要说。'],
  ok2: ['这回选稳了。', '绕了一圈，找着了。'],
  bad: ['它装得真像。', '我差点也信了。', '少一个，更好挑了。'],
  wait: {ok: 1.3, bad: 1.8},
  spot: x => ({right: x.kind.id === 'choice-dot' ? -22 : 4, bottom: -6}),
  onok(p, x, first) { const up = p.el.style.getPropertyValue('--by') > .7 ? 26 : 8; /* 回复长、站得小，就少跳一点 */ if (first && !DICE.still()) p.el.querySelector('canvas').animate([{transform: 'none'}, {transform: 'scale(1.2,.6)', offset: .2, easing: 'linear'}, {transform: 'scale(1.2,.6)', offset: .42, easing: 'ease-out'}, {transform: `translateY(${-up}px) scale(.94,1.08)`, offset: .7, easing: 'ease-in'}, {transform: 'none'}], {duration: 620}); }
});
/* 演示的手指：公用那根按整句的高度走，选项一多就多压掉一句，把对的压成错的。一句压扁以后还剩 11，只走让出来的那一截。 */
QUIZ.DO.choice = async (ok, id) => {
  const Q = JN.test.choice, G = Q.G(); if (!await QUIZ.calm(id, () => !G.busy && !G.intro)) return;
  const q = G.it, n = G.n, i = q.findIndex(o => !!o.o[1] === ok && o.fail < 1), cv = G.x.live.querySelector('canvas'), len = (a, b) => q.slice(a, b).reduce((s, o) => s + o.H - 11, 5); if (i < 0) return;
  if (i > 0) { const y = q[0].y0 + 14; await QUIZ.drag(cv, [[230, y], [230, y + len(0, i)]], 420 + 220 * i, id); } if (!QUIZ.alive(id)) return;
  if (i < n - 1) { const y = q[n - 1].y0 + q[n - 1].H - 14; await QUIZ.drag(cv, [[160, y], [160, y - len(i + 1, n)]], 420 + 220 * (n - 1 - i), id); }
  if (QUIZ.alive(id) && !G.busy && !G.dead) Q.auto(i);
};
