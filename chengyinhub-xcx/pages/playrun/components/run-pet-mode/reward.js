/* 赢了以后等服务器回话。纯逻辑。组件自己不加幸运、不加提示：总控收到 pet.play 去调合同里的 deed，
   回来的 run.gifts 里多一条 {stop, k:'hint'|'luck', n} 才演；n 为 0（幸运已满）只当做成了。
   同一站只发一次、只演一次；一直不回来也不拦着玩家走，久了能再点一次。输了不发。
   每个函数返回 {mem, send, got}：send 是这一次要发的 payload，got 是刚回来的那一条。 */
const LATE = 6000;
const key = s => s == null ? '' : String(s), gifts = run => (run && Array.isArray(run.gifts)) ? run.gifts : [];
const create = () => ({ pend: {}, paid: {}, cur: null, text: '' });
const put = (m, o) => Object.assign({}, m, o), out = (mem, send, got) => ({ mem, send: send || null, got: got || null });
const find = (run, p, k) => gifts(run).find(g => key(g.stop) === k) || (k === '' && gifts(run).length > p.had ? gifts(run)[gifts(run).length - 1] : null);
function finish(mem, load, run) {
  const k = key(load.stop), m = put(mem, { cur: null, text: '' }); if (!load.win || (run && run.enabled === false)) return out(m);
  if (m.pend[k]) return out(put(m, { cur: k }));                        // 上一次还没回来，接着等，不多发
  if (m.paid[k] || (k && gifts(run).some(g => key(g.stop) === k))) return out(m);   // 这一站给过了
  return out(put(m, { cur: k, pend: put(m.pend, { [k]: { st: 'wait', load, had: gifts(run).length } }) }), load);
}
function onRun(mem, run) {
  let m = mem, got = null;
  Object.keys(mem.pend).forEach(k => { const g = find(run, mem.pend[k], k); if (!g) return; const pend = put(m.pend); delete pend[k]; got = { k: g.k, n: g.n || 0, text: g.n > 0 ? (g.k === 'hint' ? '提示 +' : '幸运 +') + g.n : '' }; m = put(m, { pend, paid: put(m.paid, { [k]: 1 }), text: m.cur === k ? got.text : m.text }); });
  return out(m, null, got);
}
const mark = (m, k, st) => put(m, { pend: put(m.pend, { [k]: put(m.pend[k], { st }) }) });
const late = (m, k) => out(m.pend[k] && m.pend[k].st === 'wait' ? mark(m, k, 'late') : m);
const again = m => { const p = m.pend[m.cur]; return p && p.st === 'late' ? out(mark(m, m.cur, 'wait'), p.load) : out(m); };
/* 玩完那一屏该显示什么 */
const view = m => m.pend[m.cur] ? { st: m.pend[m.cur].st, text: '' } : m.text ? { st: 'done', text: m.text } : null;
module.exports = { LATE, create, finish, onRun, late, again, view };
