'use strict';
// r17-L10 #11 编辑器「沿途语音」:只动 journeyStory.corridorBeats,其它字段原样保留;先拦明显的错。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sc = require('../../pages/publish/utils/publish/story-corridor.js');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('serialize 保留 ending / call / lines 等其它字段,只换 corridorBeats', () => {
  const raw = JSON.stringify({ schemaVersion: 1, ending: { endings: [{ code: 'a' }] }, lines: { c_abc123: { near: '快到了' } } });
  const out = JSON.parse(sc.serialize(raw, [{ id: 'b1', lat: 31.2, lng: 121.4, nodeId: 5, phase: 'enroute', text: ' 一句 ', castId: 'c_abc123', speaker: '不写', audioUrl: 'media-asset:9', aiVoice: true }]));
  assert.deepEqual(out.ending, { endings: [{ code: 'a' }] });
  assert.deepEqual(out.lines, { c_abc123: { near: '快到了' } });
  assert.deepEqual(out.corridorBeats, [{ id: 'b1', triggerType: 'LANDMARK', lat: 31.2, lng: 121.4, nodeId: 5, phase: 'enroute', radiusM: 35, text: '一句', castId: 'c_abc123', audioUrl: 'media-asset:9', aiVoice: true }]);
  assert.equal(out.schemaVersion, 1);
});

test('空列表删键;根只剩 schemaVersion 时整份清空;读不出的配置不覆盖', () => {
  assert.equal(sc.serialize(JSON.stringify({ schemaVersion: 1, corridorBeats: [{ id: 'x' }] }), []), '');
  assert.equal(JSON.parse(sc.serialize(JSON.stringify({ schemaVersion: 1, call: { opener: 'hi' }, corridorBeats: [{ id: 'x' }] }), [])).corridorBeats, undefined);
  assert.throws(() => sc.serialize('{bad', []));
});

test('newBeat 跟站走(nodeId + 途中 + 站坐标);只列已保存的站', () => {
  const st = sc.stationsOf([{ nodes: [{ id: 5, name: '外滩', latitude: '31.24', longitude: '121.49' }, { _localId: 'n2', name: '未保存' }] }]);
  assert.equal(st.length, 1);
  const b = sc.newBeat(st[0], 'k');
  assert.deepEqual([b.nodeId, b.phase, b.lat, b.lng, b.radiusM], [5, 'enroute', 31.24, 121.49, 35]);
});

test('issues:没台词 / 没点 / 半径越界 / 超 32 条', () => {
  const errs = sc.issues([{ text: '', lat: null }, { text: 'x', lat: 1, lng: 2, radiusM: 2 }]);
  assert.deepEqual(errs.map((e) => [e.index, e.field]), [[0, 'text'], [0, 'point'], [1, 'radius']]);
  assert.equal(sc.issues(new Array(33).fill({ text: 'x', lat: 1, lng: 2 }))[0].field, 'list');
});

test('编辑页接线:章节设置内联沿途语音、生成配音只带 beatId(不传文本)', () => {
  // 2026-12-27 写故事改动:沿途语音从主题首页弹窗移进章节设置就地展开(corridor-rows.wxml)
  const wxml = read('pages/publish/fabu/index.wxml');
  const js = read('pages/publish/fabu/theme-corridor.js');
  assert.match(wxml, /bindchange="onChapterVoiceSwitch"/);
  assert.match(wxml, /<include src="corridor-rows.wxml" \/>/);
  assert.match(js, /data: \{ topicId: this\.data\.editingTopicId, beatId: b\.id \}/);
  assert.doesNotMatch(js, /data: \{[^}]*text:/);
  assert.match(read('pages/publish/fabu/index.js'), /\.\.\.themeCorridor\.methods/);
});

