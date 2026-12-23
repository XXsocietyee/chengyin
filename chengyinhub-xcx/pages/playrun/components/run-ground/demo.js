/* 每个状态的假数据：四种地 × 五种配色 × 三种镜头，宠物站在 near 0.3 / 0.6 / 1。props 传给组件，call 是显示后依次调的方法。 */
const { LOOKS, PALS } = require('./themes.js');
const S = {}, NEAR = [.3, .6, 1];
LOOKS.forEach(look => PALS.forEach(pal => ['duel', 'free', 'arrive'].forEach(mode => NEAR.forEach(near => { S[[look, pal, mode, near].join('-')] = { props: { show: true, look, pal, mode, data: { pos: { x: 0, near } } }, call: [] }; }))));
LOOKS.forEach(look => {
  const p = mode => ({ show: true, look, pal: 'default', mode });
  S[look + '-say'] = { props: p('duel'), call: [['say', '这回，我可不让你。', { ms: 0 }]] };
  S[look + '-long'] = { props: p('free'), call: [['say', '绕了一大圈，又绕了一小圈，总算在柜子底下找着了。', { ms: 0 }]] };
  S[look + '-shade'] = { props: p('duel'), call: [['shade', { dark: .6, rim: .8, color: '#ffd257' }]] }; /* ds-ok 画布里的装饰色，照原型 */
  S[look + '-road'] = { props: p('free'), call: [['road', 20]] };
  S[look + '-walk'] = { props: p('free'), call: [['to', { x: -.6, near: .4 }]] };
  S[look + '-ripple'] = { props: p('duel'), call: [['ripple', { x: 0, near: .9, v: 1 }]] };
  S[look + '-reduced'] = { props: { ...p('free'), reduced: true }, call: [['road', 20], ['to', { x: .4, near: .6 }]] };
});
module.exports = { states: S };
