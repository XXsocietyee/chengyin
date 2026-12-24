/* 字和控件的颜色。宠物模式踩的是四种实地，只跟主题走、不跟配色走（run-ground/themes.js 的 LAND 也是），
   所以这里不能用故事页那一套：纸本的故事页是深底浅字，纸地上要深字。取自原型 play3d.js 的 GROUND.ink。 */
const { lookOf } = require('../../core/look.js');
const INK = {
  paper: { sky: '#d3be93', bg: '#EADDBF', ink: '#2A1E12', popc: '#C8AB80', ctl: '#EFE4CC', acc: '#8E2A1E', main: '#8E2A1E', on: '#EADDBF' },
  cyber: { sky: '#0c0f15', bg: '#0c0f15', ink: '#EEF2F8', popc: '#2B313D', ctl: '#252B36', acc: '#A5CDF8', main: '#A5CDF8', on: '#10141C' },
  survival: { sky: '#6f88a3', bg: '#5f7892', ink: '#FFFFFF', popc: '#34434F', ctl: '#3C4D5C', acc: '#F2A65A', pip: '#1d2b3a', main: '#F2F5F4', on: '#10141C' },
  stardust: { sky: '#04050b', bg: '#04050b', ink: '#F2F2F0', popc: '#23252F', ctl: '#1D1F29', acc: '#E9E2D0', main: '#F2F2F0', on: '#10141C' }
};
const ink = look => INK[lookOf(look)];
/* 同名的 --pr-* 只在这一屏里改写；--main、--on 是主按钮的底和字 */
const vars = look => { const c = ink(look); return 'background:' + c.sky + ';' + ['bg', 'ink', 'popc', 'ctl', 'acc'].map(k => '--pr-' + k + ':' + c[k]).join(';') + ';--pip:' + (c.pip || c.ink) + ';--main:' + c.main + ';--on:' + c.on; };
module.exports = { ink, vars };
