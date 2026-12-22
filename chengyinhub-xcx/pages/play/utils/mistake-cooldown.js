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

/** r17 #9:作答回包是服务端冷却 / 机会用完(不是答错、不计数)时给题卡补丁,否则 null。 */
function answerGate(r, cur) {
  const cd = r.errorCode === 'ANSWER_COOLDOWN', out = r.errorCode === 'ANSWER_TRIES_EXHAUSTED';
  if (!cd && !out) return null;
  return { wait: cd ? r.retryAfterSec : 0, patch: { gWrong: false, gNetErr: out ? r.msg : '', gNetRetryable: false,
    triesExhausted: out, canReveal: out || cur.canReveal, costLine: (r.data || {}).line || cur.costLine } };
}

module.exports = { cooldownSecondsFor, answerGate };
