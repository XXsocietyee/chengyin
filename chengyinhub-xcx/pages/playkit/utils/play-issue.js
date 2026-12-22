'use strict';
/**
 * 游玩页「遇到问题」(r17-L16 契约 §7;玩法分包,游玩页 require.async 按需取)。
 * 选类别(cy-option-sheet:地点有问题 / 题目有问题 / 卡住了 / 其他)→ 写一句(cy-modal 输入框)→ 同时提交:
 *   POST /api/play/feedback/submit  { runId=当前局, nodeId?, category PLACE|QUESTION|OTHER, content, requestId(同一意图复用) }
 *   POST /api/support/ticket        type=consult,表单;content 只附 topicId / chapterId / nodeId
 * 任一路成功 → 「已提交」+ 联系客服(modal-host 的 contact 形态 = <button open-type="contact">)。
 */
const cyModal = require('../../../utils/modal.js');
const cyToast = require('../../../utils/toast.js');

const ISSUES = [['地点有问题', 'PLACE'], ['题目有问题', 'QUESTION'], ['卡住了', 'OTHER'], ['其他', 'OTHER']];
const MAX = 200;
const id = (v) => (/^[1-9][0-9]*$/.test(String(v == null ? '' : v)) ? String(v) : '');
const ok = (r) => !!r && Number(r.code) === 200;

function inputError(content) {
  const t = String(content || '').trim();
  return !t ? '请写下遇到的问题' : t.length > MAX ? '最多 ' + MAX + ' 字' : '';
}

function send(page, req, keyFactory, row, text) {
  const rs = page._routeState || {}, runId = id(rs.sessionId), nodeId = id(rs.currentNodeId);
  const content = row[0] + '：' + text;
  const intent = page._issueIntent && page._issueIntent.content === content ? page._issueIntent : { content, key: keyFactory() };
  page._issueIntent = intent;
  const ids = 'topicId=' + (page.data.topicId || '') + ' chapterId=' + ((page.data.chapter || {}).id || '') + ' nodeId=' + nodeId;
  return Promise.all([
    runId ? Promise.resolve(req('/api/play/feedback/submit', 'POST', Object.assign({ runId, category: row[1], content, requestId: intent.key }, nodeId ? { nodeId } : {}), undefined, true)).catch(() => null) : null,
    Promise.resolve(req('/api/support/ticket', 'POST', { type: 'consult', contact: '微信客服会话', content: content + '\n' + ids },
      { 'content-type': 'application/x-www-form-urlencoded' }, true)).catch(() => null),
  ]).then(([a, b]) => {
    if (!ok(a) && !ok(b)) { cyToast((b && b.msg) || (a && a.msg) || '没有提交成功，请稍后再试'); return false; }
    page._issueIntent = null;
    cyModal.show({ title: '已提交', contact: true, cancelText: '好的' });
    return true;
  });
}

/** 打开类别弹层(页面上的 cy-option-sheet,play-topbar.wxml);选中后由页面 onIssuePick 调回 page._issuePick(index) */
function open(page, req, keyFactory) {
  page._issuePick = (index) => {
    const row = ISSUES[index];
    if (row) cyModal.show({ title: row[0], editable: true, maxlength: MAX, placeholderText: '一句话说说', confirmText: '提交', cancelText: '取消',
      validate: inputError,
      success: (r) => { if (r.confirm && !inputError(r.content)) send(page, req, keyFactory, row, String(r.content).trim()); } });
  };
  page.setData({ issueSheet: true, issueItems: ISSUES.map((r) => r[0]) });
}

module.exports = { open, send, inputError, ISSUES };
