// cy-playkit-note · 留言(契约 §2.4)
//
// 写一句留给后来的人。审核本轮只做长度 + 预设短句两道(机审不接),
// 组件这边只保证:不超过 maxLength、空句不发、留过之后不再发第二遍。
// ★ 存哪儿是服务端的事(优先复用 dailySign 那套跨玩家存储),客户端不挑存储。
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const kitDraft = require('../../utils/kit-draft.js');
const gkResult = require('../../utils/gk-result.js');

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    prompt: { type: String, value: '' },
    maxLength: { type: Number, value: 40 },
    presets: { type: Array, value: [] },
    previous: { type: Array, value: [] },     // 前几条:{ text, at }
    mine: { type: String, value: '' },
    done: { type: Boolean, value: false },
    // 写了一半的那句存哪(页面给;空 = 不存)。中途退出重进还在(2026-09-24)
    draftKey: { type: String, value: '' },
  },
  data: {
    text: '',
    countLabel: '',
    canSubmit: false,
    gres: null,
    gkWon: '',
    gkFlash: false,
  },
  observers: {
    'show, done, mine, maxLength': function (show, done, mine, maxLength) {
      // L02-040: 这一层收起时立刻落盘。只等停手的话，关掉再打开会读到少几个字的旧稿
      if (!show) {
        if (done) kitDraft.drop(this);
        else kitDraft.flush(this);
        return;
      }
      if (done) { kitDraft.drop(this); kitDraft.clear(this.data.draftKey); }
      // 原型 api.ok:服务端记下之后绿勾 + 一句 + 继续(重进看到已留过的不再震)
      if (done) gkResult.ok(this, '留在了这里，下一个人会看到', { silent: !this._submitted, won: '留言' });
      else gkResult.reset(this);
      this._submitted = false;
      const text = done ? String(mine || '') : String(kitDraft.read(this.data.draftKey).text || '');
      this.setData({
        text,
        countLabel: text.length + '/' + (Number(maxLength) || 0),
        canSubmit: !done && !!text.trim(),
      });
    },
  },
  lifetimes: { detached() { kitDraft.flush(this); gkResult.clearTimers(this); } },
  pageLifetimes: { hide() { kitDraft.flush(this); } },
  methods: {
    onInput(e) {
      if (this.data.done) return;
      const text = e.detail.value == null ? '' : String(e.detail.value);
      this.setData({
        text,
        countLabel: text.length + '/' + (Number(this.data.maxLength) || 0),
        canSubmit: !!text.trim(),
      });
      kitDraft.writeSoon(this, this.data.draftKey, { text });  // L02-040
    },
    onPickPreset(e) {
      if (this.data.done) return;
      const text = String(e.currentTarget.dataset.text || '');
      this.setData({
        text,
        countLabel: text.length + '/' + (Number(this.data.maxLength) || 0),
        canSubmit: !!text.trim(),
      });
      kitDraft.write(this.data.draftKey, { text });
    },
    onSubmit() {
      if (this.data.done || !this.data.canSubmit) return;
      // 留言提交不可撤销 —— 与作答同一档触感
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this.triggerEvent('submit', { text: this.data.text });
    },
    onClose() {
      if (this.data.done) kitDraft.drop(this);
      else kitDraft.flush(this);
      this.triggerEvent('close');
    },
  },
});
