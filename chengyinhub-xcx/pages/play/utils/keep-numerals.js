// 汉字数字(二〇〇、一千二百)不能断在两行:连续数字字符之间放 U+2060(不可见的禁断连接符)
const RUN = /[〇零一二三四五六七八九十百千万亿两]{2,}/g;
const WJ = '⁠';

/* 1219 R6:只连 2–8 个字的一串(年份、金额、门牌够用)。更长的一串连起来整串不能断,窄卡大字号会顶出卡边。
   U+2060 只影响断行:不进比较、不发服务端,反馈字不可选中所以也复制不出去 */
const MAX_JOIN = 8;
function keepNumerals(text) {
  return String(text == null ? '' : text).replace(RUN, (m) => (m.length > MAX_JOIN ? m : m.split('').join(WJ)));
}

/* 判定 / 反馈 / 结果文字:句间连着的多个空格并成一个,再保护汉字数字不断行 */
function tidyText(text) {
  return keepNumerals(String(text == null ? '' : text)
    .replace(/([。！？；，、：」』”’）》】])[ \t]+/g, '$1')   // 中文标点后的空格没有意义,「第二页。 这一页」
    .replace(/[ \t]{2,}/g, ' '));
}

/* 数字 + 单位(300 米、1.2 公里)不断行:数字之间、数字与单位之间放 U+2060,中间的空格去掉 */
function keepMeasure(text) {
  return String(text == null ? '' : text)
    .replace(/(\d)[ \t]*(?=[米公里千kKmM])/g, '$1' + WJ)
    .replace(/(\d)(?=\d)/g, '$1' + WJ);
}

module.exports = { keepNumerals, keepMeasure, tidyText };
