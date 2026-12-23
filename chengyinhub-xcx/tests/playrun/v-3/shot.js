#!/usr/bin/env node
'use strict';
// 公用截图脚本配上手写字体再跑（真机由页面装）：node tests/playrun/v-3/shot.js <shot.js 的参数…>
const fs = require('node:fs'), path = require('node:path'), page = require('../../../scripts/dice-shot/page.js');
const root = process.env.DICE_PROTO || path.resolve(__dirname, '../../../../../proto');
const font = fs.readFileSync(path.join(root, 'proto/run/site/assets/fonts/mashan.woff2')).toString('base64'), build = page.buildPage;
const more = `<style>@font-face{font-family:CyMaShan;src:url(data:font/woff2;base64,${font}) format("woff2");font-display:block}</style>
<script>(function(){var o=SHOT.open;SHOT.open=async function(q){await document.fonts.load('40px CyMaShan','渡口');return o.call(SHOT,q);};})();</script>`;
const pics = {}; ['tape-a', 'postcard', 'counter', 'radio', 'clock'].forEach((k) => { pics[k] = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(root, `proto/run/site/assets/sample/${k}.jpg`)).toString('base64'); });
const give = `<script>window.V3_PICS=${JSON.stringify(pics)};window.wx=window.wx||{canvasToTempFilePath:(o)=>o.success({tempFilePath:o.canvas.toDataURL()})};</script>`;
page.buildPage = (...a) => { const r = build(...a); return typeof r === 'string' ? give + r + more : Object.assign({}, r, { html: r.html + give + more }); };
require('node:module')._load(path.resolve(__dirname, '../../../scripts/dice-shot/shot.js'), null, true);
