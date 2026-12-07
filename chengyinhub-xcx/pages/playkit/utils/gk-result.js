// 玩法卡结果行(原型 web/src/world/games.js gameApi 的 ok / bad,2026-12-07 kitsB)。
//
//   ok(text)  → 绿勾 + 一句 + 「继续」(一局只结一次;判定来自服务端回执,这里只负责摆出来)
//   bad(text) → 红叉 + 一句,2.2s 开始淡出、2.7s 收掉(原型 setTimeout 2200 / 2700);新的一句顶掉旧的
// 组件 data 里放 gres: null;WXML 用 style/gk-kit.wxss 的 .gres / .gmark。触感走 utils/motion.js haptic(没有声音)。

const motion = require('../../../utils/motion.js');

const FADE_MS = 2200;
const DROP_MS = 2700;

function clearTimers(comp) {
  if (!comp) return;
  if (comp._gresFade) { clearTimeout(comp._gresFade); comp._gresFade = null; }
  if (comp._gresDrop) { clearTimeout(comp._gresDrop); comp._gresDrop = null; }
}

function ok(comp, text, opts) {
  if (!comp) return;
  clearTimers(comp);
  const quiet = !!(opts && opts.quiet);
  if (!(opts && opts.silent)) motion.haptic({ reducedMotion: comp.data && comp.data.reducedMotion, type: 'medium' });
  comp.setData({ gres: { ok: true, t: String(text || ''), quiet, fade: false } });
}

function bad(comp, text, opts) {
  if (!comp) return;
  clearTimers(comp);
  const quiet = !!(opts && opts.quiet);
  if (!(opts && opts.silent)) motion.haptic({ reducedMotion: comp.data && comp.data.reducedMotion, type: 'heavy' });
  comp.setData({ gres: { ok: false, t: String(text || ''), quiet, fade: false } });
  comp._gresFade = setTimeout(() => { comp._gresFade = null; if (comp.data.gres && !comp.data.gres.ok) comp.setData({ 'gres.fade': true }); }, FADE_MS);
  comp._gresDrop = setTimeout(() => { comp._gresDrop = null; if (comp.data.gres && !comp.data.gres.ok) comp.setData({ gres: null }); }, DROP_MS);
}

function reset(comp) {
  clearTimers(comp);
  if (comp && comp.data && comp.data.gres) comp.setData({ gres: null });
}

module.exports = { ok, bad, reset, clearTimers, FADE_MS, DROP_MS };
