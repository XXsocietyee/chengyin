'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const storage = {};
global.wx = global.wx || {};
Object.assign(global.wx, {
  getStorageSync: (k) => storage[k],
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: (k) => { delete storage[k]; },
  showToast: () => {},
});

const cast = require('../../pages/play/utils/cast-play.js');
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const RAW_CAST = {
  enabled: true,
  cast: [
    { id: 'c_a', name: '林雾', identity: '灯塔看守', color: '#3D8BFD', glyph: '雾',
      clues: [{ text: '她怕黑', chapterId: null }] },
    { id: 'c_b', name: '老周', identity: '夜航船夫', color: '#2FB57A' },
  ],
};
const cfg = cast.normalizeCast(RAW_CAST);

function setByPath(obj, k, v) {
  const parts = String(k).split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = v;
}

function makePage({ castCfg = null, carol = false, owner = 101, topicId = 88, sessionId = 's1', chapter = { id: 10, name: '第一章' } } = {}) {
  const toasts = [];
  const page = Object.assign({
    data: {
      carol,
      topicId,
      chapter,
      chapterCards: [chapter],
      castUnread: 0,
      cast: JSON.parse(JSON.stringify(cast.data.cast)),
    },
    _routeState: { sessionId },
    _cast: castCfg,
    _boundPlayOwner: () => owner,
    setData(patch) {
      Object.keys(patch).forEach((k) => setByPath(this.data, k, patch[k]));
    },
    enqueueDialogueToast(item) {
      toasts.push(item);
      const next = cast.enqueueDialogueToast(this.data.cast.toast, item);
      this.setData({ 'cast.toast': next });
      return next;
    },
    _toasts: toasts,
  }, cast.methods(() => Promise.resolve({})));
  return page;
}

test('Batch 3 #2: _castBlock 拦截对白 -> toast -> castUnread -> cast.cards -> onCastToastTap -> 过往对话 -> 退出重进持久化', () => {
  Object.keys(storage).forEach((k) => delete storage[k]);

  const page = makePage({ castCfg: null, owner: 101, topicId: 88, sessionId: 'run_42', chapter: { id: 10, name: '雾港夜' } });
  page._castSet(cfg);
  assert.equal(page.data.cast.on, true);
  assert.equal(page.data.cast.cards.length, 2);
  assert.equal(page.data.cast.cards[0].met, false);
  assert.equal(page.data.cast.cards[0].blurred, true);
  assert.equal(page.data.castUnread, 0);

  // 模拟 openChapterFull 顺序读取正文段与对白块
  const items = [{ kind: 'text', text: '雨打在灯塔玻璃上。' }];
  page._castBlock({ type: 'line', key: 'l_1', speaker: 'c_a', content: '别关灯。' }, items, { mood: '', odd: 0 });
  page._castBlock({ type: 'line', key: 'l_2', speaker: 'c_b', content: '船快靠岸了。' }, items, { mood: '', odd: 0 });
  // 重复渲染同一章不应重复计未读或重复弹窗
  page._castBlock({ type: 'line', key: 'l_1', speaker: 'c_a', content: '别关灯。' }, items, { mood: '', odd: 0 });

  assert.equal(items.length, 1, '开启角色时对白不得写入正文流 items');
  assert.equal(page._castDialogueLog.length, 2);
  assert.deepEqual(page._castDialogueLog[0], {
    id: 'l_1',
    chapterId: '10',
    chapterName: '雾港夜',
    castId: 'c_a',
    speakerName: '林雾',
    text: '别关灯。',
    line: '别关灯。',
    storyLine: '雨打在灯塔玻璃上。',
    precedingLine: '雨打在灯塔玻璃上。',
    read: true,
  });

  assert.equal(page._toasts.length, 2);
  assert.equal(page.data.cast.toast.active.id, 'l_1');
  assert.equal(page.data.cast.toast.queue.length, 1);
  assert.equal(page.data.castUnread, 2);
  assert.equal(page.data.cast.cards[0].met, true);
  assert.equal(page.data.cast.cards[0].unread, true);
  assert.equal(page.data.cast.cards[1].met, true);
  assert.equal(page.data.cast.cards[1].unread, true);

  // 点击顶部 toast 打开林雾角色卡：清掉林雾未读，保留老周未读
  page.onCastToastTap();
  assert.equal(page.data.cast.card.show, true);
  assert.equal(page.data.cast.card.id, 'c_a');
  assert.equal(page.data.cast.card.conversations.length, 1);
  assert.equal(page.data.cast.card.conversations[0].chapterName, '雾港夜');
  assert.equal(page.data.cast.card.conversations[0].items[0].precedingLine, '雨打在灯塔玻璃上。');
  assert.equal(page.data.cast.card.conversations[0].items[0].text, '别关灯。');
  assert.equal(page.data.castUnread, 1);
  assert.equal(page.data.cast.cards[0].unread, false);
  assert.equal(page.data.cast.cards[1].unread, true);

  // 退出重进（全新页面实例，同一 memberId + topicId + sessionId）
  const reloaded = makePage({ castCfg: null, owner: 101, topicId: 88, sessionId: 'run_42', chapter: { id: 10, name: '雾港夜' } });
  reloaded._castSet(cfg);
  assert.equal(reloaded.data.castUnread, 1);
  assert.equal(reloaded.data.cast.cards[0].met, true);
  assert.equal(reloaded.data.cast.cards[0].unread, false);
  assert.equal(reloaded.data.cast.cards[1].met, true);
  assert.equal(reloaded.data.cast.cards[1].unread, true);
  assert.equal(reloaded._castDialogueLog.length, 2);

  // 换账号 / 主题 / 局号 不串数据
  const other = makePage({ castCfg: null, owner: 202, topicId: 88, sessionId: 'run_42', chapter: { id: 10, name: '雾港夜' } });
  other._castSet(cfg);
  assert.equal(other.data.castUnread, 0);
  assert.equal(other.data.cast.cards[0].met, false);
  assert.equal(other._castDialogueLog.length, 0);
});

