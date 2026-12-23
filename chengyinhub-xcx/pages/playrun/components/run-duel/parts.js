/* 别组的零件从哪儿拿，只在这一处写。合并时照右边换：
   scene / die → '../run-die/engine/scene.js'（createScene）、'../run-die/engine/die.js'（makeDie、restDie）
   view → '../run-die/engine/view.js'；win → '../run-win/engine/win.js'；skin → 底座 skins/
   宠物和地面在 index.json 里换：'./stub/ground/index' → '../run-ground/index' */
'use strict';
const { createScene } = require('./stub/scene.js');
const { createView } = require('./stub/view.js');
const { makeDie, restDie } = require('./stub/die.js');
const { playWin } = require('./stub/win.js');
const { skin } = require('./stub/skin.js');
module.exports = { createScene, createView, makeDie, restDie, playWin, skin };
