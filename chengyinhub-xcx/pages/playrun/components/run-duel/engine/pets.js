/* 五个宠物的名字，只给组件自带的短句和读屏用。台词由服务器换好名字再下发。 */
'use strict';
const NAME = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' };
const nameOf = (pet, given) => given || NAME[pet] || NAME.peng;
module.exports = { NAME, nameOf };
