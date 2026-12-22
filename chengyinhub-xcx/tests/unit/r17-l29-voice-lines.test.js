'use strict';
// r17-L29：三条线的沿途语音内容草稿（docs/delivery/r17/L29-corridor-beats-draft.json）合同检查。
// Round-2：以 origin/feat/r17-L10 已实现的 schema 与 id 为准（69ccd318：CorridorBeatRules.java、walking-sync.js、
// sql/draft_20261222_r17_l10_corridor_beats.sql、L10-corridor-beats-draft.json）。
//  - phase ∈ enroute/station/after/approach/arrival；castId ^[a-z][a-z0-9_]{1,23}$；每份 ≤32；
//    radiusM 5–1000、cooldownSec 0–3600、minAccuracyM 5–500；nodeId 正整数。
//  - 9913001 夜巡：草稿 beats 必须与 L10 的 30 条逐条相同（下方 L10_9913001 固定清单）；
//    能读到 origin/feat/r17-L10 时再逐字段对照 L10 的 JSON 草稿与 SQL 草稿，并用 L10 的 walking-sync 解析一遍。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..', '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/delivery/r17/L29-corridor-beats-draft.json'), 'utf8'));
const snapshot = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/handoff/official-20-topics-snapshot.json'), 'utf8'));
const { parseCorridorBeats } = require('../../pages/play/utils/walking-sync.js');

// CorridorBeatRules.java（origin/feat/r17-L10）
const L10_PHASES = ['enroute', 'station', 'after', 'approach', 'arrival'];
const L10_CANON = { approach: 'enroute', arrival: 'station' };
const L10_MAX_BEATS = 32;
const L10_CAST_ID = /^[a-z][a-z0-9_]{1,23}$/;
const L10_TRIGGERS = ['LANDMARK', 'PROGRESS', 'DWELL', 'APPROACH']; // APPROACH 在 walking-sync 里按 LANDMARK 处理
// L10 草稿 / SQL 里 9913001 的 30 条：id | phase | triggerType | castId
const L10_9913001 = [
  'l29-9913021-approach|approach|APPROACH|host', 'l29-9913021-arrival|arrival|LANDMARK|zhongbo',
  'l29-9913022-enroute1|enroute|PROGRESS|zhongbo', 'l29-9913022-approach|approach|APPROACH|host',
  'l29-9913022-arrival|arrival|LANDMARK|meigu', 'l29-9913023-approach|approach|APPROACH|zhongbo',
  'l29-9913023-arrival|arrival|LANDMARK|meigu', 'l29-9913024-enroute1|enroute|PROGRESS|host',
  'l29-9913024-enroute2|enroute|PROGRESS|zhongbo', 'l29-9913024-approach|approach|APPROACH|host',
  'l29-9913024-arrival|arrival|LANDMARK|meigu', 'l29-9913025-enroute1|enroute|PROGRESS|zhongbo',
  'l29-9913025-enroute2|enroute|PROGRESS|host', 'l29-9913025-approach|approach|APPROACH|zhongbo',
  'l29-9913025-arrival|arrival|LANDMARK|zhongbo', 'l29-9913026-enroute1|enroute|PROGRESS|anon',
  'l29-9913026-approach|approach|APPROACH|anon', 'l29-9913026-arrival|arrival|LANDMARK|anon',
  'l29-9913027-enroute1|enroute|PROGRESS|alian', 'l29-9913027-approach|approach|APPROACH|alian',
  'l29-9913027-arrival|arrival|LANDMARK|host', 'l29-9913028-enroute1|enroute|PROGRESS|zhongbo',
  'l29-9913028-approach|approach|APPROACH|meigu', 'l29-9913028-arrival|arrival|LANDMARK|host',
  'l29-9913030-enroute1|enroute|PROGRESS|pan', 'l29-9913030-approach|approach|APPROACH|host',
  'l29-9913030-arrival|arrival|LANDMARK|meigu', 'l29-9913031-enroute1|enroute|PROGRESS|zhongbo',
  'l29-9913031-approach|approach|APPROACH|alian', 'l29-9913031-arrival|arrival|LANDMARK|meigu',
];
const UNSAFE = ['看手机', '低头', '盯着屏幕', '边走边看', '闭上眼', '跑过去', '快跑'];
const all = (r) => r.beats.concat(r.reserve);
const yexun = data.routes.find((r) => r.topicId === 9913001);

