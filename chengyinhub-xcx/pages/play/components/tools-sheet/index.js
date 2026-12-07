'use strict';
/* tools-sheet:游玩页「游玩工具」(xfer-20261207 POP 车道,原型 stop.js openTools)。
 * 替换右上角「更多」角菜单:一张原型底部卡(components/proto-pop/sheet,主包),从按下的 ⋯ 里长出来、收回 ⋯。
 * 行由页面插进来(行内容与守卫一字不改),行样式见同目录 rows.wxss(页面 index.wxss 一行 @import)。
 *   <tools-sheet class="tsh-host" show="{{sessionToolsOpen}}" out="{{toolsOut}}" look="{{lookClass}}" title="{{topicName}}"
 *                reduced-motion="{{reducedMotion}}" bind:close="toggleSessionTools"> …行… </tools-sheet> */
Component({
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    out: { type: Boolean, value: false },
    look: { type: String, value: '' },
    title: { type: String, value: '' },
    reducedMotion: { type: Boolean, value: false },
  },
  methods: {
    onClose(e) { this.triggerEvent('close', (e && e.detail) || {}); },
  },
});
