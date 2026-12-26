'use strict';
// 分享页纯逻辑单测：node --test web/share/tests/share-core.test.js（不装任何包）。
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../_share/core.js');

const HOSTS = ['chengyin-oss.oss-cn-shanghai.aliyuncs.com', 'www.chengyinhub.com'];
const CONFIG = { apiBase: '/prod-api/', imageHosts: HOSTS, appLinkBase: 'chein://mp/', appStoreUrl: '', miniProgramCodeUrl: '', requestTimeoutMs: 50 };

test('id：只认一个规范正整数', () => {
  for (const ok of ['1', '7', '42', '9007199254740991']) assert.equal(core.parseId(ok), Number(ok));
  for (const bad of ['', '0', '-1', '01', '1.0', '1e3', ' 1', '1 ', '+1', '0x10', '９', '9007199254740992', '12345678901234567', 'abc', '1,2', null, undefined, 7]) {
    assert.equal(core.parseId(bad), null, String(bad));
  }
});

test('id 查询：恰好一个 id；重复、缺失、编码都算无效', () => {
  assert.equal(core.readId('?id=12'), 12);
  assert.equal(core.readId('id=12&inviter=99&clubCode=ABC'), 12);
  for (const bad of ['', '?', '?id=', '?id', '?id=1&id=2', '?ID=1', '?id=%31', '?id=1%00', '?xid=1', '?topicId=1']) {
    assert.equal(core.readId(bad), null, bad);
  }
});

test('路由：详情路径带好 id 才请求，其余都是落地页', () => {
  assert.deepEqual(core.route('/pages/topic/index/index', '?id=5'), { kind: 'topic', id: 5, path: '/pages/topic/index/index' });
  assert.equal(core.route('/pages/square/detail/index', '?id=8').kind, 'post');
  assert.equal(core.route('/pages/activity/detail/index', '?id=4').kind, 'activity');
  assert.equal(core.route('/pages/activity/official-detail/index', '?id=2').kind, 'official');
  assert.equal(core.route('/pages/club/detail/index', '?id=6&inviter=9').kind, 'club');
  for (const [path, search] of [
    ['/pages/topic/index/index', ''], ['/pages/topic/index/index', '?id=0'], ['/pages/topic/index/index', '?id=1&id=1'],
    ['/pages/topic/index/index/', '?id=1'], ['/PAGES/topic/index/index', '?id=1'], ['/pages/club/detail/index', '?clubId=1&postId=9'], ['/pages/club/detail/index', '?id=abc'],
    ['/subpackageMember/market/passes/index', ''], ['/door', '?inviter=7'], ['/unknown', '?id=1'], ['', ''], [undefined, undefined]
  ]) assert.equal(core.route(path, search).kind, 'landing', String(path) + search);
});

test('接管范围：精确路径和带尾段的前缀', () => {
  assert.ok(core.claims('/app/wx123/oauth'));
  assert.ok(core.claims('/merchant/public-home/7'));
  assert.ok(core.claims('/t/ABCD'));
  assert.ok(!core.claims('/app/'));
  assert.ok(!core.claims('/'));
  assert.ok(!core.claims('/prod-api/api/topic/list'));
  assert.ok(!core.claims('/index.html'));
});

