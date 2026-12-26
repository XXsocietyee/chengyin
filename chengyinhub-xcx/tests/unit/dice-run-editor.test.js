'use strict';
// M8-c 掷骰的表接进主题详情:真的 fabu 页面,从云端读回 → 打开主题详情 → 改 → 组出要存的内容。
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PAGE = '../../pages/publish/fabu/index.js';
const { readbackIssue } = require('../../pages/publish/utils/publish/server-draft.js');
const { stopsOf, CAP_END } = require('../../pages/publish/fabu/theme-dice-stops.js');
const refs = require('../../pages/publish/fabu/theme-dice-refs.js');
const form = require('../../pages/publishkit/components/run-rules/form.js');
const tryForm = require('../../pages/publishkit/components/run-try/form.js');
const wxml = fs.readFileSync(path.resolve(__dirname, '../../pages/publish/fabu/topic-detail-sheet.wxml'), 'utf8');

let toasts = [], storage = {}, config = null, requests = [];
global.getApp = () => ({
  globalData: { statusBarHeight: 20, navBarHeight: 44 }, sendRequest: (o) => requests.push(o), tips: (m) => toasts.push(m), chooseImage: () => {},
  getRequestErrorMessage: (e, fallback) => (e && (e.message || e.msg)) || fallback,
  getUserID: () => 7, getAuthorization: () => 's', getSession: () => ({ getRevision: () => 1 }), getNickname: () => '', getAvatar: () => '', getUserInfo: () => null, getToken: () => '',
});
global.wx = {
  getStorageSync: (k) => storage[k], setStorageSync: (k, v) => { storage[k] = v; }, removeStorageSync: (k) => { delete storage[k]; },
  getSystemInfoSync: () => ({ windowWidth: 375 }), showToast: (o) => toasts.push(o.title), showLoading() {}, hideLoading() {}, showModal() {}, navigateTo() {}, redirectTo() {},
  createMapContext: () => ({}), pageScrollTo() {}, nextTick: (f) => f(),
};
beforeEach(() => {
  toasts = []; storage = {}; requests = [];
  global.Page = (c) => { config = c; };
  delete require.cache[require.resolve(PAGE)];
  require(PAGE);
});

const text = (key, content) => ({ type: 'text', key, content });
const stop = (id) => ({ type: 'node', key: 'n' + id, nodeId: id });
const chapter = (id, name, nodes, blocks) => ({ id, name, cmsTopicNodeList: nodes.map((n) => ({ id: n[0], name: n[1], address: '街角', nodeTime: 20 })), blocks });
const RUN = {
  enabled: true, startNeed: 11, midNeed: 16, endNeed: 22, afterStop: 2, afterLine: 1, afterKey: 't2',
  side: { title: '楼上的脚步声', lines: ['楼梯很窄。\n只能一个人走。', '门缝里透出一点光。'] },
  win: ['船开了。\n她回头看了一眼。'], lose: ['船已经开了。'],
  bad: [{ endingId: 'ending1', lines: ['没有人来。\n灯灭了。'] }, { endingId: 'ending2', lines: ['抽屉里空了。'] }],
  heal: { hp: 2, sta: 3, hits: 3 }, staStops: null, luckStops: [1, 3], itemStops: null, safeStops: [2], quietStops: [], noBallStops: [],
  petStops: { 2: { thing: 'rail' }, 3: { thing: 'clock' } },
};
const story = () => JSON.stringify({ schemaVersion: 1, ending: { endings: [{ code: 'ending1', title: '还回去', chapterId: 81, when: [{ op: 'HAS_TAG', value: 'tag.a' }] }, { code: 'ending2', title: '留下', chapterId: 82, fallback: true }] } });
const rulesOf = (run, more) => JSON.stringify(Object.assign({ schemaVersion: 1, hp: { enabled: false, init: 10, max: 10 }, luck: { enabled: false, init: 3, max: 3 } }, more, run && { diceRun: run }));
function detail(rules, scope) {
  return {
    editScope: scope || 'FULL', isDraft: true,
    topic: { id: 77, name: '最后一件失物', subtitle: '样例', startDate: '2026-09-01', endDate: '2026-09-30', productType: 1, publishMode: 'pro', journeyRulesJson: rules, journeyStoryJson: story() },
    chapters: [
      chapter(71, '第一章', [[1, '钟表铺'], [2, '码头']], [stop(1), text('t1', '钟停了。'), { type: 'image', key: 'p1', url: 'a.jpg', altText: '钟' }, stop(2), text('t2', '船来了。'), { type: 'cap', key: 'cap-end', cap: 'end', content: '这一章完了。' }]),
      chapter(72, '第二章', [[3, '车站'], [4, '灯塔']], [text('t1', '第二天。'), stop(3), text('t3', '车开了。'), stop(4), text('t4', '灯亮着。')]),
      chapter(81, '还回去', [], [text('e1', '还了。')]),
      chapter(82, '留下', [], [text('e2', '留着。')]),
    ],
    tickets: [],
  };
}
function open(rules, scope, source) {
  const page = Object.assign({}, config);
  page.data = JSON.parse(JSON.stringify(config.data));
  Object.assign(page.data, { draftUuid: 'd', draftMemberId: 7, editingTopicId: '77' });
  page.setData = function (patch, cb) {
    Object.keys(patch).forEach((k) => {
      const parts = k.replace(/\[(\d+)\]/g, '.$1').split('.');
      let o = this.data;
      for (let i = 0; i < parts.length - 1; i += 1) o = o[parts[i]];
      o[parts[parts.length - 1]] = patch[k];
    });
    if (cb) cb();
  };
  page.applyEditingTopic(source || detail(rules, scope));
  return page;
}
const saved = (page) => { const p = page._buildSubmitPayload({ draft: true }); assert.ok(p, toasts.join()); return p; };
const diceOf = (page) => JSON.parse(saved(page).journeyRules).diceRun;
const chapters = (page) => page.data.formData.chapters;
/** 重排、删站都走编辑器的块流:块的先后就是站的先后 */
function moveStops(page, ci, order) {
  const ch = chapters(page)[ci], groups = [], lead = [];
  ch.blocks.forEach((b) => { if (b.type === 'node') groups.push([b]); else (groups.length ? groups[groups.length - 1] : lead).push(b); });
  ch.blocks = lead.concat(...order.map((i) => groups[i]));
  ch.nodes = order.map((i) => ch.nodes[i]);
}
function addStop(page, ci, lid) {
  const ch = chapters(page)[ci];
  ch.nodes.unshift({ _localId: lid, clientNodeKey: lid, name: '新站', address: '街角', nodeTime: 20 });
  ch.blocks.unshift({ type: 'node', key: 'b' + lid, nodeKey: lid });
}

