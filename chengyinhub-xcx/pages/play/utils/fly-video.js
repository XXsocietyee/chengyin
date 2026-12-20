// 开场飞越视频(业主 2026-12-10「方案 1」):原型自己的开场飞越(themeOpening,虚拟时钟逐帧)由 lead 预渲染成 mp4,
// 小程序全屏播放,播完定格最后一帧,真的路线卡(进入第一章)按原型动作浮上。片子缺 / 慢 / 出错 → 退回 route-fly 现有动画。
//   片子:<FLY_BASE><topicId>-<look>.mp4,缺了退 <topicId>-default.mp4;首帧图同名 .jpg(先垫着,永不黑屏)。
//   look = 本主题外观风格(stardust / paper / survival / cyber,look_json 的 style 小写),与原型「每条路线一种外观」一致。
//   FLY_BASE:正式 = OSS fly/ 目录(与 maps/ 同级);截图预览由脚本递 flyBase(scripts/_shot_states.js FLY_BASE)。
'use strict';

const OSS_FLY = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/fly/';
const WAIT_MS = 2500;      // 这么久还没开播 → 退回动画
const MAX_MS = 9000;       // 片子 ≤ 6s(WP-D 重渲);卡住不动的兜底,到点当作播完

function lookKey(look) {
  const s = String((look && look.style) || '').trim().toLowerCase();
  return /^[a-z]+$/.test(s) ? s : 'default';
}

/**
 * @param {string} base FLY_BASE(空 = 正式 OSS)
 * @param {string|number} topicId
 * @param {{style?:string}} look
 * @returns {{srcs:string[], posters:string[]}|null} 没有 topicId 返回 null(不播视频)
 */
function clip(base, topicId, look) {
  const id = String(topicId == null ? '' : topicId).trim();
  if (!id) return null;
  let b = String(base || OSS_FLY);
  if (b.charAt(b.length - 1) !== '/') b += '/';
  const keys = [lookKey(look), 'default'].filter((k, i, a) => a.indexOf(k) === i);
  return { srcs: keys.map((k) => b + id + '-' + k + '.mp4'), posters: keys.map((k) => b + id + '-' + k + '.jpg') };
}

module.exports = { clip, lookKey, OSS_FLY, WAIT_MS, MAX_MS };
