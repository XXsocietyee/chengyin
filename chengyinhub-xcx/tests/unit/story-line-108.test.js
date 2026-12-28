'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const moments = require('../../pages/play/utils/cast-moments.js');
const bag = require('../../pages/play/utils/theme-backpack.js');

function reader(t, on) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const saved = new Map();
  global.wx = {
    getStorageSync: k => structuredClone(saved.get(k)),
    setStorageSync: (k, v) => saved.set(k, structuredClone(v)),
  };
  t.after(() => { delete global.wx; });
  const scope = { memberId: 1, topicId: 8, activityId: 2, routeSessionId: '3' };
  const req = () => assert.fail('正文不发请求');
  const item = { id: 'i', name: '1', quantity: 1, kind: 'ITEM' };
  const mark = { type: 'storyPickup', item: { id: item.id } };
  return () => {
    const p = {
      ...bag.methods(req), ...moments.methods(req),
      _playOwner: scope.memberId, _routeState: { sessionId: scope.routeSessionId },
      _isPlayAccountCurrent: () => true, _runSessionScope: () => scope,
      data: { topicId: scope.topicId, activityId: scope.activityId, dice: { on }, chapterFull: true,
        chapter: { id: 1, blocks: [mark] }, chapterParas: [{ kind: 'text' }] },
      setData(patch, done) {
        for (const [path, value] of Object.entries(patch)) {
          const keys = path.split('.'), last = keys.pop();
          keys.reduce((o, k) => o[k], this.data)[last] = value;
        }
        if (done) done();
      },
      read() { this._readStoryMoments({ top: 0, height: 600 }, [{ top: 0, bottom: 20 }]); },
    };
    if (on) {
      const view = { status: 'ACTIVE', inventoryEnabled: true, sessionId: scope.routeSessionId, version: 1, contents: [{ ...item }] };
      const inventory = bag.opsKit(req).inventory(p, false, view);
      assert.ok(inventory.accepts(view));
      p._themeRaw = inventory.confirmed = view;
      p.data.themeBag = bag.present(view, []);
    }
    p._beginStoryMoments(false);
    p._markStoryMoment(mark, p.data.chapterParas);
    return p;
  };
}

test('G07 已入包才展示，确认只飞一次，重进同局不重复', t => {
  const open = reader(t, true), p = open();
  p.read();
  const cue = p.data.storyCue;
  assert.equal(cue.kind, 'find');
  const event = { detail: { id: cue.id } };
  p.onStoryCue(event);
  p.onStoryCue(event);
  assert.ok(p.data.storyCue.go);
  t.mock.timers.tick(620);
  assert.equal(p.data.storyCue, null);
  assert.equal(p.data.themeBag.items.length, 1);
  assert.equal(p.data.themeBag.items[0].id, cue.item.id);
  assert.equal(p.data.themeBag.items[0].quantity, 1);
  p._endStoryMoments();
  const next = open();
  next.read();
  assert.ok(!next.data.storyCue);
  assert.deepEqual(next._storyPickedIds, [cue.item.id]);
  next._endStoryMoments();
});

test('G07 弹窗后库存失效，不再飞入或伪造物品', t => {
  const p = reader(t, true)();
  p.read();
  const id = p.data.storyCue.id;
  p._inventory.confirmed = null;
  p.onStoryCue({ detail: { id } });
  assert.equal(p.data.storyCue, null);
  t.mock.timers.tick(620);
  assert.ok(!p.data.storyBounce);
  p._endStoryMoments();
});

test('G07 未确认、待领取或库存为零均不弹出', t => {
  const open = reader(t, true);
  for (const change of [p => { p._inventory.confirmed = null; },
    p => { p._themeRaw.contents[0].pending = true; },
    p => { p._themeRaw.contents[0].quantity = 0; }]) {
    const p = open();
    change(p);
    p.read();
    assert.ok(!p.data.storyCue);
    assert.deepEqual(p._storyPickedIds, []);
    p._endStoryMoments();
  }
});

test('G11 普通主题换章只走章色过渡，不读骰局物品', t => {
  const p = reader(t, false)();
  p._look = { style: 'PAPER', palette: 'DEFAULT' };
  p._storyItem = () => assert.fail('普通主题不读骰局物品');
  p._diceLook = { laid: () => assert.fail('普通主题不取掷骰背景') };
  p.data.chapter.atmospherePreset = 'BLUE';
  p.read();
  assert.equal(p.data.storyTone, 'atmosphere--blue');
  p.data.chapter = { id: 2, atmospherePreset: 'RED' };
  p._beginStoryMoments(false);
  p.read();
  assert.equal(p.data.storyTone, 'atmosphere--red');
  assert.equal(p.data.storyFade.out, false);
  t.mock.timers.tick(34);
  assert.ok(p.data.storyFade.out);
  t.mock.timers.tick(1300);
  assert.equal(p.data.storyFade, null);
  p._endStoryMoments();
});
