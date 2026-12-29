'use strict';
/* 底乐淡入淡出,照原型 walk.js ambience(0→目标 2.5s)/ ambienceStop(0.8s 到 0 再停)。按步改 volume;新淡变先取消旧的。 */
const FADE_IN_MS = 2500, FADE_OUT_MS = 800, STEP_MS = 100;
const vol = (v) => { const n = Number(v); return n > 0 ? Math.min(1, n) : 0; };

function fadePlan(from, to, ms) {
  const a = vol(from), b = vol(to);
  if (!(ms > 0) || a === b) return [{ atMs: 0, volume: b }];
  const n = Math.max(1, Math.round(ms / STEP_MS)), out = [];
  for (let i = 1; i <= n; i++) out.push({ atMs: Math.round(ms * i / n), volume: i === n ? b : Math.round((a + (b - a) * i / n) * 1000) / 1000 });
  return out;
}
function cancel(ctx) { if (ctx && ctx._cyFade) { ctx._cyFade.forEach(clearTimeout); ctx._cyFade = null; } }
function fadeTo(ctx, to, ms, onDone) {
  if (!ctx) return;
  cancel(ctx);
  const plan = fadePlan(ctx.volume, to, ms), ts = (ctx._cyFade = []);
  plan.forEach((s, i) => ts.push(setTimeout(() => {
    if (ctx._cyFade !== ts) return;
    try { ctx.volume = s.volume; } catch (e) { /* 已销毁 */ }
    if (i === plan.length - 1) { ctx._cyFade = null; if (onDone) onDone(); }
  }, s.atMs)));
}
function setVolume(ctx, v) { if (!ctx) return; cancel(ctx); try { ctx.volume = vol(v); } catch (e) { /* 已销毁 */ } }
function playIn(ctx, target) {
  setVolume(ctx, 0);
  try { ctx.play(); } catch (e) { /* 交给 onError */ }
  fadeTo(ctx, target, FADE_IN_MS);
}
function stopOut(ctx) {
  if (!ctx) return;
  // 底乐已从会话注销，淡出期间不再经重试回调持有页面。
  try { if (ctx.offError) ctx.offError(); } catch (e) { /* 旧版不支持 */ }
  fadeTo(ctx, 0, FADE_OUT_MS, () => {
    try { ctx.stop(); } catch (e) { /* 仍需销毁 */ }
    try { ctx.destroy(); } catch (e) { /* 已销毁 */ }
  });
}

module.exports = { FADE_IN_MS, FADE_OUT_MS, fadePlan, fadeTo, setVolume, playIn, stopOut };
