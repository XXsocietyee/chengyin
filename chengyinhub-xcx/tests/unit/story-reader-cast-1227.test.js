'use strict';
require('../helpers/loaded-acts.js');
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const storage = {};
global.wx = global.wx || {};
Object.assign(global.wx, {
  getStorageSync: (k) => storage[k],
  setStorageSync: (k, v) => { storage[k] = v; },
  showToast: () => {},
});

const bag = require('../../pages/play/utils/theme-backpack.js');
const cast = require('../../pages/play/utils/cast-play.js');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const RAW = {
  enabled: true,
  cast: [
    { id: 'c_a', name: '林雾', identity: '灯塔看守', color: '#3D8BFD', glyph: '雾', avatarUrl: 'https://example.com/a.png',
      clues: [{ text: '她怕黑', chapterId: null }] },
    { id: 'c_b', name: '老周', identity: '夜航船夫', color: '#2FB57A' },
  ],
};
const cfg = cast.normalizeCast(RAW);

test('proto-bag 模板与 theme-backpack: 含第 4 页签角色、未读红点与 slot="cast"', () => {
  const pbWxml = read('pages/playkit/components/proto-bag/index.wxml');
  assert.match(pbWxml, /pb-tab__dot/);
  assert.match(pbWxml, /item\.unread/);
  assert.match(pbWxml, /slot name="cast"/);
  assert.match(pbWxml, /tabs\[tabIndex\]\.key !== 'cast'/);

  const tbWxml = read('pages/play/theme-backpack.wxml');
  assert.match(tbWxml, /slot="cast"/);
  assert.match(tbWxml, /cast\.cards/);

  // 2026-12-27 第三批 #1: 默认严格保持 3 个页签(圣诞/无角色主题不变),有角色且非圣诞时才动态追加「角色」
  assert.deepEqual(bag.data.themeBagTabs.map((t) => t.key), ['items', 'clues', 'game']);

  const hasCast = { on: true, cards: [{ id: 'c1', name: '阿宁' }] };
  const withUnread = bag.bagTabsFor(bag.data.themeBagTabs, { castUnread: 2, cast: hasCast });
  assert.equal(withUnread.length, 4);
  assert.equal(withUnread[3].key, 'cast');
  assert.equal(withUnread[3].label, '角色');
  assert.equal(withUnread[3].unread, true);
  assert.equal(bag.bagTabsFor(bag.data.themeBagTabs, { isCarol: true, castUnread: 2, cast: hasCast }).length, 3);
  assert.equal(bag.bagTabsFor(bag.data.themeBagTabs, { castUnread: 2 }).length, 3);
});

test('openThemeBackpack: castUnread > 0 时默认打开角色页签，圣诞颂歌保持原样', () => {
  function mkPage(extra) {
    const p = Object.assign({
      data: {
        themeBag: Object.assign({}, bag.data.themeBag),
        themeBackpackOpen: false,
        themeBackpackTab: 'items',
        castUnread: 0,
        carol: false,
        isMock: true,
      },
      setData(patch) { Object.assign(this.data, patch); },
      refreshThemeBackpack() { return Promise.resolve(true); },
    }, bag.methods(() => Promise.resolve({})), extra || {});
    return p;
  }

  const p1 = mkPage({ data: Object.assign({}, mkPage().data, { castUnread: 1, cast: { on: true, cards: [{ id: 'c1', name: '阿宁' }] } }) });
  p1.openThemeBackpack();
  assert.equal(p1.data.themeBackpackTab, 'cast');

  const p2 = mkPage({ data: Object.assign({}, mkPage().data, { castUnread: 0 }) });
  p2.openThemeBackpack();
  assert.equal(p2.data.themeBackpackTab, 'items');

  const carol = mkPage({ data: Object.assign({}, mkPage().data, { castUnread: 3, carol: true }) });
  carol.openThemeBackpack();
  assert.equal(carol.data.themeBackpackTab, 'items');
});

test('pickupSurprise: 随机归于玩家或阿鹏并写入背包，不改原数组，圣诞颂歌跳过', () => {
  const base = { items: [{ id: 'old', name: '车票' }], clues: [], pendingRows: [], actionRows: [], planRows: [], planMaterials: [], tradeTargets: [], tradeRows: [] };

  const pPick = bag.pickupSurprise({ id: 's1', name: '旧钥匙' }, { rng: () => 0.1, bag: base });
  assert.equal(pPick.foundBy, 'player');
  assert.equal(pPick.foundByName, '你');
  assert.equal(pPick.surpriseLine, '你捡到了「旧钥匙」');
  assert.equal(pPick.bag.items.length, 2);
  assert.equal(base.items.length, 1);

  const aPick = bag.pickupSurprise({ id: 's2', name: '松果' }, { rng: () => 0.8, bag: base });
  assert.equal(aPick.foundBy, 'apeng');
  assert.equal(aPick.foundByName, '阿鹏');
  assert.equal(aPick.surpriseLine, '阿鹏捡到了「松果」');
  assert.equal(aPick.bag.items.length, 2);

  const dup = bag.pickupSurprise({ id: 'old', name: '车票' }, { rng: () => 0.2, bag: base });
  assert.equal(dup.bag.items.length, 1);

  assert.equal(bag.pickupSurprise({ id: 's3', name: '铃铛' }, { isCarol: true, bag: base }), null);
});

