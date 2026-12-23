/* 借来的三样。skin 已接底座。ink、die 等对方合进 feat/dice-run 以后只改这里，再删掉同名替身：
   ink → ../story-echo/ink.js（M7-b）   die → ../run-card/die-mini.js（M7-d） */
const { skin } = require('../../skins/index.js');

module.exports = {
  ink: require('./_stub-ink.js'),
  die: require('./_stub-die.js'),
  skin: {
    tone: (look, pal) => { const c = skin(look, pal); return { ink: c.ink, bg: c.bg }; },
    dieBase: (look, pal) => skin(look, pal).die,
  },
};
