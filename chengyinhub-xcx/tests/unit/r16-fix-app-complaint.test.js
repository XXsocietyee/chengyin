const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');

// B10:后端 /api/coop/complaint/report 只白名单 topicId + reason(ApiCoopController#complaintReport),
// 没有独立的投诉类型/联系方式字段 —— 两者必须并进 reason 一起发出,不能被静默丢掉。
test('r16 B10:投诉提交把投诉类型与联系方式并入 reason 发出', () => {
  let definition;
  const requests = [];
  const app = { globalData: {}, isAppReady: true, getUserID: () => '7', getAuthorization: () => 'Bearer unit-fixture',
    getRequestErrorMessage: (r, f) => (r && r.msg) || f,
    sendRequest(options) { requests.push(options); return { abort() {} }; },
    firstLogin: () => new Promise(() => {}), reLogin: () => new Promise(() => {}) };
  global.getApp = () => app; global.Page = value => { definition = value; }; global.wx = {};
  const file = path.join(ROOT, 'subpackageMember/complaint/index.js');
  delete require.cache[file]; require(file);
  const page = Object.assign({}, definition, { data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch, done) { Object.assign(this.data, patch); if (done) done(); } });
  page.onLoad(); page.onShow();
  requests[0].success({ code: 200, data: [{ topicId: 11, topicName: '本人活动' }] });
  requests[1].success({ code: 200, data: [] });
  Object.assign(page.data, { topicIndex: 0, typeIndex: 1, reason: '我填写的投诉原因', contact: '13800000000' });
  page.submit();
  const req = requests.find(r => r.url === '/api/coop/complaint/report');
  assert.ok(req, '发出投诉请求');
  const body = JSON.parse(req.data);
  assert.equal(body.topicId, 11);
  assert.ok(body.reason.startsWith('【' + page.data.types[1] + '】'), '投诉类型在 reason 里');
  assert.match(body.reason, /联系方式：13800000000$/, '联系方式在 reason 里');
  if (page._backTimer) clearTimeout(page._backTimer);
});
