/* 清晰度倍数：最多 2（原型就是 2 倍），并且任何一边都不超过 1365 个实际像素 */
const MAX = 1365;
const fit = (w, h, dpr) => Math.min(2, dpr || 2, MAX / Math.max(w, h));
module.exports = { fit, MAX };