test('请求：只带 id，不带邀请值；相对 API 地址；不带凭据、不带 referrer、不跟随跳转', () => {
  const r = core.request('topic', 5, CONFIG);
  assert.equal(r.url, '/prod-api/api/topic/info-to-user');
  assert.equal(r.init.method, 'POST');
  assert.equal(r.init.body, 'id=5&commentLimit=1');
  assert.equal(r.init.credentials, 'omit');
  assert.equal(r.init.referrerPolicy, 'no-referrer');
  assert.equal(r.init.redirect, 'error');
  assert.equal(r.init.mode, 'same-origin');
  assert.equal(core.request('activity', 4, CONFIG).url, '/prod-api/api/activity/info');
  assert.equal(core.request('activity', 4, CONFIG).init.body, 'id=4');
  const p = core.request('post', 8, CONFIG);
  assert.equal(p.url, '/prod-api/api/v1/community/posts/8');
  assert.equal(p.init.method, 'GET');
  assert.equal(p.init.body, undefined);
  const o = core.request('official', 2, CONFIG);
  assert.equal(o.url, '/prod-api/api/official/events/2');
  assert.equal(o.init.method, 'GET');
  assert.equal(o.init.body, undefined);
  assert.throws(() => core.request('topic', 1, { apiBase: 'https://example.invalid/' }));
  assert.throws(() => core.request('topic', 1, { apiBase: '//example.invalid/' }));
});

test('邀请码、inviter 不出现在请求、链接或页面数据里', async () => {
  const secret = 'INVITE-SECRET-77';
  const info = core.route('/pages/topic/index/index', `?id=5&inviter=${secret}&clubCode=${secret}&code=${secret}&sourceClubId=9`);
  const seen = [];
  const result = await core.load(info, { config: CONFIG, fetch: async (url, init) => { seen.push(url, init.body || ''); return reply(200, ok({ name: '外滩夜游', cover: '', description: '' })); } });
  assert.equal(result.state, 'ready');
  assert.ok(!seen.join(' ').includes(secret));
  assert.ok(!JSON.stringify(result).includes(secret));
  assert.equal(core.appLink(result.view, CONFIG), 'chein://mp/pages/topic/index/index?id=5');
});

function reply(status, body, badJson) {
  return { status, ok: status >= 200 && status < 300, json: async () => { if (badJson) throw new SyntaxError('x'); return body; } };
}
function ok(data) { return { code: 200, msg: '操作成功', data }; }

test('状态：可看、不可看、网络失败、超时', async () => {
  const info = core.route('/pages/activity/detail/index', '?id=3');
  const run = (fetch) => core.load(info, { config: CONFIG, fetch });
  assert.equal((await run(async () => reply(200, ok({ name: '梧桐摄影漫步' })))).state, 'ready');
  for (const body of [{ code: 200, msg: '操作成功' }, ok(null), ok({}), ok({ name: '   ' }), ok([]), ok({ gate: true, activityName: '内部场', clubName: '某俱乐部' }), { code: 500, msg: '活动不存在' }, { code: 404 }, { code: 401 }, null, 'x']) {
    assert.equal((await run(async () => reply(200, body))).state, 'missing', JSON.stringify(body));
  }
  for (const status of [400, 401, 403, 404]) assert.equal((await run(async () => reply(status, {}))).state, 'missing');
  for (const status of [500, 502, 503]) assert.equal((await run(async () => reply(status, {}))).state, 'offline');
  assert.equal((await run(async () => { throw new TypeError('Failed to fetch'); })).state, 'offline');
  assert.equal((await run(async () => reply(200, null, true))).state, 'offline');
  const hang = (url, init) => new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('abort'))));
  assert.equal((await run(hang)).state, 'offline');
});

test('不可看时不带服务端原话', async () => {
  const info = core.route('/pages/activity/detail/index', '?id=3');
  const result = await core.load(info, { config: CONFIG, fetch: async () => reply(200, { code: 500, msg: '活动不存在 SQLException' }) });
  assert.deepEqual(result, { state: 'missing' });
});

test('文本：去标签、解实体、去控制字符，截断按字符', () => {
  assert.equal(core.plainText('<p>城市<b>夜游</b></p><script>alert(1)</script>&amp;&lt;img&gt;'), '城市 夜游 &<img>');
  assert.equal(core.plainText('a\u202eb\u0000c\n\n d'), 'a b c d');
  assert.equal(core.plainText(42), '');
  assert.equal(core.clip('一二三四五', 5), '一二三四五');
  assert.equal(core.clip('一二三四五六', 5), '一二三四…');
  assert.equal(core.clip('😀😀😀', 2), '😀…');
});

