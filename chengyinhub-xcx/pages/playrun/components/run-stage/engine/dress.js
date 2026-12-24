'use strict';
// 子组件的 data 里，要从一局状态和故事页资料（page）拼出来的那几份。接口见各组件的 HOOK.md。
const { sideKit } = require('../../q-shell/contract.js');

const last = (list) => list[list.length - 1] || null;

// 支线的题：题面在 run.side 里，外壳的 sideKit 转成 kit；run 每次回来再过一遍
const side = (run, d) => (d.kit ? d : { ...d, kit: sideKit(run), name: (run.side || {}).title });

function card(run, page) {
  const { ending } = run;
  const echo = run.echo || [];
  return {
    actions: [{ type: 'share', text: '分享' }, { type: 'again', text: '再走一条线' }, { type: 'record', text: '这一趟的记录' }],
    pet: { id: run.pet, mood: ending.version === 'regret' ? 'sad' : 'cheer' },
    ...page.card,
    dice: [run.start, run.mid, run.end].filter(Boolean),
    serial: run.card ? run.card.serial : '',
    date: run.card ? run.card.completedAt : '',
    said: last(echo.filter((e) => e.stop !== 0)),
    sideSaid: last(echo.filter((e) => e.stop === 0)),
    closing: last(ending.lines) || (page.ending || {}).closing || '',
  };
}

// 服务器那一段路叫 paper 的，组件叫 carry
function leg(m) { return m.leg && m.leg.paper && !m.leg.carry ? { ...m, leg: { ...m.leg, carry: m.leg.paper } } : m; }

function dress(part, run, page = {}) {
  const d = part.data;
  if (part.name === 'run-duel') return { ...d, icons: page.icons || {} };
  if (part.name === 'run-points' || part.name === 'run-ball') return { ...d, ...(page.ball && part.name === 'run-ball' ? page.ball : {}) };
  if (part.name === 'q-shell') return d.stop === 0 ? side(run, d) : d;
  if (part.name === 'run-pet-mode') return leg({ ...page.petMode, ...d });
  if (part.name === 'run-pet') return { ...page.petAt, ...d };
  if (part.name === 'story-ending') return { ...page.ending, ...d };
  if (part.name === 'run-card') return { ...card(run, page), ...d };
  return d;
}

module.exports = { dress };
