'use strict';
// r17-L10 #11 定位触发语音 MVP(cloud-9 §2.2):精度门槛、半径下限、进圈停留、全局冷却 + 1 条队列、
// 旁白占用时排队、nodeId/phase 作用域、once 存档(重进不重播)、castId 透传、字幕时长。
const test = require('node:test');
const assert = require('node:assert/strict');
const ws = require('../../pages/play/utils/walking-sync.js');

const P = { lat: 31.2304, lng: 121.4737 };
const FAR = { lat: 31.2200, lng: 121.4737 };
const lm = (id, extra) => Object.assign({ id, triggerType: 'LANDMARK', lat: P.lat, lng: P.lng, radiusM: 35, text: id + ' 台词' }, extra || {});

test('解析:新增可选字段有默认值,非法值回落', () => {
  const [a, b] = ws.parseCorridorBeats([
    lm('a', { nodeId: 12, phase: 'ENROUTE', cooldownSec: 30, minAccuracyM: 40, castId: 'c_abc123', once: false, dwellSec: 8 }),
    lm('b', { phase: 'nowhere', castId: 'Bad Id', cooldownSec: -1 }),
  ]);
  assert.equal(a.nodeId, '12'); assert.equal(a.phase, 'enroute'); assert.equal(a.cooldownSec, 30);
  assert.equal(a.minAccuracyM, 40); assert.equal(a.castId, 'c_abc123'); assert.equal(a.once, false); assert.equal(a.landDwellSec, 8);
  assert.equal(b.nodeId, ''); assert.equal(b.phase, ''); assert.equal(b.castId, '');
  assert.equal(b.cooldownSec, ws.DEFAULT_COOLDOWN_SEC); assert.equal(b.minAccuracyM, ws.DEFAULT_MIN_ACCURACY_M); assert.equal(b.landDwellSec, 0);
});

test('精度差于 minAccuracyM 不触发也不消费;精度好了再触发;半径不小于精度的一半', () => {
  const e = ws.createWalkingSync({ beats: [lm('a')] });
  assert.equal(e.update(Object.assign({ accuracy: 120, now: 1000 }, P)), null);
  const hit = e.update(Object.assign({ accuracy: 20, now: 2000 }, P));
  assert.equal(hit && hit.id, 'a');
  // 40m 外、精度 90 的读数:minAccuracyM=100 时半径放大到 45m → 命中
  const e2 = ws.createWalkingSync({ beats: [lm('b', { minAccuracyM: 100, radiusM: 20 })] });
  assert.equal(e2.update({ lat: P.lat + 0.00036, lng: P.lng, accuracy: 90, now: 1000 }).id, 'b');
});

test('LANDMARK + dwellSec:要连续 2 个圈内读数且累计够秒数,出圈清零', () => {
  const e = ws.createWalkingSync({ beats: [lm('a', { dwellSec: 8 })] });
  assert.equal(e.update(Object.assign({ now: 0 }, P)), null);
  assert.equal(e.update(Object.assign({ now: 5000 }, P)), null);
  assert.equal(e.update(Object.assign({ now: 6000 }, FAR)), null);   // 出圈
  assert.equal(e.update(Object.assign({ now: 7000 }, P)), null);
  assert.equal(e.update(Object.assign({ now: 15500 }, P)).id, 'a');
});

test('全局冷却 + 最多 1 条队列:冷却结束仍在圈内就播,出圈就丢', () => {
  const near2 = { lat: P.lat + 0.002, lng: P.lng };
  const e = ws.createWalkingSync({ beats: [lm('a'), lm('b', { lat: near2.lat }), { id: 'p', triggerType: 'PROGRESS', progressMin: 0.5, text: '过半' }] });
  assert.equal(e.update(Object.assign({ now: 0 }, P)).id, 'a');
  assert.equal(e.update(Object.assign({ now: 10000 }, near2)), null);
  assert.equal(e.pending(), 'b');
  assert.equal(e.update(Object.assign({ now: 50000 }, FAR)), null);   // 冷却中出圈
  assert.equal(e.pending(), '', '出圈丢弃队列');
  assert.equal(e.update(Object.assign({ now: 95000 }, near2)).id, 'b', '没消费过,回来还能播');
  // PROGRESS 命中在冷却期:排队,到点后条件仍成立就播
  assert.equal(e.update(Object.assign({ now: 96000, progress: 0.6 }, FAR)), null);
  assert.equal(e.update(Object.assign({ now: 186000, progress: 0.6 }, FAR)).id, 'p');
});

