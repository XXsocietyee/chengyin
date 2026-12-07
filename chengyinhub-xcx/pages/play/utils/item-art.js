// 背包物品的预渲染图(2026-12-07 原型 → 正式;业主决定 2:three.js 件改成 OSS 上的静帧)。
// 原型 web/src/world/items3d.js 的五件道具按名字认:桂花糕 / 凉茶 / 护身符 / 创可贴 / 旧车票。
// 物品自己配了图(item.image)时永远用商家的图;认不出就返回 '',照旧走 cy-illus 插图。
// 图在 OSS(assets/xfer-20261207/items/ → docs/handoff/xfer-20261207-oss-manifest-games.json),没传上去之前 binderror 会回落插图。

const BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/';

const ITEM_ART = [
  [/糕/, 'cake'],
  [/茶/, 'tea'],
  [/护身符|平安符|符/, 'charm'],
  [/创可贴|创口贴|膏药/, 'plaster'],
  [/车票|船票|旧票/, 'ticket'],
];

/** 物品名 → 预渲染图 URL;认不出 '' */
function itemArtFor(name) {
  const n = String(name || '');
  const hit = ITEM_ART.find(([re]) => re.test(n));
  return hit ? BASE + 'items/' + hit[1] + '.png' : '';
}

/* 宠物(原型 pet3d.js)五套装扮 × 两个姿势,按主题 id 选装扮(原型 character.js CHAR_KIND);其它主题用 cat。
   陪伴角色浮卡(components/play-companion,utils/play-companion.js companionOf)用同一组图。 */
const PET_KIND = { 9914601: 'cat', 9913301: 'postman', 9913601: 'clock', 9914001: 'grandpa', 9914301: 'meter' };
function petArtFor(topicId, pose) {
  const kind = PET_KIND[Number(topicId)] || 'cat';
  return BASE + 'pet/' + kind + '-' + (pose === 'happy' ? 'happy' : 'idle') + '.png';
}

module.exports = { BASE, itemArtFor, petArtFor, PET_KIND };