function l10File(rel) {
  try {
    return execFileSync('git', ['show', `origin/feat/r17-L10:${rel}`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    return null;
  }
}

test('三条线都在，nodeId 都是快照里的站点', () => {
  assert.deepEqual(data.routes.map((r) => r.topicId), [9913001, 9913901, 9914301]);
  assert.equal(yexun.title, '夜巡');
  for (const r of data.routes) {
    const topic = snapshot.find((t) => String(t.id) === String(r.topicId));
    assert.ok(topic, r.title);
    const ids = new Set(topic.nodes.map((n) => Number(n.id)));
    for (const b of all(r)) assert.ok(ids.has(b.nodeId), `${b.id} nodeId 在快照站点里`);
  }
});

test('入库条目符合 L10 的 CorridorBeatRules', () => {
  for (const r of data.routes) {
    assert.ok(r.beats.length <= L10_MAX_BEATS, `${r.title} ≤32`);
    for (const b of r.beats) {
      assert.ok(L10_PHASES.includes(b.phase), `${b.id} phase`);
      assert.ok(L10_TRIGGERS.includes(b.triggerType), `${b.id} triggerType`);
      assert.ok(Number.isInteger(b.nodeId) && b.nodeId > 0, b.id);
      if ('radiusM' in b) assert.ok(b.radiusM >= 5 && b.radiusM <= 1000, b.id);
      assert.ok(b.cooldownSec >= 0 && b.cooldownSec <= 3600, b.id);
      assert.ok(b.minAccuracyM >= 5 && b.minAccuracyM <= 500, b.id);
      assert.ok(!('castId' in b) || L10_CAST_ID.test(b.castId), `${b.id} castId 形式`);
      assert.ok(!('lat' in b) && !('lng' in b), `${b.id} 坐标落库时按 nodeId 取`);
      assert.equal(b.review, 'owner');
    }
  }
});

test('9913001 与 L10 已实现的 30 条 id / phase / triggerType / castId 逐条相同、没有备选', () => {
  assert.deepEqual(yexun.beats.map((b) => [b.id, b.phase, b.triggerType, b.castId].join('|')), L10_9913001);
  assert.deepEqual(yexun.reserve, []);
  for (const b of yexun.beats) {
    assert.ok(b.id.startsWith(`l29-${b.nodeId}-`), b.id);
    if (b.triggerType === 'PROGRESS') assert.ok(b.progressMin > 0 && b.progressMin < 1 && !('radiusM' in b), b.id);
    else assert.equal(b.radiusM, b.phase === 'approach' ? 150 : 35, b.id);
    assert.ok(yexun.cast.some((c) => c.castId === b.castId && c.name === b.speaker), `${b.id} castId/speaker 对得上人物表`);
  }
});

test('9913001 与 origin/feat/r17-L10 的 JSON 草稿、SQL 草稿逐字段一致（读得到 L10 分支时）', (t) => {
  const json = l10File('docs/delivery/r17/L10-corridor-beats-draft.json');
  const sql = l10File('sql/draft_20261222_r17_l10_corridor_beats.sql');
  if (!json || !sql) { t.skip('本地没有 origin/feat/r17-L10'); return; }
  const l10 = JSON.parse(json).routes.find((r) => r.topicId === 9913001);
  assert.deepEqual(yexun.beats, l10.beats);
  // SQL：每行 SELECT ord, bid, nid, cid, phase, cast_id, spk, trig, radius, cd, acc, pm, txt
  const end = sql.indexOf('n.topic_id = 9913001');
  const seg = sql.slice(sql.lastIndexOf('UPDATE cms_topic', end), end);
  const rows = [...seg.matchAll(/SELECT \d+ AS ord, '([^']+)' AS bid, (\d+) AS nid, (\d+) AS cid, '(\w+)' AS phase, '(\w+)' AS cast_id, '([^']+)' AS spk, '(\w+)' AS trig, (NULL|\d+) AS radius, (\d+) AS cd, (\d+) AS acc, (NULL|[\d.]+) AS pm, '([^']+)' AS txt/g)];
  assert.equal(rows.length, yexun.beats.length, 'SQL 行数');
  rows.forEach((m, i) => {
    const b = yexun.beats[i];
    const num = (v) => (v === 'NULL' ? undefined : Number(v));
    assert.deepEqual(
      [m[1], Number(m[2]), Number(m[3]), m[4], m[5], m[6], m[7], num(m[8]), Number(m[9]), Number(m[10]), num(m[11]), m[12]],
      [b.id, b.nodeId, b.chapterId, b.phase, b.castId, b.speaker, b.triggerType, b.radiusM, b.cooldownSec, b.minAccuracyM, b.progressMin, b.text],
      b.id,
    );
  });
});

test('L10 的 walking-sync 解析草稿：一条不丢，phase 规范化、castId 保留（读得到 L10 分支时）', (t) => {
  const src = l10File('chengyinhub-xcx/pages/play/utils/walking-sync.js');
  if (!src) { t.skip('本地没有 origin/feat/r17-L10'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'l29-l10-'));
  const file = path.join(dir, 'walking-sync.js');
  fs.writeFileSync(file, src);
  try {
    const l10Parse = require(file).parseCorridorBeats;
    for (const r of data.routes) {
      const parsed = l10Parse(r.beats);
      assert.equal(parsed.length, r.beats.length, r.title);
      parsed.forEach((p, i) => {
        const b = r.beats[i];
        assert.equal(p.id, b.id);
        assert.equal(p.nodeId, String(b.nodeId));
        assert.equal(p.phase, L10_CANON[b.phase] || b.phase, b.id);
        assert.equal(p.castId, b.castId || '', b.id);
        assert.equal(p.cooldownSec, b.cooldownSec, b.id);
      });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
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

test('现有 r16-z25 walking-sync 解析器全部接受（老客户端不丢条目）', () => {
  for (const r of data.routes) {
    const parsed = parseCorridorBeats(r.beats);
    assert.equal(parsed.length, r.beats.length, r.title);
    assert.ok(parsed.every((p) => p.speaker && p.text));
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
