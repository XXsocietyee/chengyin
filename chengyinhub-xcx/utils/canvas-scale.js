// 画布和图画到几倍，只此一处：3 倍屏就画 3 倍；在动的跟不上、手机说内存紧，降到 2.4、2。别处不许再写 Math.min(…, 2)。
const STEPS = [3, 2.4, 2];
const SIDE = 4096;      // 一边最多多少像素
const MAX_SIDE = 1365;  // 护照那样一次要十几张的贴图，一边到这里，省内存
const KEY = 'cy_canvas_step', DAY = 'cy_canvas_day';   // 停在第几档；哪天降的
const SLOW = 20;        // 平均一格超过这么多毫秒 = 不到 50 帧
const SKIP = 10;        // 刚动起来的几格不算
const COUNT = 45;       // 数这么多格下一次结论
const HITCH = 60, HITCHES = 5;   // 超过这么多毫秒是顿了一下（开题、传贴图、回收内存），每一段最多这么几格不算
let phone = null, step = 0, low = false, up = false;   // up：这次是从高一档试起的，还没量出跟不跟得上

const today = () => new Date().toDateString();
const put = (k, v) => { try { wx.setStorageSync(k, v); } catch (e) { /* 下次再量 */ } };

function read() {
  if (phone) return phone;
  phone = { dpr: 2, old: false }; step = 0; up = false;
  try { phone.dpr = Number(wx.getWindowInfo().pixelRatio) || 2; } catch (e) { /* 用 2 */ }
  try { const m = Number(wx.getDeviceInfo().memorySize); phone.old = m > 0 && m < 3600; } catch (e) { /* 当新手机 */ }
  try { const s = Number(wx.getStorageSync(KEY)); if (s >= 1 && s <= STEPS.length) step = s - 1; } catch (e) { /* 从头量 */ }
  if (phone.old || low) { step = 2; return phone; }
  // 降过的不是一辈子：过了那天，进小程序从高一档试，跟得上记回去、下次再往上；跟不上当天不再试
  try { if (step && wx.getStorageSync(DAY) !== today()) { step -= 1; up = true; } } catch (e) { /* 照存的那档 */ }
  return phone;
}
const fit = (k, w, h) => Math.min(k, (read().old ? MAX_SIDE : SIDE) / Math.max(w || 1, h || 1, 1));
/** 停住的画面、图片：屏幕真实的倍数 */
const stillScale = (w, h) => fit(Math.min(read().dpr, read().old ? 2 : 3), w, h);
/** 贴图：一块块字、票面、纸。倍数和画面一样，一边最多 2048，低内存的 1365 */
const texScale = (w, h) => Math.min(stillScale(w, h), (read().old ? MAX_SIDE : 2048) / Math.max(w || 1, h || 1, 1));
/** 在动的画面 */
const moveScale = (w, h) => { read(); return fit(Math.min(phone.dpr, STEPS[step]), w, h); };

/** 看着一块在动的画布：每画一格叫 frame(毫秒)，停下来叫 rest()。跟不上就一档档降并叫 onStep()，自己按 moveScale 重设大小。
 *  降到底也没快（省电模式锁 30 帧就是这样），回到原来那档，这一次不再看。
 *  dice：开了掷骰那几块。几块一起量同一个档：顿一下不算慢；别的画布改过档就跟着改大小、重新量，不接着再降一档。 */
function pace(onStep, dice) {
  read();
  let last = null, n = 0, sum = 0, odd = 0, was = 0, from = 0, off = phone.old, at = step;
  const again = () => { last = null; n = 0; sum = 0; odd = 0; };
  const go = (s) => { step = at = s; again(); if (onStep) onStep(); };
  const keep = () => { was = 0; up = false; put(KEY, step + 1); put(DAY, today()); };
  return {
    frame(now) {
      if (off) return;
      if (dice && at !== step) { was = 0; go(step); return; }
      const d = last == null ? 0 : now - last; last = now;
      if (d <= 0 || d > 250) return;   // 切后台回来那一格不算
      if (dice && d > HITCH && odd < HITCHES) { odd += 1; return; }
      n += 1; if (n <= SKIP) return;
      sum += d; if (n < SKIP + COUNT) return;
      const avg = sum / COUNT;
      if (avg > SLOW && step < STEPS.length - 1 && phone.dpr > STEPS[step + 1]) { if (!was) { was = avg; from = step; } go(step + 1); return; }
      if (was && avg > was * 0.9) { off = true; was = 0; go(from); return; }
      if (was) keep(); else if (up && avg <= SLOW) { up = false; put(KEY, step + 1); }
      again();
    },
    rest: again,
  };
}
/** 手机说内存紧（play-memory.js 听着）：在动的画到 2 倍，到关掉为止 */
const tight = () => { low = true; up = false; step = 2; };
/** 只给测试：忘掉这台手机 */
const forget = () => { phone = null; low = false; };

module.exports = { stillScale, texScale, moveScale, pace, tight, forget, MAX_SIDE };
