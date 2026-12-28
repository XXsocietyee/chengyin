// cy-playkit-profile · 角色建档(契约 §2.1;2026-12-07 版式照原型 web/src/world/games.js KIT.profile)
//
// 一张表一屏填完(原型:每题一个小标签 + 输入框,最后「建档」),不再逐题翻页。
// text 输入 / pick 点选,可选头像。
// ★ options[].effects 服务端不下发(契约 §2.1)—— 数值加成是暗的,组件也不许自己算:
//   这里只收「玩家填了什么」,effects 由服务端落到它自己的 state 变量上。
// ★ 提交一次即锁档(服务端 done 后拒绝改档),组件看到的 done 就是服务端的权威值。
const keyboard = require('../playkit-typein/keyboard.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkInline = require('../../utils/gk-inline.js');
const kitDraft = require('../../utils/kit-draft.js');
const gkResult = require('../../utils/gk-result.js');
const mediaDenied = require('../../utils/media-denied.js');
const { holdSubmit, releaseSubmit } = require('../../utils/submit-hold.js');
/* 类数组归一(与 pages/playkit/utils/kit-list.js 同一份;本组件在单测沙箱里只放行固定几个依赖,不能多 require) */
function toList(v) { if (Array.isArray(v)) return v; if (!v || typeof v !== 'object') return []; return Object.keys(v).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b).map((k) => v[k]); }

/** 一题算不算答了:空格不算;点选必须是配置里的一项;文字不超长 */
function answered(q, form) {
  const value = String((form || {})[q.key] || '').trim();
  if (!value) return false;
  return q.kind === 'pick'
    ? (q.options || []).some(o => o.key === value)
    : value.length <= (q.maxLength || 12);
}

