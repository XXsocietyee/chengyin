'use strict';
// 八个题组件自己写的宠物台词和站位。题组件并进来以后跑 node chengyinhub-xcx/tests/playrun/m5-0/wire.js，
// 它会把这里和 index.json 从占位换成真的，不用手改。
const PET = {
  /* wire:start */
  'spell': require('../q-spell/pet.js'),
  'order': require('../q-order/pet.js'),
  'match': require('../q-match/pet.js'),
  'image': require('../q-image/pet.js'),
  'sorting': require('../q-sorting/pet.js'),
  'story': require('../q-story/pet.js'),
  'choice': require('../q-choice/pet.js'),
  'choice-dot': require('../q-dot/pet.js'),
  /* wire:end */
};
module.exports = { PET };
