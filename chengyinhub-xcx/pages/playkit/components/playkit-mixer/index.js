// cy-playkit-mixer · 调音台(2026-12-07 改照原型 web/src/world/games.js KIT.mixer)
//
// ★ 答案(哪一轨)与答错回复不在客户端:服务端只下发轨道、两段音频与说明,判定也在服务端。
//   原型交互:「▶ 播放这一段」听少了一轨的那段 → 点一列推子 = 指认被静音的是它,一下就交 { trackId, unmuted:[trackId] }。
// 答对:那一列绿圈 + 「对，X被静音了」+ 继续(作者的复原后说明跟在下面);答错:那一列变淡 + 红叉一句(2.2s 淡出)。
// 音频:只在本组件里开一个播放器,隐藏 / 收起 / 卸载都停掉并销毁。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkInline = require('../../utils/gk-inline.js');
const cyToast = require('../../../../utils/toast.js');
const { startCooldown, clearCooldown } = require('../../utils/mistake-cooldown.js');
const gkResult = require('../../utils/gk-result.js');
const { toList } = require('../../utils/kit-list.js');

const BARS = 24;

/** 字符串 → 32 位种子(FNV-1a)。同一个 id 永远画同一条波形。 */
function seedOf(text) {
  let h = 0x811c9dc5;
  const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 由 id 确定的装饰波形:BARS 根柱子,高度 20–100(百分比)。 */
function waveOf(id, count) {
  let x = seedOf(id) || 1;
  const n = count || BARS;
  const out = [];
  for (let i = 0; i < n; i++) {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    const env = 0.55 + 0.45 * Math.sin((i / n) * Math.PI);
    out.push(Math.round(20 + 80 * env * ((x % 1000) / 1000)));
  }
  return out;
}

/** 服务端轨道 → 本地行。on = 当前是否打开(开局按配置的 muted 取反);h = 推钮高度(原型 --h:30% + 17% × 序号)。 */
/** 推子往上推过这么多 px 才算「推上去了」(小于它是手抖,交给 tap 判轻触) */
const FADER_PUSH_PX = 24;

function rowsOf(tracks) {
  return (Array.isArray(tracks) ? tracks : []).map((t, i) => ({
    id: String(t && t.id || ''),
    label: String(t && t.label || ''),
    audio: String((t && (t.audio || t.audioUrl)) || ''),
    startMuted: !!(t && t.muted),
    on: !(t && t.muted),
    bars: waveOf(t && t.id),
    h: 30 + (i % 4) * 17,
    state: '',
  })).filter((row) => row.id);
}

/** 玩家亲手打开的轨:开局静音、现在开着。 */
function unmutedIds(rows) {
  return (rows || []).filter((row) => row.startMuted && row.on).map((row) => row.id);
}

/** 选中的那一轨开着才能确认。 */
function canConfirm(rows, selectedId) {
  const row = (rows || []).find((r) => r.id === selectedId);
  return !!(row && row.on);
}

/** 原型的结果句:对 =「对，X被静音了」;错 = 服务端的答错回复,没有就「X一直在响」。 */
function okLine(label) { return '对，' + (label || '这一轨') + '被静音了'; }
function badLine(label, feedback) { return String(feedback || '').trim() || ((label || '这一轨') + '一直在响'); }

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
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
  },
  observers: {
    failureSeq: function (value) {
      if (!value || this.data.locked || !this.data.submitting) return;
      this.setData({ submitting: false });
    },
    'show, tracks': function (show, tracks) { tracks = toList(tracks);
      if (!show) { this._signature = ''; this._stopAudio(); clearCooldown(this); gkResult.clearTimers(this); if (this.data.submitting || this.data.cooldownLeft) this.setData({ submitting: false, cooldownLeft: 0, cooldownPct: 0 }); return; }
      const signature = JSON.stringify(tracks || []);
      if (signature === this._signature) return;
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
      this.setData({ rows, submitting: false, locked: !!(passed || this.data.finished) });
      // 原型 api.ok / api.bad 每次追加一块新的 .gres:先收掉上一块,行的入场才会再演一遍(✓ / ✗ 另由 seq 重显)
      if (this.data.gres) this.setData({ gres: null });
      if (passed) {
        clearCooldown(this);
        this.setData({ cooldownLeft: 0, cooldownPct: 0 });
        gkResult.ok(this, okLine(row && row.label), { won: '听出 ' + ((row && row.label) || '') });
        return;
      }
      gkResult.bad(this, badLine(row && row.label, lastFeedback));
      if (!this.data.finished) startCooldown(this, this.data.mistakeCooldownSec);
    },
  },
  lifetimes: {
    detached() { clearCooldown(this); gkResult.clearTimers(this); this._destroyAudio(); },
  },
  pageLifetimes: {
    hide() { this._stopAudio(); },
  },
  methods: {
    _waveOf: waveOf,          // 纯算法出口,供单测
    _unmutedIds: unmutedIds,
    _canConfirm: canConfirm,
    _okLine: okLine,
    _badLine: badLine,

    /* 原型:点哪一轨就是说「被静音的是它」—— 一下就交。交的形状仍是服务端要的 trackId + 亲手打开的轨
       (指认它 = 把它打开),判定在服务端。 */
    onPick(e) {
      if (this.data.locked || this.data.submitting || this.data.cooldownLeft > 0) return;
      const id = e.currentTarget.dataset.id;
      const row = (this.data.rows || []).find((r) => r.id === id);
      if (!row || row.state === 'no') return;
      this._stopAudio();
      this.setData({ selectedId: id, submitting: true });
      this.triggerEvent('submit', { trackId: id, unmuted: [id] });
    },
    /* 1219 R6 BUG-20(乐队重聚 st6):推子能拖却什么都不发生 —— 真机上手指拖过推子 tap 不触发,而指认只挂在 tap 上。
       把推子往上推 = 把这一轨打开 = 指认它是被静音的那一轨。
       只在按下 / 松手两拍读坐标:用捕获阶段 capture-bind(与 press.wxs 占着的 bindtouchstart 同一节点共存,文档示例即此写法),
       拖的过程不 setData(Skyline 友好)。
       文档:https://developers.weixin.qq.com/miniprogram/dev/framework/component-framework/event-binding.html(事件的捕获阶段,基础库 1.5.0+)
             https://developers.weixin.qq.com/miniprogram/dev/framework/view/tap.html(触摸与点击事件均冒泡,catch 阻止冒泡) */
    onFaderStart(e) {
      const t = e && e.touches && e.touches[0];
      this._fader = t ? { id: e.currentTarget.dataset.id, y: Number(t.clientY) } : null;
    },
    onFaderMove() {},   // catchtouchmove 只为不让故事流跟着滚;拖的过程不画(不 setData)
    onFaderEnd(e) {
      const start = this._fader;
      this._fader = null;
      const t = e && e.changedTouches && e.changedTouches[0];
      if (!start || !t || start.id !== e.currentTarget.dataset.id) return;
      if (Number(t.clientY) - start.y <= -FADER_PUSH_PX) this.onPick(e);
    },
    /* 「▶ 播放这一段」:放少了一轨的那段(复原前);过了之后放复原后的。
       再点一下是从头再放(原型 play():先停掉在响的再重放),不是停 —— 离开 / 收起时才停。 */
    onPlay() {
      const src = this.data.passed ? (this.data.audioAfter || this.data.audioBefore) : (this.data.audioBefore || this.data.audioAfter);
      if (!src) return;
      this._play(src);
    },
    onClose() { this._signature = ''; this._stopAudio(); this.triggerEvent('close'); },

    _audio() {
      if (this._ctx) return this._ctx;
      if (typeof wx === 'undefined' || typeof wx.createInnerAudioContext !== 'function') return null;
      const ctx = wx.createInnerAudioContext();
      ctx.obeyMuteSwitch = false;
      ctx.onEnded(() => { if (this._ctx === ctx) this._playing = false; });
      ctx.onStop(() => { if (this._ctx === ctx) this._playing = false; });
      ctx.onError(() => {
        if (this._ctx !== ctx) return;
        this._playing = false;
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
    _stopAudio() {
      if (this._ctx) { try { this._ctx.stop(); } catch (err) { /* 已停 */ } }
      this._playing = false;
    },
    _destroyAudio() {
      const ctx = this._ctx;
      this._ctx = null;
      if (ctx) { try { ctx.stop(); ctx.destroy(); } catch (err) { /* 已销毁 */ } }
    },
  },
});
