'use strict';
// r17-L16 §1 节日覆盖层客户端 + 圣诞退役:开局读一次覆盖层(失败不提示),旁白条不进剧情正文;
// 圣诞入口只在 /api/festival/calendar 明说 xmasRetired=true 时收起,读不到照旧(fail-open)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../../pages/playkit/utils/festival-overlay.js');
const read = (rel) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');

const ok = (active, lines) => ({ code: 200, data: { active, lines } });
const XMAS = { key: 'xmas2026', name: '圣诞', endsInSec: 1036740 };

test('倒计时:天 / 小时 / 分钟;过期或缺省不写', () => {
  assert.equal(F.left(1036740), '11 天');
  assert.equal(F.left(7200), '2 小时');
  assert.equal(F.left(59), '1 分钟');
  assert.equal(F.left(0), '');
  assert.equal(F.left(undefined), '');
});

test('生效:徽章「名字 · 剩 N」+ 三个时机的台词;未生效 / 失败 / 读不懂 = null', () => {
  const v = F.view(ok(XMAS, { enter: ['欢迎', ''], checkin_success: ['到了'], finish: 'bad' }));
  assert.equal(v.badge, '圣诞 · 剩 11 天');
  assert.deepEqual(v.lines, { enter: ['欢迎'], checkin_success: ['到了'], finish: [] });
  assert.equal(F.view(ok(null, {})), null, '不在覆盖范围 active=null');
  assert.equal(F.view({ code: 500 }), null);
  assert.equal(F.view(null), null);
  assert.equal(F.view(ok({ key: 'x' }, {})), null, '没有名字不出');
  assert.equal(F.view(ok({ name: '元宵' }, {})).badge, '元宵');
});

test('台词轮着取;这一时机没有台词就不出', () => {
  const v = F.view(ok(XMAS, { enter: ['a', 'b'] }));
  assert.equal(F.lineOf(v, 'enter', 0), 'a');
  assert.equal(F.lineOf(v, 'enter', 3), 'b');
  assert.equal(F.lineOf(v, 'finish', 0), '');
  assert.equal(F.lineOf(null, 'enter', 0), '');
});

test('attach:读一次、带 topicId / city、静默;生效后出徽章与进局台词并挂 _festLine,6 秒收起;失败什么都不变', async () => {
  const calls = [];
  const resp = ok(XMAS, { enter: ['进局了'], checkin_success: ['到站了'] });
  const req = (url, method, data, header, silent) => { calls.push([url, method, data, silent]); return Promise.resolve(resp); };
  const timers = [];
  const keep = global.setTimeout;
  global.setTimeout = (fn) => { timers.push(fn); return 1; };
  const page = { data: {}, setData(p) { Object.assign(this.data, p); } };
  await F.attach(page, req, 9, '深圳');
  assert.deepEqual(calls, [['/api/festival/overlay', 'GET', { topicId: 9, city: '深圳' }, true]]);
  assert.equal(page.data.festBadge, '圣诞 · 剩 11 天');
  assert.equal(page.data.festLine, '进局了');
  timers.pop()();
  assert.equal(page.data.festLine, '');
  page._festLine('checkin_success');
  assert.equal(page.data.festLine, '到站了');
  page._festLine('finish');
  assert.equal(page.data.festLine, '到站了', '没有通关台词就不换');
  global.setTimeout = keep;
  const quiet = { data: {}, setData(p) { Object.assign(this.data, p); } };
  await F.attach(quiet, () => Promise.reject(new Error('net')), 9);
  await F.attach(quiet, () => Promise.resolve(ok(null, {})), 9);
  assert.deepEqual(quiet.data, {}, '失败 / 未生效:页面不变');
  assert.equal(quiet._festLine, undefined, '没有 _festLine,index.js 的调用点空转');
});

test('页面入口:进故事流读一次,玩法分包按需 require.async;预览 / Node 环境不读', () => {
  const ov = read('pages/play/utils/play-hud-overlays.js');
  assert.match(ov, /if \(this\._festAsked \|\| !topicId \|\| !this\._overlayLive\(\) \|\| typeof require\.async !== 'function'\) return;/);
  assert.match(ov, /require\.async\('\.\.\/\.\.\/playkit\/utils\/festival-overlay\.js'\)\.then\(m => m\.attach\(this, req, topicId, city\), \(\) => \{\}\);/);
});

test('接线:进故事流时读一次,到站完成 / 通关各出一句;旁白条在顶栏 include 里、徽章在进度药丸旁', () => {
  const idx = read('pages/play/index.js');
  assert.match(idx, /if \(this\._festLoad\) this\._festLoad\(this\.data\.topicId, this\._festCity\);/);
  assert.match(idx, /that\._festCity = d\.city \|\| '';/);
  assert.match(idx, /if \(this\._festLine\) this\._festLine\('checkin_success'\);/);
  assert.match(idx, /this\._endTeamTrail\(\); if \(this\._diceHoldFinish\(\)\) return;[^\n]*\n\s*if \(this\._festLine\) this\._festLine\('finish'\);/);   // 结尾那一掷没做完时通关页等它，那句也跟着等
  assert.match(read('pages/play/play-topbar.wxml'), /<view wx:if="\{\{festLine\}\}" class="fest-line"[^>]*aria-live="polite">\{\{festLine\}\}<\/view>/);
  assert.match(read('pages/play/index.wxml'), /<text class="fest-b" wx:if="\{\{festBadge\}\}">\{\{festBadge\}\}<\/text>/);
});

test('圣诞退役:首页圣诞屏与官方路线入口卡只在 xmasRetired === true 时收起;不弹 toast,读不到照旧', () => {
  for (const f of ['pages/index/index.js', 'subpackageRoam/official-routes/index.js']) {
    const src = read(f);
    const line = src.split('\n').find((l) => l.includes("'/api/festival/calendar'"));
    assert.ok(line, f);
    assert.match(line, /autoErrorToast: false/);
    assert.match(line, /\(\(r && r\.data\) \|\| r \|\| \{\}\)\.xmasRetired === true/);
    assert.match(line, /fail\(\) \{\}, successStatusAbnormal\(\) \{\} \}\)/, f + ':失败 / HTTP 异常都不改任何东西、不弹 toast');
  }
  assert.match(read('pages/index/index.js'), /that\.setData\(\{ xmasOn: false \}\)/);
  assert.match(read('subpackageRoam/official-routes/index.js'), /that\.setData\(\{ xmas: null,/);
});
