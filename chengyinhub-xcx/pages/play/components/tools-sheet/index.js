'use strict';
/* tools-sheet:游玩页「游玩工具」(xfer-20261207 POP 车道,原型 stop.js openTools)。
 * 一张原型底部卡,从按下的 ⋯ 里长出来。行由页面插进来。
 * 「设置」再开一张卡:动态效果 / 大字号 / 角色语音 / 背景音乐,开关仍调页面上原来的方法。
 *   <tools-sheet class="tsh-host" show="{{sessionToolsOpen}}" out="{{toolsOut}}" look="{{lookClass}}" title="{{topicName}}"
 *                reduced-motion="{{reducedMotion}}" bind:close="toggleSessionTools"> …行… </tools-sheet> */
const { recordPressOrigin } = require('../../../../components/proto-pop/origin.js');
const modal = require('../../../../utils/modal.js');

function pageOf(comp) {
  const seen = [];
  let cur = comp;
  while (cur && seen.indexOf(cur) < 0 && seen.length < 8) {
    seen.push(cur);
    if (typeof cur.toggleReducedMotion === 'function') return cur;
    if (typeof cur.selectOwnerComponent !== 'function') break;
    cur = cur.selectOwnerComponent();
  }
  if (typeof getCurrentPages === 'function') {
    try {
      const pages = getCurrentPages();
      const page = pages && pages.length ? pages[pages.length - 1] : null;
      if (page && typeof page.toggleReducedMotion === 'function') return page;
    } catch (e) { /* 单测里没有页面栈 */ }
  }
  return null;
}

function prefsOf(page) {
  const d = (page && page.data) || {};
  const who = d.companionInfo && d.companionInfo.name ? String(d.companionInfo.name) : '';
  return [
    { key: 'motion', label: '动态效果', sub: '章节开场与背景动画', on: !d.reducedMotion },
    { key: 'type', label: '大字号', sub: '阅读文字放大一档', on: !!d.readingBig },
    { key: 'voice', label: '角色语音', sub: who ? (who + ' 开口说话') : '开口说话', on: !!d.narrationOn },
    { key: 'music', label: '背景音乐', sub: '主题配乐', on: d.themeBgmOn !== false },
  ];
}

Component({
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    out: { type: Boolean, value: false },
    look: { type: String, value: '' },
    title: { type: String, value: '' },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { settingsOn: false, settingsOut: false, prefs: [], plain: false },
  observers: { look(v) { this.setData({ plain: /look-press--plain/.test(v) }); } },   /* 主题选了「轻按」就不弹 */
  lifetimes: { detached() { clearTimeout(this._setT); } },
  methods: {
    onClose(e) { this.triggerEvent('close', (e && e.detail) || {}); },
    /* 设置行在组件里面,按下记录要交回页面,底部卡才能从这行长出来。 */
    onPressOrigin(r) {
      const page = pageOf(this);
      if (page && typeof page.onPressOrigin === 'function') page.onPressOrigin(r);
      else recordPressOrigin(page || this, r);
    },
    /* 原型 leaveConfirm:先问一句(弹窗按外观换皮),确认后走页面原有的返回 */
    onLeave() {
      const page = pageOf(this);
      if (!page || typeof page.goBackDetail !== 'function') return;
      this.triggerEvent('close', {});
      modal.show({ title: '回到主题列表？', content: '进度会保存在这一站，回来时从这里继续。', cancelText: '留在故事里', confirmText: '回到主题',
        success: (res) => { if (res && res.confirm) page.goBackDetail(); } });
    },
    openSettings() {
      clearTimeout(this._setT);
      this.setData({ settingsOn: true, settingsOut: false, prefs: prefsOf(pageOf(this)) });
    },
    closeSettings() {
      clearTimeout(this._setT);
      if (!this.data.settingsOn) return;
      if (this.data.reducedMotion) { this.setData({ settingsOn: false, settingsOut: false }); return; }
      this.setData({ settingsOut: true });
      this._setT = setTimeout(() => this.setData({ settingsOn: false, settingsOut: false }), 380);
    },
    onPref(e) {
      const key = e.currentTarget.dataset.key;
      const page = pageOf(this);
      if (!page) return;
      if (key === 'motion' && page.toggleReducedMotion) page.toggleReducedMotion();
      else if (key === 'type' && page.toggleReadingBig) page.toggleReadingBig();
      else if (key === 'voice' && page.toggleNarration) page.toggleNarration();
      else if (key === 'music' && page.toggleThemeBgm) page.toggleThemeBgm();
      this.setData({ prefs: prefsOf(page) });
    },
  },
});
