'use strict';
/* 大字号(原型 stop.js settings():「大字号 · 阅读文字放大一档」= #ph.big,v4.css .phone.big .ln 19.5px)。
 * 本机偏好,跟减少动效一样不跟账号走;键 play.readingBig 与设置卡 / 背包里的开关同一个。
 * 原型开关是页面根上的一个 class,开了立刻生效、换页也在 —— 所以游玩页 onLoad 就得读回来,
 * 不能等玩家打开背包时才由 proto-bag 补读(那之前正文一直是小字)。读不到 = 关。 */
const KEY = 'play.readingBig';

function readReadingBig(storage) {
  const s = storage || (typeof wx !== 'undefined' ? wx : null);
  if (!s || typeof s.getStorageSync !== 'function') return false;
  try { return s.getStorageSync(KEY) === true; } catch (e) { return false; }
}

function writeReadingBig(on, storage) {
  const s = storage || (typeof wx !== 'undefined' ? wx : null);
  if (!s || typeof s.setStorageSync !== 'function') return false;
  try { s.setStorageSync(KEY, on === true); return true; } catch (e) { return false; }
}

module.exports = { KEY, readReadingBig, writeReadingBig };
