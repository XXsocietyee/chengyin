// cy-playkit-mixer · 调音台(2026-12-07 改照原型 web/src/world/games.js KIT.mixer)
//
// ★ 答案(哪一轨)与答错回复不在客户端:服务端只下发轨道、两段音频与说明,判定也在服务端。
//   原型交互:「▶ 播放这一段」听少了一轨的那段 → 点一列推子 = 指认被静音的是它,一下就交 { trackId, unmuted:[trackId] }。
// 答对:那一列绿圈 + 「对，X被静音了」+ 继续(作者的复原后说明跟在下面);答错:那一列变淡 + 红叉一句(2.2s 淡出)。
// 音频:只在本组件里开一个播放器,隐藏 / 收起 / 卸载都停掉并销毁。

const trace = require('../playkit-estimate/trace.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkInline = require('../../utils/gk-inline.js');
const cyToast = require('../../../../utils/toast.js');
const { startCooldown, clearCooldown } = require('../../utils/mistake-cooldown.js');
const gkResult = require('../../utils/gk-result.js');
const { toList } = require('../../utils/kit-list.js');

/** 服务端轨道 → 本地行。h = 推钮起始高度(原型 --h:30% + 17% × 序号;之后由 fader.wxs 跟手改,只是样子)。 */
function rowsOf(tracks) {
  return (Array.isArray(tracks) ? tracks : []).map((t, i) => ({
    id: String(t && t.id || ''),
    label: String(t && t.label || ''),
    audio: String((t && (t.audio || t.audioUrl)) || ''),
    h: 30 + (i % 4) * 17,
    muted: !!(t && t.muted),   // 真机 z38 Q79b:开局就静音的那一轨 M 亮着(以前算了不画)
    state: '',
  })).filter((row) => row.id);
}

/** 原型的结果句:对 =「对，X被静音了」;错 = 服务端的答错回复,没有就「X一直在响」。 */
function okLine(label) { return '对，' + (label || '这一轨') + '被静音了'; }
function badLine(label, feedback) { return String(feedback || '').trim() || ((label || '这一轨') + '一直在响'); }

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    art: String,
    hintOn: { type: Boolean, value: false },
    inline: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    tracks: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    audioBefore: { type: String, value: '' },
    audioAfter: { type: String, value: '' },
    captionBefore: { type: String, value: '' },
    captionAfter: { type: String, value: '' },
    maxTries: { type: Number, value: 0 },     // 0 = 不限;有上限时台面画「还能错」
    attempts: { type: Number, value: 0 },
    finished: { type: Boolean, value: false },
    passed: { type: Boolean, value: false },
    lastCorrect: { type: Boolean, value: false },
    lastTrackId: { type: String, value: '' },
    lastFeedback: { type: String, value: '' },
    failureSeq: { type: Number, value: 0 },
    mistakeCooldownSec: { type: Number, value: 0 },
  },
  data: {
    trace: trace(330, 68, 36),
    rows: [],
    selectedId: '',
    submitting: false,
    locked: false,
    hasAudio: false,
    cooldownLeft: 0,
    cooldownPct: 0,
    gres: null,
    gkWon: '',
    gkFlash: false,
    idleRest: false,
  },
  observers: {
    failureSeq: function (value) {
      if ((this.data.art && value === this._failure) || !value || this.data.locked || !this.data.submitting) return;
      this.setData({ submitting: false });
    },
    'show, tracks': function (show, tracks) { tracks = toList(tracks);
      if (!show) { this._signature = ''; this._stopAudio(); clearCooldown(this); gkResult.clearTimers(this); if (this.data.submitting || this.data.cooldownLeft) this.setData({ submitting: false, cooldownLeft: 0, cooldownPct: 0 }); return; }
      const signature = JSON.stringify(tracks || []);
      if (signature === this._signature) return;
      if (this.data.art) this._stopAudio();
      this._signature = signature;
      this._wrong = {};
      const d = this.data;
      const rows = rowsOf(tracks);
      if (d.attempts > 0 && d.lastTrackId) {
        const last = rows.find((r) => r.id === d.lastTrackId);
        if (last) last.state = d.passed ? 'yes' : 'no';
        if (last && !d.passed) this._wrong[last.id] = true;
      }
      this._seenAttempts = d.attempts;
      gkResult.reset(this);
      this.setData({ rows, selectedId: '', submitting: false, locked: !!(d.passed || d.finished), hasAudio: !!(d.audioBefore || d.audioAfter) });
      if (d.passed) {
        const row = rows.find((r) => r.id === d.lastTrackId);
        gkResult.ok(this, okLine(row && row.label), { silent: true, won: '听出 ' + ((row && row.label) || '') });
      }
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin();
    },
    'audioBefore, audioAfter': function (a, b) { this.setData({ hasAudio: !!(a || b) }); },
    'attempts, passed, lastFeedback': function (attempts, passed, lastFeedback) {
      if (!this._signature || !(attempts > 0) || attempts === this._seenAttempts) return;
      this._seenAttempts = attempts;
      const id = this.data.lastTrackId || this.data.selectedId;
      const row = (this.data.rows || []).find((r) => r.id === id);
      if (!passed && row) this._wrong[row.id] = true;
      const rows = (this.data.rows || []).map((r) => Object.assign({}, r, {
        state: passed && r.id === id ? 'yes' : (this._wrong && this._wrong[r.id] ? 'no' : ''),
      }));
      if (this.data.art && !passed) this.setData({ selectedId: '' });
      this.setData({ rows, submitting: false, locked: !!(passed || this.data.finished) });
      // 原型 api.ok / api.bad 每次追加一块新的 .gres:先收掉上一块,行的入场才会再演一遍(✓ / ✗ 另由 seq 重显)
      if (this.data.gres) this.setData({ gres: null });
      if (passed) {
        clearCooldown(this);
        this.setData({ cooldownLeft: 0, cooldownPct: 0 });
        gkResult.ok(this, okLine(row && row.label), { won: '听出 ' + ((row && row.label) || '') });
        return;
      }
      gkResult.bad(this, badLine(row && row.label, lastFeedback), { stay: true });   // 真机 z38 Q79b:作者的答错回复留到下一次作答(同排序)
      if (!this.data.finished) startCooldown(this, this.data.mistakeCooldownSec);
    },
  },
  lifetimes: {
    attached() { this.onIdleWake(); },
    detached() { clearTimeout(this._idleT); this._idleT = null; clearCooldown(this); gkResult.clearTimers(this); this._destroyAudio(); },
  },
  pageLifetimes: {
    hide() { clearTimeout(this._idleT); this._idleT = null; if (!this.data.idleRest) this.setData({ idleRest: true }); this._stopAudio(); },
    show() { this.onIdleWake(); },
  },
  methods: {
    onIdleWake() {
      clearTimeout(this._idleT);
      if (this.data.idleRest) this.setData({ idleRest: false });
      this._idleT = setTimeout(() => { this._idleT = null; if (!this.data.idleRest) this.setData({ idleRest: true }); }, 12000);
    },

    /* 原型:点哪一轨就是说「被静音的是它」—— 一下就交。交的形状仍是服务端要的 trackId + 亲手打开的轨
       (指认它 = 把它打开),判定在服务端。 */
    onArtPick(e) {
      const d = this.data, id = e.currentTarget.dataset.id;
      if (!d.art || !d.show || !this._signature || d.locked || d.submitting || d.cooldownLeft ||
          !d.rows.some(r => r.id === id && r.state !== 'no')) return;
      this.setData({ selectedId: id });
      // 只能试听公开混音，不能用单轨有无音源暗示答案。
      if (d.audioBefore) this._play(d.audioBefore);
    },
    onConfirm() {
      const d = this.data;
      if (!d.art || !d.show || !this._signature || !d.selectedId || d.submitting || d.passed || d.finished) return;
      this._failure = d.failureSeq;
      this._submitTrack(d.selectedId);
    },
    onPick(e) {
      if (!this.data.art) this._submitTrack(e.currentTarget.dataset.id);
    },
    _submitTrack(id) {
      if (this.data.locked || this.data.submitting || this.data.cooldownLeft > 0) return;
      const row = (this.data.rows || []).find((r) => r.id === id);
      if (!row || row.state === 'no') return;
      this._stopAudio();
      this.setData({ selectedId: id, submitting: true });
      this.triggerEvent('submit', { trackId: id, unmuted: [id] });
    },
    /* 「▶ 播放这一段」:放少了一轨的那段(复原前);过了之后放复原后的。
       再点一下是从头再放(原型 play():先停掉在响的再重放),不是停 —— 离开 / 收起时才停。 */
    onPlay() {
      if (this.data.art && !this.data.passed && !this.data.audioBefore) return;
      const src = this.data.passed ? (this.data.audioAfter || this.data.audioBefore) : (this.data.audioBefore || this.data.audioAfter);
      if (!src) return;
      this._play(src);
    },
    onHint() { this.triggerEvent('hint'); },
    onClose() { this._signature = ''; this._stopAudio(); this.triggerEvent('close'); },

    _audio() {
      if (this._ctx) return this._ctx;
      if (typeof wx === 'undefined' || typeof wx.createInnerAudioContext !== 'function') return null;
      const ctx = wx.createInnerAudioContext();
      ctx.obeyMuteSwitch = false;
      if (ctx.onPlay) ctx.onPlay(() => {
        if (this._ctx === ctx && this.data.art && this.data.show) this.setData({ spinning: true });
      });
      ctx.onEnded(() => { if (this._ctx === ctx) this._quiet(); });
      ctx.onStop(() => { if (this._ctx === ctx) this._quiet(); });
      ctx.onError(() => {
        if (this._ctx !== ctx) return;
        this._quiet();
        cyToast('这段音频放不出来');
      });
      this._ctx = ctx;
      return ctx;
    },
    _play(src) {
      const ctx = this._audio();
      if (!ctx) return;
      if (ctx.src !== src) ctx.src = src;
      try { ctx.seek && ctx.seek(0); } catch (err) { /* 未加载时 seek 会抛,从头放即可 */ }
      ctx.play();
      this._playing = true;   // 只是内部状态:按钮不随播放换字(原型 play() 再点重放)
    },
    _quiet() {
      this._playing = false;
      if (this.data.spinning) this.setData({ spinning: false });
    },
    _stopAudio() {
      if (this._ctx) { try { this._ctx.stop(); } catch (err) { /* 已停 */ } }
      this._quiet();
    },
    _destroyAudio() {
      const ctx = this._ctx;
      this._ctx = null;
      if (ctx) { try { ctx.stop(); ctx.destroy(); } catch (err) { /* 已销毁 */ } }
    },
  },
});
