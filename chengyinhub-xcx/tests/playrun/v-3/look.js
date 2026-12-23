#!/usr/bin/env node
'use strict';
// 四套主题各走一遍：外壳、题组件、故事页真背景都是真的，只有键盘是画的（网页里没有系统键盘，灰块代替，高 336）。
//   node tests/playrun/v-3/look.js text --out 目录 [--pal yellow] [--size 320x568]     text 打字题 · slots 逐字猜词 · pics 排序带图
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; };
const OUT = path.resolve(opt('--out', path.join(__dirname, 'shots'))), PAL = opt('--pal', 'default').split(','), LOOKS = opt('--look', 'stardust,paper,survival,cyber').split(','), [W, H] = opt('--size', '390x844').split('x').map(Number), NAME = opt('--name', ''), kind = A[0] || 'text';
const PROTO = process.env.DICE_PROTO || path.resolve(__dirname, '../../../../../proto'), SITE = path.join(PROTO, 'proto/run/site'), b64 = (f) => fs.readFileSync(path.join(SITE, f)).toString('base64');
const PICS = {}; ['tape-a', 'postcard', 'counter'].forEach((k) => { PICS[k] = 'data:image/jpeg;base64,' + b64(`assets/sample/${k}.jpg`); });

/* 每一步：名字、做什么（在网页里跑）、过多少毫秒截 */
const kid = 'const P=SHOT.live,K=P.kid(),e=(v)=>({detail:v});';
const word = (w) => `${kid}K.onKeys(e({}));K.onKeysHigh(e({height:Math.round(innerHeight*.4)}));KB(1);K.onType(e({value:'${w}'}));`;
const off = (w) => `${kid}K.onKeysOff(e({value:'${w}'}));KB(0);`, tap = `${kid}K.onGap({currentTarget:{dataset:{k:-1}}});`;
const rub = `${kid}const p=K.play,B=p.state().B,v=p.model.vs[0],X=(q)=>B.x+(v.x+B.cw*q)/2,Y=(q)=>B.y+(v.y+B.ch*q)/2;p.board.down(X(0),Y(.1));for(let i=0;i<=40;i++)p.board.move(X(i/90),Y(i%8<4?(i%4)/4:1-(i%4)/4));p.board.up();`;
const sort = (ids) => `${kid}const m=K.game.model,o=${JSON.stringify(ids)};o.forEach((id,k)=>{const s=m.g.s.find((x)=>x.id===id);if(s.slot!==k){m.tap(s.slot);m.tap(k);}});K.game.kick();`, run = `${kid}K.onRun();`;
const PLAN = {
  text: [['打开', '', 2300], ['在打字', word('桥头'), 700], ['打完', off('桥头'), 400], ['摸到一半', rub, 500], ['错', tap, 2600], ['接着改', word('渡口'), 700], ['对', off('渡口') + `setTimeout(()=>K.onGap({currentTarget:{dataset:{k:-1}}}),300);`, 2500], ['收场', '', 5200]],
  pics: [['打开', '', 2600], ['拿在手里', `${kid}const G=K.game,L=G.layout;G.model.down([120,L.top+L.h*.5]);G.model.drag([128,L.top+L.h*1.9]);G.kick();`, 500], ['错', `${kid}K.game.model.up();${sort(['a2', 'a1', 'a3', 'a4']).slice(kid.length)}setTimeout(()=>K.onRun(),900);`, 4400], ['换位', `${kid}${sort(['a1', 'a2', 'a3', 'a4']).slice(kid.length)}`, 1100], ['对', run, 2700], ['大字拼成', '', 2300], ['收场', '', 5200]],
};
PLAN.slots = PLAN.text;

async function one(b, html, look, pal) {
  const p = await b.newPage({ viewport: { width: W, height: H } }), errs = [], shots = [];
  p.on('pageerror', (e) => errs.push(`${look}：${e.message}`));
  await p.route(/pets5-1\//, (r) => { const m = /pets5-1\/\w+\/(\w+)@/.exec(r.request().url()), f = path.join(SITE, 'pet', `${m[1]}.webp`); return fs.existsSync(f) ? r.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });
  await p.goto('file://' + html);
  await p.evaluate(back(look, pal));
  await p.addStyleTag({ content: [['CyMaShan', 'mashan.woff2'], ['CyWenKai', 'wenkai-sub.woff2']].map(([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${b64(`assets/fonts/${f}`)}) format('woff2')}`).join('') });
  await p.evaluate(() => Promise.all(['CyMaShan', 'CyWenKai'].map((n) => document.fonts.load('20px ' + n, '末班船她'))));
  await p.evaluate(async ([k, l, c, pics]) => {
    window.V3_PICS = pics;
    await SHOT.open({ scene: k, look: l, pal: c, pet: 'peng' });
    const ph = document.getElementById('phone'); BACK(ph);
    const kb = document.createElement('div'); kb.style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:40%;background:#cfd2d8;z-index:99;display:none'; ph.append(kb); window.KB = (on) => { kb.style.display = on ? 'block' : 'none'; };
    const L = SHOT.live; let n = 0; const tick = () => { if (L.acts.length > n) { n = L.acts.length; L.at(250, () => L.judge()); } SHOT.clock.raf(tick); }; tick();
  }, [kind, look, pal, PICS]);
  for (const [tag, js, ms] of PLAN[kind]) {
    if (js) await p.evaluate(`(()=>{${js}})()`);
    for (let left = ms; left > 0; left -= 100) await p.evaluate((d) => SHOT.to(SHOT.t + d), Math.min(100, left));
    shots.push([tag, (await p.screenshot()).toString('base64')]);
  }
  const acts = await p.evaluate(() => SHOT.live.acts.map((a) => (a.type === 'check' ? a.payload : a.payload)));
  await p.close();
  return { look, pal, shots, errs, acts };
}
async function main() {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const html = path.join(os.tmpdir(), `v3-${kind}-${process.pid}.html`), built = buildPage(path.join(__dirname, 'shell')); fs.writeFileSync(html, built.html || built);
  const jobs = []; LOOKS.forEach((l) => PAL.forEach((c) => jobs.push(one(b, html, l, c))));
  const R = await Promise.all(jobs); fs.unlinkSync(html);
  const w = 165, m = await b.newPage({ viewport: { width: PLAN[kind].length * (w + 5) + 5, height: 600 } });
  await m.setContent(`<style>body{margin:0;background:#8a8a8a;font:12px/17px sans-serif;color:#fff}main{display:grid;grid-template-columns:repeat(${PLAN[kind].length},${w}px);gap:5px;padding:5px}img{display:block;width:${w}px}</style><main>${R.map((r) => r.shots.map(([t, s]) => `<div>${t}<img src="data:image/png;base64,${s}"></div>`).join('')).join('')}</main>`);
  fs.mkdirSync(OUT, { recursive: true }); const f = path.join(OUT, `${NAME || kind}.jpg`); let q = 88; do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 6; } while (fs.statSync(f).size > 200 * 1024 && q > 40);
  await b.close();
  console.log(f, Math.round(fs.statSync(f).size / 1024) + ' KB'); R.forEach((r) => { console.log(r.look, r.pal, JSON.stringify(r.acts)); r.errs.forEach((e) => console.log('网页报错：' + e)); });
  if (R.some((r) => r.errs.length)) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
