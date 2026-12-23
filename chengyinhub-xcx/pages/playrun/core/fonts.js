// 手写字体：叫一次就行，整个小程序同一个字体只下一次。没下到用系统字体，不拦着做题。
const { loadFont } = require('./assets.js');
const { FONT_BASE, fonts } = require('../skins/assets-manifest.js');

const PAPER_ONLY = ['CyWenKai']; // 毛笔字每个主题都写，文楷只有纸本用

// 回一个数组：装上的给字体名，没装上的给 null
const loadFonts = (look) => Promise.all(
  fonts
    .filter((f) => look === 'paper' || !PAPER_ONLY.includes(f.name))
    .map((f) => loadFont({ family: f.name, base: FONT_BASE, path: f.files[0].file })),
);

module.exports = { loadFonts };