test('自检:打开 L29 形状的条目再保存不丢字段(PROGRESS / progressMin / cooldownSec / chapterId / 提议 castId 的 speaker)', () => {
  const l29 = [
    { id: 'l29-9913022-enroute1', nodeId: 9913022, chapterId: 9913011, phase: 'enroute', castId: 'zhongbo', speaker: '钟伯', text: '穿城洞靠边走。', triggerType: 'PROGRESS', cooldownSec: 120, minAccuracyM: 60, progressMin: 0.5 },
    { id: 'l29-9913022-approach', nodeId: 9913022, chapterId: 9913011, phase: 'approach', castId: 'host', speaker: '主播', text: '赖府巷到了。', triggerType: 'APPROACH', radiusM: 150, cooldownSec: 90, minAccuracyM: 80 },
  ];
  const out = JSON.parse(sc.serialize(JSON.stringify({ schemaVersion: 1 }), l29)).corridorBeats;
  assert.deepEqual(out[0], l29[0]);
  assert.deepEqual(out[1], l29[1]);
  assert.deepEqual(sc.issues(l29), [], 'PROGRESS 不要点;挂站的条目坐标落库时按站取');
});

test('自检:9913001 的沿途语音以 L29 为准(名称 / id / 条数一致,L10 不另写一套)', () => {
  const draft = JSON.parse(fs.readFileSync(path.join(ROOT, '../docs/delivery/r17/L10-corridor-beats-draft.json'), 'utf8'));
  const r = draft.routes.find((x) => x.topicId === 9913001);
  assert.equal(r.title, '夜巡');
  assert.equal(r.beats.length, 30);
  assert.ok(r.beats.every((b) => /^l29-9913\d+-(approach|arrival|enroute\d)$/.test(b.id)));
  const l29Path = path.join(ROOT, '../docs/delivery/r17/L29-corridor-beats.json');
  if (fs.existsSync(l29Path)) {   // 集成后两份同在:逐条比对
    const l29 = JSON.parse(fs.readFileSync(l29Path, 'utf8')).routes.find((x) => x.topicId === 9913001).corridorBeats;
    assert.deepEqual(r.beats.map(({ review, tts, ...b }) => b), l29);
  }
  const sql = fs.readFileSync(path.join(ROOT, '../sql/draft_20261222_r17_l10_corridor_beats.sql'), 'utf8');
  assert.doesNotMatch(sql, /r17l10-99130\d\d-/, 'SQL 草稿里不再有 L10 自写的夜巡台词');
  for (const b of r.beats) assert.ok(sql.includes("'" + b.id + "'") && sql.includes(b.text.replace(/'/g, "''")), b.id);
});

test('自检:编辑页按等价档显示 L29 的 approach / arrival,提议角色显示原 speaker;作者重选说话人时清掉旧 speaker', () => {
  const tc = require('../../pages/publish/fabu/theme-corridor.js');
  const page = Object.assign({}, tc.methods, {
    data: Object.assign({ formData: { chapters: [{ nodes: [{ id: 9913022, name: '第二令', latitude: 22.6, longitude: 114.5 }] }] } }, tc.data),
    _corridor: [
      { id: 'a', nodeId: 9913022, phase: 'arrival', castId: 'zhongbo', speaker: '钟伯', text: 'x', triggerType: 'LANDMARK' },
      { id: 'b', nodeId: 9913022, phase: 'approach', castId: 'host', speaker: '主播', text: 'y', triggerType: 'APPROACH' },
    ],
    _castConfig: () => ({ cast: [{ id: 'c_abc123', name: '沈青', color: '#3D8BFD' }] }),
    setData(d) { Object.keys(d).forEach((k) => { this.data[k] = d[k]; }); },
  });
  page._corridorRender();
  const rows = page.data.corridorView.rows;
  assert.equal(rows[0].phaseIdx, 1); assert.equal(rows[0].speaker, '钟伯');
  assert.equal(rows[1].phaseIdx, 0); assert.equal(rows[1].speaker, '主播');
  const src = read('pages/publish/fabu/theme-corridor.js');
  assert.match(src, /b\.castId = sp \? sp\.id : ''; delete b\.speaker;/);
  assert.match(src, /\(PHASE_ALIAS\[b\.phase\] \|\| b\.phase\) !== p\[0\]/, '选回同一档不改写 L29 的叫法');
});
