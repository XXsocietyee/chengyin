'use strict';
const resume = require('./story-resume.js');
const { pickupSurprise, countsOf } = require('./theme-backpack.js');

const idOf = x => String(x && x.id != null ? x.id : '').trim();
function scope(p) {
  if (p._playDisposed || p.data.carol || p.data.isPreview || p.data.isMock || p._chapterReadCursor) return null;
  const s = p._runSessionScope();
  if (!s.memberId || !s.topicId || !s.routeSessionId) return null;
  return { key: JSON.stringify([s.memberId, s.topicId, s.activityId, s.routeSessionId]), s };
}

// 只存展示字段。服务端背包和待领取始终优先，故事小物没有使用、交易或丢弃权限。
function display(x) {
  const id = idOf(x);
  if (!id || typeof x.name !== 'string' || !x.name.trim() || (x.kind && x.kind !== 'ITEM')) return null;
  return { id, kind: 'ITEM', name: x.name, initial: String(x.name).slice(0, 1), quantity: 1,
    image: x.image || '', art: x.art || '', effectText: x.content || x.effectText || '', storyLocal: true };
}
function project(p, bag) {
  const run = scope(p);
  if (!bag || !Array.isArray(bag.items) || p.data.carol) return bag;
  const own = run && p._findKey === run.key;
  const items = bag.items.filter(x => !x.storyLocal);
  const ids = new Set(items.concat(bag.pendingRows || []).map(idOf));
  const reserved = midId(p, run);
  for (const x of own ? p._storyFinds : []) {
    if (x.id === reserved) continue;
    if (!ids.has(x.id)) { items.push(x); ids.add(x.id); }
  }
  const out = { ...bag, items };
  return { ...out, counts: countsOf(out) };
}
function restore(p, run) {
  if (p._findKey === run.key) return;
  const saved = resume.read(run.s)['finds:' + run.s.topicId];
  const f = saved && saved.key === run.key ? saved : {};
  p._storyFinds = Array.isArray(f.items) ? f.items.map(display).filter(Boolean) : [];
  const ids = Array.isArray(f.ids) ? f.ids.map(String) : [];
  if (p._findKey) p._roadPickupState = null;
  else ids.push(...(p._storyPickedIds || []));
  const road = p._roadPickupState || {};
  p._storyPickedIds = Array.from(new Set(ids.concat(road.storyPickedIds || []).map(String)));
  p._roadPickupState = { ...road, storyPickedIds: p._storyPickedIds };
  p._findKey = run.key;
}
function save(p, run) {
  if ((scope(p) || {}).key !== run.key || p._findKey !== run.key) return;
  const ids = p._roadPickupState.storyPickedIds;
  resume.patch(run.s, { ['finds:' + run.s.topicId]: { key: run.key, ids, items: p._storyFinds } });
}
function find(p, run, item, local) {
  if ((scope(p) || {}).key !== run.key || p._findKey !== run.key) return;
  const x = display(item);
  if (!x || item.from === 'mid' || x.id === midId(p, run)) return;
  const road = p._roadPickupState, bag = p.data.themeBag;
  const ids = new Set((road.storyPickedIds || []).map(String).concat((road.bag || []).map(idOf), idOf(road.carrying)));
  if ((bag.pendingRows || []).some(y => idOf(y) === x.id)) return;
  if (local && (bag.items || []).some(y => idOf(y) === x.id)) return;
  const hit = pickupSurprise(x, { pickedIds: ids, apengName: '阿蓬' });
  if (!hit) return;
  p._storyPickedIds = (road.storyPickedIds || []).concat(x.id);
  p._roadPickupState = { ...road, storyPickedIds: p._storyPickedIds };
  if (local) { p._storyFinds.push(x); p.setData({ themeBag: project(p, bag) }); }
  save(p, run);
  const app = typeof getApp === 'function' && getApp();
  const face = app && app.globalData && app.globalData.userInfo && app.globalData.userInfo.avatar;
  return { kind: 'find', item: x, name: hit.foundByName, pet: hit.foundBy === 'apeng',
    face: hit.foundBy === 'player' && face && app.getImgUrl ? app.getImgUrl(face) : '' };
}
// 失手物品以本局原始 id 去重。背包显示用的 run:站号mid 不能当作物品 id。
function midId(p, bound) {
  const run = p._bagRun && p._bagRun.run;
  if (!bound || !run || !run.enabled || String(run.sessionId) !== String(bound.s.routeSessionId)) return '';
  const gift = run.lostItem || (run.items || []).find(x => x.from === 'mid');
  return gift && gift.from === 'mid' ? idOf(gift) : '';
}

// 只从已读到失手故事末尾的回调进入。沿用原有命令、回读和重试，不在本地入包。
function takeLost(p, run) {
  const bound = scope(p), id = midId(p, bound);
  if (!id || p._bagRun.run !== run || !p._isPlayAccountCurrent() || (p._inventory && !p._inventory.current()) ||
      p._bagRun.owner !== JSON.stringify([p._playOwner, (p._playLoginContext || {}).generation,
        String(bound.s.topicId), String(bound.s.activityId || 0), String(run.sessionId)]) ||
      !p.data.chapterFull || p._themeHidden || !run.mid || !run.mid.final || run.mid.ok !== false ||
      run.lostSceneSeen !== false || !Array.isArray(run.lostLines) || !run.lostLines.length) return false;
  const gift = run.lostItem;
  if (!gift || gift.in === 'bag' || !Number.isSafeInteger(gift.stop) || gift.stop < 0 ||
      (run.items || []).some(x => x.from === 'mid' && x.stop === gift.stop)) return false;
  if (p._dice ? !p._diceStage : !p._plain || p._plain.run !== run || p._plain.busy || p._plain.missing) return false;
  const claim = JSON.stringify([bound.key, gift.stop, id]);
  if (p._midClaim === claim) return false;
  p._midClaim = claim;
  p.onDiceAct({ detail: { type: 'item', payload: { do: 'take', from: 'mid', stop: gift.stop } } });
  return true;
}

function road(p, event, advance) {
  const bound = scope(p);
  if (!bound) return null;
  restore(p, bound);
  const state = p._roadPickupState;
  const arriving = event.type === 'arrive';
  const id = idOf(arriving ? state.carrying : event.item);
  if (id && id === midId(p, bound)) {
    if (arriving) p._roadPickupState = { ...state, carrying: null };
    return null;
  }
  const next = p._roadPickupState = advance(state, event);
  if (arriving && next.badgeDelta) save(p, bound);
  return next;
}
module.exports = { scope, restore, project, find, save, takeLost, road };
