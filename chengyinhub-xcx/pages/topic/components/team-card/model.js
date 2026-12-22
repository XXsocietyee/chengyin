'use strict'
/**
 * 主题详情的队伍卡(队伍页一期,原型第 6 版「主题详情里的卡」):纯函数,组件与单测共用。
 * 数据只来自 /api/team/my(topicId / topicName / leaderName / 人数 / 状态 / 场次时间)与第一次展开时的 /api/team/info。
 * 不推算到达 / 角色 / 邀请名单(二期,没有数据)。
 */
const STATUS_TEXT = ['招募中', '已满员', '进行中', '已结束', '已解散']
const ID = /^[1-9]\d{0,18}$/

function idOf(v) { const s = String(v == null ? '' : v).trim(); return ID.test(s) ? s : '' }
function finite(v) { return typeof v === 'number' && Number.isFinite(v) }
function pad(n) { return n < 10 ? '0' + n : '' + n }

/** 同队伍页的场次时间口径:M月D日 HH:mm;解析不了就不写 */
function fmt(value) {
  if (!value) return ''
  const d = new Date(typeof value === 'string' ? value.replace(/\.\d+/, '').replace(/-/g, '/').replace('T', ' ').replace(/([+-]\d\d):?(\d\d)$/, ' GMT$1$2') : value)
  if (isNaN(d.getTime())) return ''
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

/** 本主题、状态 0/1/2 的本人队伍:多支时先取第一支进行中的,没有再取招募中 / 已满员的;都没有返回 null(不出卡) */
function pickTeam(rows, topicId) {
  const topic = idOf(topicId)
  if (!topic || !Array.isArray(rows)) return null
  const mine = rows.filter((r) => r && idOf(r.id) && idOf(r.topicId) === topic && [0, 1, 2].includes(Number(r.status)))
  return mine.find((r) => Number(r.status) === 2) || mine.find((r) => Number(r.status) < 2) || null
}

function countOf(joined, max) {
  if (finite(joined) && finite(max)) return joined + '/' + max
  return ''
}

/** 收起态:队名(没起名用队长昵称 + 「的队伍」)、状态标签带人数、场次时间 */
function cardView(team) {
  const status = Number(team.status)
  const title = String(team.title || '').trim()
  const lead = String(team.leaderName || '').trim()
  const count = status < 2 ? countOf(team.joinedCount, team.maxMembers) : ''
  return {
    teamId: idOf(team.id),
    title: title || (lead ? lead + '的队伍' : '一起出发的玩家队伍'),
    statusText: (STATUS_TEXT[status] || '') + (count ? ' ' + count : ''),
    live: status < 2,
    timeText: fmt(team.expireTime),
  }
}

/** 展开态:只认同一支队伍的回包;成员行 = 头像、名字、队长标签 */
function infoView(res, teamId) {
  const ok = res && (res.code == 200 || res.code == '200') && res.data && res.data.team && idOf(res.data.team.id) === idOf(teamId)
  if (!ok) return null
  const team = res.data.team
  const members = (Array.isArray(res.data.members) ? res.data.members : []).filter(Boolean).map((m, i) => ({
    k: idOf(m.memberId) || 'm' + i,
    name: String(m.memberName || '').trim() || '城瘾玩家',
    avatar: m.memberAvatar || '',
    lead: Number(m.role) === 1,
  }))
  const count = countOf(team.joinedCount, team.maxMembers)
  return { members, countText: count ? '已加入 ' + count : '' }
}

/** 与队伍页同口径:安全整数按数字发,超长 id 保留字符串 */
function requestId(id) { const s = idOf(id); return s && Number.isSafeInteger(Number(s)) ? Number(s) : s }

module.exports = { STATUS_TEXT, idOf, fmt, pickTeam, cardView, infoView, requestId }
