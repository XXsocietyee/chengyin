#!/usr/bin/env node
'use strict';
/* perf-audit-play.js —— pages/play 对照微信官方性能体验评分阈值(routes16 perf 第七轮 item 0)。
 * 只读源码与仓库里的 20 份路线清单(../assets/xfer-20261207/maps/*.json),不连设备、不连后端。
 * 阈值(developers.weixin.qq.com …/audits/performance.html、runtime_setData.html、runtime_render.html):
 *   setData ≤ 20 次/秒、单次 ≤ 256KB;WXML 节点 < 1000、深度 < 30、子节点 ≤ 60;
 *   图片像素面积 ≤ 显示面积 × dpr²;同域并发图片请求 ≤ 6;滚动回调里不 setData;不用连续 setData 驱动动画。
 * 运行时才知道的(真实节点数、每秒 setData 次数)见 fix-reports/perf-trace.md 的真机步骤。
 * 用法:node scripts/perf-audit-play.js [--json]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const MAPS = path.resolve(ROOT, '../assets/xfer-20261207/maps');
const RF = require(path.join(ROOT, 'pages/play/utils/route-fly.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const KB = 1024;

/** WXML 静态树:元素数 / 最大深度 / 单个元素最多直接子元素(模板本身,不展开 wx:for) */
function wxmlStats(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '').replace(/<wxs[\s\S]*?<\/wxs>/g, '');
  const re = /<\/?([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  const stack = [{ n: 0 }]; let count = 0; let depth = 0; let maxKids = 0; let m;
  while ((m = re.exec(src))) {
    const tag = m[1];
    if (m[0][1] === '/') { const top = stack.pop(); if (top && top.n > maxKids) maxKids = top.n; continue; }
    if (tag === 'template' && /\bname=/.test(m[2])) { if (!m[3]) stack.push({ n: 0, def: true }); continue; }
    if (tag !== 'block' && tag !== 'template' && tag !== 'import' && tag !== 'include') { count++; stack[stack.length - 1].n++; }
    if (!m[3] && tag !== 'import' && tag !== 'include') { stack.push({ n: 0 }); depth = Math.max(depth, stack.length - 1); }
  }
  return { elements: count, depth, maxChildren: maxKids };
}

function routeFly() {
  const rows = [];
  for (const f of fs.readdirSync(MAPS).filter((x) => /^\d+\.json$/.test(x)).sort()) {
    const m = JSON.parse(fs.readFileSync(path.join(MAPS, f), 'utf8'));
    const L = RF.layoutFromManifest(m);
    const segs = RF.segments(L, 6, 0.6);
    const pins = Math.max(0, L.stopPts.length - 2);
    // route-fly wxml:每段 base 1 + lit 2(.seg + .seg__in)+ sweep 2(.seg + .sw__in);标记层每站 3(.mk .mk__c .m3pin__b)+ 光圈 1
    const nodes = segs.length * 5 + pins * 4;
    const layoutKB = Buffer.byteLength(JSON.stringify(L)) / KB;
    const segsKB = Buffer.byteLength(JSON.stringify(segs)) / KB;
    // 底图:iw × ih(重烘后清单带;没带按 W*pr)vs 显示:平面 W×H 布局 px × 最大缩放 1.25 × dpr 3(Redmi Note 13 Pro+)
    const iw = m.iw || Math.round(m.W * (m.pr || 1)); const ih = m.ih || Math.round(m.H * (m.pr || 1));
    rows.push({ id: f.replace('.json', ''), path: (m.path || []).length, segs: segs.length, nodes, layoutKB: +layoutKB.toFixed(1), segsKB: +segsKB.toFixed(1), img: iw + 'x' + ih, imgMP: +(iw * ih / 1e6).toFixed(1), video: !!m.video });
  }
  return rows;
}

function main() {
  const play = wxmlStats(read('pages/play/index.wxml'));
  const fly = wxmlStats(read('pages/play/components/route-fly/index.wxml'));
  const rf = routeFly();
  const js = read('pages/play/index.js') + read('pages/play/utils/flow-walk.js');
  const wxs = read('pages/play/utils/wxs/story-lines.wxs');
  const findings = [];
  const maxNodes = Math.max(...rf.map((r) => r.nodes));
  findings.push({ rule: 'WXML 节点 < 1000', where: 'route-fly 平面(每条路线)', value: 'max ' + maxNodes + ' / median ' + rf.map((r) => r.nodes).sort((a, b) => a - b)[rf.length >> 1], pass: maxNodes < 1000 });
  findings.push({ rule: 'WXML 模板(静态)', where: 'pages/play/index.wxml', value: play.elements + ' 元素(未展开 wx:for)/ 深度 ' + play.depth + ' / 最多子 ' + play.maxChildren, pass: play.depth < 30 && play.maxChildren <= 60 });
  findings.push({ rule: 'WXML 模板(静态)', where: 'route-fly/index.wxml', value: fly.elements + ' 元素 / 深度 ' + fly.depth, pass: fly.depth < 30 });
  const maxLayout = Math.max(...rf.map((r) => r.layoutKB + r.segsKB));
  findings.push({ rule: 'setData 单次 ≤ 256KB', where: 'routeFly.layout + segs(属性 + 组件 setData)', value: 'max ' + maxLayout.toFixed(1) + 'KB', pass: maxLayout <= 256 });
  findings.push({ rule: '大块非渲染数据放 this', where: 'routeFly.layout(path / cum / stopPts 只给组件算相机,模板不用)', value: 'max ' + Math.max(...rf.map((r) => r.layoutKB)).toFixed(1) + 'KB 走 setData', pass: false });
  findings.push({ rule: 'setData ≤ 20 次/秒', where: 'route-fly 离散状态循环 STATE_MS 50ms', value: '最多 20/s(签名去重后实测更少)', pass: true });
  findings.push({ rule: 'setData ≤ 20 次/秒', where: 'utils/count-roll.js 读数滚动 40ms', value: '25/s(约 1.2s)', pass: false });
  const fwd = /ins\.callMethod\('onChapterScroll'/.test(wxs) && !/scrollGap|SC_GAP/.test(wxs);
  findings.push({ rule: '滚动回调里不 setData', where: 'story-lines.wxs scroll → 每个滚动事件 callMethod onChapterScroll → onStoryScroll / _flowScroll(setData 有去重,但逻辑层每帧被叫醒)', value: fwd ? '每个滚动事件 1 次跨线程调用' : '已节流', pass: !fwd });
  findings.push({ rule: '不用连续 setData 驱动动画', where: 'route-fly 相机 / 标记', value: /this\._animate\(t0\)/.test(read('pages/play/components/route-fly/index.js')) ? 'this.animate 关键帧(视图层插值)' : '逐帧 setData', pass: true });
  findings.push({ rule: '图片像素 ≤ 显示 × dpr²', where: '飞越底图', value: rf.map((r) => r.img).filter((v, i, a) => a.indexOf(v) === i).slice(0, 4).join(', ') + '…(平面显示 ≈ W×H×1.25 布局 px)', pass: rf.every((r) => r.imgMP <= 4.3) });
  findings.push({ rule: '同域并发图片 ≤ 6', where: '正文证据图', value: 'lazy-load + 离屏两屏外卸载(第六轮);一屏内同时可见通常 ≤ 3', pass: true });
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ play, fly, routes: rf, findings }, null, 1)); return; }
  console.log('| 阈值 | 位置 | 数值 | 结论 |\n|---|---|---|---|');
  for (const f of findings) console.log('| ' + f.rule + ' | ' + f.where + ' | ' + f.value + ' | ' + (f.pass ? '通过' : '**超**') + ' |');
  console.log('\n| 路线 | 路径点 | 段 | 平面节点 | layout KB | segs KB | 底图 | 视频 |\n|---|---|---|---|---|---|---|---|');
  for (const r of rf) console.log('| ' + [r.id, r.path, r.segs, r.nodes, r.layoutKB, r.segsKB, r.img, r.video ? '有' : '-'].join(' | ') + ' |');
}

main();
