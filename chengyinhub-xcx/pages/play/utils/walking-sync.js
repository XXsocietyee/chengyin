'use strict';

const EARTH_R = 6371000;
const RAD = Math.PI / 180;
const DIR_PHRASE = /(?:在?你的?)?(?:左手边|右手边|左侧|右侧|左边|右边|左手|右手|正前方|前方|身后|背后)[，,、\s]*/g;
const DUCK_RATIO = 0.25;
const PHASES = ['enroute', 'station', 'after'];
const PHASE_ALIAS = { approach: 'enroute', arrival: 'station' };   // L29 叫法
const DEFAULT_COOLDOWN_SEC = 90;
const DEFAULT_MIN_ACCURACY_M = 50;
const CAST_ID = /^[a-z][a-z0-9_]{1,23}$/;   // 含 L29 提议 id

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function haversineM(lat1, lng1, lat2, lng2) {
  const a1 = toNum(lat1), o1 = toNum(lng1), a2 = toNum(lat2), o2 = toNum(lng2);
  if (a1 === null || o1 === null || a2 === null || o2 === null) return Infinity;
  const dLat = (a2 - a1) * RAD;
  const dLng = (o2 - o1) * RAD;
  const s1 = Math.sin(dLat / 2), s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos(a1 * RAD) * Math.cos(a2 * RAD) * s2 * s2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function bearingDeg(lat1, lng1, lat2, lng2) {
  const a1 = toNum(lat1), o1 = toNum(lng1), a2 = toNum(lat2), o2 = toNum(lng2);
  if (a1 === null || o1 === null || a2 === null || o2 === null) return null;
  const f1 = a1 * RAD, f2 = a2 * RAD, dl = (o2 - o1) * RAD;
  const y = Math.sin(dl) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function angleDiffDeg(a, b) {
  const na = toNum(a), nb = toNum(b);
  if (na === null || nb === null) return 0;
  const d = Math.abs(((na - nb) % 360 + 540) % 360 - 180);
  return d;
}

function isBearingAligned(heading, targetBearing, tolerance) {
  const h = toNum(heading), tb = toNum(targetBearing);
  if (h === null || h < 0 || tb === null) return true;
  const tol = toNum(tolerance);
  return angleDiffDeg(h, tb) <= (tol !== null && tol > 0 ? tol : 55);
}

function parseCorridorBeats(raw) {
  let list = raw;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch (e) { list = []; }
  }
  if (!Array.isArray(list)) return [];
  return list.map((b, i) => {
    if (!b || typeof b !== 'object') return null;
    const type = String(b.triggerType || 'LANDMARK').toUpperCase();
    const triggerType = type === 'PROGRESS' || type === 'DWELL' ? type : 'LANDMARK';
    const text = String(b.text || b.subtitle || b.content || b.line || '').trim();
    const fallbackText = String(b.fallbackText || b.fallbackSubtitle || '').trim();
    const audioUrl = String(b.audioUrl || b.voice || '').trim();
    if (!text && !fallbackText && !audioUrl) return null;
    const r = toNum(b.radiusM);
    const tol = toNum(b.bearingTolerance);
    const dwell = toNum(b.dwellSec);
    const prog = toNum(b.progressMin);
    const nodeId = toNum(b.nodeId);
    const cd = toNum(b.cooldownSec);
    const acc = toNum(b.minAccuracyM);
    const rawPhase = String(b.phase || '').toLowerCase();
    const phase = PHASE_ALIAS[rawPhase] || rawPhase;
    const castId = String(b.castId || '').trim();
    return {
      id: String(b.id || ('beat_' + i)),
      lat: toNum(b.lat),
      lng: toNum(b.lng),
      radiusM: r !== null && r > 0 ? r : 35,
      bearing: toNum(b.bearing),
      bearingTolerance: tol !== null && tol > 0 ? tol : 55,
      triggerType,
      text,
      audioUrl,
      fallbackText,
      bgmCue: typeof b.bgmCue === 'string' ? b.bgmCue.trim() : '',
      speaker: typeof b.speaker === 'string' ? b.speaker.trim() : '',
      dwellSec: dwell !== null && dwell > 0 ? dwell : 45,
      progressMin: prog !== null ? prog : 0.5,
      // r17-L10(cloud-9 MVP §2.1/2.2):以下全是可选字段,老数据不带时行为同前(只多一条全局冷却)
      landDwellSec: triggerType === 'LANDMARK' && dwell !== null && dwell > 0 ? dwell : 0,
      nodeId: nodeId !== null && nodeId > 0 ? String(nodeId) : '',
      phase: PHASES.indexOf(phase) >= 0 ? phase : '',
      cooldownSec: cd !== null && cd >= 0 ? Math.min(cd, 3600) : DEFAULT_COOLDOWN_SEC,
      minAccuracyM: acc !== null && acc > 0 ? acc : DEFAULT_MIN_ACCURACY_M,
      castId: CAST_ID.test(castId) ? castId : '',
      once: b.once !== false,
    };
  }).filter(Boolean);
}

function resolveBeatLine(beat, heading) {
  if (!beat) return { text: '', aligned: true };
  const aligned = isBearingAligned(heading, beat.bearing, beat.bearingTolerance);
  if (aligned) return { text: beat.text || beat.fallbackText || '', aligned: true };
  if (beat.fallbackText) return { text: beat.fallbackText, aligned: false };
  const stripped = String(beat.text || '').replace(DIR_PHRASE, '').replace(/^[，,、\s]+/, '').trim();
  return { text: stripped, aligned: false };
}

function timeOfDayOpener(date) {
  const d = date instanceof Date ? date : new Date();
  const h = d.getHours();
  if (h >= 5 && h <= 10) return { slot: 'morning', label: '晨', line: '清晨的街面还留着夜露，脚步放轻，故事刚醒。' };
  if (h >= 11 && h <= 16) return { slot: 'noon', label: '午', line: '午后的梧桐影落在砖墙上，留意抬头与转角的细节。' };
  if (h >= 17 && h <= 19) return { slot: 'dusk', label: '黄昏', line: '黄昏正把街灯一盏盏点亮，此刻最适合听见旧事。' };
  return { slot: 'night', label: '夜', line: '夜色收住了白天的喧闹，顺着灯光走，线索就在近处。' };
}

function ensureAudioPlaysInSilentMode(wxApi) {
  const api = wxApi || (typeof wx !== 'undefined' ? wx : null);
  if (!api || typeof api.setInnerAudioOption !== 'function') return false;
  try {
    api.setInnerAudioOption({ obeyMuteSwitch: false });
    return true;
  } catch (e) {
    return false;
  }
}

function duckVolume(normalVol, ducked) {
  const base = toNum(normalVol);
  const v = base !== null && base >= 0 ? Math.min(1, base) : 1;
  return ducked ? Math.round(v * DUCK_RATIO * 1000) / 1000 : v;
}

/** 字幕停留:max(4s, 字数 × 0.25s),最长 15s;有音频时由音频 onEnd 收(这里只给下限) */
function cueMs(text) {
  return Math.min(15000, Math.max(4000, Array.from(String(text || '')).length * 250));
}

/** beat 是否在当前站的作用域里:带 nodeId 的只在前往 / 站上(目标站 = 它)或完成后(after)生效 */
function inScope(b, target, done) {
  if (!b.nodeId) return true;
  if (b.phase === 'after') return done.has(b.nodeId);
  return target === b.nodeId && !done.has(b.nodeId);
}

function createWalkingSync(opts) {
  const o = opts || {};
  let beats = parseCorridorBeats(o.beats);
  const fired = new Set((Array.isArray(o.fired) ? o.fired : []).map(String));   // 存档里已播过的(once)
  const inside = new Set();      // once:false 的 beat 播过且人还在圈里:出圈才能再播
  const landIn = new Map();      // LANDMARK + dwellSec:id → { since, n }(连续 2 个读数在圈内且累计够秒数)
  let lastFix = null;
  let anchor = null;
  let lastFireAt = -Infinity;
  let pending = '';              // 冷却 / 旁白占用期间命中的那 1 条

  function clearRun() {
    inside.clear(); landIn.clear();
    lastFix = null; anchor = null; lastFireAt = -Infinity; pending = '';
  }

  function setBeats(raw, firedIds) {
    beats = parseCorridorBeats(raw);
    fired.clear();
    (Array.isArray(firedIds) ? firedIds : []).forEach((id) => fired.add(String(id)));
    clearRun();
  }

  function reset() {
    fired.clear();
    clearRun();
  }

  // 返回 true / false;精度不够返回 null(不消费、不丢队列,等下一个读数)
  function hitOf(b, ctx) {
    if (b.triggerType === 'PROGRESS') return ctx.progress !== null && ctx.progress >= b.progressMin;
    if (ctx.accuracy !== null && ctx.accuracy > b.minAccuracyM) return null;
    if (b.triggerType === 'DWELL') return ctx.dwellSec >= b.dwellSec;
    if (ctx.lat === null || ctx.lng === null || b.lat === null || b.lng === null) return false;
    const radius = Math.max(b.radiusM, ctx.accuracy !== null ? ctx.accuracy * 0.5 : 0);
    const isIn = haversineM(ctx.lat, ctx.lng, b.lat, b.lng) <= radius;
    if (!b.landDwellSec) return isIn;
    if (!isIn) { landIn.delete(b.id); return false; }
    const st = landIn.get(b.id) || { since: ctx.now, n: 0 };
    st.n += 1;
    landIn.set(b.id, st);
    return st.n >= 2 && (ctx.now - st.since) / 1000 >= b.landDwellSec;
  }

  function update(fix) {
    if (!fix || !beats.length) return null;
    const lat = toNum(fix.lat != null ? fix.lat : fix.latitude);
    const lng = toNum(fix.lng != null ? fix.lng : fix.longitude);
    const nowRaw = toNum(fix.now);
    const now = nowRaw !== null ? nowRaw : Date.now();
    let heading = toNum(fix.heading);
    if ((heading === null || heading < 0) && lastFix && lat !== null && lng !== null) {
      if (haversineM(lastFix.lat, lastFix.lng, lat, lng) >= 6) {
        heading = bearingDeg(lastFix.lat, lastFix.lng, lat, lng);
      }
    }
    if (lat !== null && lng !== null) {
      if (!anchor || haversineM(anchor.lat, anchor.lng, lat, lng) > 12) {
        anchor = { lat, lng, at: now };
      }
      lastFix = { lat, lng, at: now };
    }
    const accRaw = toNum(fix.accuracy);
    const ctx = {
      lat, lng, now,
      accuracy: accRaw !== null && accRaw >= 0 ? accRaw : null,
      dwellSec: anchor ? (now - anchor.at) / 1000 : 0,
      progress: toNum(fix.progress),
    };
    const target = fix.targetNodeId != null && fix.targetNodeId !== '' ? String(fix.targetNodeId) : '';
    const done = new Set((Array.isArray(fix.doneNodeIds) ? fix.doneNodeIds : []).map(String));

    const hits = [];
    let pendingUnknown = false;
    for (let i = 0; i < beats.length; i += 1) {
      const b = beats[i];
      if (fired.has(b.id)) continue;
      if (!inScope(b, target, done)) { landIn.delete(b.id); inside.delete(b.id); continue; }
      const h = hitOf(b, ctx);
      if (h === null) { if (b.id === pending) pendingUnknown = true; continue; }
      if (!b.once) {
        if (!h) { inside.delete(b.id); continue; }
        if (inside.has(b.id)) continue;
      }
      if (h) hits.push(b);
    }
    if (pending && !pendingUnknown && !hits.some((b) => b.id === pending)) pending = '';   // 等到时人已出圈:丢掉
    if (pendingUnknown) return null;
    const b = (pending && hits.find((x) => x.id === pending)) || hits[0];
    if (!b) return null;
    if (fix.busy || now - lastFireAt < b.cooldownSec * 1000) {
      if (!pending) pending = b.id;
      return null;
    }
    pending = '';
    lastFireAt = now;
    if (b.once) fired.add(b.id); else inside.add(b.id);
    const resolved = resolveBeatLine(b, heading);
    if (!resolved.text && !b.audioUrl) return null;
    return {
      beat: b,
      id: b.id,
      triggerType: b.triggerType,
      text: resolved.text,
      aligned: resolved.aligned,
      audioUrl: b.audioUrl,
      bgmCue: b.bgmCue,
      speaker: b.speaker,
      castId: b.castId,
      nodeId: b.nodeId,
      phase: b.phase,
    };
  }

  return {
    setBeats,
    reset,
    update,
    count: () => beats.length,
    firedIds: () => Array.from(fired),
    pending: () => pending,
  };
}

module.exports = {
  DUCK_RATIO,
  haversineM,
  bearingDeg,
  angleDiffDeg,
  isBearingAligned,
  parseCorridorBeats,
  normalizeCorridorBeats: parseCorridorBeats,
  resolveBeatLine,
  timeOfDayOpener,
  ensureAudioPlaysInSilentMode,
  duckVolume,
  cueMs,
  createWalkingSync,
  DEFAULT_COOLDOWN_SEC,
  DEFAULT_MIN_ACCURACY_M,
};
