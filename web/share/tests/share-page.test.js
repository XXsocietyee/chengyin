'use strict';
// 分享页 DOM 单测：用极简假 DOM 跑 app.js 的每种状态。node --test web/share/tests/share-page.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../_share/core.js');
const factory = require('../_share/app.js');

const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1', maxTouchPoints: 5 };
const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.1 Safari/605.1.15', maxTouchPoints: 5 };
const MAC = { userAgent: IPAD.userAgent, maxTouchPoints: 0 };
const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36', maxTouchPoints: 5 };
const WECHAT_IOS = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.60 NetType/WIFI Language/zh_CN', maxTouchPoints: 5 };
const WECHAT_ANDROID = { userAgent: ANDROID.userAgent + ' MicroMessenger/8.0.60', maxTouchPoints: 5 };

class Node {
  constructor(tag) { this.tagName = tag; this.children = []; this.attrs = {}; this.className = ''; this._text = ''; this.listeners = {}; this.parentNode = null; }
  get firstChild() { return this.children[0] || null; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; }
  setAttribute(k, v) {
    assert.ok(['src', 'alt', 'href', 'rel', 'type', 'width', 'height', 'decoding', 'referrerpolicy', 'role', 'aria-busy', 'lang'].includes(k), 'unexpected attribute ' + k);
    this.attrs[k] = String(v);
  }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  focus() { this.focused = true; }
  set textContent(v) { this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set innerHTML(v) { throw new Error('innerHTML is not allowed'); }
  all(pred, out = []) { if (pred(this)) out.push(this); this.children.forEach((c) => c.all(pred, out)); return out; }
}

function page(pathname, search, fetch, config = {}, languages = ['zh-CN'], device = IPHONE) {
  const main = new Node('main');
  const brand = new Node('p');
  const documentElement = new Node('html');
  const doc = { title: '', documentElement, createElement: (t) => new Node(t), getElementById: (id) => ({ main, brand }[id]) };
  const calls = [];
  const win = {
    navigator: Object.assign({ languages }, device), location: { pathname, search },
    fetch: async (url, init) => { calls.push({ url, init }); return fetch(url, init); }
  };
  const cfg = Object.assign({ apiBase: '/prod-api/', imageHosts: ['chengyin-oss.oss-cn-shanghai.aliyuncs.com'], appLinkBase: 'chein://mp/', appStoreUrl: '', miniProgramCodeUrl: '', requestTimeoutMs: 50 }, config);
  const app = factory(win, doc, core, cfg);
  return { app, main, doc, calls, html: documentElement, brand };
}
const reply = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const tags = (root, tag) => root.all((n) => n.tagName === tag);

test('坏 id 与未知路径：落地页，不发请求', async () => {
  for (const [p, q] of [['/pages/topic/index/index', '?id=abc'], ['/pages/topic/index/index', ''], ['/door', '?inviter=SECRET'], ['/pages/club/detail/index', '?id=3']]) {
    const s = page(p, q, async () => { throw new Error('no request expected'); });
    await s.app.start();
    assert.equal(s.calls.length, 0);
    assert.equal(tags(s.main, 'h1')[0].textContent, '城瘾');
    assert.ok(!s.main.textContent.includes('SECRET'));
    assert.equal(tags(s.main, 'a').length, 0, '落地页在配置为空时没有按钮');
  }
});

test('可看：标题、封面、alt、时间地点、在 App 中打开；服务端文本原样作文本', async () => {
  const s = page('/pages/activity/detail/index', '?id=4&inviter=SECRET', async () => reply(200, { code: 200, data: {
    name: '<img src=x onerror=alert(1)>夜跑', description: '沿江 5 公里', imgUrl: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/a.jpg',
    addressName: 'Griffith Park', timezone: 'America/Los_Angeles', startAtUtc: '2027-01-16T18:00:00Z', endAtUtc: '2027-01-16T20:00:00Z'
  } }));
  await s.app.start();
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].init.body, 'id=4');
  const h1 = tags(s.main, 'h1');
  assert.equal(h1.length, 1);
  assert.equal(h1[0].textContent, '夜跑');
  const img = tags(s.main, 'img')[0];
  assert.equal(img.attrs.src, 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/a.jpg');
  assert.equal(img.attrs.alt, '封面：夜跑');
  assert.ok(s.main.textContent.includes('2027年1月16日 周六 10:00–12:00'));
  assert.ok(s.main.textContent.includes('Griffith Park'));
  const a = tags(s.main, 'a');
  assert.equal(a.length, 1);
  assert.equal(a[0].attrs.href, 'chein://mp/pages/activity/detail/index?id=4');
  assert.equal(s.doc.title, '夜跑 · 城瘾');
  assert.equal(s.main.attrs['aria-busy'], undefined);
  assert.ok(!JSON.stringify(s.calls).includes('SECRET'));
});

