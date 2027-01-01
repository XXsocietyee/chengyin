const { petOf } = require('../../core/pet.js');
const { statRows, nameOf, hpLine } = require('./stat.js');

const { ON } = require('../run-pet-mode/lines.js');
const { src } = require('../run-pet-mode/art.js');

const CAP = 6; // 合同第 3 节
const TIP = { tea: '走累了喝一口。', plaster: '磕到碰到的时候用。' };
const list = (v) => v || [];
const inBag = (i) => i.in === 'bag';
const kept = (i) => /mid|end/.test(i.from); // 掷输给的，不占格子
// 同一站可能有两件
const idOf = (i) => `run:${i.stop}${i.from || ''}`;
const bagged = (run) => run.items.filter((i) => inBag(i) && !kept(i)).length;
const dots = (...a) => a.filter(Boolean).join(' · ');

// 站号认服务器的，没走到的按顺序数
const walk = (run, nodes) => nodes.map((n, i) => {
  const sent = run.answers.find((a) => a.nodeId === `${n.nodeId}`);
  const stop = sent ? sent.stop : i + 1;
  const done = !!(n.done || sent);
  const skip = n.skipped || n.completionMode === 'SKIPPED';
  const pic = n.picUrl || ((sent || {}).payload || {}).imageUrl;
  return { n, stop, done, name: n.name || '', text: done && (skip ? '已跳过' : '已完成'), pic: pic && pic.replace(/^http:/, 'https:') };
});
const nameAt = (stops, stop) => (stops.find((s) => s.stop === stop) || { name: '' }).name;
const photos = (run, nodes) => walk(run, nodes).filter((s) => s.pic).map((s) => ({ id: s.pic, name: s.name, photo: s.pic, run: true }));

const ORDER = { now: 0, wait: 1, done: 2 };
function bag(base, run, { nodes, chapterId, art }) {
  const stops = walk(run, nodes);
  const mine = run.items.map((i) => {
    const part = i.from === 'part', leg = run.leg;
    const target = part && leg && leg.stop === i.stop && leg.part === i.id && (ON[leg.thing] || leg.word);
    const fx = part ? `第 ${i.stop} 站用` : i.stat ? `${nameOf(i.stat, base.names)} +${i.d}` : '纪念品，不能使用';
    return { id: idOf(i), in: i.in, name: i.name, initial: i.name[0], image: i.img || (part ? src(null, `p:${i.id}`) : undefined), art: i.img || part ? '' : art(i.name), fx, effectText: fx, content: target ? `装到${target}上。` : TIP[i.id],
      from: part ? '路上' : nameAt(stops, i.stop).slice(0, 8), slotCost: kept(i) ? 0 : 1, canUse: !part && !!i.stat, canDiscard: !part && !kept(i), canClaim: true, ...(part && { part }) };
  });
  const own = base.inventoryEnabled ? base : {};
  const notes = [run.clue, run.side && run.side.gift].filter(Boolean);
  const { nodeId, chapterId: here } = run.road;
  const rows = stops.filter((s) => `${s.n.chapterId}` === `${chapterId || here}`).map(({ n, done, stop, name, text }) => {
    const state = done ? 'done' : nodeId === `${n.nodeId}` ? 'now' : 'wait';
    return { id: n.nodeId, state, mark: done ? '✓' : stop, name, text: text || { now: '正在前往', wait: '还没到' }[state] };
  });
  const side = run.side;
  if (side) rows.push({ id: 'side', state: side.done ? 'done' : 'wait', mark: side.done ? '✓' : '+', name: side.title, text: side.done ? '已完成' : '支线' });
  rows.sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  return { ...base,
    names: { ...base.names, hp: nameOf('hp', base.names), luck: nameOf('luck', base.names) },
    valueRows: statRows(run, base.names),
    items: list(base.items).concat(mine.filter(inBag)),
    pendingRows: list(base.pendingRows).concat(mine.filter((i) => !inBag(i))),
    clues: [...list(base.clues), ...notes.map((name) => ({ id: name, name, run: true }))],
    capacity: CAP + (own.capacity || 0), used: bagged(run) + (own.used || 0),
    taskRows: rows.length ? rows : null,
    healRow: run.zero.length ? { title: hpLine('{hp}归零', run.zero.map((k) => nameOf(k, base.names)).join('、')), text: '先恢复一下' } : null };
}

// 本局线索
function clueRows(run, nodes, clues) {
  const pet = petOf(run.pet).name;
  const row = (a, t, d) => ({ a: `${a}`, t, d });
  const { gift, title } = run.side || {};
  return [
    ...list(clues).filter((c) => !c.run).map((c) => {
      const text = [c, ...list(c.blocks)].map((b) => b.content || b.text).filter(Boolean).join('\n');
      return row(c.name[0], text || c.name, dots((list(c.blocks)[0] || {}).source, text && c.name, c.tag));
    }),
    ...(run.clue ? [row(pet[1], run.clue, dots(pet, run.start.ok ? '开局' : '路上'))] : []),
    ...(gift ? [row(title[0], gift, title)] : []),
  ];
}

// 仅处理本局物品
function itemAct(run, id, op, names) {
  const it = run.items.find((i) => idOf(i) === id);
  if (!it || (it.from === 'part' && op !== 'RECEIVE')) return null;
  if (op === 'USE' && run.stat[it.stat] >= run.caps[it.stat]) return { say: hpLine('{hp}已经是满的', nameOf(it.stat, names)) };
  if (op === 'RECEIVE' && bagged(run) >= CAP) return { say: '背包满了，先用掉或丢掉一件' };
  return { name: it.name, payload: { do: { USE: 'use', DISCARD: 'drop', RECEIVE: 'take' }[op], stop: it.stop, ...(it.from && { from: it.from }) } };
}
// 「线索」页后半（book/）：念头、人物、代价。加几只写服务器给这一局算进掷骰的那几条，没配的主题、旧后端都不写
function book(run, thoughts, casebook) {
  const { relations, costs } = casebook || {}, b = { relations: list(relations), costs: list(costs) };
  const odds = [run.ahead, run.end, run.mid].reduce((all, d) => all.concat(list(d && d.bonus)), []).filter((o) => o.k === 'thought');
  b.thoughts = list(thoughts).map((t) => ({ name: t.name, desc: t.desc, done: t.done, plus: (odds.find((o) => (o.key ? o.key === t.key : o.label === t.name)) || {}).n || 0 }));
  return b.thoughts.length || b.relations.length || b.costs.length ? b : null;
}
module.exports = { book, photos, bag, clueRows, itemAct, nameOf, ...require('./ask-choices.js') };
