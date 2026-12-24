/* 字和控件的颜色，取自原型 play3d.js 的 GROUND.ink，跟主题走。纸本默认色的场景图是深底、星尘白的是浅底，照那一套的字会糊进地里，这两色各反过来。 */
const { lookOf, palOf } = require('../../core/look.js');
const INK = {
  paper: { sky: '#d3be93', bg: '#EADDBF', ink: '#2A1E12', popc: '#C8AB80', ctl: '#EFE4CC', acc: '#8E2A1E', main: '#8E2A1E', on: '#EADDBF', face: '#2a1d12', lit: '#ae3826' },
  cyber: { sky: '#0c0f15', bg: '#0c0f15', ink: '#EEF2F8', popc: '#2B313D', ctl: '#252B36', acc: '#A5CDF8', main: '#A5CDF8', on: '#10141C', face: '#f5f7fb', lit: '#ff6cc3' },
  survival: { sky: '#26333f', bg: '#5f7892', ink: '#FFFFFF', popc: '#34434F', ctl: '#3C4D5C', acc: '#F2A65A', main: '#F2F5F4', on: '#10141C', face: '#dbe5ee', lit: '#d3591b' },
  stardust: { sky: '#04050b', bg: '#04050b', ink: '#F2F2F0', popc: '#23252F', ctl: '#1D1F29', acc: '#E9E2D0', main: '#F2F2F0', on: '#10141C', face: '#f6f3e6', lit: '#ffd27a' }
};
const NIGHT = { ...INK.paper, sky: '#1d1916', bg: '#2A1E12', ink: '#EADDBF', popc: '#4B3823', ctl: '#3A2A1A', acc: '#E0A15C', face: '#EADDBF' };   // ds-ok 纸本默认色
const DAY = { ...INK.stardust, sky: '#e8e9ec', bg: '#F2F2F0', ink: '#14161d', popc: '#cfd1d9', ctl: '#dcdde3', acc: '#c9780f', main: '#14161d', on: '#F2F2F0', face: '#23252f', lit: '#b8620a' };   // ds-ok 星尘白
/* 反过来的那两色叫什么，立着的字（words.js）也按它挑；别的是空的 */
const turned = (look, pal) => ({ 'paper default': 'dusk', 'stardust white': 'dawn' })[pal ? lookOf(look) + ' ' + palOf(pal) : ''] || '';
const ink = (look, pal) => ({ dusk: NIGHT, dawn: DAY })[turned(look, pal)] || INK[lookOf(look)];
/* 顶栏的字直接压在场景图上：纸本的黄、蓝底偏深，这两色另给，对比都够 4.5 */
const BAR = { 'paper yellow': { ink: '#1E140A' }, 'paper blue': { ink: '#080502' } };   // ds-ok 场景图上的字
const bar = (look, pal) => ({ ...ink(look, pal), ...BAR[lookOf(look) + ' ' + palOf(pal)] });
/* 同名的 --pr-* 只在这一屏里改写；--main、--on 是主按钮的底和字 */
/* 进度条的底：同一个墨色，淡到两成多 */
const faint = (c, a) => 'rgba(' + [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join() + ',' + a + ')';
/* back：站在场景图上时，图露出来以前先是它的平均色 */
const vars = (look, pal, back) => { const c = ink(look, pal); return 'background:rgb(' + back.join() + ')' + ';' + ['sky', 'bg', 'ink', 'popc', 'ctl', 'acc'].map(k => '--pr-' + k + ':' + c[k]).join(';') + ';--pip:' + c.ink + ';--bar:' + faint(c.ink, .22) + ';--main:' + c.main + ';--on:' + c.on; };
module.exports = { ink, bar, vars, turned };
