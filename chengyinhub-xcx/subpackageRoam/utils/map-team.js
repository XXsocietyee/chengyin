'use strict';
// 地图组队 P 方案(Figma txQoyVyKb3aQdFCnc8qmhj 590:1014 · P1–P6)的纯函数:卡片状态 / 文案 / errorCode 分支 / marker。
// 页面在 subpackageRoam/nearby,只做接线;单测 tests/unit/map-team.test.js 钉住。
// ⚠️ 队伍私密字段(inviteCode / leaderMemberId / ownerType)一律不进视图:decorateTeam 与 myTeamRows 只白名单取字段。
// ⚠️ 失败只按 errorCode 分支,不解析 msg(msg 只原样当失败原因展示)。

const { MAP_AVATAR_COLORS: C } = require('../../utils/play-visual-tokens.js');
// 申请人行与失效倒计时在主包共用(队伍详情页也列申请,第十一轮 g2 j4 F4)
const { expireLeft, applicantRows } = require('./team-applicant-rows.js');

const RADII = [1000, 3000, 5000, 10000, 20000];
// 2026-12-02 排查修复:后端 /api/roam/hangout/nearby 与 /api/roam/pois 硬上限 50000m(超过返回 400/500「查询半径不能超过50公里」)
const ALL_RADIUS = 50000;
const STATUSES = ['NONE', 'PENDING', 'JOINED', 'LEADER', 'REJECTED'];
const TEAM_MARKER_TAG = 4;   // 与 roam-hangout.parseMarkerId 的 1/2/3 不撞号

const { num } = require('./roam-format.js'); // L05-139
const i18n = require('../../utils/i18n'); require('../i18n/roamMap'); const tt = (k, p) => i18n.t('roamMap', k, p);
// expireLeft 与队伍详情页共用一份(副本须逐字一致),返回中文时长;英文界面在这里换单位
const leftText = (s) => (s && i18n.lang() === 'en' ? s.replace(/ 分钟$/, ' min').replace(/ 小时$/, ' hr') : s);

function km(m) {
  const n = num(m) || 0;
  return n >= 1000 ? (Math.round(n / 100) / 10) + ' km' : Math.round(n) + ' m';
}

function statusOf(t) {
  const s = t && t.viewerStatus;
  return STATUSES.indexOf(s) >= 0 ? s : 'NONE';
}

function teamName(t) {
  // 第十二轮 k7(j4 F15):没起名的队伍按队长昵称区分
  const title = String((t && t.title) || '').trim();
  if (title) return title;
  const leader = String((t && t.leaderName) || '').trim();
  // L05-136(业主 2026-11-24 默认项 A):没名字也没队长时与队伍详情页同一缺省名
  return leader ? tt('leaderTeam', { name: leader }) : tt('defaultTeam');
}

/** P2/P3/P4/P5/被拒/已加入 → 卡片该出什么。按钮对象 { text, action };null = 不出。 */
function teamCardState(t, now) {
  const s = statusOf(t);
  if (s === 'LEADER') return { mode: 'leader', notice: null, primary: null, secondary: null, foot: '' };
  if (s === 'JOINED') {
    return { mode: 'joined', notice: { tone: 'ok', text: tt('inTeam') }, primary: { text: tt('enter'), action: 'enter' }, secondary: null, foot: '' };
  }
  if (s === 'PENDING') {
    const left = leftText(expireLeft(t && t.applyExpireTime, now));
    return { mode: 'pending', notice: { tone: 'wait', text: tt('pending') }, primary: null,
      secondary: { text: tt('withdraw'), action: 'withdraw' },
      foot: left ? tt('expiresIn', { left }) : tt('expiresBefore') };
  }
  if (s === 'REJECTED') {
    return { mode: 'rejected', notice: { tone: 'bad', text: tt('cantReapply') }, primary: null, secondary: null, foot: '' };
  }
  if (t && t.viewerHasTicket === true) {
    return { mode: 'apply', notice: { tone: 'ok', text: tt('hasTicket') }, primary: { text: tt('applyJoin'), action: 'apply' },
      secondary: null, foot: '' };
  }
  return { mode: 'buy', notice: { tone: 'plain', text: tt('needTicket') }, primary: { text: tt('buyTicket'), action: 'buy' },
    secondary: null, foot: '' };
}

