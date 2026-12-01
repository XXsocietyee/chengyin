'use strict';

const motion = require('../../../utils/motion.js');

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
  motion.haptic({ reducedMotion: comp.data && comp.data.reducedMotion, type: 'light' });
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

module.exports = { cooldownSecondsFor, startCooldown, clearCooldown };
