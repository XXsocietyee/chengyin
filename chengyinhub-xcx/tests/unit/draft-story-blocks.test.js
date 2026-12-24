const test = require('node:test');
const assert = require('node:assert/strict');
const { createServerDraftSaver, readbackIssue } = require('../../pages/publish/utils/publish/server-draft.js');
const story = require('../../pages/publish/utils/publish/pro-editor-story.js');

const oss = n => 'https://author-media.oss-cn-beijing.aliyuncs.com/upload/' + n.repeat(32) + '.png';
const signed = (url, sig) => url + '?Expires=' + sig.length + '00&OSSAccessKeyId=k&Signature=' + sig;
const trim = v => String(v == null ? '' : v).trim();

// 照 ChapterFlowCompiler.materializeBlocks:每种块真正落库的字段,没列的都丢掉。
function stored(block, nodeIds) {
  const row = { type: block.type, key: block.key };
  const keep = (...names) => names.forEach(n => { if (block[n] != null) row[n] = block[n]; });
  const words = (...names) => names.forEach(n => { row[n] = trim(block[n]); });
  const filled = (...names) => names.forEach(n => { if (trim(block[n])) row[n] = trim(block[n]); });
  switch (block.type) {
    case 'text': row.content = block.content; filled('who', 'voice'); keep('level', 'when', 'style', 'marks', 'optional');
      if (trim(block.beat)) { words('beat', 'field'); filled('qid'); keep('npcId', 'claimLater'); row.nodeId = nodeIds[block.nodeIndex]; } break;
    case 'image': case 'audio': keep('url', 'altText'); break;
    case 'mood': keep('mood'); break;
    case 'thought': words('thoughtKey'); break;
    case 'voice': keep('who', 'when'); words('content'); break;
    case 'odd': keep('level'); break;
    case 'reveal': filled('who'); words('content'); break;
    case 'dream': row.images = block.images.map(i => (trim(i.line) ? { url: i.url, line: i.line } : { url: i.url })); filled('title'); break;
    case 'gallery': keep('layout'); row.images = block.images.map(i => ({ url: i.url })); filled('altText'); break;
    case 'branch': words('content'); row.options = block.options.map(o => Object.assign({ text: trim(o.text), to: trim(o.to) }, (o.trust || []).length ? { trust: o.trust } : {})); break;
    case 'line': words('speaker', 'content', 'audioUrl'); filled('voice'); keep('cond'); break;
    case 'cap': words('cap', 'content'); filled('voice'); break;
    case 'divider': break;
    case 'node': row.nodeId = nodeIds[block.nodeIndex]; if (block.locationRequired === false) row.locationRequired = false; break;
    default: throw new Error('后端不收 ' + block.type);
  }
  return row;
}

const topic = chapters => ({ name: '最后一件失物', publishMode: 'pro', productType: 1, chapters });
const saved = sent => ({ isDraft: true, topic: { id: 501, status: 0, name: sent.name },
  chapters: sent.chapters.map((c) => ({ id: 101, topicId: 501, name: c.name,
    cmsTopicNodeList: c.nodes.map((n, i) => ({ id: 11 + i, chapterId: 101, topicId: 501, name: n.name })),
    blocks: JSON.parse(JSON.stringify(c.blocks.map(b => stored(b, [11, 12])))) })) });

