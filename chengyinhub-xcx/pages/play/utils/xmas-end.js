'use strict';
// 圣诞颂歌收尾页 + 圣诞抽奖照片卡(业主 12-10 定稿,原型 proto/brief-1208:docs/handoff/proto-parity-1208/xmas-end/):纯函数。
//   年份:走的那个 12 月的下一年(1–6 月走的算刚过去的那个 12 月,年份不变),不写死。
//   照片:这一局玩家本人拍的全部照片(节点 picUrl,按站序);9 张以内 3 列、16 张以内 4 列、25 张以内 5 列,再多取最近 25 张。
//   素材在 OSS(upload/xfer-20261207/xmas-end/),开发者工具截图时 harness 用 getApp().globalData.xmasEndBase 换成本机地址。
const OSS_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-end/';
const FONT_FAMILY = 'CyCormorant';
const FONT_FILE = 'cormorant-garamond-300-digits.woff2';
const MAX_PHOTOS = 25;
// 弹窗是 app 标准底部卡(components/proto-pop/sheet:左右下各离边 15rpx、内边距 42rpx、最高到顶下 192rpx)。
const CARD_RPX = 590;   // 方阵最大边长 = 750 - 卡离边 15×2 - 卡内边距 42×2 - 白卡内边距 23×2
const MIN_RPX = 420;    // 再矮的屏也不小于这个(照片还认得出)
const GAP_RPX = 8;      // 原型 .xp-grid gap 4px
/* 弹窗里除方阵以外的高度(rpx,与 index.wxss 的 .xp-* 与 proto-sheet .sh__g / .sh__in / .sh__top 同步):
 * 抓手 25 + 卡顶内边距 31 + 关闭行 73 + 白卡上下内边距 46 + 标题行 62 + 方阵上距 23 + 读数行 23+30
 * + 三步 31+34 + 按钮 31+92 + 卡底内边距 58 + 余量 16 */
const CHROME_RPX = 25 + 31 + 73 + 46 + 62 + 23 + 53 + 65 + 123 + 58 + 16;
const SHEET_TOP_RPX = 192;   // proto-sheet .sh max-height: calc(100% - 192rpx)
const SAY_RPX = 15 + 80;     // 白卡里玩家自己的那一句(.xp-say:上距 15 + 两行 40×2);没写就没有这一行

/** OSS 基址;harness(XMAS_END_BASE)可经 globalData.xmasEndBase 改成本机素材服务 */
function base(app) {
  let a = app;
  if (a === undefined) { try { a = typeof getApp === 'function' ? getApp() : null; } catch (e) { a = null; } }
  const b = a && a.globalData && a.globalData.xmasEndBase;
  if (!b) return OSS_BASE;
  return /\/$/.test(b) ? b : b + '/';
}
function asset(name, app) { return base(app) + name; }

/** 'YYYY.MM.DD'(info.date)→ 祝福的年份:7–12 月走的 = 下一年,1–6 月走的 = 当年 */
function yearFor(date, now) {
  const m = String(date || '').match(/^(\d{4})\D(\d{1,2})/);
  const t = now || new Date();
  const y = m ? Number(m[1]) : t.getFullYear(), mo = m ? Number(m[2]) : t.getMonth() + 1;
  return mo >= 7 ? y + 1 : y;
}

/** 玩家本人拍的照片(节点 picUrl,一节点可能是逗号分隔的多张),按站序 */
function ownPhotos(nodes) {
  const out = [];
  (nodes || []).forEach((n) => { if (n && n.picUrl) String(n.picUrl).split(',').map((s) => s.trim()).filter(Boolean).forEach((u) => out.push(u)); });
  return out;
}

/** 一屏放得下的方阵边长(rpx):屏高 - 卡离顶 - 安全区 - 其余部件,夹在 [MIN_RPX, CARD_RPX];不随照片张数变 */
function fitSize(screen, say) {
  const s = screen || {};
  if (!(s.width > 0 && s.height > 0)) return CARD_RPX;
  const k = 750 / s.width;
  const avail = s.height * k - SHEET_TOP_RPX - (Number(s.safeBottom) || 0) * k - CHROME_RPX - (say ? SAY_RPX : 0);
  return Math.max(MIN_RPX, Math.min(CARD_RPX, Math.floor(avail)));
}

