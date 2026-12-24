'use strict';
/* 结局按词断行的图：组件的真 index.js / wxml / wxss（借 tests/playrun/m7-c/shots.js 的那一页），系统字体，去掉 Intl.Segmenter（微信里没有）。
   node 结局.js <改前的仓库根目录> <输出目录>  改后的就是本仓库 */
const fs = require('fs'), path = require('path'), Module = require('module'), http = require('http');
const NEW = path.join(__dirname, '..'), OLD = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
function load(root) {
  const file = path.join(root, 'chengyinhub-xcx/tests/playrun/m7-c/shots.js'), src = fs.readFileSync(file, 'utf8'), m = new Module(file, module); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src.slice(0, src.indexOf('(async () => {')).replace("'components/story-ending'].forEach", "'components/story-ending', 'components/story-echo'].forEach") + '\nmodule.exports = { html, states, tone, model: require(DIR + "/model.js"), fit: require(DIR + "/breaks.js").fit };', file);
  /* 那一页的小宿主不认 wx:for-item / wx:for-index，这里补上 */
  const was = 'put(kk, Object.assign({}, d, { item, index }))'; if (!m.exports.html.includes(was)) throw new Error('宿主变了');
  m.exports.html = m.exports.html.replace(was, () => "put(kk, Object.assign({}, d, { [a['wx:for-item'] || 'item']: item, [a['wx:for-index'] || 'index']: index }))");
  m.exports.html = m.exports.html.replace("value(a['wx:for'], d).forEach", () => "(value(a['wx:for'], d) || []).forEach");
  return m.exports;
}
const SAY = ['走到桥上，天就亮了。', '「阿禾的。不急，等你回来拿。」', '十七号的灯灭了，门上挂着锁。', '你把录音机放在门口，补上了那张一直没写的签：', '回去的路上，它走得很慢，一直在听。',
  '后来那间屋子改成了早餐铺。', '把门留着，灯也留着，等她回来。', '她没有回来，可是窗台上的灯还亮着。', '天亮以前，我们一起回到旧书店门口。', '明天晚上还在这个地方，不要忘了。'];
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], CN = ['星尘', '纸本', '末世', '城市'], SIZES = [[390, 844, 87, 34], [320, 568, 56, 0]], palOf = (l) => (l === 'paper' ? 'yellow' : 'default');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 不开浏览器先数行：同一句、同一字号、同一版心，改后不许比改前多 */
function count(a, b) {
  delete Intl.Segmenter; let n = 0; const more = [], solo = [];
  const all = new Set(SAY); Object.values(b.states).forEach((s) => ((s.data && s.data.lines) || []).forEach((p) => b.model.split(b.model.fillPet(p, '阿蓬')).forEach((t) => all.add(t))));   // 加上组件自带样例里的每一句
  for (const [W] of SIZES) for (const t of all) {
    for (let fs_ = 15; fs_ <= 27; fs_ += 0.5) for (const ls of [0.01, 0.02]) for (const squeeze of [0, 0.55]) for (const die of [0, 48]) { const o = { ls, die, squeeze }, w = a.model.dims({ W }).inner, x = a.model.wrap(t, fs_, w, o), y = b.model.wrap(t, fs_, w, o), had = x.length; n++; if (y.length > had) more.push(`${W}/${fs_}${die ? ' 带骰子' : ''} ${x.join(' / ')} → ${y.join(' / ')}`); }
    const box = a.model.soloBox({ W, H: W === 390 ? 844 : 568 }), x = a.fit(a.model.measure, t, box), y = b.fit(b.model.measure, t, box); if (y.lines.length > x.lines.length || y.fs < x.fs) solo.push(`${W} ${x.fs} ${x.lines.join(' / ')} → ${y.fs} ${y.lines.join(' / ')}`);
  }
  console.log(`只比断行（不含整屏那一步收字号）${n} 组，改后比改前多的 ${more.length}`); more.forEach((s) => console.log('  ' + s));
  console.log(`单独那一屏比了 ${all.size * 2} 句，行数变多或字变小的 ${solo.length}`); solo.forEach((s) => console.log('  ' + s));
}

