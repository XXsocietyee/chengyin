'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const moments = require('../../pages/publish/utils/publish/story-moments.js');
const { resolveMenuChrome } = require('../../utils/nav-safe-area.js');

let editor;
global.Page = page => { editor = page; };
global.getApp = () => ({ globalData: {} });
global.wx = { getStorageSync() {}, getSystemInfoSync: () => ({ pixelRatio: 2 }) };
require('../../pages/publish/fabu/index.js');

const text = () => ({ type: 'text', key: 'p', content: '1' });
const pickup = () => ({ type: 'storyPickup', key: 'k', itemId: 'a' });
const entry = id => ({ kind: 'ITEM', name: id, id });
const items = moments.catalog({ items: [entry('a'), entry('b')] });
const expected = { type: 'storyPickup', key: 'k', storyPickup: true, item: { id: 'a', name: 'a', img: '' } };

test('F17 旧索引迁入正文，回填再存不叠加，保留相册反馈', () => {
  const chapters = [{ blocks: [text(), { type: 'dream', key: 'd' }] }];
  const raw = { schemaVersion: 1, storyPickups: [{ chapterIndex: 0, afterKey: 'p', key: 'k', itemId: 'a' }],
    albumFeedback: [{ chapterIndex: 0, key: 'd', reply: '1', images: [] }] };
  moments.restore(chapters, raw);
  assert.equal(chapters[0].blocks[2].feedback, '1');
  const packed = moments.pack(chapters, raw, items);
  assert.deepEqual(JSON.parse(packed), { schemaVersion: 1, albumFeedback: raw.albumFeedback });
  assert.deepEqual(chapters[0].blocks[1], expected);
  moments.restore(chapters, raw);
  assert.equal(chapters[0].blocks.length, 3);
  assert.equal(moments.pack(chapters, packed, items), packed);
  assert.deepEqual(chapters[0].blocks[1], expected);
});

for (const diceOn of [false, true]) {
  test('F17/G07 预览与提交相同，仅信任目录展示字段，掷骰 ' + diceOn, () => {
    const formData = { chapters: [{ blocks: [text(), { ...expected, item: { id: 'a', name: 'b', quantity: 2 }, grant: true }] }],
      themeRuntimeConfig: { items: [entry('a')] }, journeyRules: diceOn ? { diceRun: { enabled: true } } : {} };
    const page = { ...editor, data: { editScope: 'FULL', formData, diceOn } };
    const catalog = page._storyPickupItems();
    const preview = page._storyPayloadChapter(formData.chapters[0], 0);
    moments.project(preview, 0, catalog);
    assert.deepEqual(preview.blocks[1], expected);
    const chapters = page._buildSubmitChapters(diceOn ? 2 : 1);
    moments.pack(chapters, '', catalog);
    assert.deepEqual(chapters[0].blocks, preview.blocks);
    assert.equal(formData.chapters[0].blocks[1].item.name, 'b');
  });
}

test('F17 只接受紧跟非可选正文的单个标记，不跨章重用', () => {
  for (const anchor of [{ optional: true }, { beat: '1' }, { content: ' ' }, { type: 'divider' }]) {
    const blocks = [{ ...text(), ...anchor }, pickup()];
    assert.equal(moments.canInsert(blocks.slice(0, 1), 0), false);
    assert.throws(() => moments.pack([{ blocks }], '', items), /正文/);
  }
  assert.equal(moments.canInsert([text(), pickup()], 0), false);
  assert.throws(() => moments.project({ blocks: [{ ...text(), item: expected.item }] }, 0, items), /单独/);
  assert.throws(() => moments.pack([{ blocks: [text(), pickup(), { ...pickup(), key: 'j', itemId: 'b' }] }], '', items), /正文/);
  assert.throws(() => moments.pack([1, 2].map(() => ({ blocks: [text(), pickup()] })), '', items), /只能/);
  assert.throws(() => moments.pack([{ blocks: [text(), { ...pickup(), key: 'p' }] }], '', items), /编号/);
  assert.throws(() => moments.pack([{ blocks: [text(), pickup()] }], '', []), /重新选择/);
});

test('F17/E07 排除掷输物品、非物品、非法与歧义目录项', () => {
  const invalid = [entry('legacy_a'), entry('!'), entry('z'), entry('z'), { ...entry('c'), kind: 'CLUE' },
    { ...entry('d'), name: 'a'.repeat(41) }, { ...entry('e'), image: '..' }, { ...entry('f'), name: '\n' }];
  const run = { enabled: true, loseGive: { mid: entry('a'), end: entry('b') } };
  assert.deepEqual(moments.catalog({ items: [...invalid, entry('a'), entry('b')] }, run), []);
});

