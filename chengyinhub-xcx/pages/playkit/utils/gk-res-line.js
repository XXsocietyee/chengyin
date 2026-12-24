'use strict';
// 大喊一声 / 照着打字 共用的结果行:同一份方法,用 ...gkResLine 摊进 methods。
module.exports = {
  /* ---- 结果行(2026-12-08 kitsB,原型 games.js gameApi ok / bad)----
   * 对 = 记号 + 一句 + 「继续」,内嵌 750ms 后收成一条(原型 .gk-won);错 = 记号 + 一句,2.2s 开始淡、2.7s 收掉。
   * 只是把台面已经记下的判定摆出来(台面 self-result 不再盖判定屏);判定圈走 stage.ring。 */
  _clearRes() { if (this._resT) clearTimeout(this._resT); this._resT = null; },
  _result(stage, ok, text, won) {
    this._clearRes();
    this.setData({ res: { ok, t: text, fade: false }, won: '' });
    if (stage && typeof stage.ring === 'function') stage.ring(!ok);
    if (ok) {   // 量不了布局的宿主(没有选择器)不收,也不挂这一拍
      if (won && typeof wx !== 'undefined' && typeof wx.createSelectorQuery === 'function') this._resT = setTimeout(() => { this._resT = null; this._collapse(won); }, 750);
      return;
    }
    this._resT = setTimeout(() => {
      if (this.data.res && !this.data.res.ok) this.setData({ res: { ok: false, t: text, fade: true } });
      this._resT = setTimeout(() => { this._resT = null; if (this.data.res && !this.data.res.ok) this.setData({ res: null }); }, 500);
    }, 2200);
  },
  /** 内嵌才收:量根节点的 position(内嵌 relative / 整屏 absolute,见 wxss)。量不到就不收。 */
  // VERDICT 1210-6(lead b12):判对后卡不收(量表 / 输入和结果一句都留着,玩完能回看)
  _collapse() {},
};
