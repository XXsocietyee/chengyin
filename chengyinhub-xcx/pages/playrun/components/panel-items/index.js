// 把一局掷骰变成现有面板认得的行
const { petOf } = require('../../core/pet.js');
const { statRows, nameOf, hpLine } = require('./stat.js');
const { answerOf } = require('./answer.js');

const CAP = 6; // 合同第 3 节
const TIP = { tea: '走累了喝一口。', plaster: '磕到碰到的时候用。' };
const list = (v) => v || [];
const inBag = (i) => i.in === 'bag';
// 同一站可能有两件
const idOf = (i) => `run:${i.stop}${i.from || ''}`;
const bagged = (run) => run.items.filter(inBag).length;
const dots = (...a) => a.filter(Boolean).join(' · ');

// 站号认服务器的，没走到的按顺序数
const walk = (run, nodes) => nodes.map((n, i) => {
  const sent = run.answers.find((a) => a.nodeId === `${n.nodeId}`);
  const stop = sent ? sent.stop : i + 1;
  const done = !!(n.done || sent);
  const skip = n.skipped || n.completionMode === 'SKIPPED';
  const pic = n.picUrl || ((sent || {}).payload || {}).imageUrl;
  return { n, stop, done, name: n.name || '', text: done && (skip ? '已跳过' : answerOf(run, n, stop)), pic: pic && pic.replace(/^http:/, 'https:') };
});
const nameAt = (stops, stop) => (stops.find((s) => s.stop === stop) || { name: '' }).name;
const photos = (run, nodes) => walk(run, nodes).filter((s) => s.pic).map((s) => ({ id: s.pic, name: s.name, photo: s.pic, run: true }));

function bag(base, run, { nodes, chapterId, art }) {
  const stops = walk(run, nodes);
  const mine = run.items.map((i) => {
    const fx = i.stat ? `${nameOf(i.stat, base.names)} +${i.d}` : '纪念品，不能使用';
    return { id: idOf(i), in: i.in, name: i.name, initial: i.name[0], image: i.img, art: i.img ? '' : art(i.name), fx, effectText: fx, content: TIP[i.id],
      from: nameAt(stops, i.stop).slice(0, 8), slotCost: 1, canUse: !!i.stat, canDiscard: true, canClaim: true };
  });
  const own = base.inventoryEnabled ? base : {};
  const notes = [run.clue, run.side && run.side.gift].filter(Boolean);
  const { nodeId, chapterId: here } = run.road;
  const rows = stops.filter((s) => `${s.n.chapterId}` === `${chapterId || here}`).map(({ n, done, stop, name, text }) => {
    const state = done ? 'done' : nodeId === `${n.nodeId}` ? 'now' : 'wait';
    return { id: n.nodeId, state, mark: done ? '✓' : stop, name, text: text || { now: '正在前往', wait: '还没到' }[state] };
  });
  return { ...base,
    names: { ...base.names, hp: nameOf('hp', base.names), luck: nameOf('luck', base.names) },
    valueRows: statRows(run, base.names),
    items: list(base.items).concat(mine.filter(inBag)),
    pendingRows: list(base.pendingRows).concat(mine.filter((i) => !inBag(i))),
    clues: [...photos(run, nodes), ...list(base.clues), ...notes.map((name) => ({ id: name, name, run: true }))],
    capacity: CAP + (own.capacity || 0), used: bagged(run) + (own.used || 0),
    taskRows: rows.length ? rows : null,
    healRow: run.zero.length ? { title: hpLine('{hp}归零', run.zero.map((k) => nameOf(k, base.names)).join('、')), text: '先恢复一下' } : null };
}

// 本局线索
function clueRows(run, nodes, clues) {
  const pet = petOf(run.pet).name;
  const row = (a, t, d) => ({ a: `${a}`, t, d });
  const { gift, title } = run.side || {};
  const stops = walk(run, nodes);
  return [
    ...stops.filter((s) => s.done).map((s) => row(s.stop, s.text, s.name)),
    ...list(clues).filter((c) => !c.run).map((c) => {
      const text = [c, ...list(c.blocks)].map((b) => b.content || b.text).filter(Boolean).join('\n');
      return row(c.name[0], text || c.name, dots((list(c.blocks)[0] || {}).source, text && c.name));
    }),
    ...(run.clue ? [row(pet[1], run.clue, dots(pet, run.start.ok ? '开局' : '路上'))] : []),
    ...(gift ? [row(title[0], gift, title)] : []),
    ...run.gifts.map((g) => row(pet[1], `和${pet}一起`, dots(nameAt(stops, g.stop), g.n && `${g.k === 'hint' ? '提示' : nameOf(g.k)} +${g.n}`))),
  ];
}

// 不是这一局的给 null
function itemAct(run, id, op, names) {
  const it = run.items.find((i) => idOf(i) === id);
  if (!it) return null;
  if (op === 'USE' && run.stat[it.stat] >= run.caps[it.stat]) return { say: hpLine('{hp}已经是满的', nameOf(it.stat, names)) };
  if (op === 'RECEIVE' && bagged(run) >= CAP) return { say: '背包满了，先用掉或丢掉一件' };
  return { name: it.name, payload: { do: { USE: 'use', DISCARD: 'drop', RECEIVE: 'take' }[op], stop: it.stop, ...(it.from && { from: it.from }) } };
}
module.exports = { photos, bag, clueRows, itemAct, nameOf };
