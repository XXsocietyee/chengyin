#!/usr/bin/env node
/* donut-api-inventory.js —— 多端应用(Donut,iOS)兼容清点 (2026-12-11, donut-compat)
 *
 * 扫全部生产源码(主包 + 分包 + components/behaviors/utils/custom-tab-bar,不含 tests/scripts/docs/artifacts):
 *   ① 每个 wx.* 接口:代码引用次数(含已改走 appPlatform.* 的,整行注释不计)、文件数、前两处 file:line、多端 iOS 状态
 *   ② WXML 组件与 button open-type
 * 状态表 STATUS 来自多端文档「API 总览 / 需适配的 API 汇总 / 组件总览 / 扩展 SDK」,出处见 docs/donut/compat-audit.md。
 *
 * 用法:
 *   node scripts/donut-api-inventory.js            打印 markdown 表(贴进 docs/donut/compat-audit.md)
 *   node scripts/donut-api-inventory.js --check    有接口不在 STATUS 里就退出 1(新增 wx 接口时提醒补状态)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const EXCLUDE = /^(tests|scripts|docs|artifacts|node_modules)\/|^eslint\.config\.js$/;

// 状态:ok 支持 | sdk:<名> 支持但要勾 iOS 扩展 SDK | adapter App 里由 utils/platform install() 换成多端接口 | no 不支持(附替代)
const S = (status, note) => ({ status, note: note || '' });
const MEDIA = S('sdk:WeAppMedia');
const LBS = S('sdk:WeAppLBS');
const STATUS = {
  // 路由 / 界面 / 存储 / 基础 —— 支持
  navigateTo: S('ok'), navigateBack: S('ok'), switchTab: S('ok'), reLaunch: S('ok'), redirectTo: S('ok'),
  getStorageSync: S('ok'), setStorageSync: S('ok'), removeStorageSync: S('ok'), setStorage: S('ok'), getStorageInfoSync: S('ok'),
  getWindowInfo: S('ok'), getDeviceInfo: S('ok'), getAccountInfoSync: S('ok', '返回的是小程序账号信息;App 版本号看 getAppBaseInfo().host'),
  getSystemInfoSync: S('ok', '返回有差异:platform=ios,host.env=SAAASDK(isApp 判据)'),
  getAppBaseInfo: S('ok', '返回有差异:host.appVersion/bundleIdentifier'),
  createSelectorQuery: S('ok'), nextTick: S('ok'), pageScrollTo: S('ok'), stopPullDownRefresh: S('ok'),
  showModal: S('ok'), showToast: S('ok'), hideToast: S('ok'), showLoading: S('ok'), hideLoading: S('ok'), showActionSheet: S('ok'),
  setNavigationBarColor: S('ok'), setNavigationBarTitle: S('ok'), setBackgroundColor: S('ok'), hideTabBar: S('ok'),
  enableAlertBeforeUnload: S('ok'), disableAlertBeforeUnload: S('ok'), loadFontFace: S('ok'), setKeepScreenOn: S('ok'),
  vibrateShort: S('ok'), setClipboardData: S('ok'), getNetworkType: S('ok'), onNetworkStatusChange: S('ok'), offNetworkStatusChange: S('ok'),
  request: S('ok'), uploadFile: S('ok'), downloadFile: S('ok', '单文件上限调为 2G'), env: S('ok'), canIUse: S('ok'),
  getFileSystemManager: S('ok'), saveFile: S('ok'), saveFileToDisk: S('ok'), openDocument: S('ok'), getRandomValues: S('ok'),
  onLazyLoadError: S('ok'), offLazyLoadError: S('ok'), onAudioInterruptionBegin: S('ok'),
  getMenuButtonBoundingClientRect: S('ok', 'App 不画胶囊,仍返回坐标;顶栏留白照旧'),
  getMenuButtonBoundingRect: S('ok', '旧名回落;同上'),
  createOffscreenCanvas: S('ok'), canvasToTempFilePath: S('ok'),
  // 媒体 —— iOS 勾 Media SDK
  previewImage: S('sdk:WeAppMedia', '长按识别不支持'), getImageInfo: MEDIA, saveImageToPhotosAlbum: MEDIA, compressImage: MEDIA,
  cropImage: S('sdk:WeAppMedia', 'iOS SDK ≥ 1.5.12'), chooseMedia: S('sdk:WeAppMedia', 'iOS 还要勾 Video'), chooseImage: S('sdk:WeAppMedia', '停止维护'),
  createInnerAudioContext: MEDIA, setInnerAudioOption: MEDIA, getRecorderManager: MEDIA, createCameraContext: MEDIA, createVideoContext: MEDIA,
  // 位置 / 传感器 —— iOS 勾 LBS SDK + 腾讯位置服务 Key
  getLocation: LBS, openLocation: LBS, chooseLocation: LBS, createMapContext: LBS,
  onLocationChange: LBS, offLocationChange: LBS, startLocationUpdate: LBS, stopLocationUpdate: LBS,
  startLocationUpdateBackground: S('sdk:WeAppLBS', '还要开 Background Modes「Location updates」+ Always 描述'),
  startCompass: LBS, stopCompass: LBS, onCompassChange: LBS, offCompassChange: LBS,
  startAccelerometer: LBS, stopAccelerometer: LBS, onAccelerometerChange: LBS, offAccelerometerChange: LBS,
  startDeviceMotionListening: LBS, stopDeviceMotionListening: LBS, onDeviceMotionChange: LBS, offDeviceMotionChange: LBS,
  // 扫码 / 电话 —— iOS 勾 Others SDK
  scanCode: S('sdk:WeAppOthers'), makePhoneCall: S('sdk:WeAppOthers'),
  // 已由 utils/platform 适配
  login: S('adapter', 'App 用 wx.getMiniProgramCode(小程序 code,后端不改);需身份管理服务'),
  requestPayment: S('adapter', 'App 用 wx.miniapp.requestPayment(App 支付 V3);后端需出 App 支付参数'),
  requestSubscribeMessage: S('adapter', 'App 不支持;如实 fail,subscribe.js 记 FAILED'),
  showShareImageMenu: S('adapter', 'App 用 wx.miniapp.shareImageMessage'),
  chooseMessageFile: S('adapter', 'App 用 wx.miniapp.chooseFile'),
  getSetting: S('adapter', 'App 用 wx.getAppAuthorizeSetting'),
  openSetting: S('adapter', 'App 用 wx.openAppAuthorizeSetting'),
  authorize: S('adapter', 'App 无预授权;按系统授权状态判'),
  // 不支持
  showShareMenu: S('no', '无右上角菜单;调用点已判 typeof'), hideShareMenu: S('no', '无右上角菜单;调用点已判 typeof'),
  shareFileMessage: S('no', '替代 wx.miniapp.shareFile;调用点已有复制回落'),
  getWeRunData: S('no', '微信运动只在小程序;调用点已有 weRunDenied 回落'),
  exitMiniProgram: S('no', 'App 不应自行退出;nav-bar 已判 typeof'),
  isVKSupport: S('no', 'VisionKit 不支持 → AR 门返回 false,走非 AR'),
  getXrFrameSystem: S('unlisted', '不在 API 总览;真机验证,失败走 ar-gate 回落'),
  openPrivacyContract: S('unlisted', '小程序隐私协议;App 用原生隐私弹窗 + 自有隐私页'),
  onNeedPrivacyAuthorization: S('unlisted', '同上;app.js 已判 typeof'),
  requestVirtualPayment: S('no', '小程序虚拟支付;iOS App 数字商品须走 IAP(wx.miniapp.IAP)或不在 App 售卖'),
  choosePoi: S('no', '已改用 chooseLocation(注释残留)'),
};

const COMPONENT_STATUS = {
  canvas: S('ok', '组件总览:支持(Android 才需 XWeb SDK)'),
  'page-container': S('ok', '组件总览:支持'),
  map: S('sdk:WeAppLBS', '支持;需腾讯位置服务 Key(qmapAPIKey)'),
  'root-portal': S('ok', '组件总览:支持'),
  video: S('sdk:WeAppMedia', 'iOS 依赖 video + audio 扩展'),
  camera: S('sdk:WeAppMedia', '组件总览:支持;相机描述必填'),
  'xr-scene': S('unlisted', '组件总览未列 xr-frame;真机验证,ar-gate 已有非 AR 回落'),
};
const OPEN_TYPE_STATUS = {
  share: S('ok', '组件总览:button 仅支持 open-type=share;App 内分享面板行为以真机为准'),
  contact: S('no', '小程序客服不可用 → wx.miniapp.openCustomerServiceChat(企业微信客服 corpId+url)'),
  agreePrivacyAuthorization: S('no', '小程序隐私授权 → App 用 project.miniapp.json privacy 原生弹窗'),
  chooseAvatar: S('no', '→ wx.miniapp.login / weixinAppLogin 拿头像昵称,或改用 chooseMedia 选图'),
  getPhoneNumber: S('no', '→ 本机号码一键登录组件 / 短信验证码'),
  '{{openType}}': S('ok', 'cell 组件透传;调用方传的值按上面各行判断'),
};

function listFiles() {
  const out = execFileSync('git', ['-c', 'core.quotePath=off', 'ls-files', '*.js', '*.wxml'], { cwd: ROOT, encoding: 'utf8' });
  return out.split('\n').filter((f) => f && !EXCLUDE.test(f));
}

function scan() {
  const apis = new Map();
  const comps = new Map();
  const openTypes = new Map();
  const add = (map, key, ref) => {
    if (!map.has(key)) map.set(key, { count: 0, files: new Set(), refs: [] });
    const e = map.get(key);
    e.count++; e.files.add(ref.split(':')[0]);
    if (e.refs.length < 2) e.refs.push(ref);
  };
  for (const rel of listFiles()) {
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\n');
    lines.forEach((line, i) => {
      const ref = rel + ':' + (i + 1);
      if (rel.endsWith('.js')) {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;   // 整行注释不计
        for (const m of line.matchAll(/(?<![\w.])(wx|appPlatform)\.([a-zA-Z]+)\b/g)) {
          if (m[1] === 'appPlatform' && m[2] === 'isApp') continue;
          add(apis, m[2], ref);
          if (m[1] === 'appPlatform') apis.get(m[2]).viaPlatform = (apis.get(m[2]).viaPlatform || 0) + 1;
        }
      } else {
        for (const m of line.matchAll(/<(map|camera|video|canvas|xr-scene|page-container|share-element|root-portal|web-view|live-player|live-pusher|ad|official-account|navigator|editor)[\s>/]/g)) add(comps, m[1], ref);
        for (const m of line.matchAll(/open-type="([^"]+)"/g)) add(openTypes, m[1], ref);
      }
    });
  }
  return { apis, comps, openTypes };
}

function table(map, statusOf) {
  const rows = [...map.entries()].sort((a, b) => b[1].count - a[1].count);
  return rows.map(([k, e]) => {
    const st = statusOf(k);
    const via = e.viaPlatform ? ` (${e.viaPlatform} 经 platform)` : '';
    return `| \`${k}\` | ${e.count}${via} | ${e.files.size} | ${e.refs.map((r) => '`' + r + '`').join('<br>')} | ${st.status} | ${st.note} |`;
  }).join('\n');
}

function main() {
  const { apis, comps, openTypes } = scan();
  const missing = [...apis.keys()].filter((k) => !STATUS[k])
    .concat([...comps.keys()].filter((k) => !COMPONENT_STATUS[k]).map((k) => '<' + k + '>'))
    .concat([...openTypes.keys()].filter((k) => !OPEN_TYPE_STATUS[k]).map((k) => 'open-type=' + k));
  if (process.argv.includes('--check')) {
    if (missing.length) { console.error('donut-api-inventory: 无多端状态的接口/组件: ' + missing.join(', ')); process.exit(1); }
    console.log(`donut-api-inventory PASS: ${apis.size} 个 wx 接口、${comps.size} 个组件、${openTypes.size} 个 open-type 均有多端状态`);
    return;
  }
  const head = '| 接口 | 次数 | 文件 | 示例 | iOS 多端 | 说明 / 替代 |\n| --- | --- | --- | --- | --- | --- |';
  console.log('### wx.* 接口\n\n' + head + '\n' + table(apis, (k) => STATUS[k] || S('UNKNOWN')));
  console.log('\n### WXML 组件\n\n' + head.replace('接口', '组件') + '\n' + table(comps, (k) => COMPONENT_STATUS[k] || S('UNKNOWN')));
  console.log('\n### button open-type\n\n' + head.replace('接口', 'open-type') + '\n' + table(openTypes, (k) => OPEN_TYPE_STATUS[k] || S('UNKNOWN')));
  if (missing.length) console.log('\n> UNKNOWN: ' + missing.join(', '));
}

main();
