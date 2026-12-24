/* 别的组件的零件从哪儿拿，只在这一处写。宠物和地面在 index.json：run-ground。 */
'use strict';
const { createScene } = require('../run-die/engine/scene.js'), { makeDie, restDie } = require('../run-die/engine/die.js'), { pair } = require('../run-die/engine/pair.js');
const win = require('../run-win/engine/win.js'), { groundOf, lightOf } = require('../run-win/engine/skin.js');
const { createPick } = require('../run-die-film/engine/pick.js'), flat = require('../run-win/engine/flat/play.js');
const { playWin, prepareWin } = win, base = { createPick, createScene, makeDie, restDie, pair, playWin, prepareWin, groundOf, lightOf };
/* 骰子是放图的，输赢的光也换成二维画布画的那一份。canvas2d(w, h) 建小画布 */
const withCanvas = canvas2d => { const by = m => o => (o.scene.film ? flat[m](Object.assign({ canvas2d }, o)) : win[m](o)); return Object.assign({}, base, { playWin: by('playWin'), prepareWin: by('prepareWin') }); };
module.exports = Object.assign({ withCanvas }, base);
