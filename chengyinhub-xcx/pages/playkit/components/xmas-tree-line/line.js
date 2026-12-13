// 每棵树下留一句(纯函数,单测直接 require)。
// 还没有陌生人在这一棵树下留话时,给一句故事里的人说过的话,署名《圣诞颂歌》,不冒充玩家。
const gate = require('../../../../utils/xmas-gate.js');

// 均出自业主朗读稿 assets/xfer-20261207/xmas/data/story.json 的原句
const SEED = [
  { text: '圣诞快乐，舅舅！上帝保佑你！', who: '弗雷德' },
  { text: '我是来接你回家的，亲爱的哥哥！', who: '小芳' },
  { text: '上帝保佑我们每一个人！', who: '小丁姆' },
  { text: '祝这老头儿圣诞快乐，新年快乐，不管他是个什么样的人！', who: '弗雷德' },
  { text: '我的亲人们，祝我们大家圣诞快乐。上帝保佑我们！', who: '克拉契' },
];
const MAX = 40;

function seedFor(no) {
  const n = Math.max(1, Number(no) || 1);
  const s = SEED[(n - 1) % SEED.length];
  return { text: s.text, from: s.who + ' ·《圣诞颂歌》', seed: true };
}

/** 服务端 /api/xmas-card/line 的 data → 卡上要画的;拿不到 data 就 null(整块不出) */
function view(data, no) {
  if (!data) return null;
  const got = data.line && data.line.text ? { text: String(data.line.text), from: gate.cityName(data.line.cityCode), seed: false } : seedFor(no);
  return { got, mine: data.mine ? String(data.mine) : '' };
}

function clip(v) { return Array.from(String(v || '')).slice(0, MAX).join(''); }

module.exports = { SEED, MAX, seedFor, view, clip };
