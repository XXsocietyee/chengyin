'use strict';
/* r17-L10 #11 编辑器「沿途语音」:journeyStory.corridorBeats 的作者侧镜像(cloud-9 §2.5)。
 * 只动 corridorBeats 一个键,journeyStory 其它字段(call / stages / ending / lines …)原样保留;
 * 服务端同一口径校验(CorridorBeatRules / JourneyStoryValidator),这里只先拦明显的错,不另写一套规则。 */
const MAX = 32;
const MAX_TEXT = 500;
const str = (v) => (v == null ? '' : String(v));
const num = (v) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) ? n : null; };

function parse(raw) {
  let root = raw;
  if (typeof root === 'string') { try { root = root.trim() ? JSON.parse(root) : {}; } catch (e) { return { root: null, beats: [] }; } }
  if (!root || typeof root !== 'object' || Array.isArray(root)) root = {};
  return { root, beats: Array.isArray(root.corridorBeats) ? root.corridorBeats.filter((b) => b && typeof b === 'object') : [] };
}

/** 写回:空列表删掉键;根为空时补 schemaVersion 1(服务端只认 v1) */
function serialize(raw, beats, { preserveVoiceFlag = false } = {}) {
  const { root } = parse(raw);
  if (!root) throw new Error('剧情配置读不出来，先别改沿途语音');
  const next = Object.assign({}, root);
  const list = (beats || []).map(b => clean(b, preserveVoiceFlag));
  if (list.length) next.corridorBeats = list; else delete next.corridorBeats;
  const keys = Object.keys(next).filter((k) => k !== 'schemaVersion');
  if (!keys.length) return '';
  next.schemaVersion = 1;
  return JSON.stringify(next);
}

const PHASES = ['enroute', 'station', 'after', 'approach', 'arrival'];   // approach / arrival = L29 内容稿叫法
/**
 * 编辑器改到的字段按合同规整;编辑器不管的键(cooldownSec / minAccuracyM / progressMin / chapterId / once …)原样保留,
 * 打开再保存不丢 L29 内容稿或别处写进来的字段(自检 2026-12-22)。空值不写键。
 */
function clean(b, preserveVoiceFlag) {
  const src = b || {};
  const out = {};
  Object.keys(src).forEach((k) => { if (k.charAt(0) !== '_' && src[k] !== undefined && src[k] !== null && src[k] !== '') out[k] = src[k]; });
  out.id = str(src.id);
  out.triggerType = str(src.triggerType).trim() || 'LANDMARK';
  const lat = num(src.lat), lng = num(src.lng), node = num(src.nodeId), r = num(src.radiusM), dwell = num(src.dwellSec);
  delete out.lat; delete out.lng;
  if (lat !== null && lng !== null) { out.lat = lat; out.lng = lng; }
  delete out.nodeId; if (node !== null && node > 0) out.nodeId = node;
  delete out.phase; if (PHASES.indexOf(src.phase) >= 0) out.phase = src.phase;
  if (out.triggerType === 'PROGRESS' && r === null) delete out.radiusM; else out.radiusM = r !== null ? r : 35;
  delete out.dwellSec; if (dwell !== null && dwell > 0) out.dwellSec = dwell;
  delete out.bearing; if (num(src.bearing) !== null) out.bearing = num(src.bearing);
  out.text = str(src.text).trim();
  delete out.fallbackText; if (str(src.fallbackText).trim()) out.fallbackText = str(src.fallbackText).trim();
  delete out.castId; if (str(src.castId)) out.castId = str(src.castId);
  delete out.speaker; if (str(src.speaker).trim() && !/^c_[a-z0-9]{6,12}$/.test(str(src.castId))) out.speaker = str(src.speaker).trim();   // 人物表角色以 Cast 名为准;L29 提议 id(host 等)没有 Cast,靠 speaker 显示
  delete out.audioUrl; if (str(src.audioUrl)) out.audioUrl = str(src.audioUrl);
  delete out.aiVoice;
  if (out.audioUrl && (src.aiVoice === true || (preserveVoiceFlag && src.aiVoice === false))) out.aiVoice = src.aiVoice;
  return out;
}

/** 按距离触发的条目要有坐标或挂站(坐标落库时按站取);PROGRESS 按本段路程比例,不要点 */
function needsPoint(b) {
  const t = str(b.triggerType).trim().toUpperCase() || 'LANDMARK';
  return t !== 'PROGRESS' && !(num(b.nodeId) > 0);
}

/** 新的一条:跟着某一站(途中,用该站坐标),或空白待选点 */
function newBeat(node, seed) {
  const id = 'b_' + (seed || Date.now().toString(36));
  const b = { id, triggerType: 'LANDMARK', radiusM: 35, text: '' };
  if (node && num(node.id) > 0) { b.nodeId = num(node.id); b.phase = 'enroute'; }
  if (node && num(node.latitude) !== null && num(node.longitude) !== null) { b.lat = num(node.latitude); b.lng = num(node.longitude); }
  return b;
}

/** 已保存的站(有服务端 id)才能挂作用域 */
function stationsOf(chapters) {
  const out = [];
  (chapters || []).forEach((c) => (c && c.nodes || []).forEach((n) => { if (n && num(n.id) > 0) out.push({ id: num(n.id), name: str(n.name) || ('站 ' + n.id), latitude: n.latitude, longitude: n.longitude }); }));
  return out;
}

/** 先拦明显的错:{ index, field, message } 列表 */
function issues(beats) {
  const out = [];
  if ((beats || []).length > MAX) out.push({ index: -1, field: 'list', message: '沿途语音最多 ' + MAX + ' 条' });
  (beats || []).forEach((b, index) => {
    const text = str(b.text).trim();
    if (!text) out.push({ index, field: 'text', message: '写一句台词' });
    else if (text.length > MAX_TEXT) out.push({ index, field: 'text', message: '台词不能超过 ' + MAX_TEXT + ' 字' });
    if (needsPoint(b) && (num(b.lat) === null || num(b.lng) === null)) out.push({ index, field: 'point', message: '在地图上选个点' });
    const r = num(b.radiusM);
    if (r !== null && (r < 5 || r > 1000)) out.push({ index, field: 'radius', message: '半径 5–1000 米' });
  });
  return out;
}

module.exports = { MAX, parse, serialize, newBeat, stationsOf, issues };
