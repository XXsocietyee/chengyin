/* 宠物的名字，只给读屏用。台词由服务器换好名字再下发。外面给了 petName 就用外面的 */
'use strict';
const { petOf } = require('../../../core/pet.js');
module.exports = { nameOf: (pet, given) => given || petOf(pet).name };
