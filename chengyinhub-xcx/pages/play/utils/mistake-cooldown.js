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

module.exports = { cooldownSecondsFor };
