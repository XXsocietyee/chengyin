'use strict';
// r17-L20(c4 P1-4):Skyline 不判 prefers-reduced-motion(app.wxss 那一块在 Skyline 上整块丢弃,sky-c-1220-probe),
// 微信也没有读系统「减弱动态效果」的接口 —— 所以在出发前页问一次:一行「减少动态效果」开关,存进同一个键
// (utils/motion-preference.js play_reduced_motion;工具面板「动态效果」读写同一处)。
// 只在这个键从没存过时出现;玩家点「开始」时把当下的选择存下来,以后不再问。
// 系统字号调大(wx.getAppBaseInfo().fontSizeSetting ≥ 20)时开关默认打开,作为建议;玩家可以关掉。
const MP = require('../../../utils/motion-preference.js');

/** 出发前页要不要这一行:主键没存过才问;返回 { on } = 开关初始位置(旧键开过 / 系统大字号 → 开) */
function ask(st, env) {
  st = st || (typeof wx !== 'undefined' ? wx : null);
  let v;
  try { v = st.getStorageSync(MP.REDUCED_MOTION_KEY); } catch (e) { return null; }
  if (v === true || v === false) return null;
  let big = false;
  try { const w = env || wx; big = Number((w.getAppBaseInfo ? w.getAppBaseInfo() : w.getSystemInfoSync()).fontSizeSetting) >= 20; } catch (e) { /* 读不到按普通字号 */ }
  return { on: MP.readReducedMotion(st) || big };
}

function methods() {
  const api = {
    /** 出发前页的开关:只改本页显示与本局 reducedMotion,点「开始」时才落存储 */
    toggleBriefMotion() {
      const a = this.data.storyIntro.rmAsk;
      if (a) this.setData({ 'storyIntro.rmAsk.on': !a.on, reducedMotion: !a.on });
    },
    /** startStoryIntro 调:落存储(本局 reducedMotion 已由开关同步;写失败就下次再问)。
     *  r17-L20 round-2:试玩 / 演示(isPreview 创作器预览、isMock 演示)只管本局,不写偏好 —— 真开局时照样问 */
    _rmAskCommit() {
      const a = this.data.storyIntro.rmAsk;
      if (a && !this.data.isPreview && !this.data.isMock) MP.writeReducedMotion(null, !!a.on);
    },
  };
  return api;
}

module.exports = { ask, methods };
