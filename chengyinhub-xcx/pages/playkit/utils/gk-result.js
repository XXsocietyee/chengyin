// 玩法卡结果行(原型 web/src/world/games.js gameApi 的 ok / bad,2026-12-07 kitsB)。
//
//   ok(text)  → 绿勾 + 一句 + 「继续」(一局只结一次;判定来自服务端回执,这里只负责摆出来)
//   bad(text) → 红叉 + 一句,2.2s 开始淡出、2.7s 收掉(原型 setTimeout 2200 / 2700);新的一句顶掉旧的
// 组件 data 里放 gres: null;WXML 用 style/gk-kit.wxss 的 .gres / .gmark。触感走 utils/motion.js haptic(没有声音)。
//   内嵌(故事流里)对了以后 750ms:卡闪一圈绿,收成「眉题 + 结果一句 + 结果行」(原型 games.js 的 gk-won / gkFlash);
//   整屏不收。哪一档由 .gk 的计算样式 position 认(内嵌 relative / 整屏 absolute,见 gk-kit.wxss),组件不用另传属性。
//   WXML:.gk 上挂 {{gkWon ? 'gk--won' : ''}} {{gkFlash ? 'gk--flash' : ''}},眉题后放 <view class="gk-won__a" wx:if="{{gkWon}}">{{gkWon}}</view>。

const motion = require('../../../utils/motion.js');
const { ms } = require('./motion-scale.js');   // 慢放钩子:getApp().globalData.motionScale

const FADE_MS = 2200;
const DROP_MS = 2700;
const WON_MS = 750;      // 原型 setTimeout(…, 750)
const FLASH_MS = 225;    // 原型 gkFlash .9s 的 25% 处是峰值,之后退掉

/* ---------- 触感(原型 games.js:74 / :77,逐值) ----------
 * 判对 = vibrate([15, 40, 25]):短一下、停 40ms、再重一点的一下,整局只来一次;
 * 判错 = vibrate(60):一下重的。小程序没有按毫秒震的口,用 wx.vibrateShort 的 light / medium / heavy 串起来,间隔照原型。
 * 一次判定常常经过好几层(玩法 → 结果行 → 台面 → 页面),所以这里按时间去重:同一种 HAPTIC_GAP_MS 内只震一遍。
 * 减弱动态不震(motion.haptic 里统一管)。没有声音。 */
const OK_PATTERN = [15, 40, 25];
const BAD_PULSE = 60;
const HAPTIC_GAP_MS = 400;
function reducedOf(comp) { return !!(comp && comp.data && comp.data.reducedMotion); }
/* 去重的钟记在玩法实例上(comp._gkHap / comp._gkWave):同一局里层层转进来的是同一个实例,换一局 / 换一个玩法互不相干 */
function hapOf(comp) { return comp._gkHap || (comp._gkHap = { ok: 0, bad: 0, t: null }); }
function hapticOk(comp) {
  if (!comp) return false;
  const now = Date.now(), h = hapOf(comp);
  if (now - h.ok < HAPTIC_GAP_MS) return false;
  if (!motion.haptic({ reducedMotion: reducedOf(comp), type: 'light' })) return false;
  h.ok = now;
  if (h.t) clearTimeout(h.t);
  h.t = setTimeout(() => { h.t = null; motion.haptic({ reducedMotion: reducedOf(comp), type: 'medium' }); }, OK_PATTERN[0] + OK_PATTERN[1]);
  return true;
}
function hapticBad(comp) {
  if (!comp) return false;
  const now = Date.now(), h = hapOf(comp);
  if (now - h.bad < HAPTIC_GAP_MS) return false;
  if (!motion.haptic({ reducedMotion: reducedOf(comp), type: 'heavy' })) return false;
  h.bad = now;
  return true;
}

function clearTimers(comp) {
  if (!comp) return;
  if (comp._gresFade) { clearTimeout(comp._gresFade); comp._gresFade = null; }
  if (comp._gresDrop) { clearTimeout(comp._gresDrop); comp._gresDrop = null; }
  if (comp._gresWon) { clearTimeout(comp._gresWon); comp._gresWon = null; }
  if (comp._gresFlash) { clearTimeout(comp._gresFlash); comp._gresFlash = null; }
}