test('rosterCards 与 cardView: 未遇见前匿名/模糊，遇见后只用已有 cast-config 字段', () => {
  const cards = cast.rosterCards(cfg, ['c_a'], { unreadIds: ['c_a'] });
  assert.equal(cards.length, 2);
  assert.equal(cards[0].met, true);
  assert.equal(cards[0].blurred, false);
  assert.equal(cards[0].displayName, '林雾');
  assert.equal(cards[0].displayIdentity, '灯塔看守');
  assert.equal(cards[0].displayInitial, '雾');
  assert.equal(cards[0].unread, true);

  assert.equal(cards[1].met, false);
  assert.equal(cards[1].blurred, true);
  assert.equal(cards[1].displayName, '？？？');
  assert.equal(cards[1].displayIdentity, '尚未遇见');
  assert.equal(cards[1].displayInitial, '?');
  assert.equal(cards[1].face.url, '');
  assert.equal(cards[1].unread, false);

  const unmetCard = cast.cardView(cfg, 'c_b', { met: false, trust: { c_b: 3 } });
  assert.equal(unmetCard.met, false);
  assert.equal(unmetCard.blurred, true);
  assert.equal(unmetCard.name, '？？？');
  assert.equal(unmetCard.clues.open.length, 0);

  assert.deepEqual(cast.rosterCards(cfg, ['c_a'], { isCarol: true }), []);
});

test('chapterConversations 与 recordPlayerReply: 按章分组仅含已读前置行，仅记玩家回复无角色回复', () => {
  const entries = [
    { id: 'e1', chapterId: 1, chapterName: '第一章', castId: 'c_a', speakerName: '林雾', text: '别关灯。', storyLine: '雨打在窗上。', read: true },
    { id: 'e2', chapterId: 1, chapterName: '第一章', castId: 'c_a', speakerName: '林雾', text: '你听见了吗？', storyLine: '未来未读内容', read: false },
    { id: 'e3', chapterId: 2, chapterName: '第二章', castId: 'c_b', speakerName: '老周', text: '船快到了。', storyLine: '雾散了一些。', read: true },
  ];

  const groups = cast.chapterConversations(entries);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].chapterName, '第一章');
  assert.equal(groups[0].items[0].precedingLine, '雨打在窗上。');
  assert.equal(groups[0].items[1].precedingLine, '');
  assert.equal(groups[1].chapterName, '第二章');
  assert.equal(groups[1].items[0].precedingLine, '雾散了一些。');

  const updated = cast.recordPlayerReply(entries, 'e1', '  好，我留着。  ', { at: 100 });
  assert.equal(updated[0].playerReply, '好，我留着。');
  assert.equal(updated[0].characterReply, undefined);
  assert.equal(updated.length, entries.length);
  assert.equal(entries[0].playerReply, undefined);

  assert.equal(cast.recordPlayerReply(entries, 'e1', '   '), entries);
  assert.equal(cast.recordPlayerReply(entries, 'e1', '你好', { isCarol: true }), entries);
  assert.deepEqual(cast.chapterConversations(entries, { isCarol: true }), []);

  const wxml = read('pages/play/cast-play.wxml');
  assert.match(wxml, /casttoast/);
  assert.match(wxml, /is-blurred/);
  assert.match(wxml, /cast\.card\.conversations/);
  assert.ok(!/characterReply/.test(wxml));
});

test('dialogue toast queue: FIFO 队列、去重与圣诞颂歌保护', () => {
  let q = cast.createToastQueue();
  assert.equal(q.active, null);
  assert.deepEqual(q.queue, []);

  q = cast.enqueueDialogueToast(q, { id: 't1', speaker: '林雾', text: '第一句' }, { at: 1 });
  q = cast.enqueueDialogueToast(q, { id: 't1', speaker: '林雾', text: '重复' }, { at: 2 });
  q = cast.enqueueDialogueToast(q, { id: 't2', speaker: '老周', text: '第二句' }, { at: 3 });
  assert.equal(q.active.id, 't1');
  assert.equal(q.queue.length, 1);
  assert.equal(q.queue[0].id, 't2');

  q = cast.enqueueDialogueToast(q, { id: 't3', speaker: '林雾', text: '跳过' }, { isCarol: true });
  assert.equal(q.queue.length, 1);

  q = cast.advanceDialogueToast(q);
  assert.equal(q.active.id, 't2');
  assert.equal(q.queue.length, 0);

  q = cast.advanceDialogueToast(q);
  assert.equal(q.active, null);
  assert.equal(q.queue.length, 0);
});