test('老主题:打开主题详情再存,规则一个字都不变,本机草稿也不多东西', () => {
  for (const raw of [rulesOf(null, { natAuto: true, zz: '不认识的' }), rulesOf(null, { checkEnabled: true }), '']) {
    const page = open(raw);
    page.openTopicDetail();
    assert.equal(page.data.formData.journeyRules, raw);
    assert.equal(saved(page).journeyRules, raw || null);
    assert.ok(!('diceRefs' in page.data.formData));
    assert.equal(page.data.diceRun, null);
  }
});

test('打开主题详情:站、结局、图、外观都传到了', () => {
  const page = open(rulesOf(RUN));
  page.data.formData.look = JSON.stringify({ style: 'PAPER', palette: 'YELLOW' });
  page.openTopicDetail();
  const d = page.data;
  assert.deepEqual(d.diceStops.map((s) => s.name), ['钟表铺', '码头', '车站', '灯塔']);
  assert.deepEqual(d.diceEndings, [{ code: 'ending1', name: '还回去' }, { code: 'ending2', name: '留下' }]);
  assert.deepEqual(d.dicePics, [{ url: 'a.jpg', alt: '钟' }]);
  assert.deepEqual([d.diceOn, d.diceLook, d.dicePal, d.dicePet], [true, 'paper', 'yellow', 'peng']);
  assert.deepEqual(form.check(form.read(d.diceRun, d.diceStops), d.diceStops, d.diceEndings), {});
});

test('结语的 key 和真的存盘函数写出来的一样;别处写的 key 读进来跟着换', () => {
  const page = open(rulesOf(Object.assign({}, RUN, { afterKey: 'cap-end' })));
  const ch = saved(page).chapters[0], cap = ch.blocks[ch.blocks.length - 1];
  assert.deepEqual([cap.type, cap.cap, cap.key], ['cap', 'end', CAP_END]);
  page.openTopicDetail();
  const m = form.read(page.data.diceRun, page.data.diceStops);
  assert.equal(form.view(m, page.data.diceStops, []).lineText, '这一章完了。');
  form.placeAt(m, page.data.diceStops, 2, 1);
  assert.deepEqual([m.afterKey, m.afterLine], [cap.key, 1], '结语不占正文的号');

  const d = detail(rulesOf(Object.assign({}, RUN, { afterKey: 'old-cap' })));
  d.chapters[0].blocks[5].key = 'old-cap';
  page.applyEditingTopic(d);
  assert.equal(diceOf(page).afterKey, CAP_END);
});

test('关掉再打开:填过的都在,存的只有 enabled 变了', () => {
  const page = open(rulesOf(RUN));
  page.openTopicDetail();
  const before = diceOf(page), m = form.read(page.data.diceRun, page.data.diceStops);
  page.onDiceRunChange({ detail: { value: form.write(m, false) } });
  assert.equal(page.data.diceOn, false);
  assert.deepEqual(diceOf(page), Object.assign({}, before, { enabled: false }));
  page.applyEditingTopic(detail(saved(page).journeyRules)); // 存完读回来
  page.openTopicDetail();
  page.onDiceRunChange({ detail: { value: form.write(form.read(page.data.diceRun, page.data.diceStops)) } });
  assert.deepEqual(diceOf(page), before);
});

