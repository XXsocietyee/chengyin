'use strict';
// r9 lead:路线公里数与章首「本章要走 N 站 · 约 M 分钟」对原型(实测 mp.html,5 条路线):
//   公里 = MAPS[id].km(沿路走的长度;小程序 = 烘好的清单 km,出发前 / 飞越路线卡 / 章首分钟同一个数);
//   每站 st.min = max(2, round(km·1000/站数/70)) + (i·7 % 3)(core.js:117-118),本章分钟 = 本章各站之和。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const flow = require('../../pages/play/utils/flow-walk.js');

// 原型实测:每条路线的公里数与各章分钟(data.js 采样,docs/handoff/proto-parity-1208/GATES-motion.md)
const PROTO = {
  9914601: { km: 1.61, chs: [[2, 7], [4, 17], [2, 7]] },
  9913301: { km: 0.66, chs: [[3, 9], [3, 9], [3, 9], [2, 5]] },
  9913601: { km: 2.24, chs: [[3, 15], [3, 15], [2, 9]] },
  9914001: { km: 1.11, chs: [[5, 14], [4, 13], [2, 5]] },   // 原型出发前读 1.14(另一份平面图),路线卡 1.11;小程序统一用清单的 1.11
  9914301: { km: 1.77, chs: [[2, 7], [4, 17], [2, 7]] },
};

test('清单 km 就是原型的路线公里数', () => {
  for (const id of Object.keys(PROTO)) {
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, '../assets/xfer-20261207/maps', id + '.json'), 'utf8'));
    assert.equal(m.km, PROTO[id].km, id);
  }
});

test('章首分钟 = 原型 st.min 之和(5 条路线逐章)', () => {
  for (const id of Object.keys(PROTO)) {
    const { km, chs } = PROTO[id];
    const nodes = []; let k = 0;
    chs.forEach(([n], ci) => { for (let j = 0; j < n; j++) nodes.push({ nodeId: ++k, chapterId: 'c' + ci, name: 's' + k, lat: 31.2 + k * 0.001, lng: 121.4 + k * 0.001 }); });
    chs.forEach(([n, min], ci) => {
      const r = flow.readingRoute(nodes, 'c' + ci, km);
      assert.equal(r.count, n, id + ' ch' + ci + ' count');
      assert.equal(r.minutes, min, id + ' ch' + ci + ' minutes');
    });
  }
});

test('同一个公里数:出发前、飞越路线卡、章首都读 _routeKm(r17-L31:服务端里程 → 清单 → 现算)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/utils/play-fly.js'), 'utf8');
  assert.match(src, /_routeKm\(\) \{[\s\S]*?parseFloat\(meta\.totalMileage\)[\s\S]*?L && L\.baked && L\.km/);
  assert.match(src, /const stats = \[\{ v: String\(this\._routeKm\(\) \|\| ''\), k: '公里' \}/);
  assert.doesNotMatch(src, /String\(L\.km\)/);
  const idx = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8');
  assert.match(idx, /flowWalk\.readingRoute\(nodes, chap0\.id, this\._routeKm && this\._routeKm\(\)\)/);
  assert.match(idx, /that\._flyManifest = d\.mapManifest \|\| null;/);
});

test('截图脚本把本主题清单随预览数据递进去,页面预览分支直接用(不靠 wx.request)', () => {
  const h = fs.readFileSync(path.join(ROOT, 'scripts/_shot_states.js'), 'utf8');
  assert.match(h, /data\.mapManifest = JSON\.parse\(fs\.readFileSync\(path\.join\(ROOT, 'assets\/xfer-20261207\/maps'/);
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/utils/play-fly.js'), 'utf8');
  assert.match(src, /this\.data\.isPreview && this\._flyManifest \? RF\.layoutFromManifest\(JSON\.parse\(JSON\.stringify\(this\._flyManifest\)\)\)/);
});

test('爷爷的画 的时段(原型 look.times = noon / dusk / night → 出发前「正午」):截图数据带上 times', () => {
  const { convert } = require('../../scripts/_shot_parity.js');
  assert.deepEqual(convert('爷爷的画').look.times, ['NOON', 'DUSK', 'NIGHT']);
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/utils/play-look.js'), 'utf8');
  assert.match(src, /\{ noon: '正午', dusk: '黄昏', night: '入夜' \}\[times\[0\]\] \|\| '午后'/);
});
