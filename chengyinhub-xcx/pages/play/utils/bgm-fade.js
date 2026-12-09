'use strict';
/* 底乐淡入淡出(AUDIT-SYSTEM,原型 web/src/world/walk.js ambience / ambienceStop)。
 *   起播:音量从 0 线性升到目标,2.5s(原型 linearRampToValueAtTime(.55, now + 2.5));
 *   停止:从当前音量线性降到 0,0.8s 后再 stop(原型 linearRampToValueAtTime(0, now + .8),900ms 后 stop)。
 * InnerAudioContext 没有斜坡,只能按步改 volume:STEP_MS 一步。
 * 同一个播放器上新的淡变 / set() 会先取消旧的,所以旁白压低音量(_duckBgm)能随时接管。
 * 纯计划 fadePlan 可单测;执行器的定时器可注入。 */
const FADE_IN_MS = 2500;
const FADE_OUT_MS = 800;
const STEP_MS = 100;

function clampVol(v) { const n = Number(v); if (!(n > 0)) return 0; return n > 1 ? 1 : n; }

/** 线性斜坡的逐步计划;末步恒等于 to。ms<=0 只给一步。 */
function fadePlan(from, to, ms, stepMs) {
  const a = clampVol(from), b = clampVol(to);
  const step = stepMs > 0 ? stepMs : STEP_MS;
  if (!(ms > 0) || a === b) return [{ atMs: 0, volume: b }];
  const n = Math.max(1, Math.round(ms / step));
  const out = [];
  for (let i = 1; i <= n; i++) {
    out.push({ atMs: Math.round((ms * i) / n), volume: i === n ? b : Math.round((a + (b - a) * (i / n)) * 1000) / 1000 });
  }
  return out;
}

function cancel(ctx, clear) {
  if (!ctx || !ctx._cyFade) return;
  const c = clear || clearTimeout;
  ctx._cyFade.forEach((t) => c(t));
  ctx._cyFade = null;
}

/** 把 ctx.volume 在 ms 内线性带到 to;返回取消函数。onDone 在最后一步之后调。 */
function fadeTo(ctx, to, ms, opts) {
  const o = opts || {};
  const schedule = typeof o.setTimeout === 'function' ? o.setTimeout : setTimeout;
  const clear = typeof o.clearTimeout === 'function' ? o.clearTimeout : clearTimeout;
  if (!ctx) return () => {};
  cancel(ctx, clear);
  let from = 0;
  try { from = clampVol(ctx.volume); } catch (e) { from = 0; }
  const plan = fadePlan(from, to, ms);
  const timers = [];
  ctx._cyFade = timers;
  plan.forEach((s, i) => {
    timers.push(schedule(() => {
      if (ctx._cyFade !== timers) return;
      try { ctx.volume = s.volume; } catch (e) { /* 已销毁 */ }
      if (i === plan.length - 1) { ctx._cyFade = null; if (typeof o.onDone === 'function') o.onDone(); }
    }, s.atMs));
  });
  return () => { if (ctx._cyFade === timers) cancel(ctx, clear); };
}

/** 立刻设音量,并取消正在走的淡变(压低 / 抬回音量用)。 */
function setVolume(ctx, v, opts) {
  if (!ctx) return;
  cancel(ctx, opts && opts.clearTimeout);
  try { ctx.volume = clampVol(v); } catch (e) { /* 已销毁 */ }
}

/** 从 0 起播并淡入到 target。 */
function playIn(ctx, target, opts) {
  if (!ctx) return;
  cancel(ctx, opts && opts.clearTimeout);
  try { ctx.volume = 0; } catch (e) { /* noop */ }
  try { ctx.play(); } catch (e) { /* 起播失败交给 onError */ }
  fadeTo(ctx, target, FADE_IN_MS, opts);
}

/** 淡出到 0 后 stop + destroy;调用方先把自己对 ctx 的引用摘掉。 */
function stopOut(ctx, opts) {
  if (!ctx) return;
  const end = () => { try { ctx.stop(); ctx.destroy(); } catch (e) { /* noop */ } };
  fadeTo(ctx, 0, FADE_OUT_MS, Object.assign({}, opts, { onDone: end }));
}

module.exports = { FADE_IN_MS, FADE_OUT_MS, STEP_MS, fadePlan, fadeTo, setVolume, playIn, stopOut, cancel };