test('一段里有换行:打开、改一个字又改回来、存,和原来一样;只改字不拆段', () => {
  const page = open(rulesOf(RUN));
  page.openTopicDetail();
  const m = form.read(page.data.diceRun, page.data.diceStops);
  for (const [key, now] of [['side', m.side], ['win', m.win], ['bad:ending1', m.bad.ending1]]) {
    form.put(m, key, now + '啊'); form.put(m, key, now);
  }
  page.onDiceRunChange({ detail: { value: form.write(m) } });
  const out = diceOf(page);
  assert.deepEqual([out.side.lines, out.win, out.bad], [RUN.side.lines, RUN.win, RUN.bad]);
  form.put(m, 'side', '楼梯很窄。\n只能一个人慢慢走。\n门缝里透出一点光。');
  assert.deepEqual(form.write(m).side.lines, ['楼梯很窄。\n只能一个人慢慢走。', '门缝里透出一点光。']);
  form.put(m, 'side', '先敲了门。\n' + m.side + '\n有人应了一声。');
  form.put(m, 'side', m.side + '\n又没声了。');
  assert.deepEqual(form.write(m).side.lines, ['先敲了门。', '楼梯很窄。\n只能一个人慢慢走。', '门缝里透出一点光。', '有人应了一声。', '又没声了。']);
});

test('前面加一站、换先后:骰子、几组站、宠物模式都跟着原来那一站', () => {
  const page = open(rulesOf(RUN));
  addStop(page, 0, 'new1');
  let out = diceOf(page);
  assert.deepEqual([out.afterStop, out.afterKey, out.luckStops, out.safeStops, out.staStops], [3, 't2', [2, 4], [3], null]);
  assert.deepEqual(out.petStops, { 3: { thing: 'rail' }, 4: { thing: 'clock' } });
  assert.equal(JSON.parse(page.data.formData.journeyRules).diceRun.afterStop, 2, '组装保存内容不动草稿,连着组两次一样');
  assert.deepEqual(diceOf(page), out);
  page.openTopicDetail();
  assert.deepEqual([page.data.diceRun.afterStop, page.data.diceStops[2].name], [3, '码头']);
  moveStops(page, 0, [0, 2, 1]); // 新站、码头、钟表铺
  out = diceOf(page);
  assert.deepEqual([out.afterStop, out.luckStops, out.safeStops], [2, [3, 4], [2]]);
});

test('那一站删了:空着、标出来,不指到别的站;撤销删除就回来', () => {
  const page = open(rulesOf(RUN));
  page.openTopicDetail();
  const before = JSON.parse(JSON.stringify(chapters(page)));
  moveStops(page, 0, [0]); // 删掉第 2 站「码头」
  page.openTopicDetail();
  const { diceRun, diceStops, diceEndings } = page.data;
  assert.ok(diceRun.afterStop > diceStops.length && diceRun.safeStops[0] > diceStops.length);
  assert.deepEqual([diceRun.luckStops, diceRun.petStops], [[1, 2], { 2: { thing: 'clock' } }]);
  const v = form.view(form.read(diceRun, diceStops), diceStops, diceEndings);
  assert.deepEqual([v.stopName, v.lineText, v.err.stop, v.err.safeStops], ['', '', '这一站已经没有了，重新选一站', '有的站已经没有了，点一下去掉']);
  assert.equal(v.sets.find((s) => s.key === 'safeStops').chips.pop().name, '已删除的站');
  addStop(page, 1, 'n8'); addStop(page, 1, 'n9');
  assert.ok(diceOf(page).afterStop > 900, '后来又加了站,也不会顶上去');
  page.data.formData.chapters = before;
  const back = diceOf(page);
  assert.deepEqual([back.afterStop, back.luckStops, back.safeStops, back.petStops], [2, [1, 3], [2], RUN.petStops]);
});

test('结局章换先后、删一个:遗憾版跟着原来那个结局', () => {
  const page = open(rulesOf(RUN));
  const list = chapters(page), [a, b] = [list[2], list[3]];
  page.data.formData.chapters = [list[0], list[1], b, a];
  let out = diceOf(page);
  assert.deepEqual(out.bad.map((x) => [x.endingId, x.lines[0]]), [['ending2', '没有人来。\n灯灭了。'], ['ending1', '抽屉里空了。']]);
  page.openTopicDetail();
  assert.deepEqual(page.data.diceEndings, [{ code: 'ending1', name: '留下' }, { code: 'ending2', name: '还回去' }]);

  page.data.formData.chapters = [list[0], list[1], b]; // 删掉「还回去」
  page.openTopicDetail();
  out = diceOf(page);
  assert.deepEqual(out.bad.map((x) => x.endingId), ['gone1', 'ending1']);
  const m = form.read(page.data.diceRun, page.data.diceStops);
  assert.deepEqual(form.check(m, page.data.diceStops, page.data.diceEndings), { 'bad:gone1': '这个结局已经没有了，清空这一栏' });
  page.data.formData.chapters = [list[0], list[1], b, a];
  assert.deepEqual(diceOf(page).bad.map((x) => x.endingId), ['ending2', 'ending1'], '撤销删除就回来');
});

test('场景自己的结局不是结局章:代码不动', () => {
  const runtime = JSON.stringify({ scenes: [{ journeyStory: { ending: { endings: [{ code: 'night', title: '夜场' }] } } }] });
  const run = { bad: [{ endingId: 'night', lines: ['黑了。'] }] };
  const list = [{ _localId: 'x', name: '还回去', ending: { fallback: true } }];
  assert.equal(refs.align(run, null, list, runtime).run, run);
  assert.deepEqual(refs.endingsOf(list, null, runtime).map((r) => r.code), ['ending1', 'night']);
});

