'use strict';
/* 纸本外观的文楷(AUDIT-SYSTEM,原型 web/src/world/games.css:812-813):
 *   @font-face "CY WenKai"(wenkai-sub.woff2,font-display:swap)排在纸本正文 / 章名 / 玩法题目 / 故事里选项的字体栈最前。
 * 小程序里同样用网络字体:wx.loadFontFace(global:true)注册成 CyWenKai,样式里把它排在 "Kaiti SC" 前面。
 * 只在主题外观是纸本时才载(约 470KB,不进包,放 OSS);载入前和载入失败都是系统楷体(swap,不藏字)。
 * 字体文件待业主上传到 OSS(docs/handoff/xfer-20261208-oss-manifest-audit-system.json);上传前 loadFontFace 失败,回落照旧。
 * 霞鹜文楷 LXGW WenKai,SIL OFL 1.1。 */
const FAMILY = 'CyWenKai';
// 1221 审查 E3:upload/xfer-20261208/audit-system/wenkai-sub.woff2 没上传(OSS 404);上传后把地址填回来。空 = 不发请求,系统楷体。
const URL = '';

let state = 'idle'; // idle | loading | loaded | failed

function isPaper(lookClass) { return /(^|\s)look--paper(\s|$)/.test(String(lookClass || '')); }

/** 开了掷骰的纸本:普通文字直接写网址真机会报网络错误,走 playrun/core/fonts.js(它读成代码再装)。分包取不到就照现在,系统楷体。 */
function fromRun() {
  if (typeof require.async !== 'function') return false;
  require.async('../../playrun/core/fonts.js').then((f) => f.loadFonts('paper')).catch(() => {});
  return true;
}

/** 纸本外观才载;整个小程序只载一次。返回是否发起了加载(供单测)。 */
function ensurePaperFont(lookClass, api) {
  if (isPaper(lookClass) && /(^|\s)look-dice(\s|$)/.test(lookClass)) return fromRun();
  if (!URL || !isPaper(lookClass) || state !== 'idle') return false;
  const w = api || (typeof wx !== 'undefined' ? wx : null);
  if (!w || typeof w.loadFontFace !== 'function') { state = 'failed'; return false; }
  state = 'loading';
  try {
    w.loadFontFace({
      global: true,
      family: FAMILY,
      source: 'url("' + URL + '")',
      desc: { style: 'normal', weight: 'normal' },
      success() { state = 'loaded'; },
      fail() { state = 'failed'; },
    });
  } catch (e) { state = 'failed'; return false; }
  return true;
}

function _reset() { state = 'idle'; }
function _state() { return state; }

module.exports = { FAMILY, URL, isPaper, ensurePaperFont, _reset, _state };