// 编辑器「添加」里能插的每一种,插完照作者的样子填上字。
const KINDS = {
  image: { url: signed(oss('a'), 'one') }, audio: { url: 'media-asset:7' }, mood: { mood: 'DEFAULT' }, thought: { thoughtKey: 'keep' },
  voice: { who: '窗外', content: '别回头' }, odd: { level: 2 }, reveal: { who: '失主', content: '是我放下的\n一直在等' }, divider: {},
  dream: { title: '相册', images: [{ url: oss('b'), line: '第一张' }, { url: oss('c') }] },
  gallery: { layout: 3, images: [{ url: signed(oss('d'), 'one') }, { url: signed(oss('e'), 'one') }] },
  branch: { content: '要不要打开？', options: [{ text: '打开', to: 'continue', trust: [{ castId: 'c_keeper1', delta: 1 }] }, { text: '放回去', to: 'end' }] },
  line: { speaker: 'c_keeper1', content: '你来晚了' },
};
const fresh = () => ({ chapter: { name: '街角', nodes: [], blocks: [] } });
function insert(draft, type, fields) {
  return story.applyStoryCommand(draft, Object.assign({ type: 'insertMediaAt', mediaType: type, index: draft.chapter.blocks.length, blockKey: 'k-' + type }, fields)).draft;
}
function everything() {
  let draft = story.applyStoryCommand(fresh(), { type: 'insertTextAt', index: 0, blockKey: 'k-text' }).draft;
  draft.chapter.blocks[0].content = '雨停了。'; draft.chapter.blocks[0].style = 'quote';
  for (const type of Object.keys(KINDS)) draft = insert(draft, type, KINDS[type]);
  draft = story.applyStoryCommand(draft, { type: 'insertNodeAt', index: draft.chapter.blocks.length, blockKey: 'k-node', node: { _localId: 'n1', name: '站牌' } }).draft;
  const of = type => draft.chapter.blocks.find(b => b.type === type);
  of('gallery').altText = ' 三张旧照片 ';
  Object.assign(of('line'), { audioUrl: 'media-asset:9', cond: { op: 'HAS_TAG', value: 'tag.opened' } });
  draft.chapter._capOpen = ' 开场的话 '; draft.chapter._capEnd = '这一章到这里 ';
  return draft.chapter;
}

test('编辑器能加的每一种块：存、回读、再打开、再改、再存都过', () => {
  const first = topic([story.toPayloadChapter(everything())]);
  assert.deepEqual([...new Set(first.chapters[0].blocks.map(b => b.type))].sort(),
    ['audio', 'branch', 'cap', 'divider', 'dream', 'gallery', 'image', 'line', 'mood', 'node', 'odd', 'reveal', 'text', 'thought', 'voice']);
  const calls = [], got = [];
  const saver = createServerDraftSaver({ save: (p, cb) => calls.push([p, cb]), readback: (id, cb) => calls.push([id, cb]), publish() {} });
  const save = (payload) => {
    assert.equal(saver.save(payload, { onSuccess: r => got.push(['ok', r]), onFail: r => got.push(['fail', r.message || r.msg]) }), true);
    calls.at(-1)[1]({ ok: true, data: { topicId: 501 } });
    const detail = saved(payload); calls.at(-1)[1]({ ok: true, data: detail });
    assert.equal(got.at(-1)[0], 'ok', String(got.at(-1)[1]));
    return detail;
  };
  const back = save(first).chapters[0];
  const again = story.materializeChapter({ id: 101, name: back.name, blocks: back.blocks,
    nodes: back.cmsTopicNodeList.map(n => Object.assign({ _localId: 'n1' }, n)) }, () => 'new-key');
  const of = type => again.blocks.find(b => b.type === type);
  of('line').content = '你终于来了'; of('gallery').images.pop(); of('branch').options[0].text = '现在打开'; again._capEnd = '改过的结语';
  const second = topic([story.toPayloadChapter(again)]);
  assert.notDeepEqual(second.chapters[0].blocks, first.chapters[0].blocks);
  save(second);
});

test('每一种单独一块也能存；没填录音、旁白、图片说明时不误报', () => {
  for (const type of Object.keys(KINDS)) {
    const sent = topic([story.toPayloadChapter(insert(fresh(), type, KINDS[type]).chapter)]);
    assert.equal(sent.chapters[0].blocks.length, 1, type);
    assert.equal(readbackIssue(sent, saved(sent), true), '', type);
  }
  for (const [open, end] of [['开场', ''], ['', '结语']]) {
    const sent = topic([story.toPayloadChapter({ name: '街角', nodes: [], blocks: [], _capOpen: open, _capEnd: end })]);
    assert.equal(readbackIssue(sent, saved(sent), true), '');
  }
});

