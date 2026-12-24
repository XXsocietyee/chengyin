// 故事页上的手：左右滑换到宠物、换回来；宠物的话压到「边走边听」就让它让开。
const { cachedWindowInfo } = require('../../../utils/nav-safe-area.js');
const { yields } = require('./page-edges.js');

const FAR = 70, FLAT = 1.5; // 网页 base.html:4837：横着过 70 像素，而且比竖着的多一半
const EDGE = 32;            // 从屏幕两边开始的那一下是系统的返回，不接

/** 一次手指 → 'left' | 'right' | ''。竖着走的、两根手指的、从屏边开始的都不算 */
function createSwipe(width) {
  let from = null;
  return {
    down(e) {
      const t = (e.touches || [])[0], w = width();
      from = t && e.touches.length === 1 && t.clientX >= EDGE && t.clientX <= w - EDGE ? { x: t.clientX, y: t.clientY } : null;
    },
    up(e) {
      const t = (e.changedTouches || [])[0], a = from;
      from = null;
      if (!t || !a) return '';
      const dx = t.clientX - a.x, dy = t.clientY - a.y;
      return Math.abs(dx) > FAR && Math.abs(dx) > Math.abs(dy) * FLAT ? (dx < 0 ? 'left' : 'right') : '';
    },
    drop() { from = null; },
  };
}
const wide = () => (cachedWindowInfo() || {}).windowWidth || 390;

const box = (c, sel) => new Promise((ok) => {
  if (!c || !c.createSelectorQuery) { ok(null); return; }
  c.createSelectorQuery().select(sel).boundingClientRect((r) => ok(r || null)).exec();
});
/** pet 角落的宠物，pill 听读那颗。压到了是 true */
const covers = (pet, pill) => (pet && pill && pet.data.line ? Promise.all([box(pet, '.rp__say'), box(pill, '.wp__solid')]).then(([a, b]) => yields(a, b)) : Promise.resolve(false));

module.exports = { createSwipe, wide, covers, FAR, EDGE };
