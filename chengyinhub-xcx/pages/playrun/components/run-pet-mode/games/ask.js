/* 问：跟立着的那样东西聊，宠物坐在旁边听。照原型 play3d.js 的 askIt 和 pet.js 的 askOn。
   只点写好的选项，不打字，不接 AI。句子从外面放在 leg.ask 里：{open, more, items:[{q, say, back:[{t, say}]}]}，名字写 {pet}。
   没有句子 can(leg) 就是假，不出入口。输入多一种 {type:'pick', i}：点了 view.options 的第几个。 */
const K = require('./_kit.js'), { statName } = require('../../../core/hp.js');
const valid = (items, key) => Array.isArray(items) ? items.filter(q => q && q[key] && q.say) : [];
/* 只拿背包面板已经可见的物品和线索。用站号和来源区分同名物品，点下时重新核对。
   本地追问沿用 back，不占配置里的问题编号，也不拿赠品或答案来配对。 */
const text = v => typeof v === 'string' && v.trim();
function sources(run) {
  const { items: a, clue, side, theme = [] } = run || {};
  const notes = [...theme];
  if (text(clue)) notes.push({ i: 'clue', t: '线索说了什么？', say: clue });
  if (side && side.done === true && text(side.gift)) notes.push({ i: 'side', t: '支线留下了什么？', say: side.gift });
  const bag = Array.isArray(a) ? a.filter(x => x && x.in === 'bag' && !x.pending && text(x.id) && Number.isInteger(x.stop) && x.stop > 0 && text(x.name)) : [];
  return [...bag.map(x => ({ i: [x.stop, x.from, x.id].join(':'), t: bag.some(b => b !== x && b.name === x.name) ? x.name + ' · ' + x.stop : x.name, x })), ...notes];
}
function menu(s, run) {
  if (s.back || s.st !== 'you' || s.over || !s.left.length && s.more) return [];
  const list = sources(run);
  if (s.bag) return [{ i: 'fold', t: '收起' }, ...list];
  return list.length ? [{ i: 'bag', t: '出示' }] : [];
}
// 只核对这次出示用到的内容。失效时撤掉待答和反问，换一轮防止旧点击落到主问题上。
const source = ({ i, x, say, t }) => JSON.stringify(x ? [i, x.name, x.stat, x.d] : [i, say, t]);
function refresh(s, run) {
  if (sources(run).some(q => source(q) === s.source)) return s;
  const next = { ...s, source: null, back: null, tm: [], st: 'you', next: s.next + 1 };
  K.later(next, 0, 'said');
  return next;
}
function show(x) {
  const part = x.from === 'part', stat = statName(x.stat), at = '第' + x.stop + '站';
  const use = part ? at + '用的零件。' : stat && x.d > 0 ? stat + ' +' + x.d : '留作纪念吧。';
  return { t: '出示「' + x.name + '」', say: '还记得这件东西吗？', back: [
    { t: '哪儿来的？', say: at + (part ? '挖到的。' : x.from === 'ask' ? '聊着聊着拿到的。' : x.from === 'touch' ? '摸到的。' : '拿到的。') },
    { t: part ? '在哪儿用？' : stat ? '能补什么？' : '能用掉吗？', say: use }
  ] };
}
// 主问题、反问和收尾共用同一排。背包用字符串标识，不能当作主问题序号。
const options = s => s.back || (s.left.length ? s.left.slice(0, 3).map(i => s.items[i]) : s.more ? [] : [{ t: '聊完了' }]);
const labels = s => options(s).map(q => q.t);
function log(s, me, t) {
  if (s.log.length === 12) s.log.shift();
  s.log.push({ id: s.next++, me, t });
}
/* 它说着话也能接着点，照网页的 chips：st 一直是 you，只有等它开口的那一下是 think */
function tell(s, say, hit) { if (s.log.length) K.buzz(s, 'tick'); log(s, 0, say); const ms = K.clamp(say.length * 120, 1100, 3400); s.from = s.t; s.talk = s.t + ms; s.prop.hop = .6; K.act(s, 'sniff'); K.later(s, ms, 'said', hit); }
/* 它开口时左右摇、小跳，说完很快站住，数照网页 askIt 的 step */
const sway = (s, on) => { const t = Math.min(s.t, s.talk) - s.from; return s.reduced || !s.talk ? [0, 0] : [Math.sin(t / 90) * .045 * (on ? 1 : Math.exp((s.talk - s.t) / 158)), on ? Math.abs(Math.sin(t / 130)) * .22 : 0]; };
module.exports = Object.assign(K.define('ask', {
  pu: c => c.h * (c.h < 700 ? .23 : .27) * .56 * K.C.distRow(c, c.h < 700 ? .3 : .37) / c.f,
  init(s, leg) {
    const c = s.cam, low = c.h < 700, D = K.C.distRow(c, low ? .3 : .37), o = K.T.of(leg), z = Math.min(c.h * (low ? .23 : .27) / o.h, c.w * .46 / o.w) * D / c.f, a = leg.ask || {}, items = valid(a.items, 'q').map(({ q, say, back }) => ({ t: q, say, back }));
    K.place(s, D, c.w * .1 * D / c.f, z / o.k); K.side(s, D * .97, 1);
    Object.assign(s, { open: a.open || '', more: a.more || '', items, left: items.map((_, i) => i), next: 0, log: [], was: [], back: null, talk: 0, hit: -999, st: 'you' }); if (items.length) K.later(s, 650, 'open'); else K.end(s, false);
  },
  on: {
    open(s) { if (s.open) tell(s, s.open); },
    answer(s, a) { s.st = 'you'; s.back = a.back; if (!s.back) s.source = null; tell(s, a.say, a.hit); },
    said(s, hit) { if (hit) { K.act(s, 'poke', 700 /* 抖完回到待机，脸朝玩家 */); K.hop(s, 0); } else K.act(s, 'idle'); /* 答完一句，旁边听的那只抖一下 */ K.ask(s); if (!s.back && !s.left.length && s.more) K.later(s, 500, 'more'); },
    more(s) { tell(s, s.more); s.more = ''; }
  },
  input(s, ev) {
    if (ev.type === 'down') { const c = s.cam, q = s.prop, a = K.C.px(c, q.d, q.x, q.top), b = K.C.px(c, q.d, q.x, 0); if (ev.y > a.y - 12 && ev.y < b.y + 12 && Math.abs(ev.x - b.x) < 80) { q.hop = 1; s.hit = s.t; K.buzz(s, 'press'); } return; }   // 点那样东西，它抖一下
    if (ev.type !== 'pick' || s.st !== 'you') return;
    const { i, run } = ev, local = typeof i === 'string';
    let q = local ? menu(s, run).find(b => b.i === i) : !s.bag && Number.isInteger(i) && options(s)[i];
    if (!q) return;
    if (local) {
      s.bag = i === 'bag';
      if (!q.x && !q.say) return;
      s.source = source(q);
      if (q.x) q = show(q.x);
    } else if (!q.say) return K.end(s, true);
    const hit = !local && !s.back;
    const back = s.back ? [] : valid(q.back, 't');
    s.was = local ? [] : labels(s);
    if (hit) s.left.splice(i, 1);
    s.back = null;
    if (!s.log.length && s.open) log(s, 0, s.open);
    s.tm = []; log(s, 1, q.t); s.st = 'think'; K.buzz(s, 'press');
    K.later(s, 450, 'answer', { say: q.say, hit, back: back.length ? back : null });
  },
  step() {},
  view(s) {
    const on = s.t < s.talk, [rot, up] = sway(s, on), q = K.propView(s, { mv: { talk: on ? 1 : 0, down: s.t - s.hit < 130 ? 1 : 0 }, rot: Math.abs(rot) < .001 ? 0 : +rot.toFixed(4) }, up);
    const ask = s.st === 'you' && !s.over, choices = s.over ? [] : ask ? labels(s) : s.was;
    return { things: [q], log: s.log, fin: ask && !s.back && !s.left.length ? 1 : 0, options: choices /* 它想的时候那排先不动 */, hint: ask && !on && (s.asked != null || !s.open) /* 它先开口，再示范 */ && choices.length ? K.hint(s, 'pick', []) : null };
  }
}), { menu, refresh, can: leg => valid(leg && leg.ask && leg.ask.items, 'q').length > 0 });
