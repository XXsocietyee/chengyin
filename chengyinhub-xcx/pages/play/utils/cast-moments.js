'use strict';
// r17-L10 #15 角色时刻(D7=B,cloud-9 §3):Cast 是唯一真源;脚本化的「消息条 / 来电卡」画在正文之外
// (正文仍是书页式,契约 cast-contract-1119 不变),不做 AI 自由聊天,也不仿系统来电界面。
// 台词只走 L13 反应式内容(请求在 playkit cast-moment-rules.react,channel=npc):接近 ARRIVE、停留 IDLE;
// 答错只认判定回包里的 reactiveLine。没命中 / 接口不在 → 不出声。
// 同时管 #11 导航态常亮(keepAwake('walk'))与沿途语音的字幕 / 排队 / 存档(index.js 只留挂钩)。
const audioSession = require('./audio-session.js');
const walkingSync = require('./walking-sync.js');
const storyResume = require('./story-resume.js');

const { lazyMixin } = require('./play-lazy.js');
// 接近 / 停留 / 答错的角色反应(纯规则 + 请求)在 playkit 分包 cast-moment-track.js,按需 require.async;载不到就不出声
const track = lazyMixin(() => (typeof require.async === 'function' ? require.async('../../playkit/utils/cast-moment-track.js') : Promise.reject(new Error('async'))), ['_momentTick', '_momentWrong', '_momentReact', '_momentShow']);
const str = (v) => (v == null ? '' : String(v));
function methods(req) {
  const api = {
    /** #11 导航态不熄屏(cloud-9 §2.3 模式 A):startNav 开,stopNav / 到站 / 切后台放 */
    _lvAwake(on) { audioSession.keepAwake('walk', !!on); },
    /** 沿途语音的作用域:导航目标,没有就取第一个没做完的站 */
    _lvTarget() {
      const nav = this.data.nav || {};
      if (nav.active && nav.targetNodeId != null) return str(nav.targetNodeId);
      const n = (this.data.nodes || []).find((x) => x && !x.done);
      return n ? str(n.nodeId) : '';
    },
    _lvFix(loc) {
      const sn = this._storyNarration;
      const playing = sn && typeof sn.playing === 'function' ? sn.playing() : '';
      return {
        targetNodeId: this._lvTarget(),
        doneNodeIds: (this.data.nodes || []).filter((x) => x && x.done).map((x) => str(x.nodeId)),
        busy: !!playing && playing.indexOf('corridor:') !== 0,   // 旁白段落在念:排队,不抢
      };
    },
    _lvFired() {
      const ids = this._walkingSync && typeof this._walkingSync.firedIds === 'function' ? this._walkingSync.firedIds() : null;
      if (ids && !this.data.isPreview) storyResume.patch(this._runSessionScope(), { firedBeats: ids });
    },
    _lvFiredIds() { return this.data.isPreview ? [] : (storyResume.read(this._runSessionScope()).firedBeats || []); },
    /** 字幕:说话人取 Cast 名字和颜色(castId),没有 Cast 时用自由字符串 speaker */
    _lvCue(hit) {
      const c = this._cast && hit.castId ? (this._cast.cast || []).find((x) => x.id === hit.castId) : null;
      return { show: true, speaker: c ? c.name : (hit.speaker || ''), color: c ? c.color : '', text: hit.text, ai: !!(hit.beat && hit.beat.aiVoice) };
    },
    onMomentClose() { clearTimeout(this._momentTimer); this.setData({ 'castMoment.show': false }); },
    onMomentAnswer() {
      const m = this.data.castMoment;
      if (!m || !m.show || m.answered) return;
      this.setData({ 'castMoment.answered': true });
      const sn = this._narration && this._narration();
      const done = () => { this._duckBgm('moment', false); if (!this._playDisposed) this.setData({ 'castMoment.show': false }); };
      if (!(this.data.themeBgmOn !== false && sn && sn.playClip({ key: 'moment:' + m.castId, url: m.audioUrl, onEnd: done }))) {
        this._momentTimer = setTimeout(done, walkingSync.cueMs(m.text));
        return;
      }
      this._duckBgm('moment', true);
    },
  };
  return Object.assign({}, track.methods(req), api);   // 页上方法写成字面量 api(动作台账按字面量找 handler 源码行)
}

module.exports = { methods, data: { castMoment: { show: false } } };
