/* 字和控件的颜色。宠物模式踩的是四种实地，只跟主题走、不跟配色走（run-ground/themes.js 的 LAND 也是），
   所以这里不能用故事页那一套：纸本的故事页是深底浅字，纸地上要深字。取自原型 play3d.js 的 GROUND.ink。 */
const { lookOf } = require('../../core/look.js');
const INK = {
  paper: { sky: '#d3be93', bg: '#EADDBF', ink: '#2A1E12', popc: '#C8AB80', ctl: '#EFE4CC', acc: '#8E2A1E', main: '#8E2A1E', on: '#EADDBF', face: '#2a1d12', lit: '#ae3826' },
  cyber: { sky: '#0c0f15', bg: '#0c0f15', ink: '#EEF2F8', popc: '#2B313D', ctl: '#252B36', acc: '#A5CDF8', main: '#A5CDF8', on: '#10141C', face: '#f5f7fb', lit: '#ff6cc3' },
  survival: { sky: '#6f88a3', bg: '#5f7892', ink: '#FFFFFF', popc: '#34434F', ctl: '#3C4D5C', acc: '#F2A65A', pip: '#1d2b3a', main: '#F2F5F4', on: '#10141C', face: '#17263b', lit: '#d3591b' },
  stardust: { sky: '#04050b', bg: '#04050b', ink: '#F2F2F0', popc: '#23252F', ctl: '#1D1F29', acc: '#E9E2D0', main: '#F2F2F0', on: '#10141C', face: '#f6f3e6', lit: '#ffd27a' }
};
const ink = look => INK[lookOf(look)];
/* 同名的 --pr-* 只在这一屏里改写；--main、--on 是主按钮的底和字 */
/* 进度条的底：同一个墨色，淡到两成多 */
const faint = (c, a) => 'rgba(' + [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join() + ',' + a + ')';
/* back：站在场景图上时，图露出来以前先是它的平均色 */
const vars = (look, back) => { const c = ink(look); return 'background:' + (back ? 'rgb(' + back.join() + ')' : c.sky) + ';' + ['sky', 'bg', 'ink', 'popc', 'ctl', 'acc'].map(k => '--pr-' + k + ':' + c[k]).join(';') + ';--pip:' + (c.pip || c.ink) + ';--bar:' + faint(c.pip || c.ink, c.pip ? .2 : .22) + ';--main:' + c.main + ';--on:' + c.on; };
module.exports = { ink, vars };