test('Batch 3 #2: 无角色老主题与圣诞颂歌(carol)保持原行为不变', () => {
  Object.keys(storage).forEach((k) => delete storage[k]);

  // 无角色老主题
  const legacy = makePage({ castCfg: null, carol: false, sessionId: 'legacy_1' });
  const legacyItems = [];
  legacy._castBlock({ type: 'line', key: 'lg_1', speaker: 'c_a', content: '照旧显示在正文里。' }, legacyItems, { mood: '', odd: 0 });
  assert.equal(legacyItems.length, 1);
  assert.equal(legacyItems[0].text, '照旧显示在正文里。');
  assert.equal(legacyItems[0].who, '');
  assert.equal(legacy._toasts.length, 0);
  assert.equal(legacy.data.castUnread, 0);
  assert.deepEqual(legacy.data.cast, cast.data.cast);
  assert.equal(Object.hasOwn(legacy.data.cast, 'cards'), false);

  // 圣诞颂歌主题（即使传入了 castCfg）
  const carol = makePage({ castCfg: cfg, carol: true, sessionId: 'carol_1' });
  const carolItems = [];
  carol._castBlock({ type: 'line', key: 'cr_1', speaker: 'c_a', content: '圣诞颂歌不拦截对白。' }, carolItems, { mood: '', odd: 0 });
  assert.equal(carolItems.length, 1);
  assert.equal(carolItems[0].text, '圣诞颂歌不拦截对白。');
  assert.equal(carol._toasts.length, 0);
  assert.equal(carol.data.castUnread, 0);
});

test('Batch 3 #5: cast-play.wxss 补齐 .is-blurred 与 .ccard__msg 等真实样式', () => {
  const css = read('pages/play/cast-play.wxss');
  assert.ok(!/@keyframes/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), '不新增 @keyframes');
  assert.match(css, /\.ccard__head\.is-blurred\s+\.ccard__face\{[^}]*blur\(16px\)\s+brightness\(\.4\)\s+saturate\(\.5\)/);
  assert.match(css, /\.ccard__msg\{[^}]*display:flex;[^}]*flex-direction:column;/);
  assert.match(css, /\.ccard__prev\{[^}]*font-size:26rpx;/);
  assert.match(css, /\.ccard__line\{[^}]*padding:18rpx 26rpx;/);
  assert.match(css, /\.ccard__reply\{/);
  assert.match(css, /\.ccard__ch-t\{/);
  assert.match(css, /\.ccard__gender\{/);
  assert.match(css, /\.ccard__bio\{[^}]*font-size:36rpx;/);
});
