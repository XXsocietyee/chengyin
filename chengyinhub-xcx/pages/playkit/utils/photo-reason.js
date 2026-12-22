// review-1221 K-P2-9:拍照没过时视觉模型给的理由是自由文本 —— 不是中文(英文 / 空)或长到卡下一行放不下就换成一句写好的,
// 短的中文理由(含「需要打开定位」「不在找树区域」)照原样给玩家看。拍物成卡与拍照审核共用。
const { tidyText } = require('./keep-numerals.js');

const PHOTO_REASON_FALLBACK = '换个角度，让要拍的东西占满取景框';
const PHOTO_REASON_MAX = 40;

function photoReason(text) {
  const t = tidyText(String(text == null ? '' : text).trim());
  if (!t) return '';
  return /[一-鿿]/.test(t) && t.length <= PHOTO_REASON_MAX ? t : PHOTO_REASON_FALLBACK;
}

module.exports = { photoReason, PHOTO_REASON_FALLBACK };
