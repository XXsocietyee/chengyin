/* r17-L16 小程序端:城市日课(§1 §3 §4)、作者节点漏斗(§5)、先通关再发布(§6) */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const f = require('../../subpackageTools/lib/fmt.js');
const { funnel } = require('../../subpackageA/utils/topic-funnel.js');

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
  const d = funnel({ topicId: 1, runs: 120, finished: 40, nodes: [
    { nodeId: 12, title: '二', order: 2, reached: 60, passed: 50, hintUsed: 3, dropAfter: 10 },
    { nodeId: 11, title: '一', order: 1, reached: 120, passed: 110, hintUsed: 12, dropAfter: 10 }] });
  assert.equal(d.rate, '33%');
  assert.deepEqual(d.nodes.map(n => n.id), [11, 12]);
  assert.deepEqual(d.nodes[0], { id: 11, t: '一', r: 120, p: 110, h: 12, d: 10, w: 100 });
  assert.equal(d.nodes[1].w, 50);
  const empty = funnel({ runs: 0, nodes: [{ nodeId: 1, order: 3, reached: 5 }] });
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

test('业主规则:不新增页面 —— 日课与漏斗都不在 app.json 路由里', () => {
  const app = JSON.parse(read('app.json'));
  const routes = app.pages.concat(...app.subPackages.map(p => p.pages.map(x => p.root.replace(/\/$/, '') + '/' + x)));
  assert.ok(!routes.some(r => /(^|\/)(daily|funnel)\//.test(r)), routes.filter(r => /daily|funnel/.test(r)).join());
  assert.ok(!fs.existsSync(path.join(ROOT, 'subpackageTools/daily')) && !fs.existsSync(path.join(ROOT, 'subpackageTools/funnel')));
});

test('城市日课:组件嵌在探索目标页;接口、复制无剧透格、连签不卖冻结卡', () => {
  const D = 'subpackageTools/components/city-daily/index';
  const js = read(D + '.js'), wxml = read(D + '.wxml');
  assert.equal(JSON.parse(read(D + '.json')).component, true);
  assert.match(js, /styleIsolation: 'apply-shared'/);
  assert.equal(JSON.parse(read('subpackageTools/exploration-goals/index.json')).usingComponents['cy-city-daily'], '/' + D);
  assert.match(read('subpackageTools/exploration-goals/index.wxml'), /<cy-city-daily \/>/);
  for (const url of ['/api/retention/daily-question', '/api/retention/daily-question/answer', '/api/retention/daily-question/grid', '/api/retention/streak', '/api/festival/calendar']) assert.ok(js.includes("'" + url + "'"), url);
  assert.match(js, /setClipboardData\(\{ data: this\.data\.grid\.text \}\)/);
  assert.match(js, /JSON\.stringify\(\{ date: q\.date, optionId \}\), 'POST'/);
  assert.match(js, /home_city_last/);
  assert.doesNotMatch(js + wxml, /购买|兑换|充值|pay|buy|purchase/i);
  assert.match(wxml, /bindtap="load"[^>]*>重试/);
});

test('城市日课组件:登录后才读,换账号重读,失败可重试且不留忙碌态', async () => {
  let def; const calls = []; let user = '';
  global.getApp = () => ({ getUserID: () => user, sendRequest: o => { calls.push(o.url); o.fail({ msg: '断网' }); } });
  global.Component = d => { def = d; };
  global.wx = { getStorageSync: () => '' };
  delete require.cache[require.resolve('../../subpackageTools/components/city-daily/index.js')];
  require('../../subpackageTools/components/city-daily/index.js');
  const c = Object.assign({ data: JSON.parse(JSON.stringify(def.data)), setData(p) { Object.assign(this.data, p); } }, def.methods);
  def.lifetimes.attached.call(c);
  assert.equal(calls.length, 0, '未登录不发请求');
  user = 'u1'; def.pageLifetimes.show.call(c);
  await new Promise(r => setImmediate(r));
  assert.equal(c.data.err, '断网'); assert.equal(c.data.busy, false);
  const n = calls.length; def.pageLifetimes.show.call(c);
  assert.equal(calls.length, n, '同一账号回到页面不重复读');
  delete global.getApp; delete global.Component; delete global.wx;
});

test('城市日课组件:旧后端没有接口(404)→ 整块不出,不报错;断网仍可重试', async () => {
  let def; let reply = { code: 404, msg: '请求路径不存在' };
  global.getApp = () => ({ getUserID: () => 'u1', sendRequest: o => o.fail(reply) });
  global.Component = d => { def = d; };
  global.wx = { getStorageSync: () => '' };
  delete require.cache[require.resolve('../../subpackageTools/components/city-daily/index.js')];
  require('../../subpackageTools/components/city-daily/index.js');
  const mount = async () => { const c = Object.assign({ data: JSON.parse(JSON.stringify(def.data)), setData(p) { Object.assign(this.data, p); } }, def.methods); c.refresh(); await new Promise(r => setImmediate(r)); return c; };
  const old = await mount(); assert.equal(old.data.off, true); assert.equal(old.data.err, '');
  reply = { msg: '断网' };
  const cut = await mount(); assert.equal(cut.data.off, false); assert.equal(cut.data.err, '断网');
  assert.match(read('subpackageTools/components/city-daily/index.wxml'), /^<view class="dq" wx:if="\{\{!off\}\}">/);
  delete global.getApp; delete global.Component; delete global.wx;
});

test('入口:个人页成就 tab → 探索目标页(城市日课);我的项目操作面板 → 本页漏斗面板', () => {
  assert.match(read('subpackageMember/components/cy/profile/index.wxml'), /bindtap="goDaily"/);
  assert.match(read('subpackageMember/components/cy/profile/index.js'), /goDaily: function \(\) \{ wx\.navigateTo\(\{ url: '\/subpackageTools\/exploration-goals\/index' \}\)/);
  const wxml = read('subpackageA/pages/myproject/index.wxml');
  assert.match(wxml, /wx:if="\{\{opsSheet\.funnel\}\}"[^>]*data-k="funnel"/);
  assert.match(wxml, /<cy-sheet show="\{\{funnelSheet\.show\}\}" title="节点漏斗" bind:close="closeFunnelSheet">/);
  const js = read('subpackageA/pages/myproject/index.js');
  assert.match(js, /funnel: item\.bizType === 'topic' && !!item\._canToggle/);
  assert.match(js, /if \(k === 'funnel'\) return this\.openFunnel\(p\.id, p\.title\)/);
  assert.match(js, /url: '\/api\/author\/topic\/' \+ id \+ '\/funnel'/);
  assert.doesNotMatch(js, /subpackageTools\/funnel/);
});

test('先通关再发布:AUTHOR_CLEAR_REQUIRED 当确定拒绝,弹窗出口直达路线页', () => {
  const js = read('pages/publish/fabu/index.js');
  assert.equal((js.match(/res\.data\.code === CLEAR\) cb\(\{ ok: false, msg: res\.msg, errorCode: CLEAR \}\)/g) || []).length, 2);
  assert.match(js, /if \(res\.errorCode === CLEAR\) this\._clearRequired\(/);
  assert.match(js, /if \(res && res\.errorCode === CLEAR\) that\._clearRequired\(/);
  assert.match(js, /content: '请先自己完整玩一遍这条路线再发布'/);
  assert.match(js, /'\/pages\/topic\/index\/index\?id=' \+ id/);
});