test('图片：只放行两处自有 https 主机，http 升级', () => {
  assert.equal(core.safeImage('https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/a.jpg', HOSTS), 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/a.jpg');
  assert.equal(core.safeImage('http://www.chengyinhub.com/profile/a.jpg,https://x/b.jpg', HOSTS), 'https://www.chengyinhub.com/profile/a.jpg');
  for (const bad of ['https://evil.example/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,AA', '/profile/a.jpg', '//www.chengyinhub.com/a.jpg',
    'https://user:pw@www.chengyinhub.com/a.jpg', 'https://www.chengyinhub.com:8443/a.jpg', 'https://www.chengyinhub.com.evil.example/a.jpg', '', null]) {
    assert.equal(core.safeImage(bad, HOSTS), null, String(bad));
  }
});

test('时间：洛杉矶活动按活动时区写，带时区缩写', () => {
  // 2027-01-16 10:00–12:30 America/Los_Angeles = 18:00–20:30 UTC。
  const when = { timezone: 'America/Los_Angeles', startUtc: '2027-01-16T18:00:00Z', endUtc: '2027-01-16T20:30:00Z' };
  assert.equal(core.eventTime(when, 'en'), 'Sat, Jan 16, 2027 10:00–12:30 PST');
  const zh = core.eventTime(when, 'zh');
  assert.ok(zh.startsWith('2027年1月16日 周六 10:00–12:30'), zh);
  // 夏令时、跨日。
  const summer = { timezone: 'America/Los_Angeles', startUtc: '2027-07-04T03:30:00Z', endUtc: '2027-07-04T08:00:00Z' };
  assert.equal(core.eventTime(summer, 'en'), 'Sat, Jul 3, 2027 20:30 – Sun, Jul 4, 2027 01:00 PDT');
  // 上海活动不随看的人的时区变。
  assert.ok(core.eventTime({ timezone: 'Asia/Shanghai', startUtc: '2027-01-16T02:00:00Z' }, 'zh').includes('10:00'));
});

test('时间：没有时区或 UTC 字段时，用服务端本地串原样，不猜', () => {
  assert.equal(core.eventTime({ startLocal: '2027-01-16 10:00:00', endLocal: '2027-01-16 12:00:00' }, 'zh'), '2027-01-16 10:00 – 2027-01-16 12:00');
  assert.equal(core.eventTime({ timezone: 'Mars/Base', startUtc: '2027-01-16T18:00:00Z', startLocal: '2027-01-16 10:00:00' }, 'en'), '2027-01-16 10:00');
  assert.equal(core.eventTime({ timezone: 'America/Los_Angeles', startUtc: '2027-01-16 18:00:00' }, 'en'), '');
  const china = { startLocal: '2027-01-16 10:00:00', localIsChina: true };
  assert.equal(core.eventTime(china, 'en'), '2027-01-16 10:00 (China time)');
  assert.equal(core.eventTime(china, 'zh'), '2027-01-16 10:00');
  assert.equal(core.eventTime({}, 'en'), '');
  assert.equal(core.eventTime(null, 'en'), '');
});

test('语言：中文默认，首选非中文时英文', () => {
  assert.equal(core.pickLang([]), 'zh');
  assert.equal(core.pickLang(undefined), 'zh');
  assert.equal(core.pickLang(['zh-CN']), 'zh');
  assert.equal(core.pickLang(['zh-Hant-TW', 'en']), 'zh');
  assert.equal(core.pickLang(['en-US', 'zh-CN']), 'en');
  assert.equal(core.pickLang(['ja']), 'en');
  for (const lang of ['zh', 'en']) {
    for (const text of Object.values(core.COPY[lang])) {
      assert.ok(!/[!！]/.test(text), text);
      assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text), text);
    }
  }
});

