// 慢放钩子(proto-parity-1208 MOTION-POP / MOTION-GAMES 共用同一个全局名):
// getApp().globalData.motionScale = 4 → 玩法里的动画与物理步都慢 4 倍,方便逐帧截图对原型。
// 默认 1;非正数 / 非数字一律当 1。只读,不写 globalData(写由 MOTION-POP 与截图脚本的 MOTION_SCALE 负责)。
function motionScale() {
  try {
    const app = typeof getApp === 'function' ? getApp() : null;
    const v = app && app.globalData ? Number(app.globalData.motionScale) : 1;
    return v > 0 && Number.isFinite(v) ? v : 1;
  } catch (e) { return 1; }
}

/** 时长(ms)× 慢放倍数 */
function ms(n) { return n * motionScale(); }

/** 不能用组件 animate:基础库没有,或 Skyline(官方 migration/compatibility.html:暂不支持组件 animate 动画接口) */
const noAnim = (c) => typeof c.animate !== 'function' || c.renderer === 'skyline';

module.exports = { motionScale, ms, noAnim };
