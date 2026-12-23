/* 图放在哪。等 skins/ 有了统一的取图地址就换掉这个文件。
   域名只来自 utils/config.js；试别处的图时设 getApp().globalData.playrunPetBase。 */
const config = require('../../../../utils/config.js');
function resolve(pet, name, tier) {
  let base = ''; try { base = getApp().globalData.playrunPetBase || ''; } catch (e) {}
  return `${base || config.assetBaseUrl + 'playrun/pet/'}${pet}/${name}@${tier}.webp`;
}
module.exports = { resolve };
