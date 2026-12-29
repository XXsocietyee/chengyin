'use strict';
const toast = require('../../../utils/toast.js');
/* r17 包体:只「记一笔」(埋点)、不看返回值也不挂忙碌态的 mixin 方法放在 playkit 分包(进游玩页即预下载),页上留同名桩。
 * 第一次调用 require.async 载入,载好后按调用顺序转给真方法(同 this、同参数),之后同步直调。
 * 载不到(弱网 / 分包下载失败)就跳过这一笔:不抛未处理的 rejection,下次调用再试;玩家的操作照常走完。 */
function lazyMixin(load, names) {
  let mod = null, p = null, args = [];
  const get = () => p || (p = load().then((m) => (mod = m.methods.apply(null, args)), (e) => { p = null; throw e; }));
  const api = {};
  names.forEach((n) => {
    api[n] = function () {
      const a = arguments;
      if (mod) return void mod[n].apply(this, a);
      get().then((m) => m[n].apply(this, a)).catch(() => {});
    };
  });
  return { methods(...a) { args = a; return api; } };   // methods(req) 之类的参数原样交给真模块
}
/* 点了才用的整块动作（背包里的交换、共同方案、节点操作、合作提示）：同名的桩，第一次点时取过来，之后同步直调，返回值照给。
 * 取不到就说一声，再点会再取；取的时候页面已经关了就算了。桩不换成真方法：页面给方法包过一层的（tap.js）照旧管用。
 * scripts/lib/xcx-scan.js 顺着「X = clickMixin(() => require.async('…')」找真方法。 */
function clickMixin(load, names) {
  let mod = null, p = null, args = [];
  const get = () => p || (p = Promise.resolve().then(load).then((m) => (mod = m.methods.apply(null, args)), (e) => { p = null; throw e; }));
  const api = {};
  names.forEach((n) => {
    api[n] = function () {
      const a = arguments;
      if (mod) return mod[n].apply(this, a);
      return get().then((m) => (this._playDisposed ? false : m[n].apply(this, a)), () => { if (!this._playDisposed) toast('没连上，再点一次'); return false; });
    };
  });
  return { ready: () => !!mod, load: get, methods(...a) { args = a; mod = p = null; return api; }, warm() { if (!mod) get().catch(() => {}); } };   // warm：要用的东西摆出来了就先取好，点的时候不用等；取不到不出声，点了再取
}
const no = () => Promise.reject(new Error('require.async unavailable'));
const chapterEvents = lazyMixin(() => (typeof require.async === 'function' ? require.async('../../playkit/utils/chapter-events.js') : no()), ['_chapterShown', '_chapterEnter', '_chapterTap']);
const feedbackTrack = lazyMixin(() => (typeof require.async === 'function' ? require.async('../../playkit/utils/play-feedback-track.js') : no()), ['_fbRunStart', '_fbRunFinish', '_flowDeadEnd', '_fbPlayHide', '_fbLeave']);
// r17 L23 定位中途失效:看门狗 + onLocationChangeError 在 playkit;载不到就照 r17 之前(不另报失效)
const locHealth = lazyMixin(() => (typeof require.async === 'function' ? require.async('../../playkit/utils/play-location-health.js') : no()), ['_startLocationHealth', '_stopLocationHealth', '_onLocationLost', '_onLocationAlive']);
// r17-L33 低电量不开倾斜 / 联网后补读(只读);离线保留屏上内容 _keepShownOnNetFail 要同步判断,留在 street-conditions.js
const streetLazy = lazyMixin(() => (typeof require.async === 'function' ? require.async('../../playkit/utils/street-conditions-lazy.js') : no()), ['_netBack', '_readBattery']);

module.exports = { lazyMixin, clickMixin, chapterEvents, feedbackTrack, locHealth, streetLazy };
