/* 宠物看 HP、体力、幸运说话：变了的那一刻欠一句，说的时候挑还作数的、最要紧的那句，别的不补。纯逻辑，句子在 core/pet-words.js。
   一页一份（of(页)）：掷骰、做题时角落那只会拆掉重挂，记的还在；重进是新的一页，从头记，不补说。 */
const { MOOD } = require('../../core/pet-words.js');
/* 号就是 MOOD 里第几句：0 剩 2 到 3、1 剩 1、2 体力 0、3 幸运、4 HP 恢复、5 体力恢复（和 4 同一句）。OK 是到说的时候还作不作数，RANK 是要紧的先后 */
const OK = [s => s.hp > 1 && s.hp < 4, s => s.hp === 1, s => s.sta === 0, s => s.luck > 3, s => s.hp > 1, s => s.sta > 0], RANK = [1, 2, 0, 4, 5, 3];
function create() {
  let was, id, owed = []; const pick = () => RANK.find(k => owed[k] && OK[k](was));   // 没有欠的给 undefined
  /* 新的一份来了；换了一局从头记 */
  function see(s, run) {
    const w = run && id && run !== id ? null : was; id = run || id; was = { ...w, ...s }; if (!w) { owed = []; return; }
    const up = w.hp < 2 && s.hp > w.hp; if (up) owed[0] = 0;
    [w.hp > 3 && s.hp < 4, s.hp === 1 && w.hp !== 1, w.sta > 0 && s.sta === 0, w.luck < 4 && s.luck > 3, up, w.sta === 0 && s.sta > 0].forEach((yes, k) => { if (yes) owed[k] = 1; });
  }
  return {
    see, pick, take() { const k = pick(); owed = []; return k; },
    /* 题里答错：只有扣完的 HP。这一句在题里说了，回故事就不再说 */
    hurt(hp) { was = was || { hp: hp + 1 }; see({ hp }); const k = pick(); if (k < 2) { owed[0] = owed[1] = 0; return k; } }
  };
}
// 对象不能让账本反过来留住页面；数字页号由舞台拆卸时交还。
const pages = new WeakMap(), ids = new Map();
const book = page => page && typeof page === 'object' ? pages : ids;
function of(page) {
  const entries = book(page);
  if (!entries.has(page)) entries.set(page, create());
  return entries.get(page);
}
module.exports = { create, of, release: page => book(page).delete(page), text: (k, pet) => (MOOD[pet] || MOOD.peng)[Math.min(k, 4)] };
