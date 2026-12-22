'use strict';
/* r17-L22「遇到问题」(c6 P1-1 / P1-2 / C5 / P2-1)的纯逻辑:分类、反馈接口请求体、工单正文、客服卡片。
 * 分类码同时对应两条通道:
 *   issueKind → stage_issue_report 埋点(服务端 STAGE_ISSUE_KINDS,含 r17 新增 STUCK);OTHER 不发埋点
 *   fb        → /api/play/feedback/submit 的 category(PLACE / QUESTION / OTHER,play_run_feedback 的 CHECK 约束不改) */
const CHOICES = [
  { code: 'STUCK', label: '卡住了，点了没反应', fb: 'OTHER' },
  { code: 'NOT_FOUND', label: '找不到地方', fb: 'PLACE' },
  { code: 'ALT_MATERIAL', label: '现场和描述不一样', fb: 'PLACE' },
  { code: 'LOGIC_ERROR', label: '题目或提示不对', fb: 'QUESTION' },
  { code: 'OTHER', label: '其他', fb: 'OTHER' },
];
const ID = /^[1-9]\d{0,18}$/;
const SURFACES = { menu: '菜单', chapter_end: '章末', finale: '结局', leave: '离开', survey: '满意度', stage: '本站' };

function id(v) { const s = String(v == null ? '' : v); return ID.test(s) ? s : ''; }

function issueEvent(ctx, choice) {
  if (!choice || choice.code === 'OTHER') return null;
  const nodeId = id(ctx.nodeId), chapterId = id(ctx.chapterId), properties = { issueKind: choice.code, surface: String(ctx.surface || 'menu') };
  if (id(ctx.topicId)) properties.topicId = id(ctx.topicId);
  if (chapterId) properties.chapterId = chapterId;
  return { bizType: nodeId ? 'topic_node' : 'topic_chapter', bizId: nodeId || chapterId || null, properties };
}

/** 反馈接口请求体;没有局号(还没开局 / 预览)时返回 null,只走埋点 */
function feedbackBody(ctx, choice, note, requestId) {
  const runId = id(ctx.runId);
  if (!runId || !choice) return null;
  const text = String(note || '').trim().slice(0, 500) || choice.label;
  const body = { runId, category: choice.fb, content: text, requestId };
  if (id(ctx.nodeId)) body.nodeId = id(ctx.nodeId);
  return body;
}

/** 客服工单正文:前缀只放 id 与入口,后面是玩家选的类和写的话 */
function ticketContent(ctx, choice, note) {
  const where = ['路线 ' + (id(ctx.topicId) || '?')];
  if (id(ctx.chapterId)) where.push('章 ' + id(ctx.chapterId));
  if (id(ctx.nodeId)) where.push('站 ' + id(ctx.nodeId));
  if (id(ctx.runId)) where.push('局 ' + id(ctx.runId));
  where.push(SURFACES[ctx.surface] || '游玩');
  const what = choice ? choice.label : '想联系客服';
  const text = String(note || '').trim();
  return ('[' + where.join(' · ') + '] ' + what + (text ? '：' + text : '')).slice(0, 2000);
}

/** button open-type="contact" 的消息卡片:客服点开落到公开的主题详情(不带局号、位置) */
function contactCard(ctx) {
  const topicId = id(ctx.topicId);
  return { title: '游玩遇到问题' + (topicId ? ' · 路线 ' + topicId : ''), path: topicId ? '/pages/topic/index/index?id=' + topicId : '/pages/index/index' };
}

/** 局后一题 route_survey:1 不满意 / 2 一般 / 3 满意;按局号幂等(每局一次) */
const SURVEY = [{ v: 1, label: '不太好' }, { v: 2, label: '还行' }, { v: 3, label: '很喜欢' }];
function surveyEvent(ctx, score) {
  const topicId = id(ctx.topicId);
  if (!topicId || !(score >= 1 && score <= 3)) return null;
  const properties = { score, topicId };
  if (id(ctx.chapterId)) properties.chapterId = id(ctx.chapterId);
  // round-2:每次作答各自一键(服务端 uk 不吞重复发生;组件内 score 锁住每屏一次,断网重发沿用队列里的原键)
  return { bizType: 'topic', bizId: topicId, idempotencyKey: id(ctx.runId) ? 'survey:' + id(ctx.runId) + ':' + requestId().slice(4) : undefined, properties };
}

/** 一次提交的内容键:分类 + 去空白后的那句话(与 feedbackBody 截断口径一致) */
function attemptKey(choice, note) { return (choice ? choice.code : '') + '\n' + String(note || '').trim().slice(0, 500); }

function requestId(now, rand) { return 'rpt-' + Number(now || Date.now()).toString(36) + '-' + Math.floor((rand == null ? Math.random() : rand) * 1e8).toString(36); }

module.exports = { CHOICES, SURVEY, surveyEvent, issueEvent, feedbackBody, ticketContent, contactCard, requestId, attemptKey };
