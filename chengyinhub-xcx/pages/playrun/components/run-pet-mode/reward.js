/* 玩成以后等服务器回话。纯逻辑。组件自己不加幸运、不加提示：只比较 run 前后两份，多了才演。
   st：none 没有在等 | wait 发出去了，在等 | late 等久了（断网），能再点一次 | done 回来了
   每个函数返回 {mem, send}，send 不为 null 就是这一次要发出去的 payload。
   同一站只发一次、只演一次；一直不回来也不拦着玩家走。 */
const LATE = 6000;
const off = run => !!(run && run.enabled === false);
const luck = run => (run && run.stat && +run.stat.luck) || 0;
/* 提示的字段合同里还没有（2026-12-23），定下来以后只改这一行 */
const hints = run => (run && +run.hints) || 0;
const deeds = run => (run && run.deeds) || [];
const create = () => ({ st: 'none', gift: '', load: null, before: null, paid: {} });
const settled = (m, run) => { const s = m.load.stop, d = deeds(run); return s != null ? d.indexOf(s) >= 0 : d.length > m.before.deeds; };
function finish(mem, load, run) {
  const m = Object.assign({}, mem, { gift: '', load, st: 'none' }), key = load.stop == null ? '' : String(load.stop);
  if (!load.win) return { mem: m, send: load };
  if (off(run)) return { mem: m, send: load };
  if (m.paid[key] || (load.stop != null && deeds(run).indexOf(load.stop) >= 0)) { m.st = 'done'; return { mem: m, send: null }; }   // 这一站已经给过了
  m.st = 'wait'; m.before = { luck: luck(run), hints: hints(run), deeds: deeds(run).length }; return { mem: m, send: load };
}
function onRun(mem, run) {
  if (mem.st !== 'wait' && mem.st !== 'late') return { mem, send: null };
  if (off(run)) return { mem: Object.assign({}, mem, { st: 'none' }), send: null };
  const up = luck(run) > mem.before.luck, tip = hints(run) > mem.before.hints; if (!up && !tip && !settled(mem, run)) return { mem, send: null };
  const paid = Object.assign({}, mem.paid); paid[mem.load.stop == null ? '' : String(mem.load.stop)] = 1;
  return { mem: Object.assign({}, mem, { st: 'done', gift: tip ? '提示 +1' : up ? '幸运 +1' : '', paid }), send: null };
}
const late = mem => ({ mem: mem.st === 'wait' ? Object.assign({}, mem, { st: 'late' }) : mem, send: null });
const again = mem => mem.st === 'late' ? { mem: Object.assign({}, mem, { st: 'wait' }), send: mem.load } : { mem, send: null };
module.exports = { LATE, create, finish, onRun, late, again };
