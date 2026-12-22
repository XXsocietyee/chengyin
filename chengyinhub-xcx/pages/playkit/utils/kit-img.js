'use strict';
// r17-L21(c5 P2-1):玩法组件里列表配图按槽位出缩略图(与故事流 img.wxs fit 同一个 /api/common/img/{w} 302,≤2 倍、webp)。
// 原来服务端原图直接绑 <image>:弱网慢、解码吃内存。只改写本桶 v1 签名原图,其余原样(image-url.js sized 同口径)。
// 缩略图出错:组件 binderror 换回原图(raw)一次;原图也坏再走组件原来的降级。
const imageUrl = require('../../../utils/image-url.js');

let dpr = 0;
function cap() {
  if (!dpr) {
    try { const i = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {}; dpr = Math.min(2, Number(i.pixelRatio) || 2); } catch (e) { dpr = 2; }
  }
  return dpr;
}
/** @param {string} url 服务端原图 @param {string|number} slot image-url SLOTS 槽位名或 CSS 宽 */
function fit(url, slot) {
  if (!url || typeof url !== 'string') return url || '';
  try { return imageUrl.sized(url, slot, { dpr: cap(), webp: true }) || url; } catch (e) { return url; }
}
/** binderror:当前是缩略图就换回原图,返回要写的新地址;已经是原图返回 ''(交给组件原来的降级)。 */
function fallback(cur, raw) { return raw && cur && cur !== raw ? raw : ''; }

module.exports = { fit, fallback };
