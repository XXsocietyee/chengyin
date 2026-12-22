'use strict';
// r17-L10 #15 角色时刻(D7=B,cloud-9 §3):Cast 是唯一真源;脚本化的「消息条 / 来电卡」画在正文之外
// (正文仍是书页式,契约 cast-contract-1119 不变),不做 AI 自由聊天,也不仿系统来电界面。
// 反应只认服务端已下发的事实:节点坐标与完成状态(/nodes)、答错回包 answerWrong、站点回包 trustChanged;
// 客户端只决定「该说哪一档」,台词由 /api/play/companionLine?event= 从主题 journey_story_json.lines[castId][slot] 取。
// 同时管 #11 导航态常亮(keepAwake('walk'))与沿途语音的字幕 / 排队 / 存档(index.js 只留挂钩)。
const audioSession = require('./audio-session.js');
const walkingSync = require('./walking-sync.js');
const storyResume = require('./story-resume.js');

const GAP_MS = 60000;
const str = (v) => (v == null ? '' : String(v));
function methods(req) {
  const api = {
    /** #11 导航态不熄屏(cloud-9 §2.3 模式 A):startNav 开,stopNav / 到站 / 切后台放 */
    _lvAwake(on) { audioSession.keepAwake('walk', !!on); if (on && this._cast) this._cmLoad(); },
    /** 纯规则在 playkit 分包(预下载),按需 require.async;没加载好之前不出反应 */
    _cmLoad() {
      if (this._cmMod) return Promise.resolve(this._cmMod);
      if (!this._cmP) {
        this._cmP = (typeof require.async === 'function' ? require.async('../../playkit/utils/cast-moment-rules.js') : Promise.reject(new Error('async')))
          .then((m) => (this._cmMod = m), (e) => { this._cmP = null; throw e; });
        this._cmP.catch(() => {});
      }
      return this._cmP;
    },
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
    /** GPS 回调里:接近 / 停留 / 走偏 */
    _momentTick(loc) {
      if (!this._cast || this.data.isPreview || this.data.isMock || !loc) return;
      const cm = this._cmMod;
      if (!cm) { this._cmLoad(); return; }
      const r = cm.tick(this._momentState || (this._momentState = { seen: {} }), this.data.nodes || [], this._lvTarget(), loc, Date.now());
      if (r) this._momentReact(r.ev, r.nodeId);
    },
    _momentWrong(count, nodeId) { if (count === 1 || count === 2) this._momentReact('wrong' + count, nodeId); },   // 第 3 次起是揭示答案,规则不变
    _momentTrust(castIds, nodeId) { if (Array.isArray(castIds) && castIds.length) this._momentReact('trust', nodeId, castIds[0]); },
    _momentReact(event, nodeId, castId) {
      if (!this._cast || this.data.isPreview || this.data.isMock) return;
      if (!this._isPlayAccountCurrent || !this._isPlayAccountCurrent()) return;
      const now = Date.now();
      if (now - (this._momentAt || 0) < GAP_MS) return;
      this._momentAt = now;
      const params = Object.assign({ event }, this._sessionParams());
      if (nodeId != null) params.nodeId = nodeId;
      if (castId) params.castId = castId;
      const key = this._sessionKey();
      const seq = this._momentSeq = (this._momentSeq || 0) + 1;
      req('/api/play/companionLine', 'GET', params).then((r) => {
        if (seq !== this._momentSeq || this._playDisposed || key !== this._sessionKey() || !this._isPlayAccountCurrent()) return;
        if (r && (r.code == 200 || r.code == '200') && r.data) this._cmLoad().then(() => this._momentShow(r.data), () => {});
      });
    },
    _momentShow(d) {
      const m = this._cmMod && this._cmMod.momentOf(this._cast, d, this._look && this._look.style);
      if (!m) return false;
      clearTimeout(this._momentTimer);
      this.setData({ castMoment: m });   // 消息条 6 秒后由组件自己收(close 事件)
      return true;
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
  return api;
}

module.exports = { methods, data: { castMoment: { show: false } }, GAP_MS };
