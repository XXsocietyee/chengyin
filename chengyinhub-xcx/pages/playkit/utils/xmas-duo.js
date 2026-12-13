'use strict';
// 圣诞颂歌 · 两个人走(Lane E,2026-12-14):两个人拿一部手机走同一条路线,在最后一棵树下各自跟一个幽灵、把两个结局并排放在收尾页和照片卡上。
//   手机这一局的结局(服务端判的那条,info.endingKey)= 「你」的幽灵;「同行的人」在收尾页自己再选一次(默认另一个幽灵,也可以选同一个)。
//   只存在本机(按 runKey 一局一条),不上传、不进服务端;联网版(两部手机各自一局、终点互看)的缺口写在 docs/delivery/xmas-lanes-1213/LANE-E-two-ghosts.md。
// 纯函数:没有 wx 依赖(store 可注入供单测)。
const KEY = 'cy_xmas_duo_v1';
const MAX = 20;
const NAME_MAX = 8;
// 两个结局的徽章与最后一句(故事 story.json 的 reward / reward2;年份按 xmas-end.yearFor 的同一规则:未来 = 下一年,过去 = 今年)
const GHOSTS = {
  future: { glyph: '灯', ghost: '跟未来之灵', reward: (y) => y + ' 年的一盏灯', line: '明年的今天，它还会在这里等你。', dy: 0 },
  past: { glyph: '页', ghost: '跟过去之灵', reward: (y) => y + ' 年的一页', line: '回头看看，再接着往前走。', dy: -1 },
};
const other = (g) => (g === 'past' ? 'future' : 'past');
const ok = (g) => g === 'past' || g === 'future';

/** 名字:去首尾空白与换行,最多 8 个字(按字符,不切半个 emoji) */
function cleanName(s) { return Array.from(String(s == null ? '' : s).replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join(''); }

/** 'YYYY.MM.DD' → 跟未来之灵的年份(7–12 月走 = 下一年);与 pages/play/utils/xmas-end.js yearFor 同一规则(那份在 pages/play 包里,分包间不能同步 require) */
function futureYear(date, now) {
  const m = String(date || '').match(/^(\d{4})\D(\d{1,2})/);
  const t = now || new Date();
  const y = m ? Number(m[1]) : t.getFullYear(), mo = m ? Number(m[2]) : t.getMonth() + 1;
  return mo >= 7 ? y + 1 : y;
}

function store(s) { return s || (typeof wx !== 'undefined' ? wx : null); }
function readAll(s) { try { const v = store(s).getStorageSync(KEY); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }

/** 这一局存的两个人;没有 / 坏数据 → null */
function read(runKey, s) {
  if (!runKey) return null;
  const r = readAll(s)[runKey];
  if (!r || !ok(r.g)) return null;
  const b = cleanName(r.b);
  return b ? { a: cleanName(r.a), b, g: r.g } : null;
}

/** 存这一局的两个人;同行的人名字为空 = 回到一个人(删掉这一局的记录)。最多留最近 20 局。返回存下的那条或 null */
function save(runKey, rec, s) {
  if (!runKey) return null;
  const all = readAll(s), b = cleanName(rec && rec.b), g = rec && ok(rec.g) ? rec.g : '';
  delete all[runKey];
  const out = b && g ? { a: cleanName(rec.a), b, g, t: Date.now() } : null;
  if (out) all[runKey] = out;
  const keys = Object.keys(all).sort((x, y) => (Number(all[y].t) || 0) - (Number(all[x].t) || 0)).slice(0, MAX);
  const next = {}; keys.forEach((k) => { next[k] = all[k]; });
  try { store(s).setStorageSync(KEY, next); } catch (e) { /* 存不上就只这一次看得到 */ }
  return out ? { a: out.a, b: out.b, g: out.g } : null;
}

/** 一个人的徽章:名字 / 跟了谁 / 徽章名 / 最后一句 */
function person(name, g, fy, fallback) {
  const G = GHOSTS[g];
  return { name: name || fallback, g, glyph: G.glyph, ghost: G.ghost, reward: G.reward(fy + G.dy), line: G.line };
}

/** 收尾页与照片卡要的全部:endingKey = 手机这一局的结局;rec = read() 的结果。不是圣诞结局(endingKey 空)→ null(不出入口) */
function pairView(endingKey, rec, date, now) {
  if (!ok(endingKey)) return null;
  const fy = futureYear(date, now);
  if (!rec) return { on: false, mine: endingKey, other: other(endingKey) };
  const a = person(rec.a, endingKey, fy, '你'), b = person(rec.b, rec.g, fy, '同行的人');
  return {
    on: true, mine: endingKey, other: other(endingKey), same: rec.g === endingKey, people: [a, b],
    // 照片卡白卡上的一行(收尾页把它画进保存的图)
    line: a.name + ' · ' + a.reward + '　' + b.name + ' · ' + b.reward,
  };
}

module.exports = { KEY, MAX, NAME_MAX, GHOSTS, other, cleanName, futureYear, read, save, pairView };