test('pages/play 接线: 暴露对话提示/回复/角色卡/拾取惊喜钩子且 Carol 受保护', () => {
  const playJs = read('pages/play/index.js');
  assert.match(playJs, /\.\.\.castPlay\.methods\(req\)/);
  assert.match(playJs, /\.\.\.themeBackpack\.methods\(req\)/);
  assert.match(playJs, /\.\.\.castPlay\.data/);
  assert.match(playJs, /\.\.\.themeBackpack\.data/);
  assert.match(playJs, /enqueueDialogueToast\s*\(/);
  assert.match(playJs, /advanceDialogueToast\s*\(/);
  assert.match(playJs, /if\s*\(\s*this\.data\.carol\b[^)]*castPlay|enqueueDialogueToast\s*\([\s\S]{0,120}this\.data\.carol/);
  assert.match(playJs, /advanceDialogueToast\s*\([\s\S]{0,120}this\.data\.carol/);

  const playWxml = read('pages/play/index.wxml');
  assert.match(playWxml, /<include src="cast-play\.wxml"\s*\/>/);
  assert.match(playWxml, /wx:if="\{\{!carol && pickupSurprise && pickupSurprise\.surpriseLine\}\}"/);

  const castApi = cast.methods(() => Promise.resolve({}));
  assert.equal(typeof castApi.openCastCardById, 'function');
  assert.equal(typeof castApi.saveCastPlayerReply, 'function');

  const bagApi = bag.methods(() => Promise.resolve({}));
  assert.equal(typeof bagApi.addPickupSurprise, 'function');
});

test('G 角色档案字段映射(仅用现有 cast-config 字段)与顶部 toast 点击跳转', () => {
  const gatedCfg = cast.normalizeCast({
    enabled: true,
    cast: [
      {
        id: 'c_g', name: '沈潮', identity: '摆渡人', color: '#3D8BFD',
        clues: [
          { text: '常年戴旧手套', chapterId: null },
          { text: '不爱提旧码头', chapterId: '' },
          { text: '船底藏着铜铃', chapterId: 12 },
        ],
      },
    ],
  });

  const before = cast.cardView(gatedCfg, 'c_g', { met: true, reached: [10] });
  assert.equal(before.occupationLabel, '摆渡人');
  assert.deepEqual(before.bioClues, ['常年戴旧手套', '不爱提旧码头']);
  assert.equal(before.gender, '');
  assert.deepEqual(before.clues.open, ['常年戴旧手套', '不爱提旧码头']);
  assert.equal(before.clues.locked, 1);

  const after = cast.cardView(gatedCfg, 'c_g', { met: true, reached: [12] });
  assert.deepEqual(after.bioClues, ['常年戴旧手套', '不爱提旧码头']);
  assert.deepEqual(after.clues.open, ['常年戴旧手套', '不爱提旧码头', '船底藏着铜铃']);
  assert.equal(after.clues.locked, 0);

  const unmet = cast.cardView(gatedCfg, 'c_g', { met: false, reached: [12] });
  assert.equal(unmet.occupationLabel, '');
  assert.deepEqual(unmet.bioClues, []);
  assert.equal(unmet.gender, '');

  const wxml = read('pages/play/cast-play.wxml');
  assert.match(wxml, /cast\.card\.occupationLabel/);
  assert.match(wxml, /cast\.card\.bioClues/);
  assert.match(wxml, /wx:if="\{\{cast\.card\.gender\}\}"/);
  assert.match(wxml, /bindtap="onCastToastTap"/);
  assert.match(wxml, /data-id="\{\{cast\.toast\.active\.castId\}\}"/);

  const patches = [];
  const page = Object.assign({
    data: {
      carol: false,
      cast: { toast: { active: { id: 't1', castId: 'c_g', speaker: '沈潮', text: '快上船。' }, queue: [] } },
      chapter: { id: 10 },
      chapterCards: [{ id: 10 }],
    },
    _cast: gatedCfg,
    _routeState: {},
    setData(p) { patches.push(p); },
  }, cast.methods(() => Promise.resolve({})));
  page._castWrite({ metIds: ['c_g'] });

  assert.equal(typeof page.onCastToastTap, 'function');
  page.onCastToastTap({ currentTarget: { dataset: { id: 'c_g' } } });
  assert.equal(patches.length, 1);
  assert.equal(patches[0]['cast.card'].id, 'c_g');
  assert.equal(patches[0]['cast.card'].met, true);
  assert.equal(patches[0]['cast.card'].occupationLabel, '摆渡人');
  assert.deepEqual(patches[0]['cast.card'].bioClues, ['常年戴旧手套', '不爱提旧码头']);
  assert.equal(patches[0]['cast.card'].gender, '');
  assert.equal(patches[0]['cast.card'].clues.locked, 1);

  page.onCastToastTap();
  assert.equal(patches.length, 2);
  assert.equal(patches[1]['cast.card'].id, 'c_g');

  page.data.carol = true;
  page.onCastToastTap({ currentTarget: { dataset: { id: 'c_g' } } });
  assert.equal(patches.length, 2);
});

test('B 网页时序与视觉对齐: 3600ms toast、620/320/750ms 拾取飞入、2 列角色卡模糊与新线索动画', () => {
  assert.equal(cast.DIALOGUE_TOAST_MS, 3600);
  assert.equal(cast.PICKUP_FLY_MS, 620);
  assert.equal(cast.BAG_BOUNCE_MS, 320);
  assert.equal(cast.PICKUP_BADGE_MS, 750);

  assert.deepEqual(cast.pickupTimings(false), {
    flyMs: 620,
    bounceMs: 320,
    badgeMs: 750,
    easing: 'cubic-bezier(.5,0,.6,1)',
  });
  assert.deepEqual(cast.pickupTimings(true), {
    flyMs: 1,
    bounceMs: 1,
    badgeMs: 1,
    easing: 'cubic-bezier(.5,0,.6,1)',
  });

  const playJs = read('pages/play/index.js');
  assert.match(playJs, /DIALOGUE_TOAST_MS/);
  assert.match(playJs, /clearTimeout\(this\._castToastTimer\)/);
  assert.match(playJs, /advanceDialogueToast\(state\)/);

  const playWxml = read('pages/play/index.wxml');
  assert.match(playWxml, /放进背包/);
  assert.match(playWxml, /bindtap="onPickupSurpriseConfirm"/);
  assert.match(playWxml, /castpick__fly/);

  const castWxss = read('pages/play/cast-play.wxss');
  assert.match(castWxss, /620ms cubic-bezier\(\.5,0,\.6,1\)/);
  assert.match(castWxss, /scale\(1\.1\)/);
  assert.match(castWxss, /scale\(\.22\) rotate\(24deg\)/);
  assert.match(castWxss, /320ms/);
  assert.match(castWxss, /transition-duration:1ms/);
  assert.match(castWxss, /grid-template-columns:1fr 1fr/);
  assert.match(castWxss, /blur\(16px\) brightness\(\.4\) saturate\(\.5\)/);
  assert.match(castWxss, /scale\(1\.25\)/);
  assert.match(castWxss, /content:"\?"/);
  assert.match(castWxss, /\.35s ease \.35s/);
  assert.match(castWxss, /translateY\(16px\)/);

  const castWxml = read('pages/play/cast-play.wxml');
  assert.match(castWxml, /is-fresh/);

  const castApi = cast.methods(() => Promise.resolve({}));
  assert.equal(typeof castApi.onPickupSurpriseConfirm, 'function');

  // 定时器在 onCastToastTap 与 _castStopVoice(onUnload 调用) 时清理
  const cleared = [];
  const fakeTimer = 42;
  const origClear = global.clearTimeout;
  global.clearTimeout = (id) => cleared.push(id);
  try {
    const p = Object.assign({
      data: { carol: true, cast: { toast: { active: null, queue: [] } } },
      _castToastTimer: fakeTimer,
      _pickupFlyT: 43,
      _pickupBounceT: 44,
      _pickupBadgeT: 45,
      setData() {},
    }, castApi);
    p.onCastToastTap();
    p._castStopVoice();
    assert.ok(cleared.includes(42));
    assert.ok(cleared.includes(43));
    assert.ok(cleared.includes(44));
    assert.ok(cleared.includes(45));
  } finally {
    global.clearTimeout = origClear;
  }

  // Carol 保护: onPickupSurpriseConfirm 直接跳过
  const carolPatches = [];
  const carolPage = Object.assign({
    data: { carol: true, pickupSurprise: { surpriseLine: '你捡到了「铃铛」' }, reducedMotion: false },
    setData(p) { carolPatches.push(p); },
  }, castApi);
  carolPage.onPickupSurpriseConfirm();
  assert.equal(carolPatches.length, 0);
});
