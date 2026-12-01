'use strict';

const EARTH_R = 6371000;
const RAD = Math.PI / 180;
const DIR_PHRASE = /(?:在?你的?)?(?:左手边|右手边|左侧|右侧|左边|右边|左手|右手|正前方|前方|身后|背后)[，,、\s]*/g;
const DUCK_RATIO = 0.25;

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

function createWalkingSync(opts) {
  const o = opts || {};
  let beats = parseCorridorBeats(o.beats);
  const fired = new Set();
  let lastFix = null;
  let anchor = null;

  function setBeats(raw) {
    beats = parseCorridorBeats(raw);
    fired.clear();
    lastFix = null;
    anchor = null;
  }

  function reset() {
    fired.clear();
    lastFix = null;
    anchor = null;
  }

  function update(fix) {
    if (!fix || !beats.length) return null;
    const lat = toNum(fix.lat != null ? fix.lat : fix.latitude);
    const lng = toNum(fix.lng != null ? fix.lng : fix.longitude);
    const now = toNum(fix.now) || Date.now();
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
    const dwellSec = anchor ? (now - anchor.at) / 1000 : 0;
    const progress = toNum(fix.progress);

    for (let i = 0; i < beats.length; i += 1) {
      const b = beats[i];
      if (fired.has(b.id)) continue;
      let hit = false;
      if (b.triggerType === 'LANDMARK') {
        if (lat !== null && lng !== null && b.lat !== null && b.lng !== null) {
          hit = haversineM(lat, lng, b.lat, b.lng) <= b.radiusM;
        }
      } else if (b.triggerType === 'PROGRESS') {
        hit = progress !== null && progress >= b.progressMin;
      } else if (b.triggerType === 'DWELL') {
        hit = dwellSec >= b.dwellSec;
      }
      if (!hit) continue;
      const resolved = resolveBeatLine(b, heading);
      fired.add(b.id);
      if (!resolved.text && !b.audioUrl) continue;
      return {
        beat: b,
        id: b.id,
        triggerType: b.triggerType,
        text: resolved.text,
        aligned: resolved.aligned,
        audioUrl: b.audioUrl,
        bgmCue: b.bgmCue,
        speaker: b.speaker,
      };
    }
    return null;
  }

  return {
    setBeats,
    reset,
    update,
    firedIds: () => Array.from(fired),
    count: () => beats.length,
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
  createWalkingSync,
};