/** 业主 12-14:整局只有几张照片 —— 方阵按张数排、不留空格(1 大 / 2 并排 / 3 = 1 宽 + 2 / 4 = 2×2 / 5 = 2 + 3 / 再多每行 3,10 张起每行 4–5);
 *  方阵仍是 size×size 的正方形(弹窗一屏放下)。一张都没拍时用各站的故事插画(fallback)。
 *  返回 rows:[{ k, h(rpx), cells:[{k, src}] }];cols = 最多一行几张 */
const ROWS = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [2, 2, 3], 8: [3, 2, 3], 9: [3, 3, 3] };
function grid(photos, size, fallback) {
  const side = size > 0 ? size : CARD_RPX;
  const own = (photos || []).filter(Boolean);
  const all = own.length ? own : (fallback || []).filter(Boolean);
  const list = all.length > MAX_PHOTOS ? all.slice(all.length - MAX_PHOTOS) : all;
  const n = list.length, per = n <= 16 ? 4 : 5;
  const spec = n === 0 ? [] : ROWS[n] || Array.from({ length: Math.ceil(n / per) }, (_, r) => Math.min(per, n - r * per));
  const h = spec.length ? Math.floor(((side - GAP_RPX * (spec.length - 1)) / spec.length) * 100) / 100 : side;
  let i = 0;
  const rows = spec.map((m, r) => ({ k: r, h, cells: Array.from({ length: m }, () => ({ k: i, src: list[i++] })) }));
  return { cols: spec.length ? Math.max(...spec) : 0, size: side, rows, count: own.length, story: !own.length && n > 0 };
}

let fontState = 'idle';   // idle | loading | loaded | failed
/** 2027 的字体(Cormorant Garamond 300,只含数字的子集,约 4KB,不进包):整个小程序只载一次;载入前 / 失败都是系统衬线 */
function ensureFont(api, app) {
  if (fontState !== 'idle') return false;
  const w = api || (typeof wx !== 'undefined' ? wx : null);
  if (!w || typeof w.loadFontFace !== 'function') { fontState = 'failed'; return false; }
  fontState = 'loading';
  try {
    w.loadFontFace({
      global: true,
      family: FONT_FAMILY,
      source: 'url("' + asset(FONT_FILE, app) + '")',
      desc: { style: 'normal', weight: '300' },
      success() { fontState = 'loaded'; },
      fail() { fontState = 'failed'; },
    });
  } catch (e) { fontState = 'failed'; return false; }
  return true;
}
function _fontReset() { fontState = 'idle'; }
function _fontState() { return fontState; }

/** 收尾页与弹窗要的几行字 */
function view(info, now) {
  const i = info || {};
  const photos = Array.isArray(i.photos) ? i.photos : [];
  const walked = Number(i.walked) || 0, shot = photos.length;
  // 业主 12-14:两个结局各有自己的最后一页和徽章 —— 跟未来之灵 = 来年 · 一盏灯;跟过去之灵 = 今年 · 一页
  const past = i.endingKey === 'past', y = yearFor(i.date, now) - (past ? 1 : 0);
  const wish = past ? '回头看看这一年，再接着往前走。' : '愿你和家人平安喜乐，把这一路的灯光带回家。';
  const line = '这一晚，你们走过 ' + walked + ' 棵圣诞树' + (shot ? '，拍下 ' + shot + ' 张' : '') + '。';
  const say = String(i.say || '').trim();   // Lane D:玩家这一局自己写下的那一句(xmas-words.sayFor);有就替掉通用祝福
  return {
    year: String(y), past,
    kick: past ? 'LOOKING BACK · MERRY CHRISTMAS' : 'MERRY CHRISTMAS · HAPPY NEW YEAR',
    head: past ? '圣诞快乐，谢谢这一年！' : '圣诞快乐，新年快乐！',
    wish, say, p: say ? line : line + '\n' + wish,
    badge: { glyph: past ? '页' : '灯', name: past ? y + ' 年的一页' : y + ' 年的一盏灯', k: past ? '结局二 · 跟过去之灵' : '结局一 · 跟未来之灵' },
    line,
    meta: [i.city, '圣诞颂歌', i.date].filter(Boolean).join(' · '),
    count: walked + ' 棵树 · ' + shot + ' 张',
  };
}

module.exports = { OSS_BASE, FONT_FAMILY, FONT_FILE, MAX_PHOTOS, CARD_RPX, MIN_RPX, GAP_RPX, CHROME_RPX, SAY_RPX, fitSize, base, asset, yearFor, ownPhotos, grid, view, ensureFont, _fontReset, _fontState };