/** 内嵌才收:量 .gk 的 position。量不到(单测 / 还没布局)就不收 —— 宁可多留几行,不把整屏玩法收成一条。 */
function collapseIfInline(comp, won) {
  if (typeof wx === 'undefined' || typeof wx.createSelectorQuery !== 'function') return;
  const q = wx.createSelectorQuery().in(comp);
  q.select('.gk').fields({ computedStyle: ['position'] }, (res) => {
    if (!res || res.position !== 'relative' || !comp.data.gres || !comp.data.gres.ok) return;
    const reduced = !!(comp.data && comp.data.reducedMotion);
    comp.setData({ gkWon: won, gkFlash: !reduced });
    if (!reduced) comp._gresFlash = setTimeout(() => { comp._gresFlash = null; comp.setData({ gkFlash: false }); }, ms(FLASH_MS));
  }).exec();
}

/** 判定那一下的抖点波(原型 gameApi.ok / bad → ditherWave):交给台面画。找不到台面(不在 cy-play-stage 里的玩法 / 单测)就不画。 */
const WAVE_GAP_MS = 400;
function wave(comp, isBad) {
  isBad = !!isBad;
  const stage = comp && typeof comp.selectComponent === 'function' ? comp.selectComponent('#cy-play-stage') : null;
  if (!stage) return;
  const now = Date.now(), w = comp._gkWave || (comp._gkWave = { at: 0, bad: null });
  if (w.bad === isBad && now - w.at < WAVE_GAP_MS) return;   // 同一下判定经两层进来只画一次
  w.at = now; w.bad = isBad;
  if (isBad) { if (typeof stage.nudge === 'function') stage.nudge(); } else if (typeof stage.ring === 'function') stage.ring(false);
}

/** 判定那一下 = 触感 + 抖点波(原型 gameApi.ok / bad 的前半句)。自己摆结果的玩法(问答 / 推理组)直接调这个;用结果行的走 ok() / bad()。 */
function judge(comp, isBad) {
  if (!comp) return;
  if (isBad) hapticBad(comp); else hapticOk(comp);
  wave(comp, isBad);
}

function ok(comp, text, opts) {
  if (!comp) return;
  clearTimers(comp);
  const quiet = !!(opts && opts.quiet);
  if (!(opts && opts.silent)) { hapticOk(comp); wave(comp, false); }
  comp.setData({ gres: { ok: true, t: String(text || ''), quiet, fade: false } });
  const won = opts && opts.won ? String(opts.won) : '';
  if (won) comp._gresWon = setTimeout(() => { comp._gresWon = null; collapseIfInline(comp, won); }, opts && opts.silent ? 0 : ms(WON_MS));
}

function bad(comp, text, opts) {
  if (!comp) return;
  clearTimers(comp);
  const quiet = !!(opts && opts.quiet);
  if (!(opts && opts.silent)) { hapticBad(comp); wave(comp, true); }
  comp.setData({ gres: { ok: false, t: String(text || ''), quiet, fade: false } });
  comp._gresFade = setTimeout(() => { comp._gresFade = null; if (comp.data.gres && !comp.data.gres.ok) comp.setData({ 'gres.fade': true }); }, ms(FADE_MS));
  comp._gresDrop = setTimeout(() => { comp._gresDrop = null; if (comp.data.gres && !comp.data.gres.ok) comp.setData({ gres: null }); }, ms(DROP_MS));
}

/** 自己摆判错句的玩法(排序 / 连线 / 分类,用 data.verdict + fbFade):2.2s 淡、2.7s 收(原型 games.js api.bad)。
 *  still = 判错那一档的 verdict 值('no' / 'inc');到点时 verdict 已变(重排 / 又交了一次)就不动。定时器挂 comp._fadeT。 */
function fadeBad(comp, still) {
  if (!comp) return;
  clearTimeout(comp._fadeT);
  comp._fadeT = setTimeout(() => {
    if (comp.data.verdict !== still) return;
    comp.setData({ fbFade: true });
    comp._fadeT = setTimeout(() => { comp._fadeT = null; if (comp.data.verdict === still) comp.setData({ verdict: '', fbFade: false }); }, ms(DROP_MS - FADE_MS));
  }, ms(FADE_MS));
}

function reset(comp) {
  clearTimers(comp);
  if (comp && comp.data && (comp.data.gres || comp.data.gkWon)) comp.setData({ gres: null, gkWon: '', gkFlash: false });
}

module.exports = { ok, bad, fadeBad, judge, reset, clearTimers, wave, slowMs: ms, hapticOk, hapticBad, OK_PATTERN, BAD_PULSE, HAPTIC_GAP_MS, FADE_MS, DROP_MS, WON_MS };
