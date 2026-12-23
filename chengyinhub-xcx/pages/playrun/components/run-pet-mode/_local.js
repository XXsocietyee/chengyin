/* 临时顶着用的两张表。等 run-pet/pets.js（M4-a）和 skins/（base 组）到了，把 index.js 里的引用换过去，删掉这个文件。 */
const NAMES = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' };
/* 四种地上的字和控件的颜色，取自原型 play3d.js 的 GROUND.ink */
const INK = {
  paper: { sky: '#d3be93', ink: '#2A1E12', pop: '#C8AB80', ctl: '#EFE4CC', bg: '#EADDBF', acc: '#8E2A1E' },
  cyber: { sky: '#0c0f15', ink: '#EEF2F8', pop: '#2B313D', ctl: '#252B36', bg: '#0c0f15', acc: '#A5CDF8' },
  survival: { sky: '#6f88a3', ink: '#FFFFFF', pop: '#34434F', ctl: '#3C4D5C', bg: '#5f7892', acc: '#F2A65A' },
  stardust: { sky: '#04050b', ink: '#F2F2F0', pop: '#23252F', ctl: '#1D1F29', bg: '#04050b', acc: '#E9E2D0' }
};
module.exports = { NAMES, INK };
