/* 阿蓬的动作表。所有组只从这里取动作名，不自己写字符串以外的东西。
   n 帧数，fps 帧率，pp 1 = 往返播放（talk 原型是循环，但首尾接不上会跳一下，改成往返）。每张图 8 列，从左到右、从上到下。 */
const CLIP = {
  idle: { n: 32, fps: 12, pp: 1, still: 12 }, walk: { n: 16, fps: 20, pp: 0 }, walkr: { n: 16, fps: 20, pp: 0 },
  walkf: { n: 16, fps: 20, pp: 0 }, walkb: { n: 16, fps: 20, pp: 0 }, walks: { n: 16, fps: 20, pp: 0 }, walkq: { n: 16, fps: 20, pp: 0 },
  sniff: { n: 24, fps: 15, pp: 0 }, cheer: { n: 14, fps: 15, pp: 0 }, sad: { n: 16, fps: 10, pp: 1 },
  sleep: { n: 16, fps: 8, pp: 1 }, talk: { n: 24, fps: 15, pp: 1 }, poke: { n: 20, fps: 18, pp: 0 }
};
/* 两档切图：stage 用在掷骰和宠物模式，small 用在故事角落和做题。w/h 是一格的像素。 */
const TIER = { stage: { w: 360, h: 381 }, small: { w: 240, h: 254 } };
const COLS = 8, STILL = 4, /* 减弱动态停在哪一帧；待机第 4 帧是闭眼的，另给 12 */ FADE = 140;
/* 过了 ms 毫秒该放第几帧。reduced：停在一张不动的 */
function frameAt(name, ms, reduced) {
  const c = CLIP[name] || CLIP.idle;
  if (reduced) return Math.min(c.still || STILL, c.n - 1);
  let f = Math.floor(Math.max(0, ms) / 1000 * c.fps);
  if (!c.pp) return f % c.n;
  const L = 2 * c.n - 2; f %= L;
  return f < c.n ? f : L - f;
}
/* 这一帧在图里的位置 */
function cellAt(f, tier) { const t = TIER[tier] || TIER.small; return { x: f % COLS * t.w, y: Math.floor(f / COLS) * t.h, w: t.w, h: t.h }; }
/* 一格有多大、脚在多高，都按原型的像素算（身高 330）。伸手、甩手那几张出了 480×508，换成 560×560 的方格子，脚的位置和大小不变；看长宽比就知道是哪种 */
const NARROW = { w: 480, h: 508, foot: 470 }, WIDE = { w: 560, h: 560, foot: 496 };
const boxOf = (w, h) => w / h > .97 ? WIDE : NARROW;
/* 包里那张站着的：只有一格，是待机的第 EYES 帧，真图到了从这一帧接着放，看不出换 */
const STILL_NAME = 'still', EYES = CLIP.idle.still, gridOf = name => (name === STILL_NAME ? [1, 1] : [COLS, Math.ceil((CLIP[name] || CLIP.walk).n / COLS)]);   // 转身拼的那一张也是两行
module.exports = { STILL: STILL_NAME, EYES, gridOf, boxOf, NARROW, WIDE, CLIP, TIER, COLS, FADE, frameAt, cellAt };
