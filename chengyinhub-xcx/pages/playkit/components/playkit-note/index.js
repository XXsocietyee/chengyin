// cy-playkit-note · 留言(契约 §2.4)
//
// 写一句留给后来的人。审核本轮只做长度 + 预设短句两道(机审不接),
// 组件这边只保证:不超过 maxLength、空句不发、留过之后不再发第二遍。
// ★ 存哪儿是服务端的事(优先复用 dailySign 那套跨玩家存储),客户端不挑存储。
const keyboard = require('../playkit-typein/keyboard.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const gkInline = require('../../utils/gk-inline.js');
const kitDraft = require('../../utils/kit-draft.js');
const gkResult = require('../../utils/gk-result.js');
const { toList, keyed } = require('../../utils/kit-list.js');
const { holdSubmit, releaseSubmit } = require('../../utils/submit-hold.js');

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    prompt: { type: String, value: '' },
    maxLength: { type: Number, value: 60 },   // 原型 KIT.note textarea maxlength 60
    // 两份列表都可能以 {0:…} 进来:条数在 JS 里算好,WXML 不读 .length
    presets: { type: null, value: [], observer(v) { this.setData({ presetCount: toList(v).length }); } },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    previous: { type: null, value: [], observer(v) { this.setData({ prevCount: toList(v).length }); } },     // 前几条:{ text, at }
    mine: { type: String, value: '' },
    done: { type: Boolean, value: false },
    // 写了一半的那句存哪(页面给;空 = 不存)。中途退出重进还在(2026-09-24)
    draftKey: { type: String, value: '' },
    // 1219 R6:页面每确定失败一次加一。留言被拒后服务端回读成「已留过」(重玩 / 第二张票时这一站本来就留过)= 不是失败
    failureSeq: { type: Number, value: 0 },
  },
  data: { presetList: [], prevList: [],
    text: '',
    presetCount: 0,
    prevCount: 0,
    gres: null,
    gkWon: '',
    gkFlash: false,
  },
  observers: {
    'text': function () {
      const ready = !!String(this.data.text || '').trim();
      this.setData({ ready, chars: String(this.data.text || '').length });
    },
    previous(v) { this.setData({ prevList: keyed(v) }); },   // 真机 Q107c:_k 作 wx:key   /* 渲染用归一后的副本 prevList(不写回被监听的 previous:那是自触发 observer) */
    presets(v) { this.setData({ presetList: Array.from(new Set(toList(v).filter(Boolean))) }); },   // 真机 Q107c:短语本身作 wx:key(*this),去空去重   /* 渲染用归一后的副本 presetList(不写回被监听的 presets:那是自触发 observer) */
    failureSeq(value) { if (value && !this.data.done) { this._dupMaybe = true; releaseSubmit(this); } },
    'show, done, mine, maxLength': function (show, done, mine, maxLength) {
      // L02-040: 这一层收起时立刻落盘。只等停手的话，关掉再打开会读到少几个字的旧稿
      if (this.data.fullPlay && (!show || done)) keyboard.clear(this);
      if (!show) {
        releaseSubmit(this);
        if (done) kitDraft.drop(this);
        else kitDraft.flush(this);
        this._setVerdict('');
        return;
      }
      if (done) { releaseSubmit(this); kitDraft.drop(this); kitDraft.clear(this.data.draftKey); }
      // 原型 api.ok:服务端记下之后绿勾 + 一句 + 继续(重进看到已留过的不再震)
      // 1219 R6(9914001 st10 等):交上去回 400「这一句已经留下了」= 这一站上次已经留过(服务端开局时认领了旧的那句),
      // 页面回读后 done 到了:当成留下了,摆通过那一行,说清是上次那句
      if (done) {
        gkResult.ok(this, this._dupMaybe ? '这一句你上次已经留下了' : '留在了这里，下一个人会看到', { silent: !this._submitted, won: '留言' });
        this._setVerdict('win');
      } else {
        gkResult.reset(this);
        this._setVerdict('');
      }
      if (done) this._dupMaybe = false;
      this._submitted = false;
      const text = done ? String(mine || '') : String(kitDraft.read(this.data.draftKey).text || '');
      this.setData({
        text,
      });
    },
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
    detached() { this._detached = true; clearTimeout(this._blurTimer); kitDraft.flush(this); gkResult.clearTimers(this); releaseSubmit(this); },
  },
  pageLifetimes: { resize: keyboard.resize, hide() { if (this.data.fullPlay) keyboard.clear(this); kitDraft.flush(this); } },
  methods: {
    ...keyboard.methods,
    onInput(e) {
      if (this.data.done) return;
      const text = e.detail.value == null ? '' : String(e.detail.value);
      this.setData({
        text,
      });
      kitDraft.writeSoon(this, this.data.draftKey, { text });  // L02-040
    },
    onPickPreset(e) {
      if (this.data.done) return;
      const text = String(e.currentTarget.dataset.text || '');
      this.setData({
        text,
      });
      kitDraft.drop(this);
      kitDraft.write(this.data.draftKey, { text });
    },
    onConfirm(e) {
      if (this.data.fullPlay) return this.onEditDone(e);
      if (this.data.ready) this.onSubmit();
    },
    onEditDone(e) {
      if (this._detached || !this.data.fullPlay || !this.data.show || this.data.done || this._sending) return;
      if (typeof e.detail.value === 'string') this.onInput(e);
      if (String(this.data.text || '').trim()) this.onSubmit();
    },
    onSubmit() {
      if (this.data.done) return;
      if (!String(this.data.text || '').trim()) {
        // 原型每次 api.bad 都换一块新的 .gres:先收掉上一块,红叉才会再从点阵里显出一遍
        if (this.data.gres) this.setData({ gres: null });
        gkResult.bad(this, '写一句再留下');
        return;
      }   // 原型 api.bad('写一句再留下')
      // 连点两下只交一次:回执到之前(或 8 秒没回)不再交
      if (!holdSubmit(this)) return;
      if (this.data.fullPlay) keyboard.dismiss(this);
      // 留言提交不可撤销 —— 与作答同一档触感
      this._submitted = true;
      this.triggerEvent('submit', { text: String(this.data.text || '').trim() });   // 原型 ta.value.trim()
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
