'use strict';

function cooldownSecondsFor(opts) {
  const o = opts || {};
  const explicit = Number(o.mistakeCooldownSec);
  if (Number.isFinite(explicit) && explicit >= 0) return Math.min(30, Math.floor(explicit));
  if (o.enabled === false) return 0;
  const raw = String(o.difficulty || o.tier || '').trim().toLowerCase();
  if (!raw) return o.enabled === true ? 3 : 0;
  if (raw === 'light' || raw === 'easy' || raw === '1' || raw.indexOf('轻松') >= 0) return 3;
  if (raw === 'movie' || raw === 'hardcore' || raw === 'medium' || raw === 'hard'
    || raw === '2' || raw === '3' || raw.indexOf('电影') >= 0 || raw.indexOf('深度') >= 0) return 8;
  return o.enabled === true ? 3 : 0;
}

function clearCooldown(comp) {
  if (!comp) return;
  if (comp._cdTimer) { clearInterval(comp._cdTimer); comp._cdTimer = null; }
}

function startCooldown(comp, seconds) {
  if (!comp) return 0;
  clearCooldown(comp);
  /* 2026-12-08:这里不再震。原型判错只有 games.js:77 的 vibrate(60) 一下,由 gk-result.js hapticBad 给;冷却条再补一下轻的就成了两下。 */
  const total = Math.max(0, Math.min(30, Math.floor(Number(seconds) || 0)));
  if (total <= 0) {
    if (comp.data && comp.data.cooldownLeft) comp.setData({ cooldownLeft: 0, cooldownPct: 0 });
    return 0;
  }
  let left = total;
  comp.setData({ cooldownLeft: left, cooldownPct: 100 });
  comp._cdTimer = setInterval(() => {
    left -= 1;
    if (left <= 0) {
      clearCooldown(comp);
      comp.setData({ cooldownLeft: 0, cooldownPct: 0 });
      return;
    }
    comp.setData({ cooldownLeft: left, cooldownPct: Math.round((left / total) * 100) });
  }, 1000);
  return total;
}

/** 原型 hints.js cool():冷却随答错次数涨 —— clamp(基数 × 第几次错, 2, 30)。
 *  基数由服务端 / 作者给(mistakeCooldownSec);没开(≤0)就不冷却,不替作者补默认。 */
function escalatedSeconds(base, wrongCount) {
  const b = Math.floor(Number(base) || 0);
  if (b <= 0) return 0;
  const n = Math.max(1, Math.floor(Number(wrongCount) || 0));
  return Math.max(2, Math.min(30, b * n));
}

module.exports = { cooldownSecondsFor, startCooldown, clearCooldown, escalatedSeconds };
