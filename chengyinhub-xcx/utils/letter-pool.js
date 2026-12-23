'use strict';
// 选字题的备选字(advancedConfigJson 的 hangman.pool)怎么补、够不够。主线编辑页和支线的题(publishkit/run-try)共用这一份。纯函数。
const str = (v) => (v == null ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);
/** 后端 Character.isLetterOrDigit:只有这些占格子,空格和标点是间隔 */
const isLetter = (c) => /[\p{L}\p{Nd}]/u.test(c);
const keyOf = (c, sensitive) => { const k = c.normalize('NFKC'); return sensitive ? k : k.toLowerCase(); };

/** 要玩家填的那几个字:去掉间隔和预先写好的格子 */
function blanks(config) {
  const cps = Array.from(str(config.answer)), format = arr(config.format);
  return cps.filter((c, i) => isLetter(c) && !(format.length === cps.length && str(format[i]).trim() && format[i] !== '_'));
}
function count(list, sensitive) {
  const out = {};
  list.forEach((c) => { const k = keyOf(c, sensitive); out[k] = (out[k] || 0) + 1; });
  return out;
}
/** 拼出答案和每个别的写法,每个字各要几份:{ need, want } */
function needOf(config) {
  const sensitive = config.caseSensitive === true, open = blanks(config);
  const given = count(Array.from(str(config.answer)).filter(isLetter), sensitive), left = count(open, sensitive);
  const want = [open].concat(arr(config.aliases).map((a) => {
    const spare = {};
    Object.keys(given).forEach((k) => { spare[k] = given[k] - (left[k] || 0); });
    return Array.from(str(a)).filter(isLetter).filter((c) => { const k = keyOf(c, sensitive); if (spare[k] > 0) { spare[k] -= 1; return false; } return true; });
  }));
  const need = {};
  want.forEach((list) => { const n = count(list, sensitive); Object.keys(n).forEach((k) => { need[k] = Math.max(need[k] || 0, n[k]); }); });
  return { need, want };
}
/** 备选字:去空格标点、去重,再补齐答案(和别的写法)要的字。答案里同一个字出现两次,备选里就得有两份,少了后端拼不出来。 */
function poolOf(config, text) {
  const sensitive = config.caseSensitive === true, { need, want } = needOf(config), have = {}, out = [];
  Array.from(str(text)).filter(isLetter).forEach((c) => {
    const k = keyOf(c, sensitive);
    if ((have[k] || 0) >= Math.max(1, need[k] || 0)) return;
    have[k] = (have[k] || 0) + 1;
    out.push(c);
  });
  want.forEach((list) => {
    const n = {};
    list.forEach((c) => { const k = keyOf(c, sensitive); n[k] = (n[k] || 0) + 1; if (n[k] > (have[k] || 0)) { have[k] = n[k]; out.push(c); } });
  });
  return out;
}
/** 换答案、换格子以后重配:旧答案要的字先拿走,只留下干扰的字,再补新答案的。边打字边换也不会攒下半截的字。 */
function repool(before, after) {
  const sensitive = after.caseSensitive === true, { need } = needOf(before), used = {};
  const rest = arr(before.pool).filter((c) => { const k = keyOf(str(c), sensitive); used[k] = (used[k] || 0) + 1; return used[k] > (need[k] || 0); });
  return poolOf(after, poolOf(after, '').concat(rest).join(''));
}
/** 后端 GameplayContentLint 的「字池太薄」:不到要填的字的 2 倍,回该有几个;够了回 0 */
function thin(config) {
  const n = blanks(config).length;
  return n > 0 && arr(config.pool).length < n * 2 ? n * 2 : 0;
}

module.exports = { POOL_MAX: 30, isLetter, blanks, poolOf, repool, thin };