test('本机草稿、复制成新草稿:号还对得上', () => {
  const page = open(rulesOf(RUN));
  addStop(page, 0, 'new1');
  const kept = JSON.parse(JSON.stringify(page.data.formData)); // 落在本机的样子
  const again = open(rulesOf(null));
  again._applyDraftEnvelope({ formData: kept });
  assert.equal(diceOf(again).afterStop, 3);

  const list = chapters(page);
  page.data.formData.chapters = [list[0], list[1], list[3], list[2]];
  const copy = page._buildCopiedDraft(1, false).formData;
  assert.equal(JSON.parse(copy.journeyRules).diceRun.afterStop, 3);
  assert.deepEqual(JSON.parse(copy.journeyRules).diceRun.bad.map((x) => x.endingId), ['ending2', 'ending1']);
});

test('存完核对能过:服务端把章号换了、空栏不存,都不算对不上', () => {
  const run = Object.assign({}, RUN, { afterChapter: '71', lead: '', clue: '', side: Object.assign({}, RUN.side, { gift: '' }) });
  const sent = JSON.parse(saved(open(rulesOf(run))).journeyRules).diceRun;
  // 服务端存下的样子(DiceRunRules.normalize + remapChapters)
  const stored = (r) => JSON.parse(JSON.stringify(r, (k, v) => (v === '' ? undefined : k === 'afterChapter' ? '171' : v)));
  const issue = (r) => readbackIssue({ name: 'x', chapters: [], journeyRules: rulesOf(r) }, { chapters: [], topic: { name: 'x', journeyRulesJson: rulesOf(stored(r)) } });
  assert.match(issue(run), /旅程规则与本机不一致/, '不整理就对不上');
  assert.equal(issue(sent), '');
});

/** 假服务器:照存、章和站全换新号、版本加一、空栏不存、骰子的章号跟着换(后端 normalize + remapChapters)。tweak 改存下来的规则。 */
function serve(body, tweak) {
  const base = 170, at = (body.chapters || []).map((c, i) => [String(c.id), String(base + i)]);
  const rules = JSON.parse(body.journeyRules, (k, v) => (v === '' ? undefined : v)), run = rules.diceRun;
  const now = at.find((x) => x[0] === run.afterChapter);
  if (now) run.afterChapter = now[1];
  // DiceRunRules.side:空段落不存,整条都空就没有这一项;题没填完也原样留着
  if (run.side) {
    if (run.side.lines && !(run.side.lines = run.side.lines.filter((t) => t.trim())).length) delete run.side.lines;
    if (!Object.keys(run.side).length) delete run.side;
  }
  if (tweak) tweak(run);
  const storedStory = JSON.parse(story());
  const endingIds = body.chapters.map((c, i) => c.ending && base + i).filter(Boolean);
  storedStory.ending.endings.forEach((row, i) => { row.chapterId = endingIds[i]; });
  let nid = 900;
  return {
    isDraft: true, editScope: 'FULL', tickets: [], collaboratorIds: body.collaboratorIds,
    topic: Object.assign({}, body, { id: 77, chapters: undefined, tickets: undefined, configVersion: body.configVersion + 1, status: 0, journeyRulesJson: JSON.stringify(rules), journeyStoryJson: JSON.stringify(storedStory) }),
    chapters: body.chapters.map((c, i) => {
      const nodes = c.nodes.map((n) => ({ id: ++nid, chapterId: base + i, topicId: 77, name: n.name, address: n.address, nodeTime: n.nodeTime, templateId: n.templateId || 0 }));
      return { id: base + i, topicId: 77, name: c.name, cmsTopicNodeList: nodes, blocks: c.blocks.map((b) => (b.type === 'node' ? { type: 'node', key: b.key, nodeId: nodes[b.nodeIndex].id } : b)) };
    }),
  };
}
/** 真的点「保存草稿」:真的保存流程、真的回读核对 */
function save(page, tweak) {
  requests = [];
  page.saveServerDraft();
  const write = requests.find((q) => /v2\/update$/.test(q.url));
  assert.ok(write, toasts.join());
  const body = JSON.parse(write.data);
  write.success({ code: 200, data: { topicId: 77 } });
  requests.find((q) => /author-saved-detail$/.test(q.url)).success({ code: 200, data: serve(body, tweak) });
  return body;
}
// 结语先去掉:server-draft.js 的 storedBlock 还不认 cap,有结语的章在主线上本来就核对不过,和掷骰无关(见 PR)
function openSaved(run) {
  const page = open(rulesOf(run));
  Object.assign(page.data, { editIsDraft: true, editLoaded: true });
  Object.assign(page.data.formData, { imgUrl: 'media-asset:1', configVersion: 5, chapters: page.data.formData.chapters.map((c) => Object.assign(c, { _capEnd: '' })) });
  return page;
}