/** nearby 一行 → 卡片视图。白名单取字段,私密字段进不来。imgUrl:头像 key → 可显示地址(页面传 app.getImgUrl)。 */
function decorateTeam(t, now, imgUrl) {
  const it = t || {};
  const s = statusOf(it);
  const joined = num(it.joinedCount) || 0;
  const max = num(it.maxMembers) || 0;
  const left = Math.max(0, max - joined);
  const name = teamName(it);
  const free = Number(it.productType) === 2;
  const place = it.addressName ? tt(it.coordSource === 'GATHER' ? 'meetAt' : 'near', { name: it.addressName }) : '';
  return {
    teamId: it.teamId,
    activityId: it.activityId,
    topicId: it.topicId,
    name,
    heading: String(it.activityName || '').trim() || name,
    sub: [free ? tt('free') : tt('orient'), place, it.distance != null ? tt('away', { d: km(it.distance) }) : ''].filter(Boolean).join(' · '),
    membersLine: [tt('leaderPrefix') + (it.leaderName || tt('player')), tt('joinedN', { count: joined }), left ? tt('leftN', { count: left }) : tt('full')].join(' · '),
    // L05-146:/api/team/nearby 只发 memberAvatarsJoined(逗号串),与点位图、列表同一字段;旧数组形态兜底
    faces: (it.memberAvatarsJoined ? String(it.memberAvatarsJoined).split(',') : Array.isArray(it.memberAvatars) ? it.memberAvatars : [])
      .map((v) => String(v || '').trim()).filter(Boolean).slice(0, 3).map((v) => (typeof imgUrl === 'function' ? imgUrl(v) : v)),
    joinedCount: joined,
    maxMembers: max,
    viewerStatus: s,
    viewerHasTicket: it.viewerHasTicket === true,
    applyExpireTime: it.applyExpireTime,
    latitude: num(it.latitude),
    longitude: num(it.longitude),
    card: teamCardState(it, now),
  };
}

function rangePrefix() { return tt('rangePrefix'); }
function rangeText(m) { return rangePrefix() + km(m); }

// 文案按当前语言现取(resolveTeamError 每次调用时建表),结构与 errorCode 分支不变
function errorTable() {
const GONE = { dropTeam: true, title: tt('eGone'), why: tt('eGoneWhy') };
return {
  apply: {
    TICKET_REQUIRED: { title: tt('eTicket'), patch: { viewerHasTicket: false, viewerStatus: 'NONE' }, primary: tt('eBuy'), secondary: tt('eNotNow'), primaryAction: 'buy' },
    APPLY_REJECTED: { title: tt('cantReapply'), patch: { viewerStatus: 'REJECTED' } },
    APPLY_PENDING: { title: tt('eApplied'), patch: { viewerStatus: 'PENDING' } },
    ALREADY_JOINED: { title: tt('eJoined'), patch: { viewerStatus: 'JOINED' } },
    TEAM_FULL: GONE, ACTIVITY_STARTED: GONE, TEAM_UNDER_REVIEW: GONE,
    TEAM_NOT_PUBLIC: { dropTeam: true, title: tt('eInviteOnly'), why: tt('eInviteOnlyWhy') },
    APPLY_BLOCKED: { title: tt('eBlocked') },
  },
  withdraw: {
    APPLY_NOT_PENDING: { title: tt('eHandled'), refresh: true },
  },
  handle: {
    APPLY_NOT_PENDING: { title: tt('eHandled'), dropApplicant: true },
    TICKET_REQUIRED: { title: tt('eRefunded'), dropApplicant: true },
    TEAM_FULL: { title: tt('eFull'), refresh: true },
    APPLY_BLOCKED: { title: tt('eCantApprove'), dropApplicant: true },
  },
};
}
const FALLBACK_TITLE = { apply: 'fApply', withdraw: 'fWithdraw', handle: 'fHandle', my: 'fMy', applications: 'fApplications' };

