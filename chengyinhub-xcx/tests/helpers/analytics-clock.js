'use strict';
// 埋点改成攒 30 秒一起发(12-24 net 第 1 条)。老测试的断言都是「记一条 → 发出去的是什么」:
// 这里让每次 track 之后立刻把那 30 秒拨过去,老断言一条不改。30 秒本身由 analytics-batch-1224.test.js 看。
module.exports = function skipGap(analytics) {
  const track = analytics.track;
  analytics.track = (...args) => {
    const real = global.setTimeout, due = [];
    global.setTimeout = (fn) => due.push(fn);
    let ok;
    try { ok = track(...args); } finally { global.setTimeout = real; }
    due.forEach((fn) => fn());
    return ok;
  };
  return analytics;
};
