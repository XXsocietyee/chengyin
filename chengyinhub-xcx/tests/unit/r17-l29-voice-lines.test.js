'use strict';
// r17-L29：三条线的沿途语音内容草稿（docs/delivery/r17/L29-corridor-beats-draft.json）合同检查。
// 口径对齐 origin/feat/r17-L10 实际实现：CorridorBeatRules.java（phase ∈ enroute/station/after、castId 只收 c_xxxxxx、
// 每份 corridorBeats ≤32、radiusM 5–1000、cooldownSec 0–3600、minAccuracyM 5–500）与 walking-sync（triggerType
// 只有 LANDMARK/PROGRESS/DWELL，PROGRESS 是整条线 done/total，没有分段进度）。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..', '..', '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/delivery/r17/L29-corridor-beats-draft.json'), 'utf8'));
const snapshot = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/handoff/official-20-topics-snapshot.json'), 'utf8'));
const { parseCorridorBeats } = require('../../pages/play/utils/walking-sync.js');

const L10_PHASES = ['enroute', 'station', 'after'];
const L10_MAX_BEATS = 32;
const CAST_ID = /^c_[a-z0-9]{6,12}$/;
// feat/r17-L10 的 docs/delivery/r17/L10-corridor-beats-draft.json 里 9913001 的 16 个 id
const L10_9913001 = [21, 22, 23, 24, 25, 26, 27, 28].flatMap((n) => [`r17l10-99130${n}-e`, `r17l10-99130${n}-a`]);
const RADIUS = { enroute: 120, station: 35, after: 80 };
const UNSAFE = ['看手机', '低头', '盯着屏幕', '边走边看', '闭上眼', '跑过去', '快跑'];
const all = (r) => r.beats.concat(r.reserve);

test('三条线都在，路线 9913001 的标题与 L10 一致', () => {
  assert.deepEqual(data.routes.map((r) => r.topicId), [9913001, 9913901, 9914301]);
  assert.equal(data.routes[0].title, '大鹏所城海防悬案播客');
  for (const r of data.routes) {
    const topic = snapshot.find((t) => String(t.id) === String(r.topicId));
    assert.ok(topic, r.title);
    const ids = new Set(topic.nodes.map((n) => Number(n.id)));
    for (const b of all(r)) assert.ok(ids.has(b.nodeId), `${b.id} nodeId 在快照站点里`);
  }
});

test('入库条目符合 L10 的 CorridorBeatRules 与 walking-sync', () => {
  for (const r of data.routes) {
    assert.ok(r.beats.length <= L10_MAX_BEATS, `${r.title} ≤32`);
    for (const b of r.beats) {
      assert.ok(L10_PHASES.includes(b.phase), b.id);
      assert.equal(b.triggerType, 'LANDMARK', b.id);
      assert.equal(b.radiusM, RADIUS[b.phase], b.id);
      assert.ok(Number.isInteger(b.nodeId) && b.nodeId > 0, b.id);
      assert.ok(b.cooldownSec >= 0 && b.cooldownSec <= 3600, b.id);
      assert.ok(b.minAccuracyM >= 5 && b.minAccuracyM <= 500, b.id);
      assert.ok(!('castId' in b) || CAST_ID.test(b.castId), `${b.id} castId 形式`);
      assert.ok(!('progressMin' in b) && !('lat' in b) && !('lng' in b), b.id);
      assert.equal(b.id, `r17l29-${b.nodeId}-${b.phase === 'enroute' ? 'e' : b.phase === 'station' ? 's' : 'a'}`);
      assert.equal(b.review, 'owner');
    }
    for (const c of r.cast) assert.ok(CAST_ID.test(c.proposedCastId), `${r.title}/${c.name}`);
  }
});

test('每站恰好 1 条 station；非 9913001 每站 1 条 enroute', () => {
  for (const r of data.routes) {
    const topic = snapshot.find((t) => String(t.id) === String(r.topicId));
    for (const n of topic.nodes) {
      const nid = Number(n.id);
      assert.equal(r.beats.filter((b) => b.nodeId === nid && b.phase === 'station').length, 1, `${nid} station`);
      if (r.topicId !== 9913001) assert.equal(r.beats.filter((b) => b.nodeId === nid && b.phase === 'enroute').length, 1, `${nid} enroute`);
    }
  }
});

test('9913001 与 L10 合并后不超 32 条、id 不撞，同槽台词只作备选', () => {
  const r = data.routes[0];
  const ids = r.beats.map((b) => b.id);
  assert.equal(r.beats.length + L10_9913001.length, r.withL10.combinedCount);
  assert.ok(r.withL10.combinedCount <= L10_MAX_BEATS);
  for (const id of ids) assert.ok(!L10_9913001.includes(id.replace('r17l29-', 'r17l10-')), `${id} 与 L10 同槽`);
  for (const b of r.reserve.filter((x) => x.altFor)) assert.ok(L10_9913001.includes(b.altFor), b.altFor);
});

test('id 唯一、每句 ≤40 字、走路安全、不含谜底词', () => {
  for (const r of data.routes) {
    const seen = new Set();
    assert.ok(r.spoilerGuard.length > 0);
    for (const b of all(r)) {
      assert.ok(!seen.has(b.id), b.id); seen.add(b.id);
      assert.ok(b.speaker && r.cast.some((c) => c.name === b.speaker), `${b.id} speaker`);
      assert.ok(b.text && [...b.text].length <= 40, `${b.id} ${b.text}`);
      for (const w of UNSAFE) assert.ok(!b.text.includes(w), `${b.id} 走路不安全措辞：${w}`);
      for (const w of r.spoilerGuard) assert.ok(!b.text.includes(w), `${b.id} 含 ${w}`);
    }
  }
});

test('现有 walking-sync 解析器全部接受（不丢条目）', () => {
  for (const r of data.routes) {
    const parsed = parseCorridorBeats(r.beats);
    assert.equal(parsed.length, r.beats.length, r.title);
    assert.ok(parsed.every((p) => p.speaker && p.text && p.triggerType === 'LANDMARK'));
  }
});

test('每个角色都有 CosyVoice 预设音色建议', () => {
  const presets = new Set(['bright_female', 'warm_female', 'deep_male', 'youth', 'elder']);
  for (const r of data.routes) {
    for (const c of r.cast) {
      assert.ok(presets.has(c.voicePreset), `${r.title}/${c.name}`);
      assert.ok(c.style, `${r.title}/${c.name}`);
    }
  }
});
