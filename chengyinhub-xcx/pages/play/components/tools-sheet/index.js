'use strict';
/* tools-sheet:游玩页「游玩工具」(xfer-20261207 POP 车道,原型 stop.js openTools)。
 * 一张原型底部卡,从按下的 ⋯ 里长出来。行由页面插进来。
 * 「设置」交给页面 openPSheet('settings'):工具卡收回,设置卡单独长出(开关仍调页面上原来的方法)。
 *   <tools-sheet class="tsh-host" show="{{sessionToolsOpen}}" out="{{toolsOut}}" look="{{lookClass}}" title="{{topicName}}"
 *                reduced-motion="{{reducedMotion}}" bind:close="toggleSessionTools"> …行… </tools-sheet> */
const { t, attach } = require('../../../../utils/i18n.js')
const I18N_NS = require('../../i18n/play.js')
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

Component({
  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS);
    },
    detached() {
      if (this._i18nOff) this._i18nOff();
    },
  },
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    out: { type: Boolean, value: false },
    look: { type: String, value: '' },
    title: { type: String, value: '' },
    topGap: { type: Number, value: 0 },   /* 卡顶让出标题栏(px) */
    reducedMotion: { type: Boolean, value: false },
  },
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
      modal.show({ kicker: '暂停', title: t(I18N_NS, 'zm'), content: t(I18N_NS, 'zn'), cancelText: t(I18N_NS, 'all'), confirmText: t(I18N_NS, 'alm'),
        success: (res) => { if (res && res.confirm) page.goBackDetail(); } });
    },
    /* 原型 openTools → settings:工具卡先收,设置卡单独长出(pages/playkit/components/proto-sheets) */
    openSettings() {
      const page = pageOf(this);
      if (page && typeof page.openPSheet === 'function') page.openPSheet('settings');
    },
  },
});