(async () => {
  const A = load(OLD), B = load(NEW); count(A, B);
  const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html;charset=utf8'); r.end(q.url === '/old' ? A.html : B.html); }).listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
  const br = await chromium.launch(), errs = [], bad = [];
  const open = async (which, s) => { const p = await br.newPage({ viewport: { width: s[0], height: s[1] } }); await p.addInitScript(() => { delete Intl.Segmenter; }); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(`http://127.0.0.1:${srv.address().port}/${which}`);
    /* 按钮那份样式是 @import 进来的，这一页接不上，单独塞进去 */
    await p.addStyleTag({ content: fs.readFileSync(path.join(NEW, 'chengyinhub-xcx/pages/playrun/skins/cta.wxss'), 'utf8').replace(/env\(safe-area-inset-bottom\)/g, s[3] + 'px').replace(/(-?[\d.]+)rpx/g, (_, n) => (n * s[0]) / 750 + 'px') }); return p; };
  const boot = async (p, data, look, s) => {
    await p.evaluate(([a, scr]) => window.boot(a, scr), [{ show: true, look, pal: palOf(look), reduced: true, pet: 'peng', petName: '', data, bg: B.tone(look, palOf(look)).bg }, { top: s[2], bottom: s[3] }]);
    await sleep(40); await p.evaluate(() => finish()); await sleep(250);
  };
  /* 画出来的样子：几行、每行有没有出版心、圆满和普通是不是还居中 */
  const look_ = (p) => p.evaluate(() => { const b = document.querySelector('.se__body').getBoundingClientRect(); return { top: b.top, h: b.height, rows: [...document.querySelectorAll('.se__row')].map((r) => { const q = [...r.children].map((c) => c.getBoundingClientRect()), l = Math.min(...q.map((x) => x.left)), e = Math.max(...q.map((x) => x.right)); return { t: r.textContent, over: Math.max(b.left - l, e - b.right), off: Math.abs((l + e) / 2 - (b.left + b.right) / 2) }; }) }; });

  const cells = [];
  for (const s of SIZES) for (let k = 0; k < LOOKS.length; k++) {
    const p = await open('new', s);
    for (let i = 0; i < SAY.length; i++) {
      await boot(p, { version: 'whole', lines: [SAY[i]] }, LOOKS[k], s); const m = await look_(p);
      m.rows.forEach((r) => { if (r.over > 0.5) bad.push(`${s[0]} ${CN[k]} 出版心 ${r.over.toFixed(1)} ${r.t}`); if (r.off > 1.5) bad.push(`${s[0]} ${CN[k]} 不居中 ${r.off.toFixed(1)} ${r.t}`); });
      cells.push({ W: s[0], k, i, png: await p.screenshot({ clip: { x: 0, y: m.top - 8, width: s[0], height: m.h + 16 } }) });
    }
    await p.close();
  }
  const sheet = async (file, width, html) => { const p = await br.newPage({ viewport: { width, height: 200 } }); await p.setContent(`<style>body{margin:0;padding:8px;background:#777;color:#fff;font:14px sans-serif;width:max-content}table{border-spacing:6px}th{font-weight:400}td{vertical-align:top;padding:0}img{display:block}</style>${html}`); await p.screenshot({ path: path.join(OUT, file), fullPage: true, type: 'jpeg', quality: 82 }); await p.close(); };
  const img = (b, w) => `<img ${w ? `width=${w}` : ''} src="data:image/png;base64,${b.toString('base64')}">`;
  const head = (W) => CN.map((c) => `<th>${c} ${W}</th>`).join(''), body = (W, i) => LOOKS.map((_, k) => `<td>${img(cells.find((c) => c.W === W && c.k === k && c.i === i).png)}</td>`).join('');
  await sheet('十句-四套-两宽.jpg', 800, `<table><tr>${head(390)}${head(320)}</tr>${SAY.map((_, i) => `<tr>${body(390, i)}${body(320, i)}</tr>`).join('')}</table>`);
  for (const [W] of SIZES) await sheet(`看-十句-${W}.jpg`, 800, `<table><tr>${head(W)}</tr>${SAY.map((_, i) => `<tr>${body(W, i)}</tr>`).join('')}</table>`);

  const KINDS = ['圆满', '遗憾', '普通'];
  for (const s of SIZES) {
    const rows = [];
    for (let k = 0; k < LOOKS.length; k++) {
      let tr = '';
      for (const kind of KINDS) {
        const text = [];
        for (const which of ['old', 'new']) {
          const p = await open(which, s); await boot(p, Object.assign({}, B.states[kind].data, { said: null }), LOOKS[k], s); const m = await look_(p);
          m.rows.forEach((r) => { if (r.over > 0.5) bad.push(`${which} ${s[0]} ${CN[k]} ${kind} 出版心 ${r.t}`); if (kind !== '遗憾' && r.off > 1.5) bad.push(`${which} ${s[0]} ${CN[k]} ${kind} 不居中 ${r.off.toFixed(1)} ${r.t}`); });
          text.push(m.rows.map((r) => r.t));
          if (await p.evaluate(() => { const t = document.querySelector('.se__take').getBoundingClientRect(); return [...document.querySelectorAll('.se__row')].some((r) => r.getBoundingClientRect().bottom > t.top); })) bad.push(`${which} ${s[0]} ${CN[k]} ${kind} 按钮压字`); tr += `<td>${img(await p.screenshot())}</td>`; await p.close();
        }
        if (text[1].length > text[0].length) bad.push(`${s[0]} ${CN[k]} ${kind} 行数 ${text[0].length} → ${text[1].length}`);
        console.log(s[0], CN[k], kind, `改前 ${text[0].join(' / ')}  改后 ${text[1].join(' / ')}`);
      }
      rows.push(`<tr><th>${CN[k]}</th>${tr}</tr>`);
    }
    await sheet(`结局三种-改前改后-${s[0]}.jpg`, 800, `<table><tr><th></th>${KINDS.map((k) => `<th>${k} · 改前</th><th>${k} · 改后</th>`).join('')}</tr>${rows.join('')}</table>`);
  }
  await br.close(); srv.close();
  console.log('问题', bad.length, [...new Set(bad)].slice(0, 30).join('\n  ')); console.log(errs.length ? errs.slice(0, 5) : '没有脚本错误');
})().catch((e) => { console.error(e); process.exit(1); });
