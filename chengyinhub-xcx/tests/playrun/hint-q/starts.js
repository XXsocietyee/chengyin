#!/usr/bin/env node
'use strict';
// 起手离屏边多远：node tests/playrun/hint-q/starts.js > 表。量法用 q-edge/starts.js（真排版、真模型），再加字少放大以后的选字、竹简短选项多选
const { kinds, LOOKS } = require('../q-edge/starts.js'), K = kinds(), W = [320, 360, 390, 407], SAY = { story: '剧情：描，往右', spell: '选字：擦，两边', multi: '竹简多选：抽，往右', dot: '圆点：绕，从圆心起', image: '选图：圈，示范起笔', sorting: '分类：划，线头', match: '连线：右边往左推' };
const row = (say, f) => console.log(`| ${say} | ${W.map((w) => LOOKS.map((l) => { const s = f(l, w); return `${Math.round(s.left)}${s.right == null ? '' : `／${Math.round(s.right)}`}`; }).filter((x, i, a) => a.indexOf(x) === i).join('，')).join(' | ')} |`);
if (require.main === module) {
  console.log(`| 题 | ${W.join(' | ')} |\n|---|${W.map(() => '---|').join('')}`);
  Object.keys(SAY).forEach((k) => row(SAY[k], (l, w) => K[k](l, w, true)));
  row('选字，一词两空（放大以后）', (l, w) => K.spell(l, w, true, '渡口', [0, 1], ['渡', '口', '山', '头'])); row('竹简多选，两个短选项（放大以后）', (l, w) => K.multi(l, w, true, ['车票', '手套']));
}
module.exports = { K, SAY, W };
