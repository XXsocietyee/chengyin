'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const cast = require('../../pages/play/utils/cast-play.js');
const moments = require('../../pages/play/utils/cast-moments.js');
const pickup = require('../../pages/play/utils/story-pickup.js');
const { roadPickupState } = require('../../pages/play/utils/dice-upgrades.js');
const { chapterItems } = require('../../pages/play/utils/story-continuous.js');
const print = require('../../pages/play/utils/story-print.js');
const look = require('../../pages/play/utils/play-look.js');

function reader(t, on) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const saved = new Map();
  global.wx = { nextTick: fn => fn(), getStorageSync: k => saved.get(k), setStorageSync: (k, v) => saved.set(k, v) };
  t.after(() => { delete global.wx; });
  const scope = { topicId: 8, memberId: 1, routeSessionId: 2 };
  const p = {
    ...cast.methods(), ...moments.methods(), _runSessionScope: () => scope,
    _boundPlayOwner: () => scope.memberId, _routeState: { sessionId: scope.routeSessionId },
    data: { dice: { on }, lookClass: 'look--paper', topicId: scope.topicId, chapter: { id: 3 }, reducedMotion: true },
    setData(patch, done) {
      for (const [path, value] of Object.entries(patch)) {
        const keys = path.split('.'), last = keys.pop();
        keys.reduce((obj, k) => obj[k], this.data)[last] = value;
      }
      if (done) done();
    },
    createIntersectionObserver() {
      return { relativeTo() { return this; }, observe(_, fn) { p.see = fn; }, disconnect() {} };
    },
  };
  p._castSet(cast.normalizeCast({ enabled: true, cast: Array.from({ length: 7 }, (_, i) => ({ id: String(i), name: String(i) })) }));
  p.data.chapterFull = true;
  p._beginStoryMoments(false);
  return p;
}

function queue(p, speakers) {
  const rows = [{ kind: 'text', text: String(p.data.chapter.id) }];
  const replies = speakers.map(String);
  speakers.forEach(i => p._castBlock({ type: 'line', key: String(i), speaker: String(i), content: String(i), replies }, rows, {}));
  assert.equal(p._castParas(rows).length, 1);
  assert.equal(p._castDialogueLog.length, 0);
  return { id: 'chapter-block-0', intersectionRatio: 1 };
}

for (const on of [false, true]) test('G01–G06 入屏、直达、仅回复一次、下一条飞入 ' + on, t => {
  const p = reader(t, on), d = p.data;
  assert.equal(d.cast.cards.length, 6);
  assert.ok(d.cast.cards.every(c => c.blurred && !c.face.url));
  const row = queue(p, [1, 2]);
  p.see({ ...row, intersectionRatio: 0 });
  assert.ok(!d.storyCue);
  p.see(row);
  assert.equal(d.storyCue.kind, 'notice');
  assert.equal(d.castUnread, 0);
  p.onStoryCue({ detail: { id: d.storyCue.id } });
  const card = d.cast.card;
  assert.ok(card.log);
  assert.equal(card.conversations[0].items[0].precedingLine, String(d.chapter.id));
  const { id, replies } = card.ask;
  assert.ok(p.saveCastPlayerReply({ id, text: replies[1] }));
  assert.equal(p.saveCastPlayerReply({ id, text: replies[0] }), false);
  assert.equal(card.conversations[0].items.length, 1);
  assert.equal(card.conversations[0].items[0].playerReply, replies[1]);
  p.closeCastCard();
  assert.ok(!card.show);
  assert.equal(d.storyCue.castId, '2');
  t.mock.timers.tick(3600);
  assert.ok(d.storyCue.go);
  assert.equal(d.lookClass, 'look--paper');
  assert.equal(d.castUnread, 0);
  t.mock.timers.tick(1);
  assert.equal(d.castUnread, 1);
  assert.equal(d.storyCue, null);
  assert.equal(d.lookClass, 'look--paper has-cast-unread');
  p.openCastCardById({ currentTarget: { dataset: { id: d.cast.cards[2].id } } });
  p.openCastLog();
  assert.equal(d.castUnread, 0);
  assert.equal(d.lookClass, 'look--paper');
  p._endStoryMoments();
});

