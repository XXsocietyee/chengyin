// 念头、人物、代价：把服务器给的三份排成要画的样子。没有的整组不出，不带键名、步数、分数
// 背包给的数组转一手会变成 {0:…,1:…}，和 proto-bag 一样都认
const list = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.keys(v).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b).map((k) => v[k]) : []).filter(Boolean);
const str = (v) => (v ? String(v).trim() : '');
const ids = (k, v) => v.map((r, i) => ({ id: k + i, ...r }));   // 名字可能重，列表的键按排好的次序给
const MOOD = { ally: '信任', neutral: '中立', guarded: '戒备' }; // 和案件册同样的三个词

function groups(book) {
  const b = book || {};
  return {
    // 没想通的不带内容，连数据里都没有
    thoughts: ids('t', list(b.thoughts).map((t) => ({ name: str(t.name), done: t.done === true, s: t.done === true ? 'open' : 'shut', desc: t.done === true ? str(t.desc) : '', up: t.done === true && t.plus > 0 ? '+' + t.plus : '' })).filter((t) => t.name)),
    people: ids('p', list(b.relations).map((r) => { const s = MOOD[r.state] ? r.state : 'neutral'; return { name: str(r.name), s, mood: MOOD[s] }; }).filter((r) => r.name)),
    costs: ids('c', list(b.costs).map((c) => ({ t: str(c.label) })).filter((c) => c.t)),
  };
}
module.exports = { groups };
