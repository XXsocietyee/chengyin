'use strict';
// r17-L29：三条 MVP 线的到点语音内容草稿（docs/delivery/r17/L29-corridor-beats.json）合同检查。
// 只校验内容数据，不改引擎；引擎兼容性用现有 walking-sync.parseCorridorBeats 证明。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..', '..', '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/delivery/r17/L29-corridor-beats.json'), 'utf8'));
const snapshot = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/handoff/official-20-topics-snapshot.json'), 'utf8'));
const { parseCorridorBeats } = require('../../pages/play/utils/walking-sync.js');

const PHASES = ['approach', 'arrival', 'enroute'];
const UNSAFE = ['看手机', '低头', '盯着屏幕', '边走边看', '闭上眼', '跑过去', '快跑'];

test('三条默认 MVP 线都在，且每条线覆盖全部站点', () => {
  assert.deepEqual(data.routes.map((r) => r.topicId), [9913001, 9913901, 9914301]);
  for (const r of data.routes) {
    const topic = snapshot.find((t) => String(t.id) === String(r.topicId));
    assert.ok(topic, r.name);
    const nodeIds = topic.nodes.map((n) => Number(n.id));
    const covered = [...new Set(r.corridorBeats.map((b) => b.nodeId))];
    assert.deepEqual(covered, nodeIds, `${r.name} 站点顺序与快照一致`);
  }
});

test('每站恰好 1 条接近 + 1 条到站，途中每段 ≤2 条', () => {
  for (const r of data.routes) {
    const byNode = new Map();
    for (const b of r.corridorBeats) {
      const k = byNode.get(b.nodeId) || { approach: 0, arrival: 0, enroute: 0 };
      k[b.phase] += 1;
      byNode.set(b.nodeId, k);
    }
    for (const [nid, k] of byNode) {
      assert.equal(k.approach, 1, `${nid} approach`);
      assert.equal(k.arrival, 1, `${nid} arrival`);
      assert.ok(k.enroute <= 2, `${nid} enroute`);
    }
  }
});

test('字段齐全、每句 ≤40 字、说话人在本线人物表里', () => {
  for (const r of data.routes) {
    const cast = new Set(r.cast.map((c) => c.castId));
    const ids = new Set();
    for (const b of r.corridorBeats) {
      assert.ok(!ids.has(b.id), b.id); ids.add(b.id);
      assert.ok(PHASES.includes(b.phase), b.id);
      assert.ok(cast.has(b.castId), b.id);
      assert.ok(Number.isInteger(b.cooldownSec) && b.cooldownSec > 0, b.id);
      assert.ok(Number.isInteger(b.minAccuracyM) && b.minAccuracyM > 0, b.id);
      assert.ok(b.text && [...b.text].length <= 40, `${b.id} ${b.text}`);
      if (b.phase === 'enroute') assert.ok(b.progressMin > 0 && b.progressMin < 1, b.id);
      for (const w of UNSAFE) assert.ok(!b.text.includes(w), `${b.id} 走路不安全措辞：${w}`);
    }
  }
});

test('不出现谜底关键词（各线 spoilerGuard）', () => {
  for (const r of data.routes) {
    assert.ok(r.spoilerGuard.length > 0);
    for (const b of r.corridorBeats) {
      for (const w of r.spoilerGuard) assert.ok(!b.text.includes(w), `${b.id} 含 ${w}`);
    }
  }
});

test('现有 walking-sync 解析器全部接受（不丢条目）', () => {
  for (const r of data.routes) {
    const parsed = parseCorridorBeats(r.corridorBeats);
    assert.equal(parsed.length, r.corridorBeats.length, r.name);
    assert.ok(parsed.every((p) => p.speaker && p.text));
  }
});

test('每个角色都有 CosyVoice 预设音色建议', () => {
  const presets = new Set(['bright_female', 'warm_female', 'deep_male', 'youth', 'elder']);
  for (const r of data.routes) {
    for (const c of r.cast) {
      assert.ok(presets.has(c.voicePreset), `${r.name}/${c.castId}`);
      assert.ok(c.style, `${r.name}/${c.castId}`);
    }
  }
});
