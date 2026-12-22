/* r17-L16 小程序端:城市日课(§1 §3 §4)、作者节点漏斗(§5)、先通关再发布(§6) */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const f = require('../../subpackageTools/lib/fmt.js');

const ROOT = path.join(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('countdown:天/小时/分三档,负数与非法值归零', () => {
  assert.equal(f.countdown(1036740), '11天23小时');
  assert.equal(f.countdown(3 * 3600 + 5 * 60 + 9), '3小时5分');
  assert.equal(f.countdown(59 * 60), '59分');
  assert.equal(f.countdown(-5), '0分');
  assert.equal(f.countdown('x'), '0分');
});

test('options:作答前不标任何态;作答后正确项 ok、自己选错的 no', () => {
  const q = { options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }] };
  assert.deepEqual(f.options(q, null).map(o => o.st), ['', '', '']);
  assert.deepEqual(f.options(q, { correctOptionId: 'b', optionId: 'a' }).map(o => o.st), ['no', 'ok', '']);
  assert.deepEqual(f.options(q, { correctOptionId: 'b', optionId: 'b' }).map(o => o.st), ['', 'ok', '']);
  assert.deepEqual(f.options(null, null), []);
});

test('streak:❄ x/2,冻结卡不超过上限,只留最近 8 周,state 转小写类名', () => {
  const weeks = Array.from({ length: 10 }, (_, i) => ({ weekKey: '2026-W' + (43 + i), state: i === 9 ? 'OPEN' : i === 5 ? 'FROZEN' : 'DONE' }));
  const s = f.streak({ current: 3, best: 5, freezes: 1, freezeMax: 2, thisWeekDone: true, weeks });
  assert.equal(s.freeze, '❄ 1/2');
  assert.equal(s.weeks.length, 8);
  assert.equal(s.weeks[0].k, '2026-W45');
  assert.equal(s.weeks[7].s, 'open');
  assert.equal(s.weeks[3].s, 'frozen');
  assert.equal(f.streak({ freezes: 9 }).freeze, '❄ 2/2');
  assert.equal(f.streak(null), null);
});

test('festival:进行中带倒计时,即将到来只给月日', () => {
  const c = f.festival({ active: { key: 'xmas2026', name: '圣诞', endsInSec: 90061 },
    upcoming: [{ key: 'yuanxiao2027', name: '元宵', startAt: '2027-02-17T00:00:00+08:00' }] });
  assert.deepEqual(c.active, { name: '圣诞', left: '1天1小时' });
  assert.deepEqual(c.up, [{ key: 'yuanxiao2027', name: '元宵', date: '2月17日' }]);
  assert.equal(f.festival({ active: null, upcoming: [] }).active, null);
  assert.equal(f.festival(null), null);
});

test('funnel:按 order 排序,条宽 = 到达/开局,完成率取整;没有开局不除零', () => {
  const d = f.funnel({ topicId: 1, runs: 120, finished: 40, nodes: [
    { nodeId: 12, title: '二', order: 2, reached: 60, passed: 50, hintUsed: 3, dropAfter: 10 },
    { nodeId: 11, title: '一', order: 1, reached: 120, passed: 110, hintUsed: 12, dropAfter: 10 }] });
  assert.equal(d.rate, '33%');
  assert.deepEqual(d.nodes.map(n => n.id), [11, 12]);
  assert.deepEqual(d.nodes[0], { id: 11, t: '一', r: 120, p: 110, h: 12, d: 10, w: 100 });
  assert.equal(d.nodes[1].w, 50);
  const empty = f.funnel({ runs: 0, nodes: [{ nodeId: 1, order: 3, reached: 5 }] });
  assert.equal(empty.rate, '-');
  assert.equal(empty.nodes[0].w, 0);
  assert.equal(empty.nodes[0].t, '节点 3');
});

test('req:code 200 才 resolve,其余带服务端 msg reject', async () => {
  const app = reply => ({ sendRequest: o => reply(o) });
  assert.deepEqual(await f.req(app(o => o.success({ code: 200, data: { ok: 1 } })), '/x'), { ok: 1 });
  await assert.rejects(f.req(app(o => o.success({ code: 500, msg: '无权查看' })), '/x'), r => r.msg === '无权查看');
  await assert.rejects(f.req(app(o => o.fail()), '/x'), r => typeof r === 'object');
});

// r17-L34 集成 QA:BRIEF「Owner rule — new pages」—— 新页面要业主明确批准,r17 没有车道拿到批准。
// 两页(subpackageTools/daily 城市日课、subpackageTools/funnel 节点漏斗)撤出:不注册、不留入口、源码不留在包里
// (page-cleanup-audit 不许有未注册的孤儿页)。批准后从 feat/r17-L16(b0a1955d)取回两页目录、app.json 两条、两处入口与
// skyline-webview-equiv-allow.l16-xpages.json 即可;格式化函数 subpackageTools/lib/fmt.js 与后端接口保留。
test('两页待业主批准:不注册进 app.json,不留页面目录', () => {
  const app = JSON.parse(read('app.json'));
  assert.ok(!app.pages.some(p => /daily|funnel/.test(p)));
  const tools = app.subPackages.find(p => p.root === 'subpackageTools');
  assert.ok(!tools.pages.includes('daily/index') && !tools.pages.includes('funnel/index'));
  assert.ok(!fs.existsSync(path.join(ROOT, 'subpackageTools/daily')) && !fs.existsSync(path.join(ROOT, 'subpackageTools/funnel')));
});

test('入口:两页没注册时不留任何跳过去的入口(否则 navigateTo 会失败)', () => {
  const sources = ['subpackageMember/components/cy/profile/index.wxml', 'subpackageMember/components/cy/profile/index.js',
    'subpackageA/pages/myproject/index.wxml', 'subpackageA/pages/myproject/index.js'].map(read).join('\n');
  assert.doesNotMatch(sources, /subpackageTools\/(daily|funnel)\//);
  assert.doesNotMatch(sources, /goDaily|opsSheet\.funnel|data-k="funnel"/);
});

test('先通关再发布:AUTHOR_CLEAR_REQUIRED 当确定拒绝,弹窗出口直达路线页', () => {
  const js = read('pages/publish/fabu/index.js');
  assert.equal((js.match(/res\.data\.code === CLEAR\) cb\(\{ ok: false, msg: res\.msg, errorCode: CLEAR \}\)/g) || []).length, 2);
  assert.match(js, /if \(res\.errorCode === CLEAR\) this\._clearRequired\(/);
  assert.match(js, /if \(res && res\.errorCode === CLEAR\) that\._clearRequired\(/);
  assert.match(js, /content: '请先自己完整玩一遍这条路线再发布'/);
  assert.match(js, /'\/pages\/topic\/index\/index\?id=' \+ id/);
});
