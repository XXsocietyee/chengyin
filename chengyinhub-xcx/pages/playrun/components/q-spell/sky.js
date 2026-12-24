// 字块跟手（Skyline）：位置放在共享变量里，手指动只改这个数，不 setData。写法照 ../run-card/sky.js；普通页面归 drag.wxs
const W = typeof wx !== 'undefined' && wx.worklet ? wx.worklet : null;
const ok = (c) => !!(W && c.renderer === 'skyline' && typeof c.applyAnimatedStyle === 'function');
const REST = { x: 0, y: 0, z: 0.95 };
const LAG = { duration: 120 };   // 跟着手慢半拍，同 style.js 的 lift

function place(at) {
  return () => {
    'worklet';
    return { transform: `translate(${at.x.value.toFixed(1)}px,${at.y.value.toFixed(1)}px) scale(${at.z.value.toFixed(3)})` };
  };
}
module.exports = {
  ok,
  /** 那块字刚摆出来：从原处接上 */
  bind(c) {
    if (!c._ghost) c._ghost = { x: W.shared(REST.x), y: W.shared(REST.y), z: W.shared(REST.z) };
    c.applyAnimatedStyle('.qs__h', place(c._ghost));
  },
  rest(c) { if (c._ghost) Object.keys(REST).forEach((k) => { c._ghost[k].value = REST[k]; }); },
  to(c, x, y, z) { const g = c._ghost; if (!g) return; g.x.value = W.timing(x, LAG); g.y.value = W.timing(y, LAG); g.z.value = W.timing(z, LAG); },
};
