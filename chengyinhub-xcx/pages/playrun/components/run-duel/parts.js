/* 别的组件的零件从哪儿拿，只在这一处写。宠物和地面在 index.json：run-ground。 */
'use strict';
const { createScene } = require('../run-die/engine/scene.js'), { makeDie, restDie } = require('../run-die/engine/die.js');
const { playWin, prepareWin } = require('../run-win/engine/win.js'), { groundOf, lightOf } = require('../run-win/engine/skin.js');
const { createPick } = require('../run-die-film/engine/pick.js');
module.exports = { createPick, createScene, makeDie, restDie, playWin, prepareWin, groundOf, lightOf };
