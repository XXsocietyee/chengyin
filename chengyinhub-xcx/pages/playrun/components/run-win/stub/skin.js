/* 替身：skins/ 到了就换掉。颜色只写在这一处。数是从原型里读出来的（地面亮处 g1、天 sky、骰子底 base、棱 edge、平常的光 glow）。 */
const G1 = { stardust: ['#606061', '#786367', '#78725f', '#626a67', '#f3f4f5'], paper: ['#6a665d', '#f4f0e8', '#ece3d1', '#e5d7c3', '#f2f0ec'], survival: ['#555963', '#788190', '#8b9bb2', '#7e8b98', '#d5d7d5'], cyber: ['#555555', '#67606b', '#655954', '#5c5f65', '#5f6268'] };
const SKY = { stardust: ['#101011', '#2f1419', '#2f270f', '#141f1b', '#edeef1'], paper: ['#252421', '#ede5d5', '#dccaa5', '#cfb289', '#eae6de'], survival: ['#293247', '#7d8d9f', '#46699c', '#a8b2bf', '#b3b2aa'], cyber: ['#07070b', '#171527', '#140d0d', '#0f1319', '#0c1018'] };
const PAL = ['default', 'red', 'yellow', 'blue', 'white'];
/* a 光的亮处，f 光的本色：k 是主题编号，也决定光碰到的是什么（尘、纸、雪、石板） */
const LOOK = { stardust: { k: 0, a: '#f1fff6', f: '#6df0a8' }, paper: { k: 1, a: '#fff2c4', f: '#59b873' }, survival: { k: 2, a: '#ffe9b4', f: '#ffc766' }, cyber: { k: 3, a: '#d9ffe6', f: '#27e08a' } };
const DIE = { stardust: ['#4a4c50', '#cfe0ff'], paper: ['#17130f', '#ffb45c'], survival: ['#24272c', '#ff7a2a'], cyber: ['#12151d', '#7fe6ff'] };
const HERS = '#ffdf9a', GOLD = ['#ffe3a0', '#ffb21c'], MISS = '#ff4a32', EMPTY = '#ffffff', SNOW = '#ffffff';   // 它的光；金：亮处和本色；差的那几格；没亮的格；雪
function skin(look, pal) { const k = LOOK[look] ? look : 'stardust', i = Math.max(0, PAL.indexOf(pal)); return { look: k, k: LOOK[k].k, a: LOOK[k].a, f: LOOK[k].f, g1: G1[k][i], sky: SKY[k][i], hers: HERS, gold: GOLD, miss: MISS, empty: EMPTY, snow: SNOW, die: DIE[k] }; }
module.exports = { skin, LOOK, PAL };
