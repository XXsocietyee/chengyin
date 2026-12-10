'use strict';
// tests/helpers/ui-sandbox-vm.js —— node:vm 的同款出口,只多做一件事:
// 页面在沙箱里 require('<rel>/utils/toast.js' | '<rel>/utils/loading.js') 时,把真模块装进去。
//
// 这两个模块运行时读全局 wx / getCurrentPages。页面跑在 vm 上下文里、wx 是该上下文的 mock,
// 若用 Node 自己的 require 装模块,它读到的是 Node 全局(没有 wx → ReferenceError),
// 所以模块源码必须在页面所在的同一个上下文里求值,回落到 wx.showToast / wx.showLoading
// 时才打得到测试的桩。沙箱没有 require 的,补一个只认这两个模块的(其它一律 unexpected require)。
//
// 用法:把 `const vm = require('node:vm')` 换成 `const vm = require('../helpers/ui-sandbox-vm.js')`。
const fs = require('node:fs');
const path = require('node:path');
const nodeVm = require('node:vm');

const ROOT = path.resolve(__dirname, '../..');
// PR10 F-W1-12:session/login-reload 是纯函数(只读 app 入参,不碰 wx),页面靠它区分「未登录」与加载失败。
// PR10 末轮:display-text 是纯函数(只解码用户文字里的 &lt; 等实体,不碰 wx),页面在映射时用它。
// 2026-10-23:page-motion 只调 setData / setTimeout(页面自己的),依赖的 motion-preference 在 Node 里读不到 wx 时按「不减少动效」处理。
// 2026-11-19 motion-1118 v2:img-fade 只调页面自己的 setData(bindload 标记 imgOn),不碰 wx。
// 2026-11-24 L09-114:票夹改用共享 motion-preference(在沙箱 wx 上读开关)/ order-status / ticket-game(纯函数),不再内联副本。
// 2026-10-29:ticket-expiry 是纯函数(只按日期算「N 天内过期」,不碰 wx),票夹映射票卡时用它。
// 2026-12-05 票夹 peek 卡带:换票时调 utils/motion.js 的 haptic(调用时才读沙箱 wx.vibrateShort,模块本身无依赖、无副作用)。
const UI_MODULE = /utils\/(toast|loading|modal|datetime|coop-publisher-access|coop-invite-return|roleGuard|session\/login-reload|display-text|page-motion|ticket-expiry|img-fade|motion-preference|order-status|ticket-game|motion)\.js$/;
const LATE_MODULE = /utils\/(motion-preference|order-status|ticket-game)\.js$/;
const INSTALLED = Symbol('ui-sandbox-vm');
// 2026-12-09 中英双语:utils/i18n.js 与共享组件的 components/cy/cy-i18n.js 是纯模块(读不到 wx 时按中文),
// 沙箱桩不认识时装真模块,组件 / 页面里的中文文案断言照旧成立。
const i18nRequire = require('./i18n-require.js');

function isUiModule(request) {
  return UI_MODULE.test(String(request));
}

// 在 context 里求值真模块;模块自己的 require(safe-user-message 等纯函数)走 Node 真 require。
function loadUiModule(request, context) {
  const name = UI_MODULE.exec(String(request))[1];
  const directory = /^(coop-publisher-access|coop-invite-return|ticket-game)$/.test(name) ? 'subpackageMember/utils' : 'utils';
  const file = path.join(ROOT, directory, name + '.js');
  const source = '(function (module, exports, require) {' + fs.readFileSync(file, 'utf8') + '\n})';
  const wrapper = nodeVm.runInContext(source, context, { filename: file });
  const mod = { exports: {} };
  wrapper(mod, mod.exports, (id) => require(path.resolve(path.dirname(file), id)));
  return mod.exports;
}

function install(sandbox) {
  if (!sandbox || typeof sandbox !== 'object' || sandbox[INSTALLED]) return sandbox;
  sandbox[INSTALLED] = true;
  const inner = sandbox.require;
  const shim = function (request) {
    if (/(^|\/)(utils\/i18n|cy-i18n)(\.js)?$/.test(String(request))) return i18nRequire(String(request));
    // 分包词典 i18n/<ns>.js(沙箱没有文件名时按词典名找唯一一份)
    if (/(^|\/)i18n\/[\w-]+(\.js)?$/.test(String(request))) { const dict = i18nRequire(String(request)); if (dict) return dict; }
    // 2026-11-24 L09-114 补加的三个共享模块:测试自己的 require 桩优先,桩不认识(抛错)时才装真模块
    if (LATE_MODULE.test(String(request)) && typeof inner === 'function') {
      try { return inner.apply(this, arguments); } catch (error) { return loadUiModule(request, sandbox); }
    }
    if (isUiModule(request)) return loadUiModule(request, sandbox);
    if (typeof inner !== 'function') throw new Error('unexpected require: ' + request);
    return inner.apply(this, arguments);
  };
  if (typeof inner === 'function') Object.assign(shim, inner);
  sandbox.require = shim;
  return sandbox;
}

module.exports = Object.assign({}, nodeVm, {
  isUiModule,
  loadUiModule,
  createContext(sandbox, options) {
    return nodeVm.createContext(install(sandbox), options);
  },
  runInNewContext(code, sandbox, options) {
    return nodeVm.runInNewContext(code, install(sandbox), options);
  },
  runInContext(code, context, options) {
    return nodeVm.runInContext(code, install(context), options);
  },
});