test('F01/F06/F12 顶栏按胶囊居中，弹层下只留截好的画面，迟到的结果不能覆盖新图', async () => {
  const menu = { top: 51, bottom: 83, left: 296 };
  const chrome = resolveMenuChrome({ windowWidth: 390, statusBarHeight: 47 }, menu);
  const style = editor._storyBarStyle(chrome, menu);
  assert.match(style, /height:44px;padding-top:45px;padding-right:106px/);
  const renders = [];
  wx.createOffscreenCanvas = size => ({ ...size, getContext: () => ({ scale() {} }) });
  wx.canvasToTempFilePath = options => renders.push(options);
  const formData = { look: { style: 'PAPER' }, chapters: [{ blocks: [text()] }] };
  const before = structuredClone(formData);
  const page = { ...editor, data: { storyEditor: { show: true, chapterIndex: 0 }, storyScene: 'PAPER-WHITE', formData },
    _loadStorySceneMod: async () => ({ create: () => ({}), backdrop() {} }),
    createSelectorQuery: () => ({
      select(sel) { assert.equal(sel, '.ed-cap__cover'); return this; },
      fields(opts) { assert.equal(opts.node, false); return this; },
      exec(done) { done([{ width: 390, height: 208 }]); },
    }),
    setData(patch) { Object.assign(this.data, patch); },
    destroyPreviewAudio() {}, _destroyChapterDurationAudio() {}, _abortChapterVideoUpload() {},
  };
  page._renderStoryScene('main');
  await Promise.resolve();
  page.data.popChapter = true;
  page.data.storyScene = 'PAPER-BLUE';
  page._renderStoryScene('main');
  await Promise.resolve();
  assert.equal(renders[1].canvas.width, 780);
  renders[1].success({ tempFilePath: '2' });
  page.cancelChapter();
  renders[0].success({ tempFilePath: '1' });
  assert.deepEqual(page.data['storyArtwork.main'], { scene: 'PAPER-BLUE', url: '2' });
  assert.equal(page.data.storyEditor.show, true);
  assert.deepEqual(formData, before);
});

const { readbackIssue } = require('../../pages/publish/utils/publish/server-draft.js');

function readbackPair() {
  const config = { items: [entry('a'), entry('b')] };
  const blocks = [text(), structuredClone(expected)];
  const sent = { chapters: [{ blocks }], themeRuntimeConfig: JSON.stringify(config) };
  const detail = { topic: { id: 1 }, isDraft: true, themeRuntimeConfig: config,
    chapters: [{ id: 2, topicId: 1, cmsTopicNodeList: [], blocks: structuredClone(blocks) }] };
  return { sent, detail };
}

test('F17/F21 原生拾取块在两种回读形状下均能确认，不改原稿', () => {
  const { sent, detail } = readbackPair();
  const original = structuredClone({ sent, detail });
  assert.equal(readbackIssue(sent, detail, true), '');
  assert.deepEqual({ sent, detail }, original);
  const chapter = detail.chapters[0];
  chapter.blocksJson = JSON.stringify(chapter.blocks);
  delete chapter.blocks;
  assert.equal(readbackIssue(sent, detail, true), '');
});

test('F17/F21 缺块、缺字段、冒用、改图改名、伪造发奖或改挂载段均拒绝', () => {
  for (const mutate of [
    blocks => blocks.pop(),
    ([, b]) => { delete b.key; },
    ([, b]) => { delete b.storyPickup; },
    ([, b]) => { b.storyPickup = 1; },
    ([, b]) => { delete b.item; },
    ([, b]) => { delete b.item.img; },
    ([, b]) => { b.item.id = 'b'; b.item.name = 'b'; },
    ([, b]) => { b.item.name = 'b'; },
    ([, b]) => { b.item.img = 'b'; },
    ([, b]) => { b.item.image = ''; },
    ([, b]) => { b.grant = true; },
    ([, b]) => { b.item.quantity = 2; },
    ([b]) => { b.storyPickup = true; },
    ([b]) => { b.optional = true; },
    blocks => blocks.push(structuredClone(blocks[1])),
  ]) {
    const { sent, detail } = readbackPair();
    mutate(detail.chapters[0].blocks);
    assert.ok(readbackIssue(sent, detail, true), String(mutate));
  }
});

test('F17/F21 即使两端一致也不能冒用目录、复用掷输物品或跨章重复', () => {
  const { sent, detail } = readbackPair();
  detail.themeRuntimeConfig.items[0].kind = 'CLUE';
  assert.ok(readbackIssue(sent, detail, true));
  detail.themeRuntimeConfig.items[0].kind = 'ITEM';
  sent.journeyRules = detail.journeyRules = { diceRun: { enabled: true, loseGive: { end: entry('a') } } };
  assert.ok(readbackIssue(sent, detail, true));
  delete sent.journeyRules;
  delete detail.journeyRules;
  sent.chapters.push(structuredClone(sent.chapters[0]));
  detail.chapters.push({ ...structuredClone(detail.chapters[0]), id: 3 });
  assert.ok(readbackIssue(sent, detail, true));
  for (const side of [sent, detail]) side.chapters[1].blocks[1].item = { id: 'b', name: 'b', img: '' };
  assert.equal(readbackIssue(sent, detail, true), '');
});
