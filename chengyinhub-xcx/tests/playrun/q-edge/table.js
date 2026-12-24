#!/usr/bin/env node
'use strict';
// 起手处离屏边多少，改前改后一张表。node tests/playrun/q-edge/table.js --before 改以前那一份 chengyinhub-xcx > ../docs/dice-audit/q-edge/起手.md
const path = require('path'), { kinds, LOOKS, WIDTHS } = require('./starts.js');
const A = process.argv, i = A.indexOf('--before'), was = i > 0 ? kinds(path.resolve(A[i + 1])) : null, now = kinds();
const NAME = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, r = (v) => (v == null ? '-' : String(Math.round(v)));
const ROWS = [['剧情', 'story', 'left', '起笔（亮着的第一个字）', '往右写'], ['选字 字', 'spell', 'left', '最左一列字', '来回擦'], ['选字 字', 'spell', 'right', '最右一列字（离右边）', '来回擦'], ['选字 字块', 'spell', 'tray', '最左一块', '往上、往右拖'], ['选字 字块', 'spell', 'trayRight', '最右一块（离右边）', '往上、往左拖'],
  ['选择 竹简多选', 'multi', 'left', '字的左沿', '往右抽'], ['选择 证据表', 'table', 'left', '第一列的字', '横着划掉'], ['选择 句号 六个', 'dot', 'left', '最左一个圆心', '绕着往下拨'], ['选择 句号 六个', 'dot', 'right', '最右一个圆心（离右边）', '绕着往下拨'],
  ['选图', 'image', 'left', '示范起笔、镜片落下的地方', '绕着圈画、来回看'], ['选图', 'image', 'right', '示范起笔（离右边）', '绕着圈画'], ['分类', 'sorting', 'left', '线头，停在半路的也算', '往下，绕左绕右'], ['分类', 'sorting', 'right', '线头（离右边）', '往下，绕左绕右'], ['连线', 'match', 'right', '右边那条的正中（离右边）', '往左推']];
console.log(`| 题 | 外观 | 起手处 | 往哪划 | ${WIDTHS.map((w) => `${w} 宽`).join(' | ')} |\n|${'---|'.repeat(4 + WIDTHS.length)}`);
ROWS.forEach(([t, k, f, what, dir]) => LOOKS.forEach((look) => console.log(`| ${t} | ${NAME[look]} | ${what} | ${dir} | ${WIDTHS.map((w) => `${was ? `${r(was[k](look, w)[f])} → ` : ''}${r(now[k](look, w)[f])}`).join(' | ')} |`)));
