'use strict';
// 圣诞颂歌 · 玩家这一局自己写下的话(留言 kit 的结果;服务端 /api/play/journey/ending 的 archive.notes,
// 或 /api/xmas-card/promises 的 notes,形状都是 [{ title, text }],按站序)。收尾页 / 照片卡 / 我的圣诞卡 / 明年的选城页共用。
// 约定(写留言站的人照此起标题):标题含「明年 / 来年」= 给明年的约定;含「小时候 / 过去」= 写给小时候的自己。
// 都对不上时用最后写的那一句。只认标题,不猜正文。
const PROMISE = /明年|来年/;
const PAST = /小时候|过去|从前|年少/;

function clean(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); }

/** notes → { promise, past, any }:各取最后一句 */
function words(notes) {
  const list = (Array.isArray(notes) ? notes : []).map((n) => ({ title: clean(n && n.title), text: clean(n && n.text) })).filter((n) => n.text);
  const last = (re) => { for (let i = list.length - 1; i >= 0; i--) if (re.test(list[i].title)) return list[i].text; return ''; };
  return { promise: last(PROMISE), past: last(PAST), any: list.length ? list[list.length - 1].text : '' };
}

/** 收尾页与照片卡上的那一句:跟未来之灵 = 给明年的约定;跟过去之灵 = 写给小时候的自己;缺哪句就用另一句 */
function sayFor(w, endingKey) {
  const x = w || {};
  return endingKey === 'past' ? (x.past || x.promise || x.any || '') : (x.promise || x.past || x.any || '');
}

/** 'YYYY.MM.DD' / 'YYYY-MM-DD' → 属于哪一季圣诞(7–12 月 = 下一年那季,1–6 月 = 当年那季;与收尾页年份同一口径) */
function season(date, now) {
  const m = String(date || '').match(/^(\d{4})\D(\d{1,2})/);
  const t = now || new Date();
  const y = m ? Number(m[1]) : t.getFullYear(), mo = m ? Number(m[2]) : t.getMonth() + 1;
  return mo >= 7 ? y + 1 : y;
}

/** 选城页:往年(比这一季早)最近的一句约定。list:[{ date, notes }],新的在前或乱序都行。没有 → null */
function lastYears(list, now) {
  const cur = season('', now);
  let best = null;
  (Array.isArray(list) ? list : []).forEach((r) => {
    if (!r || season(r.date, now) >= cur) return;
    const w = words(r.notes), text = w.promise || w.any;
    const key = String(r.date || '').replace(/\D/g, '');
    if (text && (!best || key > best.key)) best = { key, text, year: String(season(r.date, now) - 1) };   // 那一季的圣诞在哪一年(1 月走完的仍算上一年圣诞)
  });
  return best ? { text: best.text, year: best.year } : null;
}

module.exports = { words, sayFor, season, lastYears };
