// 是不是减弱动态：沿用全站那一个开关，不另存。总控读一次，用 reduced 属性传下去。
const { readReducedMotion, subscribeReducedMotion } = require('../../../utils/motion-preference.js');

const isReduced = () => readReducedMotion(undefined, { fresh: true });

// 开着的时候改了设置就叫 fn(on)；回一个退订函数
const watchReduced = (fn) => subscribeReducedMotion(fn);

module.exports = { isReduced, watchReduced };
