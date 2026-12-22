'use strict';
// r17-L10 #15 角色时刻:接近 / 停留 / 答错的反应,游玩页 cast-moments.js 经 play-lazy.js 按需载入(不占 pages/play 包体)。
// 台词只走 L13 反应式内容(cast-moment-rules.react,channel=npc);答错只认判定回包里的 reactiveLine;没命中 / 接口不在 → 不出声。
const rules = require('./cast-moment-rules.js');

function methods(req) {
  return {
    /** GPS 回调里:接近 / 停留 / 走偏 */
    _momentTick(loc) {
      if (!this._cast || this.data.isPreview || this.data.isMock || !loc) return;
      const r = rules.tick(this._momentState || (this._momentState = { seen: {} }), this.data.nodes || [], this._lvTarget(), loc, Date.now());
      if (r) this._momentReact(r.ev, r.nodeId);
    },
    /** 判定回包里的 reactiveLine(L13 §4.1) */
    _momentWrong(data) { const line = data && data.reactiveLine; if (line && this._cast && !this.data.isPreview && !this.data.isMock) this._momentShow(line); },
    _momentReact(event, nodeId) { rules.react(this, req, event, nodeId); },
    _momentShow(d) {
      const m = rules.momentOf(this._cast, d, this._look && this._look.style);
      if (!m) return false;
      clearTimeout(this._momentTimer);
      this.setData({ castMoment: m });   // 消息条 6 秒后由组件自己收(close 事件)
      return true;
    },
  };
}

module.exports = { methods };
