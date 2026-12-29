'use strict';
const resume = require('./story-resume.js');
const { isCarol } = require('../../../utils/xmas-gate.js');

function idOf(x) {
  const id = x && x.id;
  return typeof id === 'string' ? id.trim() : Number.isSafeInteger(id) ? String(id) : '';
}
function scope(p) {
  const d = p.data;
  if (p._playDisposed || d.carol || isCarol(d.topicId) || d.isPreview || d.isMock ||
      d.diceReview || p._chapterReadCursor || !p._runSessionScope || (p._isPlayAccountCurrent && !p._isPlayAccountCurrent())) return null;
  const s = p._runSessionScope();
  if (!s.memberId || !s.topicId || !s.routeSessionId) return null;
  return { key: JSON.stringify([s.memberId, s.topicId, s.activityId, s.routeSessionId]), s };
}

const marked = b => b && (b.type === 'storyPickup' || b.storyPickup || b.pickupSurprise || b.source === 'story_pickup');
function inChapter(p, id) {
  return !!id && ((p.data.chapter || {}).blocks || []).some(b => marked(b) && idOf(b.item || b) === id);
}

// 面板的操作编号仍是 run:站号来源。另用原始编号把故事提示和服务端物品对齐。
const rowId = x => 'run:' + x.stop + (x.from || '');
function project(p, bag) {
  const run = p._bagRun.run;
  const rows = new Map((run.items || []).map(x => [rowId(x), x]));
  const items = (bag.items || []).map(row => {
    const raw = rows.get(row.id) || row;
    if (raw.from === 'mid') return { ...row, lostGift: true };
    const id = idOf(raw);
    return marked(raw) || inChapter(p, id) ? { ...row, storyPickup: true, storyItemId: id } : row;
  });
  return { ...bag, items };
}
function restore(p, run) {
  if (p._findKey === run.key) return;
  const saved = resume.read(run.s)['finds:' + run.s.topicId];
  // 旧版缓存里的名称和图片不能重建库存，只恢复这一局已经提示过的编号。
  const ids = saved && saved.key === run.key && Array.isArray(saved.ids) ? saved.ids.map(String) : [];
  p._storyPickedIds = ids;
  p._roadPickupState = { storyPickedIds: ids };
  p._findKey = run.key;
}
function save(p, run, ids) {
  p._storyPickedIds = ids;
  p._roadPickupState.storyPickedIds = ids;
  resume.patch(run.s, { ['finds:' + run.s.topicId]: { key: run.key, ids } });
}

function reserved(p, id) {
  const run = p._bagRun && p._bagRun.run;
  return run && (idOf(run.lostItem) === id || (run.items || []).some(x => x.from === 'mid' && idOf(x) === id));
}

// 标记只指定编号。物品必须已由本局回包确认入包，不能用正文、缓存或待领取行补发。
function confirmed(p, id) {
  if (!id || reserved(p, id) || !p._storyItem) return null;
  return p._storyItem(id);
}
function find(p, run, id) {
  const road = p._roadPickupState;
  if (p._findKey !== run.key || (scope(p) || {}).key !== run.key || road.storyPickedIds.includes(id)) return;
  const x = confirmed(p, id);
  if (!x || typeof x.name !== 'string' || !x.name.trim()) return;
  save(p, run, road.storyPickedIds.concat(id));
  const app = typeof getApp === 'function' && getApp();
  const face = app && app.globalData && app.globalData.userInfo && app.globalData.userInfo.avatar;
  const dice = p.data.dice || {};
  const who = p._bagRun?.run.pet || dice.who || dice.pet;
  const name = p._diceKit?.petKit?.pets?.PETS?.[who]?.name || dice.name;
  const pet = Math.random() >= 0.5 && !!name;
  const item = { id, name: x.name, initial: x.name[0], image: x.img || x.image || '', art: x.art || '',
    effectText: x.content || x.effectText || '' };
  return { kind: 'find', item, name: pet ? name : '你', pet,
    face: !pet && face && app.getImgUrl ? app.getImgUrl(face) : '' };
}

function road(p, event, advance) {
  const bound = p.data.dice && p.data.dice.on && scope(p);
  if (!bound) return advance({}, null);
  restore(p, bound);
  const state = p._roadPickupState, bag = p.data.themeBag || {};
  const dig = event.type === 'dig', item = dig ? event.item : state.carrying;
  const id = idOf(item);
  const node = (p.data.nodes || []).find(n => id && idOf(n.roadPickup || n.pickupItem) === id);
  const source = node && (node.roadPickup || node.pickupItem);
  const rows = (bag.items || []).concat(bag.pendingRows || []);
  const run = p._bagRun && p._bagRun.run;
  if (!source || (dig && source !== item) || source.name !== item.name || item.from === 'mid' || reserved(p, id) ||
      rows.some(x => idOf(x) === id || x.storyItemId === id) || (run && (run.items || []).some(x => idOf(x) === id))) {
    return p._roadPickupState = advance({ ...state, carrying: null }, null);
  }
  const next = p._roadPickupState = advance(state, dig ? { type: 'dig', item: {
    id, name: source.name, img: source.img || source.image || '',
  } } : event);
  if (next.badgeDelta) save(p, bound, next.storyPickedIds);
  return next;
}
module.exports = { scope, restore, project, find, road, marked, inChapter, idOf, rowId, confirmed };
