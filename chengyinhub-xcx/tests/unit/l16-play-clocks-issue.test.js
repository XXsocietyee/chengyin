'use strict';
// r17-L16 §8 进度钟常驻顶栏 + §7「遇到问题」:选类别 → 一句话 → 同时提交本局反馈与客服工单 → 可进客服会话。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (rel) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');

const modals = [], toasts = [];
function stub(rel, exp) { const f = require.resolve(rel); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; }
stub('../../utils/modal.js', { show: (o) => { modals.push(o); if (o._auto) o._auto(); } });
stub('../../utils/toast.js', (t) => toasts.push(t));
const ov = require('../../pages/play/utils/play-hud-overlays.js');

test('进度钟:每个钟一圈分段环(最多 12 段)+ 值/格;没有钟 = 空数组(顶栏不出)', () => {
  const v = ov.hudClocks({ rpg: { clocks: [{ key: 'counter.alarm', label: '警报', value: 2, max: 4 }, { key: 'counter.big', label: '大', value: 20, max: 20 }] } });
  assert.deepEqual(v[0], { key: 'counter.alarm', label: '警报', t: '2/4', segs: [{ on: true }, { on: true }, { on: false }, { on: false }] });
  assert.equal(v[1].segs.length, 12);
  assert.deepEqual(ov.hudClocks({ rpg: null }), []);
  assert.deepEqual(ov.hudClocks(null), []);
  assert.deepEqual(ov.data.hudClocks, [], 'Skyline wx:for 初值必须是数组');
  assert.ok(require('../../pages/play/utils/for-src.js').includes('hudClocks'));
});

test('进度钟画在顶栏进度药丸左边,复用 ring.wxs;没有钟不渲染', () => {
  const w = read('pages/play/index.wxml');
  assert.match(w, /<view class="hud-clk" wx:for="\{\{hudClocks\}\}" wx:key="key" aria-label="\{\{item\.label\}\} \{\{item\.t\}\}"><image class="hud-clk__r" src="\{\{ring\.svg\(item\.segs\)\}\}"[^>]*\/><text>\{\{item\.t\}\}<\/text><\/view><view class="gpill-hit"(?:"[^"]*"|[^>"])*><view class="theme-gpill lk-num"/);
  assert.match(read('pages/play/utils/play-hud-overlays.js'), /hudRpg: card\.attributes\.length \? rpgCells\(card\) : \[\], hudClocks: hudClocks\(card\),/);
});

// integ/r17:L16 小程序端「遇到问题」(play-issue.js)与 r17-L22 的「遇到问题」(cy-play-report,同样提交 /api/play/feedback/submit + /api/support/ticket)重复,
// 合并时保留 L22 的一处入口,这里只留进度钟两条。