/** 失败 → 失败半屏(cy-result-sheet kind=fail)要画什么 + 界面该怎么改。只认 errorCode。 */
function resolveTeamError(op, res) {
  const body = res || {};
  const hit = (errorTable()[op] || {})[body.errorCode] || null;
  const msg = typeof body.msg === 'string' ? body.msg : '';
  return {
    title: hit ? hit.title : (FALLBACK_TITLE[op] ? tt(FALLBACK_TITLE[op]) : tt('fOp')),
    why: (hit && hit.why) || msg || tt('tryLater'),
    patch: (hit && hit.patch) || null,
    dropTeam: !!(hit && hit.dropTeam),
    dropApplicant: !!(hit && hit.dropApplicant),
    refresh: !!(hit && hit.refresh),
    primary: (hit && hit.primary) || '',
    secondary: (hit && hit.secondary) || '',
    primaryAction: (hit && hit.primaryAction) || '',
  };
}

/** P6:已加入(/api/team/my)+ 申请中/被拒(/api/team/my-applications)。 */
function myTeamRows(joinedTeams, applications, now) {
  const rows = [];
  const seen = {};
  (Array.isArray(joinedTeams) ? joinedTeams : []).forEach((t) => {
    if (!t || !t.id || Number(t.status) === 3 || Number(t.status) === 4 || seen[t.id]) return;
    seen[t.id] = true;
    rows.push({ key: 'j' + t.id, teamId: t.id, name: teamName(t), sub: tt('ratio', { j: num(t.joinedCount) || 0, m: num(t.maxMembers) || 0 }),
      badge: tt('joined'), tone: 'ok', action: { text: tt('enter'), kind: 'primary', act: 'enter' } });
  });
  (Array.isArray(applications) ? applications : []).forEach((a) => {
    if (!a || !a.teamId || seen[a.teamId]) return;
    if (a.applyStatus === 'PENDING') {
      seen[a.teamId] = true;
      const left = leftText(expireLeft(a.applyExpireTime, now));
      rows.push({ key: 'p' + a.teamId, teamId: a.teamId, name: teamName(a), sub: tt('leaderPrefix') + (a.leaderName || tt('player')) + (left ? ' · ' + tt('expires', { left }) : ''),
        badge: tt('applying'), tone: 'wait', action: { text: tt('withdraw'), kind: 'secondary', act: 'withdraw' } });
    } else if (a.applyStatus === 'REJECTED') {
      seen[a.teamId] = true;
      rows.push({ key: 'r' + a.teamId, teamId: a.teamId, name: teamName(a), sub: tt('cantReapply'),
        badge: tt('notApproved'), tone: 'bad', action: { text: tt('seeNearby'), kind: 'secondary', act: 'nearby' } });
    }
  });
  return rows;
}

/** 点位:圆头像 + 人数角标(roam-hangout-marker.drawMarker 的 player 形态)。 */
function teamMarkerSpec(t) {
  const s = statusOf(t);
  const mine = s === 'JOINED' || s === 'LEADER';
  return { role: 'player', state: mine ? 'joined' : 'open', color: mine ? C.player : C.cream,
    initial: String((t && t.leaderName) || '队').slice(0, 1), badge: String(num(t && t.joinedCount) || 0) };
}

function teamIconKey(t) {
  const sp = teamMarkerSpec(t);
  return 'tm-' + sp.state + '-' + sp.badge + '-' + encodeURIComponent(String((t && t.leaderAvatar) || sp.initial)).slice(-40);
}

function buildTeamMarkers(teams, icons, fallbackIcon) {
  const ic = icons || {};
  const out = [];
  (Array.isArray(teams) ? teams : []).forEach((t) => {
    const lat = num(t && t.latitude); const lng = num(t && t.longitude);
    if (!t || !t.teamId || lat == null || lng == null) return;
    const icon = ic[teamIconKey(t)];
    out.push({ id: Number(t.teamId) * 10 + TEAM_MARKER_TAG, latitude: lat, longitude: lng,
      width: icon ? 54 : 14, height: icon ? 54 : 14, anchor: { x: 0.5, y: 0.5 }, zIndex: 12, iconPath: icon || fallbackIcon });
  });
  return out;
}



module.exports = {
  RADII, ALL_RADIUS, TEAM_MARKER_TAG, teamCardState, decorateTeam, rangeText, rangePrefix,
  resolveTeamError, myTeamRows, teamMarkerSpec, teamIconKey, buildTeamMarkers, applicantRows, teamName,
};
