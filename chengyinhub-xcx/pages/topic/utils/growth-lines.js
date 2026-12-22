// r17-L24(c8 P1-4 / 社交证明):主题详情与确认订单上的两行增长文案。数字只读服务端,不在端上算价。
// - 通票省钱行:只用 /api/marketing/product/list 的 standaloneTotal / savingAmount / items[].standalonePrice
//   (服务端只在单人多主题通票、且每个主题都有单买价、合计高于通票价时下发);没有就不出这一行。
// - 社交证明行:评分只在 ≥ 3 条评价时出(样本太少不写星级);「N 人玩过」只在服务端给了 signupCount 时出。
// 不出现任何「分享得奖励」字样(微信运营规范禁止诱导分享)。

const { yuanTrim } = require('../../../utils/money-format.js');

const MIN_REVIEWS = 3;

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** 覆盖本主题、服务端算出了省钱数的单人多主题通票(取省得最多的那一张)。 */
function savingPass(products, topicId) {
  const id = String(topicId || '');
  if (!id || !Array.isArray(products)) return null;
  let best = null;
  products.forEach((p) => {
    if (!p || p.cashAvailable !== true || !p.productId || !Array.isArray(p.items) || p.items.length < 2) return;
    if (!p.items.some((it) => it && String(it.topicId) === id)) return;
    const save = num(p.savingAmount);
    const total = num(p.standaloneTotal);
    const cash = num(p.cashPrice);
    if (!(save > 0) || !(total > 0) || cash === null) return;
    if (!best || save > best.save) best = { id: String(p.productId), name: p.productName || '城市通票', count: p.items.length, total, cash, save };
  });
  return best;
}

/** 详情页价格下的一行:含在「X」中 · 单买 N 条 ¥A,通票 ¥B(省 ¥C) */
function passAnchor(products, topicId) {
  const p = savingPass(products, topicId);
  if (!p) return null;
  return {
    id: p.id,
    text: '含在「' + p.name + '」中 · 单买 ' + p.count + ' 条 ' + yuanTrim(p.total) + '，通票 ' + yuanTrim(p.cash) + '（省 ' + yuanTrim(p.save) + '）',
  };
}

/** 确认订单通票行:划线的单买合计 + 省多少;服务端没给就都是空串。 */
function passCompare(p) {
  const save = p && p.cashAvailable === true ? num(p.savingAmount) : null; // 现金付不了就没有「省」
  const total = p ? num(p.standaloneTotal) : null;
  if (!(save > 0) || !(total > 0)) return { strike: '', save: '' };
  return { strike: '单买 ' + yuanTrim(total), save: '省 ' + yuanTrim(save) };
}

/** 主题详情社交证明:★4.8 · 23 条评价 · 312 人玩过 */
function proofLine(info) {
  const d = info || {};
  const parts = [];
  const reviews = num(d.commentCount);
  const rating = num(d.averageRating);
  if (reviews !== null && reviews >= MIN_REVIEWS && rating !== null && rating > 0) {
    parts.push('★' + (Math.round(rating * 10) / 10).toFixed(1));
    parts.push(reviews + ' 条评价');
  }
  const played = num(d.signupCount);
  if (played !== null && played >= 10) parts.push(played + ' 人玩过');
  return parts.join(' · ');
}

module.exports = { savingPass, passAnchor, passCompare, proofLine, MIN_REVIEWS };