test('旁白在念(busy)时排队,不抢声道;念完接着播', () => {
  const e = ws.createWalkingSync({ beats: [lm('a')] });
  assert.equal(e.update(Object.assign({ now: 0, busy: true }, P)), null);
  assert.equal(e.pending(), 'a');
  assert.equal(e.update(Object.assign({ now: 3000, busy: false }, P)).id, 'a');
});

test('nodeId 作用域:enroute/station 只在目标站是它且未完成时生效;after 只在完成后', () => {
  const e = ws.createWalkingSync({ beats: [
    lm('go', { nodeId: 7, phase: 'enroute', cooldownSec: 0 }),
    lm('end', { nodeId: 7, phase: 'after', cooldownSec: 0 }),
  ] });
  assert.equal(e.update(Object.assign({ now: 0, targetNodeId: 8 }, P)), null, '走回头路去别的站不触发');
  assert.equal(e.update(Object.assign({ now: 1000, targetNodeId: 7 }, P)).id, 'go');
  assert.equal(e.update(Object.assign({ now: 2000, targetNodeId: 8 }, P)), null);
  assert.equal(e.update(Object.assign({ now: 3000, targetNodeId: 8, doneNodeIds: [7] }, P)).id, 'end');
});

test('once 存档:firedIds 回灌后重进不重播;once:false 出圈才能再播', () => {
  const e = ws.createWalkingSync({ beats: [lm('a'), lm('r', { once: false, cooldownSec: 0, lat: P.lat + 0.002 })] });
  assert.equal(e.update(Object.assign({ now: 0 }, P)).id, 'a');
  const again = ws.createWalkingSync({ beats: [lm('a')], fired: e.firedIds() });
  assert.equal(again.update(Object.assign({ now: 0 }, P)), null);
  const rp = { lat: P.lat + 0.002, lng: P.lng };
  assert.equal(e.update(Object.assign({ now: 100000 }, rp)).id, 'r');
  assert.equal(e.update(Object.assign({ now: 101000 }, rp)), null);
  e.update(Object.assign({ now: 102000 }, FAR));
  assert.equal(e.update(Object.assign({ now: 103000 }, rp)).id, 'r');
  assert.deepEqual(e.firedIds(), ['a']);
});

test('castId / nodeId / phase 透传给字幕;字幕时长 4–15s', () => {
  const e = ws.createWalkingSync({ beats: [lm('a', { castId: 'c_abc123', speaker: '旧名字' })] });
  const hit = e.update(Object.assign({ now: 0 }, P));
  assert.equal(hit.castId, 'c_abc123'); assert.equal(hit.speaker, '旧名字');
  assert.equal(ws.cueMs('短'), 4000);
  assert.equal(ws.cueMs('字'.repeat(30)), 7500);
  assert.equal(ws.cueMs('字'.repeat(200)), 15000);
});

test('自检:认 L29 内容稿的叫法 approach / arrival 与提议 castId(host / zhongbo),作用域同 enroute / station', () => {
  const beats = ws.parseCorridorBeats([
    lm('l29-a', { nodeId: 9913021, phase: 'approach', castId: 'host', speaker: '主播' }),
    lm('l29-b', { nodeId: 9913021, phase: 'arrival', castId: 'zhongbo' }),
    lm('bad', { phase: 'later', castId: '钟伯' }),
  ]);
  assert.equal(beats[0].phase, 'enroute'); assert.equal(beats[0].castId, 'host'); assert.equal(beats[0].speaker, '主播');
  assert.equal(beats[1].phase, 'station'); assert.equal(beats[1].castId, 'zhongbo');
  assert.equal(beats[2].phase, ''); assert.equal(beats[2].castId, '');
  assert.equal(ws.parseCorridorBeats([lm('c', { castId: 'c_abc123' })])[0].castId, 'c_abc123', '人物表 id 照旧');
});
