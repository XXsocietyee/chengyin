'use strict';
// sky-wp-d:开场飞越预渲染脚本(scripts/fly-render/render-fly.js)的平面反解必须与组件的投影(RF.project)互逆,
// 否则视频里的底图和站钉 / 路线对不上。
const test = require('node:test');
const assert = require('node:assert/strict');
const RF = require('../../pages/play/utils/route-fly.js');
const FR = require('../../scripts/fly-render/render-fly.js');

test('unproject(project(q)) = q:俯视、半倾、56° 骑行、带旋转与缩放', () => {
  const W = FR.LW; const H = FR.LH; const top = 0.6;
  const cams = [{ x: 800, y: 600, s: 0.5, rot: 0, tilt: 0 }, { x: 812, y: 640, s: 1.25, rot: 0.7, tilt: 30 }, { x: 300, y: 900, s: 1.25, rot: -2.1, tilt: 56 }];
  for (const c of cams) for (const q of [{ x: c.x, y: c.y }, { x: c.x + 40, y: c.y - 120 }, { x: c.x - 90, y: c.y + 60 }]) {
    const p = RF.project(c, q, W, H, top); assert.ok(p);
    const back = FR.unproject(c, p.x, p.y, W, H, top);
    assert.ok(Math.abs(back.x - q.x) < 1e-6 && Math.abs(back.y - q.y) < 1e-6, JSON.stringify({ c, q, back }));
  }
});

test('地平线以上(倾斜时屏幕顶部)反解为 null,画成底色而不是拉伸的地图', () => {
  assert.equal(FR.unproject({ x: 0, y: 0, s: 1, rot: 0, tilt: 56 }, 195, -2000, FR.LW, FR.LH, 0.6), null);
});

test('输出规格:竖屏 ≤ 720×1280', () => {
  assert.ok(FR.OW <= 720 && FR.OH <= 1280 && FR.OH > FR.OW);
});
