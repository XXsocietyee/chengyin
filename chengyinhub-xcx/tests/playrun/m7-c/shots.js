/* 无头浏览器：把组件的真 index.js / wxml / wxss 画出来，逐屏量尺寸，再和原型并排存图。
   node shots.js [--check] [--proto <原型 site 目录>] [--ink <ink.js>] [--die <die-mini.js>]
   --check 只量不存图。不给 --ink / --die 就用组件里的替身。字体从原型目录取，不进仓库。 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : ''; };
const DIR = path.join(__dirname, '../../../pages/playrun/components/story-ending'), OUT = path.join(__dirname, 'shots'), PROTO = arg('proto'), CHECK = process.argv.includes('--check');
const read = (p) => fs.readFileSync(p, 'utf8'), { states } = require(DIR + '/demo.js'), { tone } = require(DIR + '/deps.js').skin;
/* 键是相对 playrun/ 的路径；底座整个目录都带上，那边加文件不用改这里 */
const files = {}, BASE = path.join(DIR, '../..'), ME = 'components/story-ending/';
const take = (dir) => fs.readdirSync(path.join(BASE, dir)).filter((f) => f.endsWith('.js')).forEach((f) => { files[dir + '/' + f] = read(path.join(BASE, dir, f)); });
['core', 'skins', 'components/story-ending'].forEach(take);
if (arg('ink')) files[ME + '_stub-ink.js'] = read(arg('ink'));
if (arg('die')) { files[ME + '_stub-die.js'] = read(arg('die')); files[ME + 'tint.js'] = read(path.join(path.dirname(arg('die')), 'tint.js')); }
const html = `<!doctype html><meta charset=utf8><style>@font-face{font-family:Rub;src:url(/assets/fonts/mashan.woff2)}@font-face{font-family:CyWenKai;src:url(/assets/fonts/wenkai-sub.woff2)}
body{margin:0;font-family:-apple-system,"PingFang SC","Noto Sans SC","Noto Sans CJK SC",sans-serif}wx-view{display:block}${read(DIR + '/index.wxss')}#cap{position:fixed;right:7px;width:87px;height:32px;box-sizing:border-box;border:1px solid #8888;border-radius:16px;z-index:9}</style><div id=app></div><i id=cap></i><script>${read(path.join(__dirname, 'host.js'))}</script><script>
const files=${JSON.stringify(files)},mods={};const req=(n,from)=>{const at=from?from.split('/').slice(0,-1):[];n.split('/').forEach(x=>x==='..'?at.pop():x!=='.'&&at.push(x));let k=at.join('/');if(!files[k])k+='.js';if(!files[k])throw new Error('没有 '+n+' ← '+from);if(mods[k])return mods[k].exports;const m=mods[k]={exports:{}};new Function('module','exports','require',files[k])(m,m.exports,x=>req(x,k));return m.exports};
let spec;window.Component=s=>{spec=s};
window.boot=(props,scr)=>{window.wx={getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:devicePixelRatio,statusBarHeight:scr.top-36,screenHeight:innerHeight,safeArea:{bottom:innerHeight-scr.bottom}}),getMenuButtonBoundingClientRect:()=>({bottom:scr.top})};
document.querySelector('#cap').style.top=scr.top-32+'px';if(!spec)req('components/story-ending/index.js');const tree=HOST.compile(${JSON.stringify(read(DIR + '/index.wxml'))}),box=document.querySelector('#app');window.inst&&inst.detach();box.replaceChildren();document.body.style.background=props.bg;
window.inst=HOST.mount(spec,props,{render:i=>HOST.render(tree,i,box),canvas:s=>document.querySelector(s)});HOST.render(tree,inst,box)};
window.finish=()=>{const t=[{clientX:60,clientY:300}];inst.onTouchStart({touches:t});inst.onTouchEnd({changedTouches:t})};
window.audit=()=>{const o=[],H=innerHeight,W=innerWidth,cap=parseFloat(document.querySelector('#cap').style.top)+32,q=s=>[...document.querySelectorAll(s)];
if(document.documentElement.scrollHeight>H||document.documentElement.scrollWidth>W)o.push('有滚动条');
const on=inst.data.at==='solo'?q('.se__cv,.se__plain'):q('.se__last .se__t,.se__die,.se__take');let prev=-1;on.forEach(e=>{const pad=e.className==='se__cv'?18:0,r=e.getBoundingClientRect();if(r.left+pad<0||r.right-pad>W+.5||r.bottom-pad>H+.5)o.push('出屏 '+e.className);if(r.top+pad<cap)o.push('压到胶囊 '+e.className)});
q('.se__p').forEach(p=>{const r=p.getBoundingClientRect();if(r.top<prev-.5)o.push('两句重叠');prev=r.bottom;const t=p.querySelectorAll('.se__t'),lh=parseFloat(p.style.lineHeight);t.forEach(e=>{const n=e.textContent.split('\\n').length;if(e.offsetHeight>n*lh+1)o.push('多折了一行：'+e.textContent)})});
const t=q('.se__take')[0];if(t){const r=t.getBoundingClientRect();if(r.height<44)o.push('点按区太小');if(inst.data.at==='last'&&r.top<prev)o.push('按钮压字')}return o};
</script>`;
const SCREENS = [[320, 568, 56, 0], [360, 640, 64, 0], [375, 667, 56, 0], [390, 844, 87, 34], [430, 932, 99, 34]], LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/mini') { r.setHeader('content-type', 'text/html;charset=utf8'); return r.end(html); } const f = PROTO && path.join(PROTO, u === '/' ? 'index.html' : u); if (!f || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', { '.html': 'text/html;charset=utf8', '.js': 'text/javascript;charset=utf8', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const url = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  const errs = [], open = async (s) => { const p = await b.newPage({ viewport: { width: s[0], height: s[1] }, deviceScaleFactor: 1 }); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(url + '/mini'); await p.evaluate(() => Promise.allSettled([document.fonts.load('30px Rub', '抱'), document.fonts.load('20px CyWenKai', '后')])); return p; };
  const boot = (p, name, look, pal, s, more) => { const st = states[name], font = PROTO ? 'Rub' : ''; return p.evaluate(([a, scr]) => window.boot(a, scr), [Object.assign({}, st, { look, pal, bg: tone(look, pal).bg, data: st.data && Object.assign({ font }, st.data) }, more), { top: s[2], bottom: s[3] }]); };
  const palOf = (l) => (l === 'paper' ? 'yellow' : 'default');
  /* 一屏：solo 写完的样子、last 演完的样子 */
  const solo = async (p) => { await p.evaluate(() => { const f = inst._flow; if (f && f.s.at === 'solo') { f.touch(Date.now()); f.s.wrote = true; inst._drawInk(1); } }); await sleep(80); await p.evaluate(() => { inst._stopInk(); inst._drawInk(1); }); await sleep(620); };

  /* 逐屏量：五种屏 × 四主题 × 每个状态 × 两屏 */
  let n = 0; const bad = [];
  await Promise.all(SCREENS.map(async (s) => { const p = await open(s); for (const look of LOOKS) for (const name of Object.keys(states)) { await boot(p, name, look, palOf(look), s); await sleep(25); for (const at of ['solo', 'last']) { if (at === 'last') { await p.evaluate(() => finish()); await sleep(25); } const r = await p.evaluate(() => audit()); n++; if (r.length) bad.push([s[0], look, name, at, ...new Set(r)].join(' ')); } } await p.close(); }));
  console.log(`量了 ${n} 屏，问题 ${bad.length}`); bad.slice(0, 20).forEach((x) => console.log('  ' + x));
  if (CHECK || !PROTO) { await b.close(); srv.close(); process.exit(bad.length || errs.length ? 1 : 0); }

  fs.mkdirSync(OUT, { recursive: true });
  const S = SCREENS[3], shot = (p, clip) => p.screenshot({ type: 'png', clip });
  /* 原型同一状态：改一局的数据，再进结局 */
  const proto = async (look, name) => {
    const st = states[name]; if (!st.data) return [null, null];
    const p = await b.newPage({ viewport: { width: 1300, height: 950 } }); await p.goto(url + '/'); await p.waitForFunction(() => typeof RP !== 'undefined' && typeof S !== 'undefined' && S, null, { timeout: 15000 }); await sleep(500);
    const clip = await p.evaluate(([look, pal, d, reduced]) => { const tr = (f) => { try { f(); } catch (e) { /* 面板列路线时读不到已清掉的路线，不影响手机里的画面 */ } }; const e = GAMES[0].chapters.filter((x) => x.end)[1]; const tx = d.lines.join('\n').split('{pet}').join('阿蓬'); if (d.version === 'whole') RUNS[GAMES[0].id].win = tx; else if (d.version === 'regret') RUNS[GAMES[0].id].bad['你送过了河'] = tx; else e.blocks = e.blocks.filter((x) => x.k !== 'text').concat({ k: 'text', text: tx }); THEME_REWARD[GAMES[0].id].take = d.take;
      tr(() => RP.set(0, look, pal)); tr(() => RP.go('fin', '')); const last = S.stops[S.stops.length - 1]; last.result = '你送过了河'; if (d.said && d.said.text !== '抱上录音机，给她送过河去') { const j = last.n._jn, s = j.s[j.a]; s.o[1][0] = d.said.text; } if (!d.said) last.done = false; JN.fast = 1; if (reduced) document.querySelector('#ph').classList.add('reduced');
      S.run.end = d.die || undefined; S.ending = d.version ? RUN.tail(e, d.version === 'whole') : e; S.inEnding = true; tr(() => openChapter()); const q = document.querySelector('#ph').getBoundingClientRect(); return { x: q.x, y: q.y, width: q.width, height: q.height }; }, [look, palOf(look), st.data, st.reduced]);
    await sleep(1800); await p.evaluate(() => { const r = [...document.querySelectorAll('#ph .rd')].pop(); r.dispatchEvent(new Event('pointerdown')); r.scrollTop = 0; }); await sleep(500); const a = await shot(p, clip);
    await p.evaluate(() => { const r = [...document.querySelectorAll('#ph .rd')].pop(); r.scrollTop = 1e6; }); await sleep(3800); const z = await shot(p, clip); await p.close(); return [a, z];
  };
  const mine = async (look, name) => { const p = await open(S); await boot(p, name, look, palOf(look), S); await sleep(150); let a = null; if (await p.evaluate(() => inst.data.at === 'solo')) { await solo(p); a = await shot(p); } await p.evaluate(() => finish()); await sleep(500); const z = await shot(p); await p.close(); return [a, z]; };
  const sheet = async (file, cells, w, h, cols) => { const p = await b.newPage({ viewport: { width: cols * (w + 10) + 10, height: Math.ceil(cells.length / cols) * (h + 32) + 6 } }); await p.setContent(`<style>body{margin:0;padding:3px 5px;background:#777;display:grid;grid-template-columns:repeat(${cols},${w + 10}px);font:13px sans-serif;color:#fff}figure{margin:0;width:${w}px;padding:5px}figcaption{height:18px}img,b{display:block;width:${w}px;height:${h}px;object-fit:contain;object-position:0 0;background:#555}b{display:grid;place-items:center}</style>` + cells.map(([t, i]) => `<figure><figcaption>${t}</figcaption>${i ? `<img src="data:image/png;base64,${i.toString('base64')}">` : '<b>没有这一屏</b>'}</figure>`).join('')); let q = 82, o; do { o = await p.screenshot({ type: 'jpeg', quality: q }); q -= 8; } while (o.length > 195e3 && q > 30); fs.writeFileSync(path.join(OUT, file), o); console.log(file, Math.round(o.length / 1024) + 'KB'); await p.close(); };
  const jobs = [];
  LOOKS.forEach((l) => ['圆满', '遗憾'].forEach((k) => jobs.push([l, k])));
  Object.keys(states).filter((k) => k !== '圆满' && k !== '遗憾').forEach((k, i) => jobs.push([LOOKS[i % 4], k]));
  const pair = async ([l, k]) => { const [a, m] = await Promise.all([proto(l, k), mine(l, k)]); await sheet(`${k}-${l}.jpg`, [['原型 · 那句话', a[0]], ['小程序', m[0]], ['原型 · 最后一屏', a[1]], ['小程序', m[1]]], 293, 634, 4); };
  const lane = async (i) => { for (; i < jobs.length; i += 4) await pair(jobs[i]); };
  await Promise.all([0, 1, 2, 3].map(lane));
  await Promise.all(['最长圆满', '最长遗憾'].map(async (k) => { const c = [[], []]; for (const s of SCREENS) { const p = await open(s); await boot(p, k, 'stardust', 'default', s); await sleep(100); await solo(p); c[0].push([s[0] + '×' + s[1], await shot(p)]); await p.evaluate(() => finish()); await sleep(500); c[1].push([s[0] + '×' + s[1], await shot(p)]); await p.close(); } await sheet(`五种屏-${k}.jpg`, c[0].concat(c[1]), 200, 434, 5); }));
  { const p = await open(S), c = []; for (const l of LOOKS) for (const pal of ['default', 'red', 'yellow', 'blue', 'white']) { await boot(p, '圆满', l, pal, S); await sleep(40); await p.evaluate(() => finish()); await sleep(450); c.push([l + ' ' + pal, await shot(p)]); } await sheet('配色.jpg', c, 160, 346, 5); }
  { const p = await open(S), c = []; await boot(p, '遗憾', 'stardust', 'default', S); const t0 = Date.now(); for (const t of [500, 1000, 1600, 2050, 2500, 2900, 3300, 3900]) { await sleep(Math.max(0, t - (Date.now() - t0))); const at = Date.now() - t0; c.push([(at / 1000).toFixed(1) + ' 秒', await shot(p)]); } c.push(['事件：' + (await p.evaluate(() => inst.names().join(' '))), null]); await sheet('时间线.jpg', c.slice(0, 8), 180, 390, 8); console.log(c[8][0]); }
  await b.close(); srv.close(); if (errs.length) console.log('脚本错误', errs.slice(0, 5)); process.exit(bad.length || errs.length ? 1 : 0);
})();