test('真的保存一遍:骰子在下一章,服务端把章号换了也认得,连着存两次都行', () => {
  const page = openSaved(Object.assign({}, RUN, { afterKey: 't1', afterChapter: '72', lead: '', clue: '' }));
  assert.equal(JSON.parse(save(page).journeyRules).diceRun.afterChapter, '72', '送出去的是本机的章号,服务端照它换');
  assert.equal(page.data.themeSaveState, 'saved', JSON.stringify(page.data.submitError));
  assert.equal(JSON.parse(page.data.formData.journeyRules).diceRun.afterChapter, '171', '编辑器换上了新章号');
  page.setData({ 'formData.name': '最后一件失物·改' });
  assert.equal(JSON.parse(save(page).journeyRules).diceRun.afterChapter, '171');
  assert.equal(page.data.themeSaveState, 'saved', JSON.stringify(page.data.submitError));
});

test('真的保存一遍:同一章的、空栏,也都过', () => {
  const page = openSaved(Object.assign({}, RUN, { afterChapter: '71', lead: '', side: Object.assign({}, RUN.side, { gift: '' }) }));
  save(page);
  assert.equal(page.data.themeSaveState, 'saved', JSON.stringify(page.data.submitError));
});

test('服务端把骰子存到别的章、改了门槛,照样核对不过', () => {
  for (const tweak of [(run) => { run.afterChapter = '170'; }, (run) => { run.startNeed = 12; }]) {
    storage = {};
    const page = openSaved(Object.assign({}, RUN, { afterKey: 't1', afterChapter: '72' }));
    save(page, tweak);
    assert.notEqual(page.data.themeSaveState, 'saved');
    assert.match(page.data.submitError, /旅程规则与本机不一致/);
  }
});

test('骰子在还没存过的新章:存草稿行,发布先拦下;存过就放行', () => {
  const page = open(rulesOf(Object.assign({}, RUN, { afterKey: 't1', afterChapter: '72' })));
  const { publishIssue } = require('../../pages/publish/fabu/theme-dice-run.js');
  assert.equal(publishIssue(page.data.formData), '');
  const fresh = JSON.parse(JSON.stringify(page.data.formData));
  delete fresh.chapters[1].id;
  fresh.journeyRules = rulesOf(Object.assign({}, RUN, { afterKey: 't1' }));
  assert.match(publishIssue(fresh), /先存一次草稿/);
  fresh.journeyRules = rulesOf(Object.assign({}, RUN, { enabled: false, afterKey: 't1' }));
  assert.equal(publishIssue(fresh), '', '关着的不拦');
  fresh.journeyRules = rulesOf(RUN);
  delete fresh.chapters[0].id;
  assert.equal(publishIssue(fresh), '', '和那一站同一章的不用章号');
});

test('骰子跨到下一章的要写章;新章第一次存还没有章号,读回来补上', () => {
  assert.equal(diceOf(open(rulesOf(Object.assign({}, RUN, { afterKey: 't1', afterChapter: '72' })))).afterChapter, '72');
  assert.equal(diceOf(open(rulesOf(Object.assign({}, RUN, { afterKey: 't1' })))).afterChapter, '72');
});

test('两种骰子不能同时开', () => {
  const page = open(rulesOf(null, { checkEnabled: true }));
  page.openTopicDetail();
  page.onDiceRunChange({ detail: { value: RUN } });
  assert.deepEqual([page.data.diceOn, 'diceRun' in JSON.parse(page.data.formData.journeyRules)], [false, false]);
  assert.match(toasts.pop(), /d20/);
  const dice = open(rulesOf(RUN));
  dice.openTopicDetail();
  dice.onD20Toggle({ detail: { value: true } });
  assert.equal(JSON.parse(dice.data.formData.journeyRules).checkEnabled, undefined);
  assert.equal(dice.data.d20Enabled, false);
  assert.match(wxml, /<block wx:if="\{\{!diceOn \|\| d20Enabled\}\}">[\s\S]{0,400}d20 检定/);
  assert.match(wxml, /<run-rules wx:if="\{\{!d20Enabled \|\| diceOn\}\}"/);
});

const THREE = {
  ...RUN, afterStop: 1, afterKey: 't1', staStops: [1], luckStops: [2], itemStops: [1, 3],
  safeStops: [2], quietStops: [3], noBallStops: [1], heal: { hp: 4, sta: 5, hits: 6 },
  petStops: { 1: { play: 'hide', cover: 'tree' }, 2: { play: 'catch', count: 4 } },
};
function freePage(scope, input = THREE) {
  const raw = rulesOf(input, { future: { v: 7 } }), source = detail(raw, scope);
  Object.assign(source.topic, { productType: 2, imgUrl: 'media-asset:1', configVersion: 5 });
  source.chapters.splice(0, 2, chapter(71, '合成', [[1, '甲'], [2, '乙'], [3, '丙']],
    [stop(1), text('t1', '一'), stop(2), text('t2', '二'), stop(3), text('t3', '三')]));
  const page = open(raw, scope, source);
  page.data.rowHpx = 68; // 375px 模拟屏，onLoad 将一行 136rpx 折算为 68px
  return page;
}
function dragSecond(page) {
  const ch = chapters(page)[0];
  const e = { currentTarget: { dataset: { chapterlid: ch._localId, nodelid: ch.nodes[1]._localId } } };
  page.onNodeDragStart(e);
  page.onNodeDragChange({ detail: { source: 'touch', y: 0 } });
  page.onNodeDragEnd(e);
}
function checkMoved(body) {
  const ch = body.chapters[0], rules = JSON.parse(body.journeyRules);
  assert.deepEqual(ch.nodes.map(n => n.name), ['乙', '甲', '丙']);
  assert.deepEqual(ch.blocks.map(b => b.key), ['n2', 't2', 'n1', 't1', 'n3', 't3']);
  assert.deepEqual(ch.blocks.filter(b => b.type === 'node').map(b => b.nodeIndex), [0, 1, 2]);
  assert.deepEqual(rules.future, { v: 7 });
  assert.deepEqual(rules.diceRun, {
    ...THREE, afterStop: 2, staStops: [2], luckStops: [1], itemStops: [2, 3],
    safeStops: [1], quietStops: [3], noBallStops: [2], petStops: { 1: THREE.petStops[2], 2: THREE.petStops[1] },
  });
}

