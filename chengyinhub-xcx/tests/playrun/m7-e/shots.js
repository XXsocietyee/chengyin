#!/usr/bin/env node
'use strict';
/* 把真模板、真样式、真逻辑放进无头浏览器：量排版、走一遍、拍图。
 *   node shots.js                      只量、只走（五种屏）
 *   加 --only end-idle,mid-win          只拍这几种
 *   node shots.js --proto <原型 site 目录>  另外拍图，和原型并排，存进 shots/ */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const XCX = path.join(__dirname, '../../..');
const DIR = path.join(XCX, 'pages/playrun/components/story-die');
const { bundle } = require(path.join(XCX, 'scripts/dice-shot/bundle.js'));
const read = (f) => fs.readFileSync(f, 'utf8');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const PALS = ['default', 'red', 'yellow', 'blue', 'white'];
const SIZES = [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932]];
const out = path.join(__dirname, 'shots');

/* 组件入口要先有 Behavior / Component 才能打包 */
const page = () => `<!doctype html><meta charset="utf-8"><style>
body{margin:0;overflow:hidden}wx-view,wx-text{display:block;box-sizing:content-box}
#rd{position:absolute;inset:0;overflow-y:auto;font-family:-apple-system,"PingFang SC","WenKai","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif}
.ln{margin:0 7.733vw 5.6vw;text-shadow:0 1px 10px rgba(0,0,0,.35)}.pad{height:60vh}</style><style id="css"></style><div id="rd"></div>
<script>Behavior=b=>b;Component=d=>{window.DEF=d}</script>
<script>${bundle(path.join(DIR, 'index.js'), 'IDX')}</script><script>${bundle(path.join(DIR, 'demo.js'), 'DEMO')}</script>
<script>${bundle(path.join(XCX, 'pages/playrun/skins/index.js'), 'SKINS')}</script><script>${read(path.join(__dirname, 'mini-wx.js'))}</script>
<script>const WXML=${JSON.stringify(read(path.join(DIR, 'index.wxml')))},WXSS=${JSON.stringify(read(path.join(DIR, 'index.wxss')))};
window.open1=function(name,look,pal,more){more=more||{};document.getElementById('css').textContent=MINI.px(WXSS,innerWidth);
 const s=SKINS.skin(look,pal),rd=document.getElementById('rd'),paper=look==='paper';if(window.live)live.life('detached');rd.innerHTML='';
 rd.style.background=s.bg;rd.style.color=s.ink;rd.style.fontSize=MINI.px(paper?'35rpx':'31rpx',innerWidth);rd.style.lineHeight=paper?1.95:1.9;
 const ln=t=>{const p=document.createElement('div');p.className='ln';p.textContent=t;rd.append(p);return p};
 const pad=document.createElement('div');pad.className='pad';rd.append(pad);if(!more.bare)ln('她下船太急，把它忘在了座位上。');
 const host=ln('');host.id='host';const g=Object.assign({},DEMO.states[name],{look,pal},more.props||{});if(g.data&&g.data.kind==='end')host.style.margin='0';
 if(more.text!==undefined)g.data=Object.assign({},g.data,{text:more.text});
 window.EV=[];window.live=MINI.mount(host,DEF,WXML,g,(n,d)=>EV.push([n,d]));if(!(g.data&&g.data.kind==='end')){if(!more.bare)ln('你把录音机抱到窗台上，喇叭朝着河。');const q=pad.cloneNode();rd.append(q)}
 rd.scrollTop=more.top===undefined?1e6:more.top;return true};</script>`;

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function measure(ctx, w, h) {
  const p = await ctx.newPage();
  const bad = [];
  p.on('pageerror', (e) => bad.push(e.message));
  await p.setContent(page());
  const texts = ['好。', '架子顶上轻轻响了一声，有张纸条飘下来，落在阿蓬头上。', '过了很久，对岸传来一声：「听得见。」', '别走！', '是谁？！', '后来……', 'It says "hello, world" to her at 7:50, room 17.', '她看了一眼录音机，先蹲下去，摸了摸阿蓬。'.repeat(6)];
  for (let n = 1; n <= 40; n += 1) texts.push('字'.repeat(n) + '。', '字'.repeat(n) + '！」');
  const r = await p.evaluate((list) => {
    const res = { n: 0, bad: [], base: 0 };
    for (const look of ['stardust', 'paper']) for (const t of list) {
      open1('mid-idle', look, 'default', { text: t, bare: true });
      const rd = document.getElementById('rd'); const host = document.getElementById('host'); const lh = parseFloat(getComputedStyle(host).lineHeight);
      const cells = [...host.querySelectorAll('.sd__c')].filter((c) => c.textContent); const last = cells[cells.length - 1].getBoundingClientRect(); const slot = host.querySelector('.sd__slot').getBoundingClientRect(); const box = host.getBoundingClientRect();
      const rows = new Set(cells.map((c) => Math.round(c.getBoundingClientRect().top))).size; const say = (m) => res.bad.push(m + ' ' + look + ' ' + t.slice(0, 12) + '…' + t.length);
      if (Math.abs(slot.left - last.right) > 0.6 || Math.abs(slot.top - last.top) > 0.6) say('骰子没跟在字后面');
      if (Math.abs(box.height - rows * lh) > 1) say('行高被撑了 ' + box.height + ' / ' + rows * lh);
      if (slot.right > box.right + 0.6) say('骰子出了右边'); if (rd.scrollWidth > rd.clientWidth) say('横向溢出');
      cells.forEach((c) => { if (c.getBoundingClientRect().right > box.right + 0.6) say('字出了右边'); });
      const hit = host.querySelector('.sd__hit').getBoundingClientRect(); if (hit.width < 44 || hit.height < 44) say('点按区 ' + hit.width);
      const at = cells.map((c) => { const q = c.getBoundingClientRect(); return [q.left, q.top].map(Math.round).join(); }).join('|');
      const d = live.c.data.data; for (const st of ['opening', 'done']) { live.c.give({ data: Object.assign({}, d, { state: st, die: { kind: 'mid', total: 9, ok: true } }) }); const now = [...host.querySelectorAll('.sd__c')].filter((c) => c.textContent).map((c) => { const q = c.getBoundingClientRect(); return [q.left, q.top].map(Math.round).join(); }).join('|'); if (now !== at || Math.abs(host.getBoundingClientRect().height - box.height) > 0.1) say(st + ' 时正文重排了'); }
      res.n += 1;
    }
    return res;
  }, texts);
  bad.push(...r.bad);

  /* 走一遍：看见 → 示范 → 连点 → 藏住 → 点数 */
  await p.evaluate(() => open1('mid-idle', 'cyber', 'default', { top: 0 }));
  await p.evaluate(() => { const rd = document.getElementById('rd'); const q = document.querySelector('.sd__die').getBoundingClientRect(); rd.scrollTop += q.top - innerHeight * 0.45; });
  await wait(900);
  const wag = await p.evaluate(() => getComputedStyle(document.querySelector('.sd__face')).transform);
  if (wag === 'none' || wag === 'matrix(1, 0, 0, 1, 0, 0)') bad.push('露出来以后没有示范');
  const q = await p.evaluate(() => { const b = document.querySelector('.sd__die').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width }; });
  for (let i = 0; i < 5; i += 1) await p.mouse.click(q.x + q.w / 2, q.y + q.w / 2);
  await wait(60);
  const ev = await p.evaluate(() => EV.filter((e) => e[0] === 'act').map((e) => e[1]));
  const seen = ev.filter((a) => a.type === 'mid-seen').length; const open = ev.filter((a) => a.type === 'open-roll');
  if (seen !== 1) bad.push('mid-seen 发了 ' + seen + ' 次'); if (open.length !== 1) bad.push('open-roll 发了 ' + open.length + ' 次');
  else if (Math.abs(open[0].payload.from.x - q.x) > 0.6 || Math.abs(open[0].payload.from.y - q.y) > 0.6 || Math.abs(open[0].payload.from.w - q.w) > 0.6) bad.push('from 不是它在屏幕上的位置');

  /* 结尾：滚到底停在中间，能点 */
  await p.evaluate(() => open1('end-idle', 'cyber', 'default', { top: 0 })); await wait(80);
  await p.evaluate(() => { document.getElementById('rd').scrollTop = 1e6; }); await wait(350);
  const e = await p.evaluate(() => { const b = document.querySelector('.sd__die').getBoundingClientRect(); const c = getComputedStyle(document.querySelector('.sd-end__at')); return { mid: b.left + b.width / 2, y: b.top, op: +c.opacity, x: live.c.data.way.x }; });
  if (Math.abs(e.mid - w / 2) > 1 || e.op !== 1 || e.x !== 0) bad.push('结尾骰子没停在中间 ' + JSON.stringify(e)); if (e.y < 0 || e.y > h - 60) bad.push('结尾骰子不在屏里');
  await p.evaluate(() => live.life('detached'));
  await p.close();
  return { size: w + '×' + h, texts: r.n, bad };
}

