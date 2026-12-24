/* 位置在渲染层自己挪，不走 setData（Skyline 的共享变量）。宠物的气泡、恢复球的气泡、托盘里的球和饼干用。
   普通页面没有这个，on() 是假，调用的地方照旧 setData。节点拆掉时绑定自己就没了，重新挂上要再绑一次。 */
const W = () => (typeof wx !== 'undefined' && wx.worklet) || null;
const on = c => !!(W() && c.renderer === 'skyline' && typeof c.applyAnimatedStyle === 'function');
const shared = v => W().shared(v);
/** 把 sel 绑到一个共享变量上；f 是下面几种 */
const tie = (c, sel, f, ...p) => getApp().globalData.bindTo(c, 'run-pet', sel, f(...p), { immediate: true });
/* {x, y}：整块挪 */
const slide = p => () => { 'worklet'; const v = p.value; return { transform: 'translate3d(' + v.x + 'px,' + v.y + 'px,0)' }; };
/* 气泡 {l, b, tail}，b 离底多高，和 scene.js 一样从底边往上长：它自己的 transform 留给弹出来那一下 */
const spot = p => () => { 'worklet'; const v = p.value; return { left: v.l + 'px', bottom: v.b + 'px' }; };
const tip = p => () => { 'worklet'; return { left: p.value.tail + 'px' }; };
module.exports = { on, shared, tie, slide, spot, tip };