test('自由探索真实拖拽：发布、草稿、换号回读、重开再存的站、正文和规则始终一致', () => {
  const page = freePage('FULL');
  assert.deepEqual(saved(page).chapters[0].nodes.map(n => n.id), [1, 2, 3]);
  dragSecond(page);
  assert.deepEqual(chapters(page)[0].nodes.map(n => n.id), [2, 1, 3]);
  assert.deepEqual(chapters(page)[0].blocks.map(b => b.key), ['n2', 't2', 'n1', 't1', 'n3', 't3']);
  checkMoved(page._buildSubmitPayload());
  const body = save(page);
  assert.equal(page.data.themeSaveState, 'saved', page.data.submitError);
  assert.deepEqual(body.chapters[0].nodes.map(n => n.id), [2, 1, 3]);
  checkMoved(body);
  assert.deepEqual(chapters(page)[0].nodes.map(n => [n.id, n.name]), [[901, '乙'], [902, '甲'], [903, '丙']]);
  checkMoved(saved(page));
  const reopened = open(null, 'FULL', serve(body));
  reopened.openTopicDetail();
  assert.deepEqual(reopened.data.diceStops.map(s => [s.name, s.lines[0].key]), [['乙', 't2'], ['甲', 't1'], ['丙', 't3']]);
  checkMoved(save(reopened));
  assert.equal(reopened.data.themeSaveState, 'saved', reopened.data.submitError);
});

test('仅 nodes 换序的旧本机草稿：直接提交、恢复、上下移，扩展字段不丢', () => {
  const page = freePage('FULL'), ch = chapters(page)[0];
  ch.nodes = [ch.nodes[1], ch.nodes[0], ch.nodes[2]];
  checkMoved(saved(page));
  assert.equal(ch.blocks[0].key, 'n1', '提交不改原对象');
  page._materializeCityStoryChapters(true);
  checkMoved(saved(page));
  const restored = chapters(page)[0];
  restored.blocks.unshift(text('lead', '前'));
  restored.blocks.splice(3, 0, { type: 'image', key: 'pic', url: 'a.jpg', future: [7] });
  restored._capEnd = '后';
  page._reorderNode(restored._localId, restored.nodes[0]._localId, 1);
  const out = saved(page).chapters[0];
  assert.deepEqual(out.nodes.map(n => n.id), [1, 2, 3]);
  assert.deepEqual(out.blocks.map(b => b.key), ['lead', 'n1', 't1', 'n2', 't2', 'pic', 'n3', 't3', 'cap-end']);
  assert.deepEqual(out.blocks[5].future, [7]);
  assert.deepEqual(diceOf(page), THREE);
});

test('旧恢复球整份及部分字段随其他编辑无损往返，含宠物和规则扩展', () => {
  for (const heal of [{ ...THREE.heal, extra: [1] }, { hits: 4, extra: { v: 1 } }]) {
    const run = { ...THREE, heal, extra: { v: 2 }, petStops: { 1: { ...THREE.petStops[1], future: [3] } } };
    const page = freePage('FULL', run);
    page.openTopicDetail();
    const m = form.read(page.data.diceRun, page.data.diceStops);
    form.setNeed(m, 'startNeed', 12);
    page.onDiceRunChange({ detail: { value: form.write(m) } });
    dragSecond(page);
    const body = save(page);
    assert.equal(page.data.themeSaveState, 'saved', page.data.submitError);
    for (const savedRun of [JSON.parse(body.journeyRules).diceRun, diceOf(page)]) {
      assert.equal(savedRun.startNeed, 12);
      assert.deepEqual(savedRun.heal, heal);
      assert.deepEqual(savedRun.extra, run.extra);
      assert.deepEqual(savedRun.petStops[2], run.petStops[1]);
    }
  }
});

test('02 自由探索首站下拖，按节点身份提交并回读', () => {
  const input = { enabled: true, afterStop: 2, afterKey: 't2', afterLine: 1, safeStops: [2], noBallStops: [1],
    petStops: { 1: { thing: 'rail' }, 2: { thing: 'clock' } } };
  const page = freePage('FULL', input), ch = chapters(page)[0];
  const e = { currentTarget: { dataset: { chapterlid: ch._localId, nodelid: ch.nodes[0]._localId } } };
  page.onNodeDragStart(e);
  page.onNodeDragChange({ detail: { source: 'touch', y: page.data.rowHpx } });
  page.onNodeDragEnd(e);
  const body = saved(page);
  assert.deepEqual(body.chapters[0].nodes.map(n => n.id), [2, 1, 3]);
  assert.deepEqual(body.chapters[0].blocks.map(b => b.key), ['n2', 't2', 'n1', 't1', 'n3', 't3']);
  const expected = { ...input, afterStop: 1, safeStops: [1], noBallStops: [2], petStops: { 1: { thing: 'clock' }, 2: { thing: 'rail' } } };
  assert.deepEqual(JSON.parse(page._buildSubmitPayload().journeyRules).diceRun, expected);
  assert.deepEqual(JSON.parse(save(page).journeyRules).diceRun, expected);
  assert.equal(page.data.themeSaveState, 'saved', page.data.submitError);
  assert.deepEqual(diceOf(page), expected);
});