test('同一种块的各种写法也都能存', () => {
  const when = { op: 'HAS_ITEM', itemId: 'k1' };
  const beat = { type: 'text', content: '一', _storyNodeKey: 'n1' };
  const ways = [
    { type: 'text', content: ' 一 ' }, { type: 'text', content: '一', who: ' 甲 ', level: 1 }, { type: 'text', content: '一', when },
    { type: 'text', content: '一二三', style: 'h1', marks: [{ from: 0, to: 1, type: 'bold' }] }, { type: 'text', content: '一', voice: 'media-asset:3' },
    { type: 'text', content: '一', optional: true },
    { ...beat, beat: 'enter', field: 'text' }, { ...beat, beat: 'deliver', field: 'text', npcId: 7 }, { ...beat, beat: 'revisit', field: 'text', when },
    { ...beat, beat: 'brief', field: 'question', qid: ' q1 ', claimLater: true },
    { type: 'node', nodeKey: 'n1', locationRequired: false }, { type: 'image', url: oss('a'), altText: '说明' }, { type: 'audio', url: 'media-asset:7', altText: '文字稿' },
    { type: 'voice', who: '心', content: ' 想 ', when: { op: 'HAS_TAG', value: 'tag.opened' } }, { type: 'mood', mood: 'NIGHT' }, { type: 'thought', thoughtKey: ' t1 ' },
    { type: 'line', speaker: 'player', content: ' 你好 ', cond: { castId: 'c_keeper1', op: 'GTE', value: 1 } },
  ];
  for (const block of ways) {
    const blocks = [Object.assign({ key: 'k1' }, block)];
    if (block.type !== 'node') blocks.push({ key: 'k2', type: 'node', nodeKey: 'n1' });
    const sent = topic([story.toPayloadChapter({ name: '街角', nodes: [{ _localId: 'n1', name: '站牌' }], blocks })]);
    assert.equal(readbackIssue(sent, saved(sent), true), '', JSON.stringify(block));
  }
});

test('章首章末卡、台词的旁白配音会一起核对', () => {
  const sent = topic([story.toPayloadChapter(insert(fresh(), 'line', KINDS.line).chapter)]);
  sent.chapters[0].blocks[0].voice = 'media-asset:3';
  assert.equal(readbackIssue(sent, saved(sent), true), '');
  const lost = saved(sent); delete lost.chapters[0].blocks[0].voice;
  assert.match(readbackIssue(sent, lost, true), /剧情块/);
});

test('图片组接受同一张图重新签名，换图不行', () => {
  const sent = topic([story.toPayloadChapter(insert(fresh(), 'gallery', KINDS.gallery).chapter)]);
  const back = saved(sent), cells = back.chapters[0].blocks[0].images;
  cells[0].url = signed(oss('d'), 'renewed');
  assert.equal(readbackIssue(sent, back, true), '');
  cells[0].url = signed(oss('f'), 'renewed');
  assert.match(readbackIssue(sent, back, true), /剧情块/);
});

test('丢字、改字、丢块、换顺序仍查得出来', () => {
  const sent = topic([story.toPayloadChapter(everything())]);
  const check = (what, change) => {
    const back = saved(sent), blocks = back.chapters[0].blocks;
    change(type => blocks.find(b => b.type === type), blocks);
    assert.match(readbackIssue(sent, back, true), /剧情块/, what);
  };
  check('台词丢字', of => { of('line').content = '你来'; });
  check('台词没了', of => { delete of('line').content; });
  check('换了说话的人', of => { of('line').speaker = 'player'; });
  check('录音丢了', of => { of('line').audioUrl = ''; });
  check('条件丢了', of => { delete of('line').cond; });
  check('条件变了', of => { of('line').cond.value = 'tag.other'; });
  check('少一张图', of => { of('gallery').images.pop(); });
  check('图换了顺序', of => { of('gallery').images.reverse(); });
  check('图单没了', of => { delete of('gallery').images; });
  check('版式变了', of => { of('gallery').layout = 2; });
  check('图片说明丢了', of => { delete of('gallery').altText; });
  check('开场白改字', of => { of('cap').content = '开场的'; });
  check('结语改字', (of, all) => { all.at(-1).content = '这一章'; });
  check('结语变成开场', (of, all) => { all.at(-1).cap = 'open'; });
  check('结语没了', (of, all) => { all.pop(); });
  check('问题改字', of => { of('branch').content = '要不要'; });
  check('选项改字', of => { of('branch').options[1].text = '放回'; });
  check('去向变了', of => { of('branch').options[1].to = 'continue'; });
  check('少一个选项', of => { of('branch').options.pop(); });
  check('信任丢了', of => { delete of('branch').options[0].trust; });
  check('信任变了', of => { of('branch').options[0].trust[0].delta = 2; });
  check('分割线变成别的', of => { of('divider').type = 'text'; });
  check('块编号变了', of => { of('divider').key = 'other'; });
  check('换了顺序', (of, all) => { all.splice(2, 2, all[3], all[2]); });
  check('不认识的块', of => { of('divider').type = 'unknown'; });
});
