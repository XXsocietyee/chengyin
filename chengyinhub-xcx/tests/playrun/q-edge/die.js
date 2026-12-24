'use strict';
// 故事页那颗小骰子离屏边多远。真模板、真样式、真逻辑放进浏览器量。root 换成改以前那一份就量改前。
// 三种地方：跟在正文后面；跟在做完的那一站后面（没有正文，页面那一块不留边）；章末跟着手指滚进来（量 21 档）。
// shrink：宿主被收成内容那么宽时也量一遍
const fs = require('fs'), path = require('path');
const HERE = path.resolve(__dirname, '../../..'), LOOKS = ['stardust', 'paper', 'survival', 'cyber'], read = (f) => fs.readFileSync(f, 'utf8');
function html(root) {
  const D = path.join(root, 'pages/playrun/components/story-die'), { bundle } = require(path.join(root, 'scripts/dice-shot/bundle.js'));
  return `<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}wx-view,wx-text{display:block;box-sizing:content-box}#rd{position:absolute;inset:0;overflow:hidden;font-family:"Noto Sans CJK SC",sans-serif}.ln{margin:0 7.733vw 5.6vw}.stop{margin:0 7.733vw 5.6vw;opacity:.6}</style><style id="css"></style><div id="rd"></div>
<script>Behavior=b=>b;Component=d=>{window.DEF=d}</script><script>${bundle(path.join(D, 'index.js'), 'IDX')}</script><script>${bundle(path.join(D, 'demo.js'), 'DEMO')}</script><script>${bundle(path.join(root, 'pages/playrun/skins/index.js'), 'SKINS')}</script><script>${read(path.join(root, 'tests/playrun/m7-e/mini-wx.js'))}</script>
<script>const WXML=${JSON.stringify(read(path.join(D, 'index.wxml')))},WXSS=${JSON.stringify(read(path.join(D, 'index.wxss')))};
window.put=(name,look,kind,shrink)=>{document.getElementById('css').textContent=MINI.px(WXSS,innerWidth).replace(/:host/g,'#host');const s=SKINS.skin(look,'default'),rd=document.getElementById('rd');if(window.live)live.life('detached');rd.innerHTML='';rd.style.background=s.bg;rd.style.color=s.ink;rd.style.fontSize=MINI.px(look==='paper'?'35rpx':'31rpx',innerWidth);rd.style.lineHeight=look==='paper'?1.95:1.9;rd.scrollTop=0;
const ln=(t,c)=>{const p=document.createElement('div');p.className=c||'ln';p.textContent=t;rd.append(p);return p};
if(kind!=='end'){ln('你把录音机抱到窗台上，喇叭朝着河。');ln('照片墙 · 做完的那一站','stop')}
const row=document.createElement('div'),host=document.createElement('div');host.id='host';if(kind==='text')row.className='ln';if(shrink)row.style.cssText='display:flex;flex-direction:column;align-items:flex-start';row.append(host);rd.append(row);
const g=Object.assign({},DEMO.states[name],{look,pal:'default',reduced:false});if(kind==='lone')g.data=Object.assign({},g.data,{text:''});window.live=MINI.mount(host,DEF,WXML,g,()=>{});if(kind!=='end')ln('对岸的灯亮了一下，又灭了。');live.life('detached');return true};
window.gap=()=>{const e=document.querySelector('.sd__face'),q=(e||document.body).getBoundingClientRect(),n=document.querySelector('.sd__die').getBoundingClientRect(),p=[...document.querySelectorAll('.ln,.stop')].map(x=>x.getBoundingClientRect());return{l:Math.min(q.left,n.left),r:innerWidth-Math.max(q.right,n.right),hit:p.some(x=>n.top<x.bottom-1&&n.bottom>x.top+1&&!document.getElementById('host').parentNode.classList.contains('ln'))}};
window.roll=async p=>{live.life('attached');live.c._live=true;live.c._roll(p);live.c._live=false;document.querySelectorAll('.sd-end__at,.sd__face').forEach(e=>{e.style.transitionDuration='0ms'});await new Promise(requestAnimationFrame)};</script>`;
}
const CASES = [['mid-idle', 'text'], ['mid-win', 'text'], ['mid-idle', 'lone'], ['mid-win', 'lone'], ['mid-lose', 'lone'], ['end-idle', 'end']];
async function measure(page, w, h, looks = LOOKS) {
  await page.setViewportSize({ width: w, height: h }); const out = [];
  for (const look of looks) for (const [name, kind] of CASES) for (const shrink of kind === 'text' ? [false] : [false, true]) {
    await page.evaluate((a) => window.put(...a), [name, look, kind, shrink]);
    let g = await page.evaluate(() => window.gap());
    if (kind === 'end') for (let i = 0; i <= 20; i += 1) { await page.evaluate((p) => window.roll(p), i / 20); const q = await page.evaluate(() => window.gap()); if (!i || q.l < g.l) g = q; }
    out.push({ w, look, name, kind, shrink, ...g });
  }
  return out;
}
async function open(root = HERE, scale = 1) { const { chromium } = require('playwright'), b = await chromium.launch(), p = await b.newPage({ deviceScaleFactor: scale }); await p.setContent(html(root)); return { p, close: () => b.close() }; }
module.exports = { open, measure, LOOKS, HERE };
if (require.main === module) (async () => {
  const A = process.argv, i = A.indexOf('--before'), roots = i > 0 ? [path.resolve(A[i + 1]), HERE] : [HERE], all = [], NAME = { text: '跟在正文后面', lone: '跟在做完的站后面', end: '章末滚进来，最靠边那一刻' };
  for (const r of roots) { const s = await open(r), one = []; for (const [w, h] of [[320, 693], [360, 800], [373, 829], [390, 867], [407, 904]]) one.push(...await measure(s.p, w, h)); all.push(one); await s.close(); }
  const f = (v) => String(Math.round(v * 10) / 10); console.log('| 在哪 | 样子 | 320 | 360 | 373 | 390 | 407 |\n|---|---|---|---|---|---|---|');
  const S = { 'mid-idle': '能点', 'mid-win': '过了的点数', 'mid-lose': '没过的点数', 'end-idle': '能点' };
  for (const [name, kind] of CASES) for (const shrink of kind === 'text' ? [false] : [false, true]) console.log(`| ${NAME[kind]}${shrink ? '（宿主被收窄时）' : ''} | ${S[name]} | ${[320, 360, 373, 390, 407].map((w) => all.map((o) => f(Math.min(...o.filter((x) => x.w === w && x.name === name && x.kind === kind && x.shrink === shrink).map((x) => x.l)))).join(' → ')).join(' | ')} |`);
})().catch((e) => { console.error(e); process.exit(1); });
