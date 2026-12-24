/* 轮到你掷时那一句：摇一摇手机 / 往上划，掷出去。每帧看一眼轮没轮到你、骰子在不在手上，别处不用告诉它什么时候收。
   字、时间都在这一处；大小和位置在 index.wxss 的 .dz__guide。 */
'use strict';
const SAY = { shake: '摇一摇手机', swipe: '往上划，掷出去' };
const G = {
  hear: 400,         // 字出来以后多久才开监听：第一次开会弹隐私说明，先让人看见为什么
  mute: 2500,        // 开了这么久一个读数都没有，就换成往上划
  late: 6000,        // 开局那两行大字一直没说读完了，也不再等
  rest: 4000, swing: 1100,   // 停多久再晃一次、晃一次多久
  sway: 0.45, tilt: 18, glance: 900,   // 骰子跟着晃多宽（场景单位）、宠物看你一眼多久
  lift: 64, amp: 4, far: 60  // 真摇的时候：骰子拎多高、一份力挪多少像素、最多挪多远
};
/** o: {first 开局要先等那两行大字, shake 有没有传感器, known 以前摇成过, put(名, 值), listen(开不开)} */
function createGuide(o) {
  let can = !!o.shake, open = !o.first, fresh = !!o.first, turn = false, on = false, ears = false, asked = !!o.known, up = 0, wait = 0;
  const show = v => { if (v === on) return; on = v; up = 0; if (v) word(); else o.put('swing', ''); o.put('guide', v); };
  const word = () => { o.put('guideText', can ? SAY.shake : SAY.swipe); o.put('phone', can); };
  const hear = v => { if (v !== ears) { ears = v; o.listen(v); } };
  return {
    get on() { return on; }, get shake() { return on && can; }, get text() { return can ? SAY.shake : SAY.swipe; },
    able(v) { if (can === !!v) return false; can = !!v; if (on) word(); return on; },
    /** 开局那两行读完了 */
    open() { open = true; },
    /** 小手机歪多少，和手里的骰子同一条曲线。u：-1 到 1 */
    swing(u) { if (on && can) o.put('swing', u ? `transform:rotate(${Math.round(u * G.tilt)}deg)` : ''); },
    /** 回 true：大字刚换成这一句，马上示范 */
    step(ms, mine, held) {
      if (!mine) { if (turn) open = true; turn = false; wait = 0; show(false); hear(false); return false; }
      const was = on; turn = true; wait += ms; if (wait > G.late) open = true; show(open && !held);
      if (on && !asked) { up += ms; if (up >= G.hear) asked = true; }
      if (can || ears) hear(asked);
      if (!on || was || !fresh) return false; fresh = false; return true;
    },
    deaf() { hear(false); }, off() { show(false); hear(false); }
  };
}
module.exports = { createGuide, G, SAY };