function serve(dir) {
  const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
  return new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(dir) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => ok(s)); });
}

/* ---------- 原型 ---------- */
const DIE = { 'mid-win': [9, 16, true], 'mid-crit': [20, 20, true], 'mid-lucky': [1, 1, true, true], 'mid-lose': [2, 9, false], 'end-win': [16, 23, true], 'end-lose': [3, 10, false] };
async function protoShot(p, name, look, pal) {
  await p.evaluate(([l, q, end]) => {
    // 原型只留了一个样例主题，它的审阅侧栏要五个，画侧栏那句会报错；手机里的画面在那之前已经好了
    const quiet = (f) => { try { f(); } catch (e) { if (!/reading 'name'/.test(e.message)) throw e; } };
    quiet(() => RP.set(RP.at, l, q)); quiet(() => RP.go(end ? 'side' : 'mid', ''));
  }, [look, pal, name.startsWith('end')]);
  await wait(900);
  if (name.startsWith('end')) {
    // 走完全部站，停在最后一章的尽头；拦住「滑到底自动进」
    await p.evaluate(() => { S.stops.forEach((t) => { t.done = true; t.result = '已完成'; }); S.si = S.stops.length; S.ci = S.route.length - 1; S.run.mid = { n: 14, total: 20, ok: true }; S.run.side = 1; leaveChapter = () => {}; openChapter(); });
    await wait(500);
    await p.evaluate(() => { const rd = SCR.querySelector('.rd'); rd.scrollTop = 1e6; rd.dispatchEvent(new Event('scroll')); });
  } else if (name !== 'mid-idle') {
    await p.evaluate((d) => { const rd = SCR.querySelector('.rd'); DICE.open = () => (d ? Promise.resolve({ n: d[0], total: d[1], ok: d[2], lucky: !!d[3] }) : new Promise(() => {})); const top = rd.scrollTop; SCR.querySelector('.dz-dot').click(); rd.scrollTop = top; }, DIE[name] || null);
  }
  await wait(1100);
  // 入场转场盖着的时候是黑的：等到骰子真的是最上面那层；再把它放回屏幕中间
  await p.waitForFunction(() => {
    const e = SCR && SCR.querySelector('.dz-dot,.dz-die,.ec-go .ec-d'); if (!e) return false;
    const k = document.getElementById('ph').getBoundingClientRect(); const rd = SCR.querySelector('.rd'); const q = e.getBoundingClientRect();
    if (e.closest('.ec-go')) { if (rd.scrollTop + rd.clientHeight < rd.scrollHeight - 2) { rd.scrollTo({ top: 1e6, behavior: 'instant' }); window._still = 0; return false; } } else { const d = q.top - k.top - k.height * 0.45; if (Math.abs(d) > 4) { rd.scrollTo({ top: rd.scrollTop + d * rd.clientHeight / rd.getBoundingClientRect().height, behavior: 'instant' }); window._still = 0; return false; } }
    const top = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
    window._still = top && (e.contains(top) || top.contains(e)) && !document.querySelector('#ph .gate') ? (window._still || 0) + 1 : 0; return window._still > 6;
  }, null, { timeout: 9000, polling: 100 }).catch(() => console.log('原型没停稳', name, look));
  await wait(1500);
  const at = await p.evaluate(() => { const e = SCR.querySelector('.dz-dot,.dz-die,.ec-go .ec-d'); const f = document.getElementById('ph').getBoundingClientRect(); const q = e.getBoundingClientRect(); return { x: f.x, y: q.y + q.height / 2, w: f.width }; });
  return p.screenshot({ clip: { x: at.x, y: Math.max(0, at.y - 90), width: at.w, height: 190 } });
}
async function mineShot(p, name, look, pal) {
  await p.evaluate(([n, l, q]) => open1(n, l, q, { props: { reduced: true } }), [name, look, pal]);
  await p.evaluate(() => { const rd = document.getElementById('rd'); const q = document.querySelector('.sd__die'); if (q) rd.scrollTop += q.getBoundingClientRect().top - innerHeight * 0.45; });
  await wait(120);
  const y = await p.evaluate(() => { const e = document.querySelector('.sd__die') || document.getElementById('host'); const q = e.getBoundingClientRect(); return q.y + q.height / 2; });
  return p.screenshot({ clip: { x: 0, y: Math.max(0, y - 90), width: 390, height: 190 } });
}
async function sheet(ctx, file, title, cols, rows, cw) {
  const p = await ctx.newPage();
  const src = (b) => `data:image/png;base64,${b.toString('base64')}`;
  await p.setContent(`<meta charset=utf-8><style>body{margin:0;padding:12px;background:#777;color:#fff;font:14px "Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif;display:inline-block}table{border-spacing:6px}img{width:${cw}px;display:block}td:first-child{white-space:nowrap}</style><b>${title}</b><table><tr><td></td>${cols.map((c) => `<td>${c}</td>`).join('')}</tr>${rows.map(([n, a]) => `<tr><td>${n}</td>${a.map((b) => `<td>${b ? `<img src="${src(b)}">` : '原型没有'}</td>`).join('')}</tr>`).join('')}</table>`);
  await wait(150);
  for (let q = 82; q > 30; q -= 12) { const b = await p.locator('body').screenshot({ type: 'jpeg', quality: q }); if (b.length < 200 * 1024 || q < 45) { fs.writeFileSync(path.join(out, file), b); break; } }
  await p.close();
}

