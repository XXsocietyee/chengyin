/* 宠物看 HP、体力、幸运说话：变了的那一刻欠一句，说的时候挑还作数的、最要紧的那句，别的不补。纯逻辑，句子在 core/pet-words.js。
   一页一份（of(页)）：掷骰、做题时角落那只会拆掉重挂，记的还在；重进是新的一页，从头记，不补说。 */
const { MOOD } = require('../../core/pet-words.js'), { idOf } = require('./pets.js');
/* 先后就是要紧的先后；后面是到说的时候还作不作数 */
const RANK = [['last', s => s.hp === 1], ['tired', s => s.sta === 0], ['low', s => s.hp > 1 && s.hp < 4], ['hp', s => s.hp > 1], ['sta', s => s.sta > 0], ['lucky', s => s.luck > 3]];
const WORD = { hp: 'back', sta: 'back' }, ACT = { last: 'idle', back: 'cheer' };
function create() {
  let was = null, id, owed = new Set();
  const pick = () => (RANK.find(([k, ok]) => owed.has(k) && ok(was)) || [''])[0], out = k => WORD[k] || k;
  /* 新的一份来了；换了一局从头记 */
  function see(s, run) {
    if (!s) return; if (run && id && run !== id) was = null; id = run || id; const w = was; was = { ...w, hp: s.hp, ...(s.sta != null && { sta: s.sta, luck: s.luck }) }; if (!w) { owed.clear(); return; }
    if (w.hp < 2 && s.hp > w.hp) { owed.delete('low'); owed.add('hp'); }
    if (s.hp === 1 && w.hp !== 1) owed.add('last'); if (w.hp > 3 && s.hp < 4) owed.add('low');
    if (w.sta === 0 && s.sta > 0) owed.add('sta'); if (w.sta > 0 && s.sta === 0) owed.add('tired'); if (w.luck < 4 && s.luck > 3) owed.add('lucky');
  }
  return {
    see, get owes() { return !!pick(); }, take() { const k = pick(); owed.clear(); return out(k); },
    /* 题里答错：只有扣完的 HP。这一句在题里说了，回故事就不再说 */
    hurt(hp) { if (!was) was = { hp: hp + 1 }; see({ hp }); const k = pick(), mine = k === 'last' || k === 'low'; if (mine) { owed.delete('last'); owed.delete('low'); } return mine ? k : ''; }
  };
}
const book = new Map();
function of(page) { let m = book.get(page); if (!m) { book.set(page, m = create()); if (book.size > 4) book.delete(book.keys().next().value); } return m; }
module.exports = { create, of, text: (k, pet) => (k ? MOOD[k][idOf(pet)] : ''), act: k => ACT[k] || 'talk' };
