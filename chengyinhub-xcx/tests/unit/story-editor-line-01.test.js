'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let definition, navigation;
global.Page = page => { definition = page; };
global.getApp = () => ({ globalData: {}, sendRequest() {}, getRequestErrorMessage: err => err.message });
global.wx = {
  getStorageSync() {}, setStorageSync() {}, showToast() {},
  getSystemInfoSync: () => ({ windowWidth: 375 }),
  nextTick: fn => fn(),
  navigateTo: options => { navigation = options; },
  showModal: () => assert.fail('故事编辑不应弹出删除确认'),
};
require('../../pages/publish/fabu/index.js');

const event = (dataset, value) => ({ currentTarget: { dataset }, detail: { value } });

function editor(t, diceOn = false) {
  navigation = null;
  const page = {
    ...definition,
    data: structuredClone(definition.data),
    setData(patch, done) {
      for (const [path, value] of Object.entries(patch)) {
        const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.');
        const last = parts.pop();
        let target = this.data;
        for (const part of parts) target = target[part] ??= {};
        target[last] = value;
      }
      if (done) done.call(this);
    },
    updateAllStatistics() {}, refreshPrimaryActionState() {},
  };
  page.data.diceOn = diceOn;
  const chapters = [1, 2].map(id => ({
    id, _localId: 'c' + id, name: String(id), nodes: [],
    blocks: [{ key: 'p' + id, type: 'text', content: String(id) }],
  }));
  Object.assign(page.data.formData, { productType: 1, chapters, look: { style: 'PAPER', palette: 'WHITE' } });
  page.openStoryEditor(event({ index: 0 }));
  t.after(() => {
    clearTimeout(page._storyUndoTimer);
    clearTimeout(page._pendingUndoTimer);
    delete global.getCurrentPages;
  });
  return page;
}

for (const diceOn of [false, true]) {
  test('F02/F08/F09 选发言人前不落块，删除可撤销，掷骰开关 ' + diceOn, t => {
    const page = editor(t, diceOn);
    assert.deepEqual(page.data.storyTools.map(row => row.kind), ['text', 'line', 'gallery', 'audio', 'node', 'branch', 'more']);
    page.onStoryAdd(event({ kind: 'line' }));
    assert.equal(page.data.storySheet, 'speaker');
    assert.equal(page._storyChapter().blocks.length, 1);
    page.onStorySpeakerPick(event({ value: 'player' }));
    page.removeStoryText(event({ blockkey: 'p1' }));
    assert.deepEqual(page._storyChapter().blocks.map(b => b.type), ['line']);
    page.undoStoryStep();
    assert.deepEqual(page._storyChapter().blocks.map(b => b.type), ['text', 'line']);
  });

  test('F10/F21 模板保存事件重复到达只插一次，重读仍为原玩法，掷骰开关 ' + diceOn, t => {
    const page = editor(t, diceOn);
    page.onStoryAdd(event({ kind: 'node' }));
    assert.equal(page.data.nodeSheetView, 'games');
    page.backToNodeDetail();
    assert.equal(page._storyChapter().nodes.length, 0);
    page.onStoryAdd(event({ kind: 'node' }));
    page.onCreateGame(event({}));
    const tpl = { id: 1, title: page.data.storyTools[4].label, validationMethod: 3, advancedConfigJson: '{}' };
    navigation.events.templateCreated(tpl);
    navigation.events.templateCreated(tpl);
    navigation.complete();
    const saved = page._buildSubmitChapters(1)[0];
    assert.deepEqual(saved.nodes.map(n => n.templateId), [tpl.id]);
    assert.equal(saved.blocks[1].locationRequired, false);
    page.data.formData.chapters = [saved];
    page._ensureLocalIds();
    page._materializeCityStoryChapters();
    const restored = page._storyChapter();
    assert.equal(restored.nodes[0]._storyGame, true);
    assert.equal(restored.blocks[1].nodeKey, restored.nodes[0]._localId);
  });

  test('F12/F13/F20 预览只读当前章，完成后更新原故事画面，掷骰开关 ' + diceOn, t => {
    const page = editor(t, diceOn);
    const preview = [];
    global.getCurrentPages = () => [page, {
      route: 'pages/play/index', data: { isPreview: true }, applyPreviewData: data => preview.push(data),
    }];
    page.openChapterSettingsFromStory(event({ index: 0 }));
    page.onChapterAtmosphereSelect(event({ value: 'BLUE' }));
    page.previewStoryChapter(event({}));
    navigation.success({});
    navigation.complete();
    assert.equal(preview.length, 1);
    assert.deepEqual(preview[0].chapters.map(c => c.id), [1]);
    assert.equal(preview[0].look.palette, 'BLUE');
    assert.equal(preview[0].diceRun.enabled, diceOn);
    assert.equal(page.data.storyScene, 'PAPER-WHITE');
    page.confirmChapter();
    assert.equal(page.data.storyEditor.show, true);
    assert.equal(page.data.storyScene, 'PAPER-BLUE');
  });
}

test('F16 删除最后一条后仍开启则拦截，关闭只移除本章语音', t => {
  const page = editor(t);
  const beats = [1, 2].map(id => ({ id: 'b' + id, chapterId: id, triggerType: 'PROGRESS', text: String(id) }));
  page.data.formData.journeyStory = JSON.stringify({ schemaVersion: 1, corridorBeats: beats });
  page._openChapterVoice(1);
  assert.deepEqual(page.data.corridorView.rows.map(row => row.mine), [false, true]);
  page.removeCorridorBeat(event({ i: 1 }));
  assert.equal(page._chapterVoiceReady(), false);
  page.onChapterVoiceSwitch(event({}, false));
  assert.equal(page._chapterVoiceReady(), true);
  page._saveChapterVoice();
  assert.deepEqual(JSON.parse(page.data.formData.journeyStory).corridorBeats.map(b => b.id), ['b1']);
});

test('F14 已有六人时不再新增或勾选，旧草稿不截断', t => {
  const page = editor(t);
  page.addCastMember = () => assert.fail('不得新增第七人');
  page.toggleChapterCast = () => assert.fail('不得多选');
  for (const count of [6, 7]) {
    const ids = Array.from({ length: count }, (_, i) => String(i));
    page.data.chapterCast = ids.map(id => ({ id }));
    page.data.chapterForm.castIds = ids.slice();
    page.addChapterCast();
    page.selectChapterCast(event({ id: String(count) }));
    assert.deepEqual(page.data.chapterForm.castIds, ids);
  }
});

test('F20 非隔离页不直接接收预览，仅交给本次导航通道', t => {
  const page = editor(t);
  global.getCurrentPages = () => [page, {
    route: 'pages/play/index', data: { isPreview: false }, applyPreviewData: () => assert.fail('不应写入游玩页'),
  }];
  const events = [];
  page.previewStoryChapter(event({}));
  navigation.success({ eventChannel: { emit: (name, data) => events.push([name, data.chapters.length]) } });
  navigation.complete();
  assert.deepEqual(events, [['storyChapter', 1]]);
});