/** 原型 gameApi:判对 = 彩色抖点波(台面 ring(false)),判错 = 红波(台面 nudge());波由台面画,这里只报一声 */
function stageWave(comp, bad) { gkResult.judge(comp, bad); }

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    show: { type: Boolean, value: false },
    inline: { type: Boolean, value: false },
    title: { type: String, value: '' },
    lead: { type: String, value: '' },
    // { enabled, required }:头像位开不开、必不必填
    avatar: { type: Object, value: {} },
    questions: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    answers: { type: Object, value: {} },
    avatarUrl: { type: String, value: '' },
    done: { type: Boolean, value: false },
    // 填了一半的草稿存哪(页面按账号 + 局 + 站给;空 = 不存)。中途退出重进接着填(2026-09-24)
    draftKey: { type: String, value: '' },
  },
  lifetimes: {
    attached() {
      const owner = this.selectOwnerComponent && this.selectOwnerComponent();
      const host = owner && owner.data;
      if (host && host.kit && !host.inline && !host.carol) {
        this._window = keyboard.windowHeight();
        this.setData({ fullPlay: true });
      }
    },
    ready() { if (this.data.fullPlay && this.data.show && this.data.done) this._setVerdict('win'); },
    detached() { this._detached = true; clearTimeout(this._blurTimer); clearTimeout(this._busyTimer); kitDraft.flush(this); gkResult.clearTimers(this); releaseSubmit(this); },
  },
  pageLifetimes: { resize: keyboard.resize, hide() { if (this.data.fullPlay) keyboard.clear(this); kitDraft.flush(this); } },
  data: {
    form: {},
    rows: [],
    avatarEnabled: false,
    avatarRequired: false,
    ctaLabel: '建档',
    sending: false,
    gres: null,
    gkWon: '',
    gkFlash: false,
  },
  observers: {
    'form, questions, avatar, avatarUrl, sending': function () {
      const ready = !this.data.sending && this._complete(this.data.form);
      if (ready !== this.data.ready) this.setData({ ready });
    },
    'show, questions, answers, done': function (show, questions, answers, done) { questions = toList(questions);
      // L02-040: 这一层收起时立刻落盘。只等停手的话，关掉再打开会读到少几个字的旧稿
      if (this.data.fullPlay && (!show || done)) keyboard.clear(this);
      if (!show) {
        if (done) kitDraft.drop(this);
        else kitDraft.flush(this);
        this._formSignature = '';
        this._setVerdict('');
        return;
      }
      const signature = JSON.stringify([questions, answers, done]);
      if (signature === this._formSignature) return;
      this._formSignature = signature;
      const form = {};
      const rows = [];
      (questions || []).forEach((q) => {
        if (!q || !q.key) return;
        const v = answers && answers[q.key];
        form[q.key] = v == null ? '' : String(v);
        rows.push({ key: q.key, label: q.label || q.key, kind: q.kind === 'pick' ? 'pick' : 'text',
          maxLength: q.maxLength || 12, placeholder: q.placeholder || q.hint || '', options: q.options || [] });
      });
      clearTimeout(this._busyTimer);
      releaseSubmit(this);   // 回执到了(落档或被退回):放开「建档」
      if (done) { kitDraft.drop(this); kitDraft.clear(this.data.draftKey); }
      else {
        const draft = kitDraft.read(this.data.draftKey);
        Object.keys(form).forEach((k) => { if (!form[k] && draft.form && draft.form[k]) form[k] = String(draft.form[k]); });
      }
      const avatar = this.data.avatar || {};
      this.setData({ form, rows, sending: false, avatarEnabled: !!avatar.enabled, avatarRequired: !!avatar.required });
      // 原型 api.ok:落档之后绿勾 + 一句 + 继续;只有刚在这一屏交上去的才震
      if (done) {
        const first = (questions || []).find(q => q && q.key);
        const opt = first && first.kind === 'pick' ? (first.options || []).find(o => o.key === form[first.key]) : null;
        const a = first ? (opt ? (opt.label || opt.key) : form[first.key]) : '';
        gkResult.ok(this, '档案已建好，后面的故事会用到它', { silent: !this._submitted, won: '建档' + (a ? ' · ' + a : '') });
        this._setVerdict('win');
        if (this._submitted) stageWave(this, false);
      }
      else {
        if (this.data.gres && this.data.gres.ok) gkResult.reset(this);
        this._setVerdict('');
      }
      this._submitted = false;
    },
    'avatar, avatarUrl': function () {
      const avatar = this.data.avatar || {};
      this.setData({ avatarEnabled: !!avatar.enabled, avatarRequired: !!avatar.required });
    },
  },
  methods: {
    ...keyboard.methods,
    _answered: answered,     // 纯算法出口,供单测

    /** 整张表齐不齐:每题都答了(空格不算),必填头像已上传 */
    _complete(form) {
      const questions = toList(this.data.questions);
      const avatar = this.data.avatar || {};
      if (!questions.length) return false;
      if (questions.some(q => q && q.key && !answered(q, form))) return false;
      return !(avatar.enabled && avatar.required && !this.data.avatarUrl);
    },

    // L02-040:一次按键一次 setData,停手再落盘
    onInput(e) {
      const key = e.currentTarget.dataset.key;
      if (!key || this.data.done) return;
      const form = Object.assign({}, this.data.form);
      form[key] = e.detail.value == null ? '' : String(e.detail.value);
      this.setData({ form });
      kitDraft.writeSoon(this, this.data.draftKey, { form });
    },

    onPick(e) {
      if (this.data.done) return;
      const key = e.currentTarget.dataset.key;
      const value = e.currentTarget.dataset.opt;
      if (!key) return;
      const form = Object.assign({}, this.data.form);
      form[key] = String(value == null ? '' : value);
      this.setData({ form });
      kitDraft.drop(this);
      kitDraft.write(this.data.draftKey, { form });
    },

    /** 头像只是**选一张**:上传是两步走,页面传完把地址写回 avatarUrl 属性 */
    onAvatar() {
      if (this.data.done || this._choosing) return;
      this._choosing = true;
      wx.chooseMedia({
        complete: () => { this._choosing = false; },
        count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['compressed'],
        success: (res) => {
          const file = (res && res.tempFiles && res.tempFiles[0]) || {};
          if (!file.tempFilePath) return;
          this.triggerEvent('avatar', { tempFilePath: file.tempFilePath, size: file.size });
        },
        fail: (err) => { mediaDenied.guideIfDenied(err); },   // 相册 / 相机权限被拒:去设置的引导(同拍照站)
      });
    },

    /** 「建档」:缺一项 → 原型 api.bad('每一项都填一下');齐了只报原始输入,加成与落档都在服务端 */
    onEditDone(e) {
      if (this._detached || !this.data.fullPlay || !this.data.show || this.data.done || this._sending) return;
      if (this._field && this._field !== e.currentTarget.id) return;
      if (typeof e.detail.value === 'string') this.onInput(e);
      if (this._complete(this.data.form)) this.onSubmit();
    },
    onSubmit() {
      if (this.data.done) return;
      if (!this._complete(this.data.form)) {
        // 原型每次 api.bad 都换一块新的 .gres:先收掉上一块,红叉才会再从点阵里显出一遍
        if (this.data.gres) this.setData({ gres: null });
        gkResult.bad(this, '每一项都填一下'); stageWave(this, true); return;
      }
      // 连点两下只交一次:回执到之前(或 8 秒没回)不再交
      if (!holdSubmit(this)) return;
      if (this.data.fullPlay) {
        keyboard.dismiss(this);
        // 只映射 submit-hold 的等待态。回执提前到时取消，超时后按当前表单重新判断。
        this.setData({ sending: true });
        this._busyTimer = setTimeout(() => this.setData({ sending: false }), 8000);
      }
      // 档案提交不可撤销 —— 与作答同一档触感
      this._submitted = true;
      this.triggerEvent('submit', {
        answers: Object.assign({}, this.data.form),
        avatarUrl: this.data.avatarUrl || '',
      });
    },

    _setVerdict(next) {
      const stage = typeof this.selectComponent === 'function' ? this.selectComponent('#cy-play-stage') : null;
      if (stage && typeof stage.setData === 'function' && (stage.data || {}).verdict !== next) stage.setData({ verdict: next });
    },
    onClose() {
      if (this.data.fullPlay) keyboard.dismiss(this);
      this._setVerdict('');
      if (this.data.done) kitDraft.drop(this);
      else kitDraft.flush(this);
      this.triggerEvent('close');
    },
  },
});
