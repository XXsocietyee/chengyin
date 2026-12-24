'use strict';
// 心碎、星拼的时候题面先让开：淡到 .2，网页 proto/run/src/run.css:47 .fl-q .jn-q，进出都是 .25 秒。
// 题面在 q-shell 里面，样式够不着，用组件自己的动画接口：WebView 是 animate，Skyline 是共享变量。
const SEL = '.qs__stem', LOW = 0.2, MS = 250;

function createDim() {
  let on = null;
  const sky = (c, ms) => {
    const { shared, timing } = wx.worklet;
    if (!on || on.c !== c) {
      const v = shared(1);
      on = { c, v, off: null };
      getApp().globalData.bindTo(c, 'dim', SEL, () => { 'worklet'; return { opacity: v.value }; });
    }
    clearTimeout(on.off);
    on.v.value = timing(LOW, { duration: MS });
    on.off = setTimeout(() => { on.v.value = timing(1, { duration: MS }); }, ms);
  };
  const web = (c, ms) => {
    const all = ms + MS;
    c.animate(SEL, [{ offset: 0, opacity: 1, ease: 'ease' }, { offset: MS / all, opacity: LOW, ease: 'linear' }, { offset: ms / all, opacity: LOW, ease: 'ease' }, { offset: 1, opacity: 1 }], all, () => { c.clearAnimation(SEL, { opacity: true }); });
  };
  return {
    run(c, ms) {
      if (!c || !(ms > MS)) return;
      try {
        if (c.renderer === 'skyline') { if (wx.worklet && c.applyAnimatedStyle) sky(c, ms); } else if (c.animate) web(c, ms);
      } catch (e) { /* 老基础库没有：题面不让，别的照演 */ }
    },
    free() { if (on) clearTimeout(on.off); on = null; },
  };
}

module.exports = { createDim };