test('按钮：配置为空不显示；只认 App Store https 地址与同源小程序码', () => {
  assert.equal(core.storeLink({ appStoreUrl: '' }), '');
  assert.equal(core.storeLink({ appStoreUrl: 'https://apps.apple.com/app/id1' }), 'https://apps.apple.com/app/id1');
  for (const bad of ['http://apps.apple.com/app/id1', 'https://apps.apple.com.evil.example/x', 'https://apps.apple.com/app/id1?ref=x', 'javascript:alert(1)']) {
    assert.equal(core.storeLink({ appStoreUrl: bad }), '', bad);
  }
  assert.equal(core.miniCode({ miniProgramCodeUrl: '' }), '');
  assert.equal(core.miniCode({ miniProgramCodeUrl: '/_share/mini-code.png' }), '/_share/mini-code.png');
  for (const bad of ['//evil.example/a.png', 'https://evil.example/a.png', '/_share/../a.png', '/a.svg', 'javascript:1']) {
    assert.equal(core.miniCode({ miniProgramCodeUrl: bad }), '', bad);
  }
  assert.equal(core.appLink({ id: 3, path: '/pages/club/detail/index' }, { appLinkBase: '' }), '');
  assert.equal(core.appLink({ id: 3, path: '/pages/club/detail/index' }, { appLinkBase: 'https://evil.example/' }), '');
});

test('源码里没有 innerHTML、eval、console、cookie、storage、第三方地址', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..', '_share');
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(dir, name), 'utf8');
    for (const bad of [/innerHTML/, /outerHTML/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new Function/, /console\./, /document\.cookie/, /localStorage|sessionStorage|indexedDB/, /sendBeacon/, /http:\/\//]) {
      assert.ok(!bad.test(src), `${name} 含 ${bad}`);
    }
  }
});

const OSS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/';

test('投影：主题', () => {
  const v = core.project(core.route('/pages/topic/index/index', '?id=5'), ok({
    name: '<b>外滩</b>夜游', description: '沿江走一圈', imgUrl: OSS + 't.jpg', addressName: '外滩',
    timezone: 'Asia/Shanghai', startAtUtc: '2027-01-16T11:00:00Z', startDate: '2027-01-16 19:00:00',
    umsMember: { id: 9, nickname: '发布者' }, commentList: [{ memberNickname: '评价者', contents: '好' }]
  }), CONFIG);
  assert.equal(v.name, '外滩 夜游');
  assert.equal(v.cover, OSS + 't.jpg');
  assert.equal(v.place, '外滩');
  assert.ok(core.eventTime(v.when, 'zh').includes('19:00'));
  assert.ok(!JSON.stringify(v).includes('发布者') && !JSON.stringify(v).includes('评价者'));
});

test('投影：洛杉矶活动', () => {
  const v = core.project(core.route('/pages/activity/detail/index', '?id=4'), ok({
    name: 'Griffith 夜跑', description: '', imgUrl: 'https://evil.example/x.jpg', address: 'Griffith Park',
    timezone: 'America/Los_Angeles', startDate: '2027-01-17 02:00:00', endDate: '2027-01-17 04:00:00',
    startAtUtc: '2027-01-16T18:00:00Z', endAtUtc: '2027-01-16T20:00:00Z', memberId: 12, collaboratorsList: [{ nickname: '协作者' }]
  }), CONFIG);
  assert.equal(v.cover, null);
  assert.equal(v.place, 'Griffith Park');
  assert.equal(core.eventTime(v.when, 'en'), 'Sat, Jan 16, 2027 10:00–12:00 PST');
  assert.ok(!JSON.stringify(v).includes('协作者'));
});

