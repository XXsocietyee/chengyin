'use strict';
/* 圣诞颂歌 · 到站就是一个弹窗(业主 2026-12-14 第五版 arr-near / arr-far:「不需要有背景 就是弹窗就好了」)。
 * 和故事流里开始一个玩法时的弹窗同一套(pages/play/play-stage.wxss 的 .lk-pop.ks,apply-shared 吃页面样式):
 * 标题行(第 N 站 · 章名)· 一张图 · 站名 · 一句 · 距离;底下「导航」「我已到达」,没有任何扫码。
 * 离得远时距离那一行写「离这一站还有 N 米」(页面原有的宽松到站判定给的那句),不跳别的页面。 */
Component({
  properties: {
    node: { type: Object, value: null },
    cover: { type: String, value: '' },
    out: { type: Boolean, value: false },   // 页面 closeSheet 的 280ms 收起:走 .lk-popwrap--mo 的淡出
    chapter: { type: String, value: '' },
    far: { type: String, value: '' },
    reducedMotion: { type: Boolean, value: false },
  },
  data: { on: false, imgIn: false },
  lifetimes: {
    attached() { this._t = setTimeout(() => this.setData({ on: true }), this.data.reducedMotion ? 0 : 16); },
    detached() { clearTimeout(this._t); },
  },
  methods: {
    noop() {},
    onImg() { this.setData({ imgIn: true }); },
    close() { this.triggerEvent('close'); },
    nav() { this.triggerEvent('nav'); },
    go() { this.triggerEvent('go'); },
  },
});
