/* 每个状态的假数据。props 传给组件，call 是显示后依次调的方法 [名字, ...参数]。 */
const LAMP = '#ffd257';
const { CLIP } = require('./clips.js');
const { PETS } = require('./pets.js');
const LONG = '绕了一大圈，又绕了一小圈，总算找着了。';
const S = {};
Object.keys(CLIP).forEach(k => { S['corner-' + k] = { props: { mode: 'corner' }, call: [['act', k]] }; });
Object.keys(PETS).forEach(k => { S['pet-' + k] = { props: { mode: 'corner', pet: k }, call: [['say', '我叫{pet}。']] }; });
Object.assign(S, {
  'corner-enter': { props: { mode: 'corner' }, call: [['enter', { from: 'right' }]] },
  'corner-leave': { props: { mode: 'corner' }, call: [['leave', { to: 'right' }]] },
  'corner-tuck': { props: { mode: 'corner', data: { tucked: true } }, call: [] },
  'corner-to': { props: { mode: 'corner' }, call: [['to', { x: -.6, near: .7 }]] },
  'corner-long': { props: { mode: 'corner' }, call: [['say', LONG, { ms: 6000 }]] },
  'corner-tap': { props: { mode: 'corner' }, call: [['say', '我闻到一条线索', { ms: 6000, tap: true }]] },
  'corner-put': { props: { mode: 'corner' }, call: [['put', { x: 0, near: .8 }]] },
  'corner-shade': { props: { mode: 'corner' }, call: [['shade', { dark: .6, rim: .8, color: LAMP }]] },
  'quiz-first': { props: { mode: 'quiz' }, call: [['good', { first: true }]] },
  'quiz-again': { props: { mode: 'quiz' }, call: [['good', { first: false }]] },
  'quiz-low': { props: { mode: 'quiz' }, call: [['good', { first: true, by: .5 }]] },
  'quiz-bad': { props: { mode: 'quiz' }, call: [['bad', { nth: 1, hp: 3 }]] },
  'quiz-one': { props: { mode: 'quiz' }, call: [['bad', { nth: 1, hp: 1 }]] },
  'quiz-hint': { props: { mode: 'quiz' }, call: [['bad', { nth: 2, hp: 2, hint: true }]] },
  'quiz-left': { props: { mode: 'quiz' }, call: [['bad', { nth: 1, hp: 3, right: 272, line: '有谁站错队了。' }]] },
  'quiz-long': { props: { mode: 'quiz' }, call: [['good', { first: true, line: LONG }]] }
});
Object.keys(S).filter(k => /^quiz|enter|to$/.test(k)).forEach(k => { S[k + '-reduced'] = { props: { ...S[k].props, reduced: true }, call: S[k].call }; });
module.exports = { states: S, LONG };