test('投影：动态只取已审图片，不带作者', () => {
  const v = core.project(core.route('/pages/square/detail/index', '?id=8'), ok({
    post: { title: '', body: '今天在武康路走了一下午，梧桐叶子全黄了，适合慢慢逛，转角那家咖啡也不错。', authorNickname: '作者', authorAvatar: OSS + 'a.jpg' },
    media: [{ media_type: 'VIDEO', derived_object_key: OSS + 'v.mp4' }, { media_type: 'IMAGE', derived_object_key: OSS + 'p.jpg?Expires=1&Signature=x' }]
  }), CONFIG);
  assert.equal(v.name, '今天在武康路走了一下午，梧桐叶子全黄了，适合慢慢逛，转角那…');
  assert.equal(v.cover, OSS + 'p.jpg?Expires=1&Signature=x');
  assert.ok(v.noindex);
  assert.ok(!JSON.stringify(v).includes('作者'));
  assert.equal(core.project(core.route('/pages/square/detail/index', '?id=8'), ok({ media: [] }), CONFIG), null);
  assert.equal(core.project(core.route('/pages/square/detail/index', '?id=8'), { code: 404, msg: '社区广场尚未对当前账号开放' }, CONFIG), null);
});

test('投影：官方活动按中国时间写', () => {
  const v = core.project(core.route('/pages/activity/official-detail/index', '?id=2'), ok({
    title: '点亮城市', subtitle: '一周内走完十个据点', coverImg: OSS + 'o.jpg', city: '上海',
    activityStart: '2027-01-16T02:00:00.000+00:00', activityEnd: 1784944800000, participants: 120
  }), CONFIG);
  assert.equal(v.place, '上海');
  assert.ok(core.eventTime(v.when, 'zh').startsWith('2027年1月16日 周六 10:00'), core.eventTime(v.when, 'zh'));
  assert.ok(!JSON.stringify(v).includes('120'));
});

test('投影：官方活动服务端给了时区时按活动时区写', () => {
  const v = core.project(core.route('/pages/activity/official-detail/index', '?id=2'), ok({
    title: 'LA Lights', coverImg: '', city: 'Los Angeles', timezone: 'America/Los_Angeles',
    activityStart: '2027-01-16T18:00:00.000+00:00', startAtUtc: '2027-01-16T18:00:00Z', endAtUtc: '2027-01-16T20:00:00Z'
  }), CONFIG);
  assert.equal(core.eventTime(v.when, 'en'), 'Sat, Jan 16, 2027 10:00–12:00 PST');
  const bad = core.project(core.route('/pages/activity/official-detail/index', '?id=2'), ok({
    title: 'x', timezone: 'Mars/Base', startAtUtc: '2027-01-16T18:00:00Z', activityStart: '2027-01-16T02:00:00.000+00:00'
  }), CONFIG);
  assert.ok(core.eventTime(bad.when, 'zh').includes('10:00'), '时区无效时回到中国时间');
});

// ---------- 俱乐部（合成数据，字段同 PublicClubVO） ----------

const CLUB_ROUTE = core.route('/pages/club/detail/index', '?id=6');
function club(extra) {
  return Object.assign({
    id: 6, memberId: 31, name: '武康路散步社', logo: OSS + 'logo.png', cover: OSS + 'cover.jpg', description: '每周六下午一起走梧桐区。',
    city: '上海', memberCount: 128, topicCount: 4, leaderName: '主理人甲', tags: '散步,摄影', memberDiscountPrice: 12.5,
    memberDiscountPriceText: '¥12.50', isJoined: false, isOwner: false, viewerIsAdmin: false, welcomeNote: '', myJoinReviewReason: ''
  }, extra);
}

test('请求：俱乐部只带 id，JSON 正文', () => {
  const r = core.request('club', 6, CONFIG);
  assert.equal(r.url, '/prod-api/api/club/detail');
  assert.equal(r.init.method, 'POST');
  assert.equal(r.init.body, '{"id":6}');
  assert.equal(r.init.headers['Content-Type'], 'application/json;charset=UTF-8');
  assert.equal(r.init.credentials, 'omit');
});

