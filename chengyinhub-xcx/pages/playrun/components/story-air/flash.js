// 亮一下：几十毫秒里走好几个亮度，一次交代清楚，不逐帧写。WebView 用组件的 animate，Skyline 用共享变量。
// curve = [[第几毫秒, 多亮], …]，从 0 毫秒开始，最后回到 0。
const styles = require('./styles.js');
const sky = (c, sel, curve) => {
  const { shared, timing, sequence, Easing } = wx.worklet, all = c._lit || (c._lit = {});
  if (!all[sel]) { const v = all[sel] = shared(0); styles.bind(c, sel, () => { 'worklet'; return { opacity: v.value }; }); }
  all[sel].value = curve[0][1];
  all[sel].value = sequence(...curve.slice(1).map(([t, k], i) => timing(k, { duration: Math.max(1, t - curve[i][0]), easing: Easing.linear })));
};
const web = (c, sel, curve) => {
  const all = curve[curve.length - 1][0];
  c.animate(sel, curve.map(([t, k]) => ({ offset: t / all, opacity: k, ease: 'linear' })), all, () => c.clearAnimation(sel, { opacity: true }));
};

module.exports = {
  play(c, sel, curve) {
    try {
      if (c.renderer === 'skyline') { if (wx.worklet && c.applyAnimatedStyle) sky(c, sel, curve); } else if (c.animate) web(c, sel, curve);
    } catch (e) { /* 老基础库没有：不打闪，别的照动 */ }
  },
  stop(c, sels) {
    sels.forEach((sel) => { try { if (c._lit && c._lit[sel]) c._lit[sel].value = 0; else if (c.renderer !== 'skyline' && c.clearAnimation) c.clearAnimation(sel, { opacity: true }); } catch (e) { /* 节点已经没了 */ } });
  },
};