test('G02 未读沿用角色红点，切换外观不重复，颂歌不变', () => {
  const css = require('node:fs').readFileSync(require.resolve('../../pages/play/cast-play.wxss'), 'utf8');
  assert.match(css, /\.has-cast-unread \.fx-story__act \.pbag-n, \.pb-cast__dot\{ background:#f0392b; color:#fff;/);
  const look = 'look--cyber look-dice';
  const unread = cast.badgeLook(look, 1, false);
  assert.equal(cast.badgeLook(unread, 2, false), unread);
  assert.equal(cast.badgeLook(unread, 1, true), look);
});

test('G02 飞入时换章，保留本局未读并取消旧提示', t => {
  const p = reader(t, true);
  p.data.reducedMotion = false;
  const row = queue(p, [1]);
  p.see(row);
  t.mock.timers.tick(3600);
  assert.ok(p.data.storyCue.go);
  p.data.chapter.id++;
  p._beginStoryMoments(false);
  t.mock.timers.tick(500);
  assert.equal(p.data.storyCue, null);
  assert.equal(p.data.castUnread, 1);
  assert.equal(p.data.storyBounce, false);
  p._endStoryMoments();
});

test('G01/G05 过期观察和回看不解锁，旧章不混入对白', t => {
  const p = reader(t, false), row = queue(p, [1]);
  p.data.chapter.id++;
  p.see(row);
  assert.equal(p._castDialogueLog.length, 0);
  const blocks = ['text', 'line'].map((type, i) => ({ type, content: String(i) }));
  for (const on of [true, false]) {
    const items = chapterItems({ blocks }, [], null, null, false, null, true, on);
    assert.equal(items.length, on ? 1 : 2);
  }
});

test('G07/G08 回包确认后才展示，沿途与正文双向去重', t => {
  const p = reader(t, true), q = p._moments;
  const item = { id: '4', name: '4' };
  p.data.nodes = [{ roadPickup: item }];
  p.data.themeBag = { items: [{ id: 'run:4', storyItemId: item.id }] };
  const dig = () => pickup.road(p, { type: 'dig', item }, roadPickupState);
  assert.equal(dig().carrying, null);
  p.data.themeBag.items = [];
  assert.ok(dig().carrying);
  assert.equal(pickup.road(p, { type: 'tap', id: item.id }, roadPickupState).badgeDelta, 1);
  p._storyItem = () => item;
  assert.ok(!pickup.find(p, q, item.id));
  item.id = '5';
  p.data.chapterParas = [{ kind: 'text' }];
  p._storyItem = () => null;
  p._markStoryMoment({ type: 'storyPickup', item }, p.data.chapterParas);
  p._readStoryMoments({ top: 0, height: 600 }, [{ top: 0, bottom: 10 }]);
  assert.ok(!p.data.storyCue);
  p._storyItem = () => item;
  p._resumeStoryMoments();
  assert.equal(p.data.storyCue.kind, 'find');
  p.onStoryCue({ detail: { id: p.data.storyCue.id } });
  assert.ok(p.data.storyCue.go);
  assert.equal(dig().carrying, null);
  p._endStoryMoments();
  const resumed = {};
  pickup.restore(resumed, q);
  assert.deepEqual(resumed._storyPickedIds, ['4', '5']);
});

test('G11/G12 普通章色、回看切换、逐字保留时序、颂歌原样', t => {
  const p = reader(t, false);
  p._look = { style: 'PAPER', palette: 'DEFAULT' };
  p._diceLook = { laid: () => assert.fail('普通模式调用掷骰背景') };
  const palette = look.methods()._themePalette.call(p, 'BLUE');
  assert.equal(palette, 'BLUE');
  p.data.chapter.atmospherePreset = palette;
  p.data.chapterPrior = [{ id: 1 }];
  p.data.chapterCards = [{ id: 1, atmospherePreset: 'DEFAULT' }];
  p.data.reducedMotion = false;
  p._readStoryMoments({ height: 600 }, []);
  assert.equal(p.data.storyTone, 'atmosphere--blue');
  p.see({ id: 'chapter-over-1', intersectionRatio: 0, boundingClientRect: { top: 400 }, relativeRect: { bottom: 171 } });
  assert.equal(p.data.storyTone, 'atmosphere--default');
  t.mock.timers.tick(34);
  assert.ok(p.data.storyFade.out);
  p.data.chapter.id++;
  p.see({ id: 'chapter-over-1', intersectionRatio: 1 });
  assert.equal(p.data.storyTone, 'atmosphere--default');
  const text = String(p.data.chapter.id) + '。';
  const row = { kind: 'text', text, chars: Array.from(text, (ch, i) => ({ ch, i })) };
  const shown = print.row(row, p.data, true);
  assert.equal(shown.print, text.slice(0, -1));
  assert.equal(shown.chars[1].ch, '');
  assert.equal(shown.chars[1].i, 1);
  assert.equal(row.chars[1].ch, '。');
  p.data.carol = true;
  assert.equal(print.row(row, p.data, true), row);
  p._endStoryMoments();
});

test('选择后的两行答复按原先后写，结局那句不提到前面', () => {
  const { saidParas } = require('../../pages/play/utils/story-continuous.js')
  const run = (s, end) => { const out = []; saidParas(s, '', end, (p) => out.push(p.text)); return out }
  assert.deepEqual(run({ lines: ['有人应声\n进来吧'] }, ['进来吧。']), ['有人应声', '进来吧'])
  assert.deepEqual(run({ lines: ['好，接着走'] }, ['门开了']), ['门开了', '好，接着走'])
  assert.deepEqual(run(null, ['门开了']), ['门开了'])
})
