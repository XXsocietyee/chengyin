// 没填时的句子，只放这一处。{pet} 换成名字，{n} 换成补了几点。
const { petLine } = require('../../../core/pet.js');
const { HP } = require('../../../core/hp.js');
const SAY = {
  lead: '跟我摇骰子\n决定你的点数',
  give: '……拿去吧。',
  keep: '先不给，路上再问我。',
  none: '没事，路上还有机会。',
  share: '我分你 {n} 点。',
  clue: '收进背包',
  go: '出发',
  hp: HP, sta: '体力', luck: '幸运',
};

function line(key, own, o) {
  const p = o || {}, s = own && own[key] != null && own[key] !== '' ? String(own[key]) : SAY[key];
  return petLine(p.petName ? s.replace(/\{pet\}/g, p.petName) : s, p.pet).replace(/\{n\}/g, p.n == null ? '' : String(p.n));
}

module.exports = { SAY, line };