test('英文浏览器：英文文案与 lang', async () => {
  const s = page('/pages/topic/index/index', '?id=5', async () => reply(200, { code: 200, data: { name: 'Night walk' } }), { appStoreUrl: 'https://apps.apple.com/app/id1' }, ['en-US']);
  await s.app.start();
  assert.equal(s.html.attrs.lang, 'en');
  assert.equal(s.brand.textContent, 'Chein');
  assert.deepEqual(tags(s.main, 'a').map((n) => n.textContent), ['Open in Chein', 'Get the Chein app']);
});

test('不可看：一句中性话，不带服务端原话', async () => {
  const s = page('/pages/activity/official-detail/index', '?id=2', async () => reply(200, { code: 500, msg: '活动当前不可见 java.lang' }));
  await s.app.start();
  assert.equal(tags(s.main, 'h1')[0].textContent, '这个内容现在无法查看。');
  assert.ok(!s.main.textContent.includes('java'));
});

test('网络失败：重试按钮，点后重新请求并成功', async () => {
  let n = 0;
  const s = page('/pages/topic/index/index', '?id=5', async () => { n += 1; if (n === 1) throw new TypeError('offline'); return reply(200, { code: 200, data: { name: '外滩夜游' } }); });
  await s.app.start();
  const btn = tags(s.main, 'button')[0];
  assert.equal(btn.textContent, '重试');
  assert.equal(btn.attrs.type, 'button');
  assert.ok(btn.focused);
  await btn.listeners.click();
  assert.equal(n, 2);
  assert.equal(tags(s.main, 'h1')[0].textContent, '外滩夜游');
});

test('加载中：aria-busy 与状态文字', async () => {
  let release;
  const s = page('/pages/topic/index/index', '?id=5', () => new Promise((r) => { release = r; }), { requestTimeoutMs: 1000 });
  const done = s.app.start();
  await new Promise((r) => setImmediate(r));
  assert.equal(s.main.attrs['aria-busy'], 'true');
  assert.ok(s.main.textContent.includes('正在加载'));
  release(reply(200, { code: 200, data: { name: 'x' } }));
  await done;
});

test('打开按钮只在 iPhone / iPad 浏览器出现；iPhone 微信内给一句指引；Android 与电脑都没有', async () => {
  const HINT = '点右上角 ···，选择在浏览器中打开';
  const cases = [['iPhone', IPHONE, 1, false], ['iPad', IPAD, 1, false], ['iPhone 微信', WECHAT_IOS, 0, true],
    ['Android 微信', WECHAT_ANDROID, 0, false], ['Android', ANDROID, 0, false], ['电脑', MAC, 0, false], ['未知', {}, 0, false]];
  for (const [name, device, buttons, hint] of cases) {
    const s = page('/pages/topic/index/index', '?id=5', async () => reply(200, { code: 200, data: { name: '外滩夜游' } }), {}, ['zh-CN'], device);
    await s.app.start();
    assert.equal(tags(s.main, 'a').filter((n) => n.attrs.href.startsWith('chein:')).length, buttons, name);
    assert.equal(s.main.textContent.includes(HINT), hint, name);
  }
});

test('微信内仍显示获取 App；英文指引', async () => {
  const s = page('/pages/topic/index/index', '?id=5', async () => reply(200, { code: 200, data: { name: 'Night walk' } }), { appStoreUrl: 'https://apps.apple.com/app/id1' }, ['en-US'], WECHAT_IOS);
  await s.app.start();
  assert.ok(s.main.textContent.includes('Tap ··· at the top right and open in your browser'));
  const a = tags(s.main, 'a');
  assert.deepEqual(a.map((n) => n.textContent), ['Get the Chein app']);
  assert.equal(a[0].className, 'cta primary');
});
