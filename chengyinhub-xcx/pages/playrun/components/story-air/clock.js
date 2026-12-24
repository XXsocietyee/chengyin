// 故事页后面那层走了几秒。停的时候不走；Skyline 上字下面、字上面各有一份，用同一只表，两份才对得齐。
let on = false, at = 0, sum = 0;
module.exports = {
  now: () => (sum + (on ? Date.now() - at : 0)) / 1000,
  go() { if (!on) { on = true; at = Date.now(); } },
  hold() { if (on) { sum += Date.now() - at; on = false; } },
};
