/* 替身用的颜色：骰子两笔色和铺底的天，数是在网页上量的。只给测试和截图 */
const { lightOf } = require('../../engine/skin.js');
const SKY = { stardust: ['#101011', '#2f1419', '#2f270f', '#141f1b', '#edeef1'], paper: ['#252421', '#ede5d5', '#dccaa5', '#cfb289', '#eae6de'], survival: ['#293247', '#7d8d9f', '#46699c', '#a8b2bf', '#b3b2aa'], cyber: ['#07070b', '#171527', '#140d0d', '#0f1319', '#0c1018'] };
const DIE = { stardust: ['#4a4c50', '#cfe0ff'], paper: ['#17130f', '#ffb45c'], survival: ['#24272c', '#ff7a2a'], cyber: ['#12151d', '#7fe6ff'] }, PALS = ['default', 'red', 'yellow', 'blue', 'white'];
const skin = (look, pal) => Object.assign({ sky: SKY[look][Math.max(0, PALS.indexOf(pal))], die: DIE[look] }, lightOf(look, pal));
module.exports = { skin };
