// still(宠物) 一张站着的小图，图没到先画它，是待机的第 12 帧。阿蓬的在包里，另外四只的在线上，store.warm 时最先下。
// 单独一个文件：store.js 在票夹分包里有一份副本，那边不画这张小图，也不能指到这个分包里的图。
const { petStill } = require('../../skins/assets-manifest.js');
const { idOf } = require('./pets.js');
const still = pet => (idOf(pet) === 'peng' ? '/pages/playrun/components/run-pet/still/peng.webp' : petStill(idOf(pet)));
module.exports = { still };