async function main() {
  const at = process.argv.indexOf('--proto');
  const o = process.argv.indexOf('--only');
  const only = o > 0 ? process.argv[o + 1].split(',') : null;
  const b = await chromium.launch();
  const all = await Promise.all(SIZES.map(async ([w, h]) => { const c = await b.newContext({ viewport: { width: w, height: h } }); const r = await measure(c, w, h); await c.close(); return r; }));
  all.forEach((r) => console.log(`${r.bad.length ? '没过' : '过'} ${r.size}：${r.texts} 段排版 + 走一遍${r.bad.length ? '\n  ' + r.bad.slice(0, 8).join('\n  ') : ''}`));
  if (at > 0) {
    fs.mkdirSync(out, { recursive: true });
    const s = await serve(path.resolve(process.argv[at + 1]));
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const mine = await ctx.newPage(); await mine.setContent(page());
    const names = ['mid-none', 'mid-idle', 'mid-opening', 'mid-win', 'mid-crit', 'mid-lucky', 'mid-lose', 'mid-quote', 'end-idle', 'end-win', 'end-lose'].filter((n) => !only || only.includes(n));
    const has = ['mid-idle', 'mid-opening', 'mid-win', 'mid-crit', 'mid-lucky', 'mid-lose', 'end-idle'].filter((n) => names.includes(n));
    const proto = {};
    await Promise.all(LOOKS.map(async (l) => {
      const c = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }); const p = await c.newPage();
      await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.waitForFunction(() => window.RP && window.S !== null); await wait(1500);
      await p.evaluate(() => { RP.at = GAMES.findIndex((g) => g.id === '9900001'); });
      for (const n of has) { try { proto[n + l] = await protoShot(p, n, l, 'default'); } catch (e) { console.log('原型没拍到', n, l, e.message.split('\n')[0]); process.exitCode = 1; } }
      await c.close();
    }));
    for (const n of names) {
      const rows = []; for (const l of LOOKS) rows.push([l, [proto[n + l], await mineShot(mine, n, l, 'default')]]);
      await sheet(ctx, n + '.jpg', n, ['原型', '小程序'], rows, 390);
    }
    if (!only) for (const l of LOOKS) {
      const rows = []; for (const q of PALS) { const a = []; for (const n of ['mid-idle', 'mid-win', 'mid-lose', 'mid-lucky']) a.push(await mineShot(mine, n, l, q)); rows.push([q, a]); }
      await sheet(ctx, 'pal-' + l + '.jpg', l, ['入口', '赢', '输', '幸运'], rows, 210);
    }
    s.close();
    console.log('图在 ' + path.relative(XCX, out) + '：' + fs.readdirSync(out).map((f) => f + ' ' + Math.round(fs.statSync(path.join(out, f)).size / 1024) + 'KB').join('，'));
  }
  await b.close();
  assert.ok(all.every((r) => !r.bad.length), '有没过的');
}
main().catch((e) => { console.error(e.message); process.exit(1); });