test('投影：在营业的公开俱乐部只取名称、封面、简介、城市、人数', () => {
  const v = core.project(CLUB_ROUTE, ok(club()), CONFIG);
  assert.equal(v.name, '武康路散步社');
  assert.equal(v.cover, OSS + 'cover.jpg');
  assert.equal(v.summary, '每周六下午一起走梧桐区。');
  assert.equal(v.place, '上海');
  assert.equal(v.members, 128);
  assert.equal(v.when, null);
  const json = JSON.stringify(v);
  for (const leak of ['主理人甲', '31', '散步,摄影', '12.5', '¥']) assert.ok(!json.includes(leak), leak);
});

test('投影：俱乐部没有封面用 logo；都没有或外站地址不显示图', () => {
  assert.equal(core.project(CLUB_ROUTE, ok(club({ cover: '' })), CONFIG).cover, OSS + 'logo.png');
  assert.equal(core.project(CLUB_ROUTE, ok(club({ cover: null, logo: null })), CONFIG).cover, null);
  assert.equal(core.project(CLUB_ROUTE, ok(club({ cover: 'https://evil.example/c.jpg', logo: '/profile/upload/l.png' })), CONFIG).cover, null);
});

test('投影：俱乐部人数只认正整数；缺城市、缺简介照常', () => {
  for (const bad of [0, -3, 1.5, '12', null, undefined, NaN, 2 ** 60]) {
    assert.equal(core.project(CLUB_ROUTE, ok(club({ memberCount: bad })), CONFIG).members, null, String(bad));
  }
  const v = core.project(CLUB_ROUTE, ok(club({ city: null, description: undefined })), CONFIG);
  assert.equal(v.place, '');
  assert.equal(v.summary, '');
  assert.equal(core.memberText(1, 'en'), '1 member');
  assert.equal(core.memberText(12345, 'en'), '12,345 members');
  assert.equal(core.memberText(12, 'zh'), '12 人');
  assert.equal(core.memberText(null, 'zh'), '');
});

test('投影：俱乐部超长名称截断、敌意文本只剩纯文本', () => {
  const long = '超'.repeat(300);
  const v = core.project(CLUB_ROUTE, ok(club({ name: long, description: '介'.repeat(500), city: '城'.repeat(200) })), CONFIG);
  assert.equal(Array.from(v.name).length, 60);
  assert.ok(v.name.endsWith('…'));
  assert.equal(Array.from(v.summary).length, 120);
  assert.equal(Array.from(v.place).length, 80);
  const h = core.project(CLUB_ROUTE, ok(club({ name: '<script>alert(1)</script><img src=x onerror=alert(1)>夜\u202e跑团', description: '<a href="javascript:alert(1)">点我</a>', city: '&lt;b&gt;上海' })), CONFIG);
  assert.equal(h.name, '夜 跑团');
  assert.equal(h.summary, '点我');
  assert.equal(h.place, '<b>上海');
});

test('状态：隐藏、待审、不存在、出错的俱乐部都是不可看或网络失败', async () => {
  const run = (fetch) => core.load(CLUB_ROUTE, { config: CONFIG, fetch });
  assert.equal((await run(async () => reply(200, ok(club())))).state, 'ready');
  for (const body of [{ code: 500, msg: '这个俱乐部只对成员开放' }, { code: 500, msg: '俱乐部不存在' }, { code: 500, msg: '缺少俱乐部ID' },
    ok(null), ok(club({ name: '' })), ok(club({ name: '  <br>  ' })), ok([club()])]) {
    assert.deepEqual(await run(async () => reply(200, body)), { state: 'missing' }, JSON.stringify(body));
  }
  assert.equal((await run(async () => reply(503, {}))).state, 'offline');
  assert.equal((await run(async () => { throw new TypeError('Failed to fetch'); })).state, 'offline');
});
