#!/usr/bin/env node
'use strict';
// 给公用截图脚本配上原型的字体再跑：真机的字体走 loadFontFace，截图网页里没有。
//   node tests/playrun/m5-1/shot.js side <side.js 的参数…>   左原型右新的
//   node tests/playrun/m5-1/shot.js shot <shot.js 的参数…>   只截新的
const fs = require('node:fs');
const path = require('node:path');
const page = require('../../../scripts/dice-shot/page.js');

const root = process.env.DICE_PROTO || path.resolve(__dirname, '../../../../../proto');
const font = fs.readFileSync(path.join(root, 'proto/run/site/assets/fonts/mashan.woff2')).toString('base64');
const build = page.buildPage;
page.buildPage = (dir) => `${build(dir).html}<style>@font-face{font-family:CyMaShan;src:url(data:font/woff2;base64,${font}) format("woff2");font-display:block}</style>
<script>(function(){var o=SHOT.open;SHOT.open=async function(q){await document.fonts.load('40px CyMaShan','渡口');return o.call(SHOT,q);};})();</script>`;
const which = process.argv[2];
process.argv.splice(2, 1);
// 当主程序跑：side.js 只在直接运行时才动
require('node:module')._load(path.resolve(__dirname, which === 'side' ? '../m5-10/side.js' : '../../../scripts/dice-shot/shot.js'), null, true);
