'use strict';
// 星尘、城市的抽象路线底下垫的那张掷骰场景远景：压多暗、跟着镜头挪多少。两张路线图（route-fly、run-map）共用。图的地址由掷骰那边给，这里不下图。
const DIM = { stardust: 0.3, cyber: 0.62 }, LIGHT = { 'stardust.white': 0.84 };   // 白底那一色本来是亮的，压得更多
const near = (v) => Math.max(-1, Math.min(1, v));
/** 盖多深的黑，0～1 */
const dimOf = (look, pal) => LIGHT[look + '.' + pal] || DIM[look] || 0;
/** 镜头在路线图上哪儿 → 远景挪多少像素：最多左右 5%、上下 4% 屏 */
const shift = (cam, L, W, H) => [+(near(1 - 2 * cam.x / L.W) * W * 0.05).toFixed(1), +(near(1 - 2 * cam.y / L.H) * H * 0.04).toFixed(1)];
/** 哪几套垫远景；这几套代码画的底不带底色，透出后面 */
const has = (look) => look in DIM;
/** 灯在图的下半截的那一套：图占上半，下半接倒影 */
const fold = (look) => look === 'cyber';
module.exports = { dimOf, shift, has, fold };
