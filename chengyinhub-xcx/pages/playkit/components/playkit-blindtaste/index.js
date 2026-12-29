const { stepIcons, stepsA11yLabel } = require('../../utils/playkit-steps.js');
const motion = require('../../../../utils/motion.js');
const gkResult = require('../../utils/gk-result.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const cyToast = require('../../../../utils/toast.js');
const { startCooldown, clearCooldown } = require('../../utils/mistake-cooldown.js');
const gkInline = require('../../utils/gk-inline.js');   // gkInl:嵌在故事流里 = 自己画原型那张卡(盲品没有 inline 属性,读分发器的)
const { toList } = require('../../utils/kit-list.js');
// cy-playkit-blindtaste · 闭眼盲品(2026-10-23 主人定稿:城瘾 D20 与盲品试玩原型)
//
// 三步:领小样 → 按住闭眼 3 秒 → 睁眼作答。闭眼是这个玩法的规则本身,所以做成一个
// 要按住的动作:眼皮合上、屏幕全黑,中途松手就算偷看,要重新闭。
// 点中哪一项就是作答。这里只发 answer,不本地判对错 —— 对错是服务端的事,
// 前端自己判就等于把答案发到客户端。

const TASTE_SECONDS = 3;

/** 已经作答过(回执回填了 selectedKey / locked)就直接停在作答那一步 */
function startStage(selectedKey, locked) { return selectedKey || locked ? 2 : 0; }

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  data: { full: false, optionList: [],
    gres: null,   // 就地结果行(utils/gk-result.js):错「不是这一种」2.2s 淡;对 = 「继续」
    stepIcons: stepIcons('blindtaste'),
    stage: 0,           // 0 领小样 · 1 闭眼尝 · 2 作答
    chosenKey: '',      // F04 确认前选中的那一条(可以换)
    answering: false,   // F04 已确认、等服务端回执
    eyes: 'open',       // open | closed | peek
    count: TASTE_SECONDS,
    breathIn: false,
    opened: false,
    lifted: -1,
    cooldownLeft: 0,
    cooldownPct: 0,
  },
  properties: {
    show:     { type: Boolean, value: false },
    eyebrow:  { type: String,  value: '闭眼味觉师 · 盲品' },
    title:    { type: String,  value: '' },
    // 整句步骤说明只给读屏(图形步骤行的 aria-label)。默认值兜底,服务端没配也听得到。
    steps:    { type: String,  value: stepsA11yLabel('blindtaste') },
    // [{ key: 'A', label: '桂花乌龙' }, ...]
    options:  { type: null,    value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    xpLabel:  { type: String,  value: '' },
    // 已作答的项;由页面在服务端回执后回填,组件不自己记(刷新后不能装作答过)
    selectedKey: { type: String, value: '' },
    locked:   { type: Boolean, value: false },
    // L02-003
    attempts: { type: Number, value: 0 },
    mistakeCooldownSec: { type: Number, value: 0 },
  },
  observers: {
    options(v) { this.setData({ optionList: toList(v) }); },   /* 渲染用归一后的副本 optionList(不写回被监听的 options:那是自触发 observer) */
    'show, selectedKey, locked': function (show, selectedKey, locked) {
      // L02-003
      if (!show) { if (this.data.full) this._shownOnce = false; this._stopTaste(); clearCooldown(this); this._setVerdict(''); if (this.data.answering || this.data.cooldownLeft) this.setData({ answering: false, cooldownLeft: 0, cooldownPct: 0 }); return; }
      if (this._seenAttempts == null) this._seenAttempts = Number(this.data.attempts) || 0;
      if (selectedKey || locked) { clearCooldown(this); if (this.data.cooldownLeft) this.setData({ cooldownLeft: 0, cooldownPct: 0 }); }
      // 刚交完这一次、服务端认了:台面画一次彩色点阵波(原型 api.ok → ditherWave)
      if (selectedKey) {
        if (this.data.answering) gkResult.judge(this, false);
        if (!this.data.gres || !this.data.gres.ok) gkResult.ok(this, '', { quiet: true, silent: true });
        this._setVerdict('win');
      } else if (this.data.gres && this.data.gres.ok) {
        gkResult.reset(this);
        this._setVerdict('');
      }
      const stage = this.data.full ? 2 : startStage(selectedKey, locked);
      if (this.data.full && !selectedKey && !locked && this._shownOnce) return;
      if (stage === 2 || this._shownOnce !== true) {
        this._shownOnce = true;
        this.setData({ stage, eyes: 'open', opened: stage === 2, chosenKey: '', answering: false });
        if (stage === 0) this._liftCups();
      }
    },
    attempts: function (value) {
      const now = Number(value) || 0;
      const seen = this._seenAttempts;
      this._seenAttempts = now;
      if (!this.data.show || seen == null || now <= seen || this.data.locked || this.data.selectedKey) return;
      if (this.data.answering) this.setData({ answering: false });
      // 判错:台面过一次红色点阵波(原型 api.bad)
      const st = this.selectComponent('#cy-play-stage'); gkResult.judge(this, true);
      this._setVerdict('fail');
      gkResult.bad(this, '不是这一种', { quiet: true, silent: true, stay: true });
      startCooldown(this, this.data.mistakeCooldownSec);
    },
  },
  lifetimes: {
    attached() {
      const host = this.selectOwnerComponent && this.selectOwnerComponent();
      const full = !this.data.inline && !this.data.gkInl && !(host && host.data && (host.data.inline || host.data.carol));
      if (full) clearTimeout(this._liftT);
      this.setData(full ? { full, stage: 2, opened: true } : { full });
    },
    ready() { if (this.data.show && this.data.selectedKey) this._setVerdict('win'); },
    detached() { this._gone = true; clearCooldown(this); this._stopTaste(); clearTimeout(this._liftT); clearTimeout(this._peekT); clearTimeout(this._openT); clearTimeout(this._nudgeT); },
  },
  pageLifetimes: { hide() { if (this.data.eyes === 'closed') this.onEyesOpen(); } },
  methods: {

    /** 杯子挨个抬一下 —— 店员把小样摆上桌 */
    _liftCups() {
      if (this.data.reducedMotion) return;
      const n = toList(this.data.options).length;
      let i = 0;
      const step = () => {
        this.setData({ lifted: i < n ? i : -1 });
        if (i++ < n) this._liftT = setTimeout(step, 220);
      };
      this._liftT = setTimeout(step, 300);
    },
    onGot() {
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });
      this.setData({ stage: 1 });
    },
    onEyesClose() {
      if (this.data.stage !== 1 || this.data.eyes === 'closed') return;
      this._closedAt = Date.now();
      this._tasted = false;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });
      this.setData({ eyes: 'closed', count: TASTE_SECONDS, breathIn: true });
      this._tick = setInterval(() => {
        const left = Math.max(0, TASTE_SECONDS - Math.floor((Date.now() - this._closedAt) / 1000));
        if (left === 0 && !this._tasted) { this._tasted = true; motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' }); }
        // 呼吸圈一秒一涨一缩:用 transition 来回切,不另起关键帧
        this.setData({ count: left, breathIn: !this.data.breathIn });
      }, 1000);
    },
    _stopTaste() { if (this._tick) clearInterval(this._tick); this._tick = null; },
    onEyesOpen() {
      if (this.data.eyes !== 'closed') return;
      this._stopTaste();
      this._released = Date.now();
      const tasted = this._tasted || Date.now() - this._closedAt >= TASTE_SECONDS * 1000;
      if (!tasted) {
        // 偷看:眼皮弹开一条缝又回去,按钮还在,重新闭
        this.setData({ eyes: 'peek' });
        // L02-159
        clearTimeout(this._peekT);
        this._peekT = setTimeout(() => { if (this.data.eyes === 'peek') this.setData({ eyes: 'open' }); }, 380);
        cyToast('偷看了？再闭一次眼');
        return;
      }
      this.setData({ eyes: 'open', stage: 2, opened: false });
      clearTimeout(this._openT);
      this._openT = setTimeout(() => this.setData({ opened: true }), 30);
    },
    // 读屏 / 轻点:不按住也能走,点一下就闭眼,再点一下睁眼
    onEyesTap() {
      if (this._released && Date.now() - this._released < 500) return;
      if (this.data.eyes === 'closed') this.onEyesOpen(); else this.onEyesClose();
    },
    /* F04:点一条只是选中,确认前可以换;按「确认选择」才作答(作答不可撤销)。 */
    onPick(e) {
      if (this.data.locked || this.data.selectedKey || this.data.stage !== 2 || this.data.answering) return;
      const key = e.currentTarget.dataset.key;
      if (!key) return;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });
      if (this.data.gres && !this.data.gres.ok) this.onRetry();
      this.setData({ chosenKey: key });
    },
    onRetry() {
      if (this.data.locked || this.data.selectedKey || this.data.answering) return;
      gkResult.reset(this);
      this._setVerdict('');
      this.setData({ chosenKey: '' });
    },
    onConfirm() {
      if (this.data.full && this.data.gres && !this.data.gres.ok) return;
      if (this.data.locked || this.data.selectedKey || this.data.stage !== 2 || this.data.answering || this.data.cooldownLeft > 0) return;
      const key = this.data.chosenKey;
      if (!key) {
        if (this._nudgeT) clearTimeout(this._nudgeT);
        this.setData({ nudgeOpts: true });
        this._nudgeT = setTimeout(() => { this._nudgeT = null; if (!this._gone) this.setData({ nudgeOpts: false }); }, 450);
        return;
      }
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this.setData({ answering: true });
      this.triggerEvent('answer', { key });
    },
    _setVerdict(next) {
      const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    onClose() { this._setVerdict(''); this.triggerEvent('close'); },
  },
});
