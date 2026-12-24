// HP 叫什么，只写在这一处。作者自己起过名字的照作者的；空着、服务器补的「生命」「生命值」都叫 HP。
const HP = 'HP', FILLED = ['', '生命', '生命值'];

// own：故事页手里那一份名字（themeBag.names.hp、作者的 hpName）。run 上带了 hpName 也认
function hpName(run, own) {
  const name = String(own || (run && run.hpName) || '').trim();
  return FILLED.includes(name) ? HP : name;
}
// 句子里写 {hp}，换成名字；字母、数字和中文之间空一格（「没 HP 了」「没体温了」）
const hpLine = (text, name = HP) => text.replace('{hp}', `${/^\w/.test(name) ? ' ' : ''}${name}${/\w$/.test(name) ? ' ' : ''}`).trim();

// 背包、「我的状态」那三行：故事页的名字表里各叫什么 key，没起名字时叫什么
const KEYS = { hp: 'hp', sta: 'stamina', luck: 'luck' }, PLAIN = { sta: '体力', luck: '幸运' };
const statName = (k, names) => { const own = (names || {})[KEYS[k]]; return k === 'hp' ? hpName(null, own) : own && own !== '幸运值' ? own : PLAIN[k]; };

module.exports = { HP, KEYS, hpName, hpLine, statName };
