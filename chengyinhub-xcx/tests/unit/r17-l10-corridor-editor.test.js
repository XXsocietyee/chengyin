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

test('编辑页接线:入口卡、sheet、生成配音只带 beatId(不传文本)', () => {
  const wxml = read('pages/publish/fabu/index.wxml');
  const js = read('pages/publish/fabu/theme-corridor.js');
  assert.match(wxml, /bindtap="openCorridorSheet"/);
  assert.match(wxml, /<include src="corridor-sheet.wxml" \/>/);
  assert.match(js, /data: \{ topicId: this\.data\.editingTopicId, beatId: b\.id \}/);
  assert.doesNotMatch(js, /data: \{[^}]*text:/);
  assert.match(read('pages/publish/fabu/index.js'), /\.\.\.themeCorridor\.methods/);
});
