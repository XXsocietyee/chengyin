#!/usr/bin/env node
'use strict';
// r17-L21:可在本机复算的前后数字(node docs/delivery/r17/L21-perf-numbers.js)。不随包。
const path = require('path');
const XCX = path.resolve(__dirname, '../../../chengyinhub-xcx');
global.getApp = () => ({ getUserID: () => '1', globalData: {} });
const { createPlayTrail } = require(path.join(XCX, 'pages/play/utils/play-trail.js'));
const { listPatch } = require(path.join(XCX, 'pages/play/utils/list-patch.js'));
const kb = (n) => (n / 1024).toFixed(1) + ' KB';

// 1) 轨迹:走 2 小时(1.4m/s,每 8m 一个点 ≈ 1260 点),读正文时每次 _flushTrail 发多少
const mem = { s: {}, getStorageSync(k) { return this.s[k]; }, setStorageSync(k, v) { this.s[k] = v; }, removeStorageSync(k) { delete this.s[k]; } };
const trail = createPlayTrail(mem, 't#1', () => 0);
let lat = 31.23, lng = 121.47;
for (let i = 0; i < 1260; i += 1) { lat += 0.00006 * Math.sin(i / 40); lng += 0.00006 * Math.cos(i / 55); trail.note({ latitude: lat, longitude: lng, accuracy: 10 }); }
const perSend = JSON.stringify(trail.lines()).length;
const sendsPerHour = 3600 / 6;   // 步行 1.4m/s,每 ~6s 一个 ≥8m 的新点,3s 节流放行
console.log('[P1-4] 轨迹一次 setData', kb(perSend), '; 读正文 1 小时(之前)≈', sendsPerHour, '次 ×', kb(perSend), '=', kb(perSend * sendsPerHour), '→ 之后 0(地图不在屏上不发)');

// 2) 站点完成:20 站、每站约 1.2KB(名字 / 地址 / 钩子 / 状态)只变 1 站
const node = (i, done) => ({ nodeId: i, name: '第' + i + '站 ' + 'x'.repeat(40), address: '某路 ' + i + ' 号', hookText: '钩'.repeat(300), done, chapterId: 1 + (i % 4), lat: 31.2 + i / 1000, lng: 121.4 + i / 1000 });
const before = Array.from({ length: 20 }, (_, i) => node(i, i < 5));
const after = before.map((n) => Object.assign({}, n)); after[5] = node(5, true);
const full = JSON.stringify({ nodes: after }).length; const patch = JSON.stringify(listPatch('nodes', before, after)).length;
console.log('[P2-2] 站点完成 nodes:整表', kb(full), '→ 按下标', kb(patch), '(−' + Math.round((1 - patch / full) * 100) + '%)');
const para = (i, inn) => ({ i, text: '段'.repeat(80), audioKey: 'ch' + i, in: inn, dir: 'up', d: 0, kind: 'text' });
const pb = Array.from({ length: 40 }, (_, i) => para(i, i < 12)); const pa = pb.map((p, i) => (i === 12 || i === 13 ? para(i, true) : Object.assign({}, p)));
const pf = JSON.stringify({ chapterParas: pa }).length; const pp = JSON.stringify(listPatch('chapterParas', pb, pa)).length;
console.log('[P2-2 待批] 同章重铺 chapterParas(40 段,显形 2 段):整表', kb(pf), '→ 按下标', kb(pp), '(−' + Math.round((1 - pp / pf) * 100) + '%)');

// 3) 飞越状态循环(低端机):逻辑层轮询 20Hz → 10Hz;开场飞越约 12s → 约 240 → 120 次 frameAt + 签名
console.log('[P1-1] 低端机状态循环 50ms → 100ms(每段飞越轮询次数减半);毛玻璃 / 模糊 3 处 + 彩纸画布在低端机不挂');
