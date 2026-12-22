'use strict';
// r17-L10 #15 角色时刻的纯规则(playkit 分包,pages/play 用 require.async 按需加载,不占游玩页包体)。
// 反应只认服务端事实:节点坐标 / 完成状态(/nodes);台词来自 L13 reactiveLine(text / speaker / lineId)。
// 与 pages/play/utils/walking-sync.js haversineM 同一公式(分包不能同步 require 游玩页包里的文件)
function haversine(lat1, lng1, lat2, lng2) {
  const R = Math.PI / 180, a = Number(lat1), b = Number(lat2);
  const s1 = Math.sin((b - a) * R / 2), s2 = Math.sin((Number(lng2) - Number(lng1)) * R / 2);
  const h = s1 * s1 + Math.cos(a * R) * Math.cos(b * R) * s2 * s2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const CAST_COLORS = ['#E8604C', '#3D8BFD', '#2FB57A', '#B98AF0', '#F2B33D', '#8E8E93']; // ds-ok 与 utils/cast-config.js / 后端 CastConfigSupport 六色白名单一致
const initialOf = (name) => Array.from(String(name || '').trim())[0] || '';
const NEAR_M = 150, DWELL_M = 50, DWELL_SEC = 90;
const GAP_MS = 60000, MSG_MS = 6000;
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const str = (v) => (v == null ? '' : String(v));
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

function lookClass(style) {
  const k = str(style).toLowerCase();
  return 'cm--' + (LOOKS.indexOf(k) >= 0 ? k : 'stardust');
}

/**
 * 纯函数:这一读数该不该出一句反应。st = { seen:{}, dwellAt },就地更新。
 * t = 目标站 { id, lat, lng, done }。返回 'near' | 'dwell' | ''(走偏不在 L13 客户端触发点名单里,不报)。
 */
function reactionFor(st, fix, t, now) {
  if (!t || t.done || num(t.lat) === null || num(fix.lat) === null) return '';
  const d = haversine(fix.lat, fix.lng, t.lat, t.lng);
  const id = str(t.id);
  if (d <= DWELL_M) {
    if (!st.dwellAt || st.dwellNode !== id) { st.dwellAt = now; st.dwellNode = id; }
    if (now - st.dwellAt >= DWELL_SEC * 1000 && !st.seen['dwell:' + id]) { st.seen['dwell:' + id] = 1; return 'dwell'; }
    return '';
  }
  st.dwellAt = 0;
  if (d <= NEAR_M && !st.seen['near:' + id]) { st.seen['near:' + id] = 1; return 'near'; }
  return '';
}

/** L13 reactiveLine({text, speaker, lineId, voice…})→ 角色时刻视图;说话人按 Cast 名字认头像与颜色;没有台词 → null */
function momentOf(cast, d, look) {
  const line = str(d && (d.text != null ? d.text : d.line)).trim();
  if (!line) return null;
  const list = (cast && cast.cast) || [];
  const who = str(d.speaker).trim();
  const c = list.find((x) => d.castId && x.id === str(d.castId)) || list.find((x) => who && x.name === who) || null;
  const name = c ? c.name : str(d.speaker).trim();
  return {
    show: true, kind: d.as === 'call' && d.audioUrl ? 'call' : 'msg', look: lookClass(look),
    castId: c ? c.id : '', name, initial: initialOf(name), avatar: c ? c.avatarUrl : '',
    color: c ? c.color : CAST_COLORS[5], text: line, audioUrl: str(d.audioUrl), ai: !!d.ai, answered: false,
  };
}

/** GPS 一跳:目标站(导航目标或第一个没做完的站)→ { ev, nodeId } | null;st 就地记状态 */
function tick(st, nodes, tid, loc, now) {
  const t = nodes.find((x) => str(x.nodeId) === str(tid));
  if (!t) return null;
  const ev = reactionFor(st, { lat: loc.latitude, lng: loc.longitude }, { id: t.nodeId, lat: t.lat, lng: t.lng, done: t.done }, now);
  return ev ? { ev, nodeId: t.nodeId } : null;
}

/** L13 客户端触发点:接近 ARRIVE、停留 IDLE;走偏 / 信任变化不在名单里,不报 */
const CONCEPT = { near: 'ARRIVE', dwell: 'IDLE' };

/**
 * 角色反应请求(游玩页 _momentReact 转到这里):POST /api/play/reactive/line(channel=npc,事实由服务端取),
 * 全局 60s 只说一句;没命中 / 接口不在 / 失败 → 不出声;过期回包(换局、换账号、页面已关)丢弃。
 */
function react(page, req, event, nodeId) {
  const concept = CONCEPT[event];
  if (!concept || !page._cast || page.data.isPreview || page.data.isMock) return;
  if (!page._isPlayAccountCurrent || !page._isPlayAccountCurrent()) return;
  const now = Date.now();
  if (now - (page._momentAt || 0) < GAP_MS) return;
  page._momentAt = now;
  const params = Object.assign({ concept, channel: 'npc' }, page._sessionParams());
  if (nodeId != null) params.nodeId = nodeId;
  const key = page._sessionKey();
  const seq = page._momentSeq = (page._momentSeq || 0) + 1;
  req('/api/play/reactive/line', 'POST', params, undefined, true).then((r) => {
    if (seq !== page._momentSeq || page._playDisposed || key !== page._sessionKey() || !page._isPlayAccountCurrent()) return;
    const line = r && (r.code == 200 || r.code == '200') && r.data ? r.data.reactiveLine : null;
    if (line) page._momentShow(line);
  }, () => {});
}

module.exports = { tick, lookClass, reactionFor, momentOf, react, CONCEPT, NEAR_M, DWELL_SEC, GAP_MS, MSG_MS };
