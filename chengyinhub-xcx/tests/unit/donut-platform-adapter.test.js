// utils/platform —— 多端应用(Donut)适配层:小程序里原样转发,App 里换多端接口(docs/donut/compat-audit.md)
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const platform = require('../../utils/platform/index.js');

const tick = () => new Promise((r) => setTimeout(r, 5));

const ROOT = path.resolve(__dirname, '../..');
// 草稿放在仓库 docs/donut/draft/:chengyinhub-xcx/.gitignore 忽略了本地的 project.miniapp.json / app.miniapp.json / i18n/
const DRAFT = path.resolve(ROOT, '../docs/donut/draft');

function withWx(t, value) {
  const had = Object.prototype.hasOwnProperty.call(global, 'wx');
  const previous = global.wx;
  global.wx = value;
  t.after(() => { if (had) global.wx = previous; else delete global.wx; });
  return value;
}

function appWx(extra) {
  return Object.assign({ getAppBaseInfo: () => ({ host: { env: 'SAAASDK' } }) }, extra);
}

test('isApp:小程序 host.env 不是 SAAASDK → false;多端运行时 → true;读不到也 false', (t) => {
  withWx(t, { getAppBaseInfo: () => ({ host: { env: 'WeChat' } }) });
  assert.strictEqual(platform.isApp(), false);
  withWx(t, { getAppBaseInfo: () => { throw new Error('x'); }, getSystemInfoSync: () => ({ host: { env: 'SAAASDK' } }) });
  assert.strictEqual(platform.isApp(), true, 'getAppBaseInfo 抛错时回落 getSystemInfoSync');
  withWx(t, {});
  assert.strictEqual(platform.isApp(), false);
});

test('小程序里每个替身都原样转发给同名 wx 接口(同一个参数对象)', (t) => {
  const seen = {};
  const names = ['login', 'requestPayment', 'requestSubscribeMessage', 'showShareImageMenu', 'chooseMessageFile', 'getSetting', 'openSetting', 'authorize'];
  const fake = {};
  names.forEach((n) => { fake[n] = (o) => { seen[n] = o; return n + ':ret'; }; });
  withWx(t, fake);
  names.forEach((n) => {
    const opts = { tag: n };
    assert.strictEqual(platform[n](opts), n + ':ret');
    assert.strictEqual(seen[n], opts, n + ' 应原样转发');
  });
});

test('App 登录:用 getMiniProgramCode 拿小程序 code(后端 code2session 不改);失败如实失败', (t) => {
  let got = null;
  withWx(t, appWx({
    login: () => { throw new Error('App 里不应调 wx.login'); },
    getMiniProgramCode: (o) => o.fail({ errCode: 10001011, errMsg: 'getMiniProgramCode:fail' }),
  }));
  platform.login({ success: () => { got = 'ok'; }, fail: (e) => { got = e; } });
  assert.strictEqual(got.errCode, 10001011, '失败原样回给调用方,不造 code');
});

test('App 支付:没有 App 支付参数(JSAPI 参数)→ 如实 fail;有则调 wx.miniapp.requestPayment', async (t) => {
  let called = null;
  withWx(t, appWx({ miniapp: { requestPayment: (o) => { called = o; o.success({}); } } }));
  const out = [];
  platform.requestPayment({ timeStamp: '1', nonceStr: 'n', package: 'prepay_id=x', signType: 'RSA', paySign: 's',
    fail: (e) => out.push(e.errMsg), complete: () => out.push('complete') });
  assert.deepStrictEqual(out, [], '回调异步触发');
  await tick();
  assert.deepStrictEqual(out, ['requestPayment:fail app payment params missing', 'complete']);
  assert.strictEqual(called, null);

  platform.requestPayment({ mchId: 'm', prepayId: 'p', nonceStr: 'n', timeStamp: 1, sign: 's', success: () => out.push('paid') });
  assert.strictEqual(called.package, 'Sign=WXPay');
  assert.strictEqual(called.timeStamp, '1');
  assert.ok(out.includes('paid'));
});

test('install:小程序里不动 wx;App 里替换适配接口,回落原接口不自调用,可重复调用', async (t) => {
  const mini = withWx(t, { getAppBaseInfo: () => ({ host: { env: 'WeChat' } }), login() {}, openSetting() {} });
  const before = Object.assign({}, mini);
  assert.deepStrictEqual(platform.install(), []);
  assert.deepStrictEqual(Object.keys(mini).filter((k) => mini[k] !== before[k]), [], '小程序里 wx 逐字不变');

  let codeFrom = null;
  const app = withWx(t, appWx({
    login: (o) => { codeFrom = 'adapted-login'; o.success({ code: 'c' }); },   // adaptWxLogin 时的原 wx.login
    requestPayment() { throw new Error('JSAPI 支付不应在 App 里被调'); },
  }));
  const done = platform.install();
  assert.ok(done.includes('login') && done.includes('requestPayment') && done.includes('openSetting'));
  assert.strictEqual(app.login, platform.login);
  assert.deepStrictEqual(platform.install(), done, '重复 install 结果一致');

  // 没有 getMiniProgramCode → 回落原 wx.login(不是替身自己)
  let got = null;
  app.login({ success: (r) => { got = r.code; } });
  assert.strictEqual(got, 'c');
  assert.strictEqual(codeFrom, 'adapted-login');

  // 调用点仍写 wx.requestPayment(JSAPI 参数)→ 如实失败,不调原接口
  let err = null;
  app.requestPayment({ package: 'prepay_id=x', paySign: 's', fail: (e) => { err = e.errMsg; } });
  await tick();
  assert.strictEqual(err, 'requestPayment:fail app payment params missing');
});

