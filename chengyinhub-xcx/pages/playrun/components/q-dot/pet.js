const base = require('../q-choice/pet.js');
// 选择题里的宠物，句子和站位照原型 kinds/choice/pet.js。答错的那一项会退场，所以它说的是「少了一个」
module.exports = {
  ...base,
  bad: ['它装得真像。', '我差点也信了。', '少一个，更好挑了。'],
  // 缩在右下角，不碰最底下正中那颗句号；气泡窄一点，折成两行
  bub: { even: true, right: 98, bottom: 61, max: 86, size: 14, lh: 1.35, pad: [6, 8] },
  spot: () => ({ right: -22, bottom: -6 }),
};
