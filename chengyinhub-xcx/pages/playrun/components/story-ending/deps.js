/* 借来的三样：手写字、小骰子、配色 */
const { skin, mix } = require('../../skins/index.js');

module.exports = {
  mix,
  ink: require('../story-echo/ink.js'),
  die: require('../../core/die-mini.js'),
  skin: {
    tone: (look, pal) => { const c = skin(look, pal); return { ink: c.ink, bg: c.bg }; },
    dieBase: (look, pal) => skin(look, pal).die,
  },
};
