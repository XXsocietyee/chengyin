'use strict';
// r17-L16 §8 进度钟常驻顶栏 + §7「遇到问题」:选类别 → 一句话 → 同时提交本局反馈与客服工单 → 可进客服会话。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (rel) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');

const modals = [], toasts = [];
function stub(rel, exp) { const f = require.resolve(rel); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; }
stub('../../utils/modal.js', { show: (o) => { modals.push(o); if (o._auto) o._auto(); } });
stub('../../utils/toast.js', (t) => toasts.push(t));
const ov = require('../../pages/play/utils/play-hud-overlays.js');

test('进度钟:每个钟一圈分段环(最多 12 段)+ 值/格;没有钟 = 空数组(顶栏不出)', () => {
  const v = ov.hudClocks({ rpg: { clocks: [{ key: 'counter.alarm', label: '警报', value: 2, max: 4 }, { key: 'counter.big', label: '大', value: 20, max: 20 }] } });
  assert.deepEqual(v[0], { key: 'counter.alarm', label: '警报', t: '2/4', segs: [{ on: true }, { on: true }, { on: false }, { on: false }] });
  assert.equal(v[1].segs.length, 12);
  assert.deepEqual(ov.hudClocks({ rpg: null }), []);
  assert.deepEqual(ov.hudClocks(null), []);
  assert.deepEqual(ov.data.hudClocks, [], 'Skyline wx:for 初值必须是数组');
  assert.ok(require('../../pages/play/utils/for-src.js').includes('hudClocks'));
});

test('进度钟画在顶栏进度药丸左边,复用 ring.wxs;没有钟不渲染', () => {
  const w = read('pages/play/index.wxml');
  assert.match(w, /<view class="hud-clk" wx:for="\{\{hudClocks\}\}" wx:key="key" aria-label="\{\{item\.label\}\} \{\{item\.t\}\}"><image class="hud-clk__r" src="\{\{ring\.svg\(item\.segs\)\}\}"[^>]*\/><text>\{\{item\.t\}\}<\/text><\/view><view class="theme-gpill lk-num"/);
  assert.match(read('pages/play/utils/play-hud-overlays.js'), /hudRpg: card\.attributes\.length \? rpgCells\(card\) : \[\], hudClocks: hudClocks\(card\),/);
});

const issue = require('../../pages/playkit/utils/play-issue.js');
function page(extra) {
  return Object.assign({ data: { topicId: 9, chapter: { id: 11 } }, _routeState: { sessionId: 501, currentNodeId: 31 } }, extra || {});
}
const keys = () => { let n = 0; return () => 'req-key-' + (++n); };

test('遇到问题:四个类别 → 一句话 → 反馈(runId=本局、category、requestId、nodeId)+ 工单(consult、表单、只附 id)→ 已提交 + 联系客服', async () => {
  modals.length = 0; toasts.length = 0;
  const calls = [];
  const req = (url, method, data, header, silent) => { calls.push({ url, method, data, header, silent }); return Promise.resolve({ code: 200 }); };
  const p = page({ setData(d) { this.data = Object.assign({}, this.data, d); } });
  issue.open(p, req, keys());
  assert.equal(p.data.issueSheet, true, '类别走页面上的 cy-option-sheet(不用系统 ActionSheet)');
  assert.deepEqual(p.data.issueItems, ['地点有问题', '题目有问题', '卡住了', '其他']);
  p._issuePick(0);
  const input = modals.pop();
  assert.equal(input.editable, true);
  assert.equal(input.validate(''), '请写下遇到的问题');
  assert.equal(input.validate('x'.repeat(201)), '最多 200 字');
  input.success({ confirm: true, content: '  入口找不到  ' });
  await new Promise((r) => setImmediate(r));
  const fb = calls.find((c) => c.url === '/api/play/feedback/submit');
  assert.deepEqual(fb.data, { runId: '501', category: 'PLACE', content: '地点有问题：入口找不到', requestId: 'req-key-1', nodeId: '31' });
  assert.equal(fb.method, 'POST');
  assert.equal(fb.silent, true);
  const tk = calls.find((c) => c.url === '/api/support/ticket');
  assert.equal(tk.data.type, 'consult');
  assert.equal(tk.header['content-type'], 'application/x-www-form-urlencoded');
  assert.equal(tk.data.content, '地点有问题：入口找不到\ntopicId=9 chapterId=11 nodeId=31');
  const done = modals.pop();
  assert.equal(done.title, '已提交');
  assert.equal(done.contact, true, 'modal-host 的 contact 形态 = <button open-type="contact">联系客服</button>');
});

test('卡住了 / 其他都归 OTHER;两路都失败 → 提示原因,重试复用同一个 requestId', async () => {
  modals.length = 0; toasts.length = 0;
  const seen = [];
  let fail = true;
  const req = (url, method, data) => { if (data.requestId) seen.push([data.category, data.requestId]); return Promise.resolve(fail ? { code: 500, msg: '服务忙' } : { code: 200 }); };
  const p = page(), k = keys();
  assert.equal(await issue.send(p, req, k, issue.ISSUES[2], '过不去'), false);
  assert.deepEqual(toasts, ['服务忙']);
  fail = false;
  assert.equal(await issue.send(p, req, k, issue.ISSUES[2], '过不去'), true);
  await issue.send(p, req, k, issue.ISSUES[3], '另一件事');
  assert.deepEqual(seen, [['OTHER', 'req-key-1'], ['OTHER', 'req-key-1'], ['OTHER', 'req-key-2']], '同一意图同一个幂等键,成功后新意图换新键');
});

test('还没建局(没有 runId)只提交工单;入口在游玩工具抽屉(预览不出),按需从玩法分包取', async () => {
  const urls = [];
  await issue.send(page({ _routeState: {} }), (url) => { urls.push(url); return Promise.resolve({ code: 200 }); }, keys(), issue.ISSUES[3], '一句');
  assert.deepEqual(urls, ['/api/support/ticket']);
  assert.match(read('pages/play/theme-player-ops-entry.wxml'), /<view class="drow" wx:if="\{\{!isPreview && !isMock\}\}" bindtap="reportIssue" aria-role="button" aria-label="遇到问题"/);
  const ov = read('pages/play/utils/play-hud-overlays.js');
  assert.match(ov, /require\.async\('\.\.\/\.\.\/playkit\/utils\/play-issue\.js'\)\.then\(m => m\.open\(this, req, keyFactory\), \(\) => \{\}\);/);
  assert.match(ov, /onIssuePick\(e\) \{ this\.setData\(\{ issueSheet: false \}\); if \(this\._issuePick\) this\._issuePick\(e && e\.detail \? e\.detail\.index : -1\); \}/);
  assert.match(read('pages/play/play-topbar.wxml'), /<cy-option-sheet immediate="\{\{true\}\}" show="\{\{issueSheet\}\}" title="遇到问题" items="\{\{issueItems\}\}" bind:select="onIssuePick" bind:cancel="onIssueCancel" \/>/);
});