test('03 关闭的三站草稿保留第七站宠物，换序和重新打开也不丢', () => {
  const input = { enabled: false, petStops: { 7: { thing: 'tree', play: 'hide', cover: 'tree' } } };
  const page = freePage('FULL', input);
  assert.deepEqual(diceOf(page), input);
  page.openTopicDetail();
  dragSecond(page);
  const body = save(page);
  assert.deepEqual(JSON.parse(body.journeyRules).diceRun, input);
  assert.deepEqual(diceOf(open(null, 'FULL', serve(body))), input);
});

test('04 只改线索保留三层 future 和旧恢复设置', () => {
  const input = { ...THREE, future: 1, side: { ...THREE.side, future: 2 }, heal: { hp: 4, sta: 5, hits: 2, future: 3 } };
  const page = freePage('FULL', input);
  page.openTopicDetail();
  const m = form.read(page.data.diceRun, page.data.diceStops);
  form.put(m, 'clue', '新线索');
  page.onDiceRunChange({ detail: { value: form.write(m) } });
  const out = diceOf(page);
  assert.equal(out.clue, '新线索');
  assert.deepEqual([out.future, out.side.future, out.heal.future], [1, 2, 3]);
  assert.deepEqual(out.heal, input.heal);
  assert.deepEqual(out.side, input.side);
});

for (const [id, group, input, hint] of [
  ['06', 'petStops.1', { petStops: { 1: { thing: 'clock', play: 'ask', ask: { items: [{ q: '问' }] } } } }, /回话|回答/],
  ['07', 'loseGive.end', { loseGive: { end: { id: 'giftC' } } }, /物品名|名字/],
]) test(id + ' 未完成的' + group + '保留草稿，表单和发布均提示', () => {
  const run = { enabled: true, afterStop: 1, afterKey: 't1', afterLine: 1, ...input };
  const page = freePage('FULL', run);
  page.openTopicDetail();
  const m = form.read(page.data.diceRun, page.data.diceStops);
  assert.deepEqual(diceOf(page), run);
  assert.match(form.check(m, page.data.diceStops, [])[group], hint);
  assert.match(require('../../pages/publish/fabu/theme-dice-run.js').publishIssue(page.data.formData), hint);
  assert.equal(page._buildSubmitPayload(), null);
});

test('只能看:两块都只读,号不换、什么都不写', () => {
  const page = open(rulesOf(RUN), 'WHITELIST');
  page.openTopicDetail();
  const raw = page.data.formData.journeyRules;
  page.onDiceRunChange({ detail: { value: Object.assign({}, RUN, { startNeed: 5 }) } });
  page.onDiceQuestion({ detail: { value: null } });
  assert.equal(page.data.formData.journeyRules, raw);
  assert.equal(raw, rulesOf(RUN));
  for (const tag of ['run-rules', 'run-try']) assert.match(wxml, new RegExp('<' + tag + ' [^>]*readonly="\\{\\{editScope !== \'FULL\'\\}\\}"'));
});

for (const [id, scope] of [['只读', 'WHITELIST'], ['09', 'SELLING_FROZEN'], ['10', 'NONE']]) {
  test(id + ' ' + scope + ' 禁止修改规则、题目、拖拽、上下移和回填结语', () => {
    const page = freePage(scope);
    const before = structuredClone(page.data.formData);
    page.openTopicDetail();
    page.onDiceRunChange({ detail: { value: { ...THREE, startNeed: 5 } } });
    page.onDiceQuestion({ detail: { value: { kind: 'story' }, issues: 1 } });
    dragSecond(page);
    const ch = chapters(page)[0];
    page._reorderNode(ch._localId, ch.nodes[1]._localId, -1);
    page._moveNodeToIndex(ch._localId, ch.nodes[0]._localId, 2);
    assert.deepEqual(page.data.formData, before);
    assert.deepEqual(page.data.diceRun, THREE);
    const raw = rulesOf({ ...THREE, afterKey: 'old-end' });
    const source = detail(raw, scope);
    source.chapters[0].blocks.at(-1).key = 'old-end';
    page.applyEditingTopic(source);
    page._captureDice(source.chapters, { side: { title: '未存' }, todo: 1 });
    page.openTopicDetail();
    assert.equal(page.data.formData.journeyRules, raw);
  });
}

