'use strict';
// 真外壳 + 真分类题走一遍，只点读屏按钮，判题走 fake-judge。组件并进公共分支、跑过 m5-0 的 wire.js 和 gen.js 以后才能用：
//   node chengyinhub-xcx/scripts/dice-shot/shot.js chengyinhub-xcx/tests/playrun/m5-5/shell --out /tmp/a
const { open, KITS } = require('../../m5-0/stage.js');

function mount(env) {
  const P = open(env, { name: 'sorting' });
  const key = KITS.sorting.answer.placement;
  const kid = () => P.kid();
  const G = () => kid()._e.model.G;
  const put = (bad) => G().L.rows.forEach((r, i) => {
    const mine = key[r.id] === KITS.sorting.answer.cats[G().round];
    const left = i === bad ? !mine : mine;
    if (!r.side) P.tapAt(i + 1);
    if ((G().L.rows[i].side > 0) !== left) P.tapAt(i + 1);
  });
  const go = () => P.tapAt(0);
  // 软件显卡很慢：浏览器要出图时才真画
  P.at(120, () => {
    const { view, model } = kid()._e;
    const real = view.paint;
    let asked = 0;
    view.paint = () => { if (!asked) asked = window.requestAnimationFrame(() => { asked = 0; real(model.G); }); };
  });
  P.at(900, () => put(1));
  P.at(1500, go);
  P.at(1900, () => P.judge());
  P.at(6000, () => put(-1));
  P.at(6500, go);
  P.at(6800, () => P.judge());
  P.at(11000, () => put(-1));
  P.at(11500, go);
  P.at(11800, () => P.judge());
  P.at(12200, () => { if (P.acts[P.acts.length - 1].type === 'kitaction' && !P.kit.passed) P.judge(); });
  env.root.P = P;
  return P;
}
module.exports = { scenes: { walk: { at: [700, 1800, 4600, 9600, 17500], mount } } };
