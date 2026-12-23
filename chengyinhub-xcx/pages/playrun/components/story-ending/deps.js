/* 借来的三样：手写字、小骰子、配色 */
const { skin } = require('../../skins/index.js');

module.exports = {
  ink: require('../story-echo/ink.js'),
  die: require('../run-card/die-mini.js'),
  skin: {
    tone: (look, pal) => { const c = skin(look, pal); return { ink: c.ink, bg: c.bg }; },
    dieBase: (look, pal) => skin(look, pal).die,
  },
};
