'use strict';
// 子组件的 data 里，要从一局状态和故事页资料（page）拼出来的那几份。接口见各组件的 HOOK.md。
const { sideKit } = require('../../q-shell/contract.js');
const { passport, trail } = require('../../run-passport/model.js');
const { petArt } = require('../../../skins/assets-manifest.js');
const { store } = require('../../run-pet/store.js');

const last = (list) => list[list.length - 1] || null;

// 支线的题：题面在 run.side 里，外壳的 sideKit 转成 kit；run 每次回来再过一遍
const side = (run, d) => (d.kit ? d : { ...d, kit: sideKit(run), name: (run.side || {}).title });

function card(run, page) {
  const { ending } = run;
  const echo = run.echo || [];
  return {
    actions: [{ type: 'share', text: '分享' }, { type: 'again', text: '再走一条线' }, { type: 'record', text: '这一趟的记录' }],
    ...page.card,
    dice: [run.start, run.mid, run.end].filter(Boolean),
    serial: run.card ? run.card.serial : '',
    date: run.card ? run.card.completedAt : '',
    said: last(echo.filter((e) => e.stop !== 0)),
    sideSaid: last(echo.filter((e) => e.stop === 0)),
    closing: last(ending.lines) || (page.ending || {}).closing || '',
  };
}

// 宠物模式里的这一段路：立着什么、玩哪个由服务器给（run.leg），还有几米、到没到由故事页给（page.petMode.way：{m, m0, arrived, turn}）。
// 没有米数就当到了：开局以后各站不再要定位，不然东西永远差一步。服务器叫 paper 的，组件叫 carry
function road(run, { way, ...m } = {}) {
  const l = m.leg || run.leg;
  if (!l) return run.road && run.road.over ? { ...m, over: true } : m;
  const done = (run.deeds || []).includes(l.stop);
  return { ...m, leg: { arrived: !way || way.m == null, ...l, ...(l.paper && !l.carry ? { carry: l.paper } : {}), ...(done ? { got: true, done: true } : {}), ...way } };
}

function dress(part, run, page = {}) {
  const d = part.data;
  if (part.name === 'run-duel') return { ...d, icons: page.icons || {} };
  if (part.name === 'run-points' || part.name === 'run-ball') return { ...d, ...(page.ball && part.name === 'run-ball' ? page.ball : {}) };
  if (part.name === 'q-shell') return d.stop === 0 ? side(run, d) : d;
  if (part.name === 'run-pet-mode') return { ...road(run, page.petMode), ...d };
  if (part.name === 'run-pet') return { ...page.petAt, ...d };
  if (part.name === 'story-ending') return { ...page.ending, ...d };
  if (part.name === 'run-card') return { ...card(run, page), ...d };
  if (part.name === 'run-map') return { ...trail((page.passport || {}).play, (u) => { const a = petArt(run.pet, u); return { ...a, url: store.path(a.url) || a.url }; }), map: (page.passport || {}).map || null, ...d };
  if (part.name === 'run-passport') { const { play, ticket } = page.passport || {}, trip = passport(run, play); return { trips: trip ? [trip] : [], ticket, ...d }; }
  return d;
}

module.exports = { dress };
