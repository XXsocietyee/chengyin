/* 每个状态的假数据，给 scripts/dice-shot 用。只有这里的数字是编的 */
const PAL = { paper: 'yellow' };
const at = (n, more) => ({ look }) => ({ n, max: 5, pal: PAL[look] || 'default', ...more });
const host = 'position:absolute;left:40px;top:40px';
const S = (props, steps) => ({ component: true, host, props, steps });
module.exports = { scenes: {
  平时: S(at(4), [{ wait: 600 }, { shot: '平时' }]),
  扣一点: S(at(4), [{ wait: 300 }, { props: { n: 3 } }, { wait: 150 }, { shot: '扣一点中间' }, { wait: 600 }, { shot: '扣完' }]),
  只剩一: S(at(2), [{ wait: 300 }, { props: { n: 1 } }, { wait: 1390 }, { shot: '只剩 1' }]),
  加回来: S(at(2), [{ wait: 300 }, { props: { n: 3 } }, { wait: 160 }, { shot: '加回来中间' }, { wait: 600 }, { shot: '加完' }]),
  作者起的名字: S(at(4, { name: '保温储备' }), [{ wait: 600 }, { shot: '作者起的名字' }]),
} };
