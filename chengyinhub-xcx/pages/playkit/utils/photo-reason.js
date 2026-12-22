// review-1221 K-P2-9:视觉模型的理由不是中文或超过 40 字就换成写好的一句;短的中文理由照原样
const { tidyText } = require('./keep-numerals.js');

function photoReason(text) {
  const t = tidyText(String(text == null ? '' : text).trim());
  return !t || (/[一-鿿]/.test(t) && t.length <= 40) ? t : '换个角度，让要拍的东西占满取景框';
}

module.exports = { photoReason };
