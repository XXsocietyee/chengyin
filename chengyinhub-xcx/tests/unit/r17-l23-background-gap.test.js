// r17 L23 / c7-I-2:后台被回收后冷启动,切走到现在的墙钟差补进用时(上限 30 分钟);主动暂停不补。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const gap = require('../../pages/play/utils/run-background-gap.js');

function mem() { const m = {}; return { m, setStorageSync: (k, v) => { m[k] = v; }, getStorageSync: (k) => m[k], removeStorageSync: (k) => { delete m[k]; } }; }
const scope = { memberId: '7', topicId: '9' };

test('切后台标记对上:补后台时长,读完清标记', () => {
  const s = mem();
  gap.mark(s, scope, 1000, true);
  const out = gap.adjust(s, scope, { state: 'paused', elapsedSeconds: 600, savedAt: 1000 }, 1000 + 120_000);
  assert.equal(out.elapsedSeconds, 720);
  assert.equal(s.m[gap.markKey(scope)], undefined);
});

test('上限 30 分钟;主动暂停(不在跑)不补;标记对不上不补', () => {
  const s = mem();
  gap.mark(s, scope, 1000, true);
  assert.equal(gap.adjust(s, scope, { elapsedSeconds: 0, savedAt: 1000 }, 1000 + 86_400_000).elapsedSeconds, 1800);
  gap.mark(s, scope, 1000, false);
  assert.equal(gap.adjust(s, scope, { elapsedSeconds: 5, savedAt: 1000 }, 99_999).elapsedSeconds, 5);
  gap.mark(s, scope, 1000, true);
  assert.equal(gap.adjust(s, scope, { elapsedSeconds: 5, savedAt: 2000 }, 99_999).elapsedSeconds, 5);
});

test('play 页:切后台快照写标记,冷启动恢复走 adjust', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8');
  assert.ok(src.includes('runBgGap.mark(wx, scope, saved && saved.savedAt, keepRunning && !paused)'));
  assert.ok(src.includes('const stored = runBgGap.adjust(wx, scope, readPausedRun(wx, scope), Date.now());'));
});
