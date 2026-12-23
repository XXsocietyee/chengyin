/* 头顶多高，拿 peng 当 1：五个的格子一样大，个子不一样，气泡要贴着各自的头。从图上量的（等着、说话那几个动作的平均） */
const TALL = { douya: 1.07, gudu: 0.8, mashu: 0.77, mian: 0.86 };
/* 宠物的名字，只给读屏用。台词由服务器换好名字再下发。外面给了 petName 就用外面的 */
'use strict';
const { petOf } = require('../../../core/pet.js');
module.exports = { tallOf: pet => TALL[pet] || 1, nameOf: (pet, given) => given || petOf(pet).name };
