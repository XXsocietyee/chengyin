'use strict';
/* 弹层里的按钮被按下时,把它的矩形记到当前页上(原型 spring.js LAST_PRESS 是整页一个)。
 * utils/wxs/press.wxs 在带 data-press-origin 的委托根上调宿主组件的 onPressOrigin;弹层不一定挂在按下的那个组件里
 * (工具单里点「切换章节」,弹窗挂在页面上),所以统一记到栈顶页,proto-pop / proto-sheet 的 pressOrigin() 最后会看那里。 */
const { recordPressOrigin } = require('./origin.js');

function topPage() {
  if (typeof getCurrentPages !== 'function') return null;
  try { const pages = getCurrentPages(); return pages && pages.length ? pages[pages.length - 1] : null; } catch (e) { return null; }
}

const define = typeof Behavior === 'function' ? Behavior : (o) => o;

module.exports = define({
  methods: {
    onPressOrigin(r) { recordPressOrigin(topPage() || this, r); },
  },
});