test('App 里原接口不存在时:login 如实失败,不递归', async (t) => {
  const app = withWx(t, appWx({}));
  platform.install();
  let err = null;
  app.login({ fail: (e) => { err = e.errMsg; } });
  await tick();
  assert.strictEqual(err, 'login:fail getMiniProgramCode unavailable');
});

test('App 设置/授权:由系统授权状态拼 authSetting;已拒 → authorize fail;werun 无对应 → fail', async (t) => {
  let opened = 0;
  withWx(t, appWx({
    getAppAuthorizeSetting: () => ({ locationAuthorized: 'authorized', cameraAuthorized: 'denied', microphoneAuthorized: 'not determined', albumAuthorized: 'authorized' }),
    openAppAuthorizeSetting: (o) => { opened++; o.success({}); },
  }));
  let setting = null;
  platform.getSetting({ success: (r) => { setting = r.authSetting; } });
  await tick();
  assert.deepStrictEqual(setting, { 'scope.userLocation': true, 'scope.camera': false, 'scope.writePhotosAlbum': true });

  setting = null;
  platform.openSetting({ success: (r) => { setting = r.authSetting; } });
  await tick();
  assert.strictEqual(opened, 1);
  assert.strictEqual(setting['scope.userLocation'], true);

  const res = [];
  platform.authorize({ scope: 'scope.camera', fail: (e) => res.push(e.errMsg) });
  platform.authorize({ scope: 'scope.record', success: () => res.push('record ok') });
  platform.authorize({ scope: 'scope.werun', fail: (e) => res.push(e.errMsg) });
  await tick();
  assert.deepStrictEqual(res, ['authorize:fail auth deny', 'record ok', 'authorize:fail not supported in app']);
});

test('App 分享图片:改发 wx.miniapp.shareImageMessage 给好友,缩略图先压缩', (t) => {
  let shared = null;
  withWx(t, appWx({
    compressImage: (o) => o.success({ tempFilePath: 'thumb.jpg' }),
    miniapp: { shareImageMessage: (o) => { shared = o; } },
  }));
  platform.showShareImageMenu({ path: 'card.png' });
  assert.deepStrictEqual({ imagePath: shared.imagePath, thumbPath: shared.thumbPath, scene: shared.scene },
    { imagePath: 'card.png', thumbPath: 'thumb.jpg', scene: 0 });
});

test('App 选文件:wx.miniapp.chooseFile 代替会话文件', (t) => {
  let asked = null;
  withWx(t, appWx({ miniapp: { chooseFile: (o) => { asked = o; } } }));
  platform.chooseMessageFile({ count: 3, type: 'file' });
  assert.strictEqual(asked.allowsMultipleSelection, true);
});

test('多端配置草稿:不进 project.config.json,iOS 隐私描述键齐全且中英都有', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'project.config.json'), 'utf8'));
  assert.strictEqual(cfg.projectArchitecture, undefined, 'projectArchitecture 由开发者工具切换时写入');
  const mini = JSON.parse(fs.readFileSync(path.join(DRAFT, 'project.miniapp.json'), 'utf8'));
  const ios = mini['mini-ios'];
  ['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription', 'NSPhotoLibraryAddUsageDescription',
    'NSLocationWhenInUseUsageDescription', 'NSMicrophoneUsageDescription'].forEach((k) => {
    assert.match(ios.privateDescriptions[k], /^%\w+%$/, k + ' 走 i18n 键');
  });
  ['base', 'zh-Hans', 'en'].forEach((lang) => {
    const t = JSON.parse(fs.readFileSync(path.join(DRAFT, 'i18n', lang + '.json'), 'utf8'));
    Object.values(ios.privateDescriptions).forEach((v) => {
      const key = v.replace(/%/g, '');
      assert.ok(t.common[key] || (t.ios && t.ios[key]), lang + ' 缺 ' + key);
    });
  });
  assert.strictEqual(ios.customInfoPlist.ITSAppUsesNonExemptEncryption, false);
  const appMini = JSON.parse(fs.readFileSync(path.join(DRAFT, 'app.miniapp.json'), 'utf8'));
  assert.ok(appMini.identityServiceConfig, 'app.miniapp.json 带小程序登录服务配置');
});