test('支线的题:填、清空;新主题从零打开也写得进去', () => {
  const page = open('');
  page.openTopicDetail();
  page.onDiceRunChange({ detail: { value: form.write(form.read(null, page.data.diceStops)) } });
  assert.deepEqual([page.data.diceOn, diceOf(page).afterStop], [true, 3]);
  const question = { kind: 'choice', kit: 'qa', config: { enabled: true } };
  page.onDiceQuestion({ detail: { value: question } });
  assert.deepEqual(JSON.parse(page.data.formData.journeyRules).diceRun.side.question, question);
  page.onDiceQuestion({ detail: { value: null } });
  assert.ok(!('side' in diceOf(page)));
});

test('返回键:掷骰设定、试玩在最上面时页面让位给它们;关了轮到主题详情', () => {
  const page = open(rulesOf(RUN));
  page.openTopicDetail();
  assert.equal(page._backGuardOn(), true);
  page.onDiceSheet({ detail: { open: true } });
  assert.deepEqual([page._backGuardOn(), page._overlayStack().length], [false, 2]);
  page.onDiceTry({ detail: { open: true } });
  page.onDiceTry({ detail: { open: false } });
  assert.equal(page._backGuardOn(), false, '试玩关了,掷骰设定还开着');
  page.onDiceSheet({ detail: { open: false } });
  assert.equal(page._backGuardOn(), true);
  page.onNativeBackGuard();
  assert.equal(page.data.topicDetailShow, false);
  assert.match(wxml, /stacked="\{\{[^"]*diceSheetOpen/);
  assert.match(wxml, /<run-try [^>]*bind:sheetchange="onDiceTry"/);
});

test('支线没填完:草稿连它一起存上云端,本机一个字不变;发布先拦下;填完照样存', () => {
  const { publishIssue } = require('../../pages/publish/fabu/theme-dice-run.js');
  const blank = { kind: 'choice', kit: 'qa', config: { enabled: true, mode: 'PICK', title: '它去了哪儿？', options: [{ id: 'opt_1', label: '回家了', correct: true }, { id: 'opt_2', label: '', correct: false }] } };
  const noSide = Object.assign({}, RUN, { side: undefined });
  const half = JSON.parse(JSON.stringify(blank)); delete half.config.options[1].label; // 空着的栏不送
  // [打开时的支线, 填到一半的题, 还有几处没填, 送出去的支线]
  for (const [side, issues, sent] of [
    [undefined, 0, { question: half }], // 先点了题型,还没起名字、没写故事
    [{ title: '楼上的脚步声', lines: ['', ' '] }, 0, { title: '楼上的脚步声', question: half }],
    [RUN.side, 1, Object.assign({}, RUN.side, { question: half })], // 加了一个选项还没写字
  ]) {
    storage = {};
    const page = openSaved(side ? Object.assign({}, RUN, { side }) : noSide);
    page.openTopicDetail();
    page.onDiceQuestion({ detail: { value: blank, issues } });
    page.setData({ topicDetailShow: false, 'formData.name': '改了名字' });
    const local = JSON.parse(page.data.formData.journeyRules).diceRun.side, body = save(page);
    assert.deepEqual(JSON.parse(body.journeyRules).diceRun.side, sent);
    assert.equal(body.name, '改了名字');
    assert.equal(page.data.themeSaveState, 'saved', JSON.stringify(page.data.submitError));
    assert.deepEqual(JSON.parse(page.data.formData.journeyRules).diceRun.side, local);
    assert.equal(page.data.resultSheet.meta, '');
    assert.match(publishIssue(page.data.formData), /支线还没填完/);
    assert.deepEqual(JSON.parse(save(page).journeyRules).diceRun.side, sent, '再存一次还是一样');

    // 换一台手机从云端打开:没填完的都在,题的表画得出来,没写的那一栏照样标着
    const again = openSaved(Object.assign({}, RUN, { side: sent })), q = JSON.parse(again.data.formData.journeyRules).diceRun.side.question;
    assert.deepEqual(q, half);
    assert.ok(tryForm.check(q)['options.1'], '没写字的选项要标出来');
    assert.deepEqual(JSON.parse(save(again).journeyRules).diceRun.side, sent);

    page.openTopicDetail();
    page.onDiceRunChange({ detail: { value: Object.assign({}, page.data.diceRun, { side: Object.assign({}, page.data.diceRun.side, RUN.side) }) } });
    page.onDiceQuestion({ detail: { value: Object.assign({}, blank, { ok: '对。' }), issues: 0 } });
    page.setData({ topicDetailShow: false });
    assert.equal(publishIssue(page.data.formData), '');
    assert.equal(JSON.parse(save(page).journeyRules).diceRun.side.question.ok, '对。');
    assert.equal(page.data.resultSheet.meta, '');
  }
});

test('支线整条空着:不送空壳,核对过得了;关着的掷骰没填完也一样照存', () => {
  const page = openSaved(Object.assign({}, RUN, { side: { title: '', lines: [''], gift: '' } }));
  assert.equal('side' in JSON.parse(save(page).journeyRules).diceRun, false);
  assert.equal(page.data.themeSaveState, 'saved', JSON.stringify(page.data.submitError));
  const off = openSaved(Object.assign({}, RUN, { enabled: false, side: { title: '只有名字', lines: [] } }));
  assert.deepEqual(JSON.parse(save(off).journeyRules).diceRun.side, { title: '只有名字' });
  assert.equal(off.data.themeSaveState, 'saved', JSON.stringify(off.data.submitError));
});
