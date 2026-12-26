'use strict';
// 只给发布试玩。站点内容和 DiceRunEngine.leg 一致，问到对应句子才显示物品。
const NAME = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' };
function leg(rules, stop) {
  const source = (rules.petStops || {})[stop];
  if (!source || (rules.quietStops || []).includes(stop)) return null;
  const out = { ...JSON.parse(JSON.stringify(source)), stop };
  if (rules.petPaper) out.paper = rules.petPaper;
  if (out.ask && Array.isArray(out.ask.items)) out.ask.items.forEach(row => { if (row) delete row.give; });
  return out;
}

function start(rules, stop, pet, name) {
  const current = leg(rules, stop);
  if (!current || !current.play) return null;
  const data = { leg: { ...current, arrived: true, m: 0, m0: 400, carry: current.paper || 'card' } };
  return {
    data: JSON.parse(JSON.stringify(data).split('{pet}').join(name)),
    run: { enabled: true, pet, road: { now: stop, over: false }, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [], items: [] },
  };
}

function act(rules, preview, detail, name) {
  const { type, payload } = detail, { run, data } = preview, stop = data.leg.stop;
  if (!payload || payload.stop !== stop) return preview;
  if (type === 'pet.take' && !data.leg.got) {
    return { run, data: { ...data, leg: { ...data.leg, got: true } } };
  }
  if (type === 'pet.ask' && !run.items.length && data.leg.play === 'ask') {
    const item = rules.petStops[stop].ask.items[payload.i];
    if (item && item.give && item.give.name) {
      const g = item.give;
      return { data, run: { ...run, items: [{ stat: null, d: 0, ...g, stop, name: g.name.split('{pet}').join(name), from: 'ask', in: 'bag' }] } };
    }
  }
  if (type === 'pet.play' && payload.win && !run.deeds.length) {
    return { data, run: { ...run, stat: { ...run.stat, luck: run.stat.luck + 1 }, deeds: [stop], gifts: [{ stop, k: 'luck', n: 1 }] } };
  }
  return preview;
}

module.exports = { NAME, leg, start, act };
