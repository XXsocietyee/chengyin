'use strict';
// 子组件的 data 里，要从一局状态和故事页资料（page）拼出来的那几份。接口见各组件的 HOOK.md。
const { sideKit } = require('../../q-shell/contract.js');
const { passport, trail } = require('../../run-passport/model.js');
const { petArt } = require('../../../skins/assets-manifest.js');
const { store } = require('../../run-pet/store.js');
const { behind } = require('../../scene-pic/scene.js');

// 支线的题：题面在 run.side 里，外壳的 sideKit 转成 kit；run 每次回来再过一遍
const side = (run, d) => (d.kit ? d : { ...d, kit: sideKit(run), name: (run.side || {}).title });

// 护照翻开那一页底下的入口，看过的再进来才有
const ACTIONS = [{ type: 'share', text: '分享' }, { type: 'again', text: '再走一条线' }, { type: 'record', text: '这一趟的记录' }];

// 宠物模式里的这一段路：立着什么、玩哪个由服务器给（run.leg），还有几米、到没到由故事页给（page.petMode.way：{m, m0, arrived, turn}）。
// 没有米数就当到了：开局以后各站不再要定位，不然东西永远差一步。服务器叫 paper 的，组件叫 carry
function road(run, { way, defaultKind, ...m } = {}) {
  let l = m.leg || run.leg;
  // 合同第 2 节：整条线未配置才省略 leg。显式 null 是留空的站。
  if (defaultKind && m.inStory && !m.over && run.enabled && !('leg' in run) &&
      run.road && !run.road.over && l && l.stop === run.road.now) {
    const { resolveStop } = require('../../run-pet-mode/route-parts.js');
    const scene = resolveStop({ quietStops: run.place?.quiet }, l.stop, defaultKind);
    if (scene) l = { ...l, ...scene, localPart: true };
  }
  if (!l) return run.road && run.road.over ? { ...m, over: true } : m;
  const done = (run.deeds || []).includes(l.stop);
  const have = (run.items || []).some((i) => i.from === 'part' && i.stop === l.stop); // 挖到的已经在背包里：重进、换一台手机都不再挖一遍
  return { ...m, leg: { arrived: !way || way.m == null, ...l, ...(have ? { got: true } : {}), ...(l.paper && !l.carry ? { carry: l.paper } : {}), ...(done ? { got: true, done: true } : {}), ...way } };
}

function dress(part, run, page = {}) {
  const d = part.data;
  if (part.name === 'run-duel') return { ...d, icons: page.icons || {} };
  if (part.name === 'run-points') {
    const hp = String(page.hpName || run.hpName || '').trim();
    return { hpName: !hp || hp === '生命值' ? '生命' : hp, ...d };
  }
  if (part.name === 'run-feel') return { ...d, hpName: page.hpName || '' };
  if (part.name === 'run-ball') return { ...d, hpName: page.hpName || '', ...page.ball };
  if (part.name === 'q-shell') return d.stop === 0 ? side(run, d) : d;
  if (part.name === 'run-pet-mode') return { ...road(run, page.petMode), ...d };
  if (part.name === 'run-pet') return { ...page.petAt, ...d };
  if (part.name === 'story-ending') return { ...page.ending, ...d };
  if (part.name === 'run-map') return { ...trail((page.passport || {}).play, (u) => { const a = petArt(run.pet, u); return { ...a, url: store.path(a.url) || a.url }; }), map: (page.passport || {}).map || null, film: (page.passport || {}).film || null, far: behind(page.look, page.pal), ...d };
  if (part.name === 'run-passport') {
    const { play, lastLine, ticket, road, replay, actions = replay === false ? ACTIONS.filter((a) => a.type !== 'again') : ACTIONS } = page.passport || {};
    const closing = !d.open && run && run.phase === 'DONE' && run.end && run.end.final === true && lastLine;
    const summary = play && play.ending;
    const ending = closing && closing !== summary ? [closing, summary].filter(Boolean).join(' ') : summary;
    const trip = passport(run, { ...play, ending, open: !!d.open });
    return { trips: trip ? [trip] : [], ticket, ...(road ? { road } : {}), actions, ...d };
  }
  return d;
}

module.exports = { dress };
