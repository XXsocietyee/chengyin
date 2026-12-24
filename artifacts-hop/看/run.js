'use strict';
// 护照最后一格 → 票夹停好，每 50 毫秒取一格，露故事页（红）、灰壳、整屏黑、票空着，任何一格就红。
// 真的 run-stage / run-passport / dice-run 的换页那几段 / 票夹整页，浏览器里跑，时钟是假的；换页时旧页还看得见 300 毫秒。
// node run.js 外观 进法 [输出目录]   XCX=别处的 chengyinhub-xcx 就跑那一份（比改前）   进法见 CASES
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const HERE = __dirname, ROOT = path.join(HERE, '../..'); process.env.ENTER_XCX = path.resolve(process.env.XCX || path.join(ROOT, 'chengyinhub-xcx'));
const [, , look = 'stardust', name = '在下面', out] = process.argv, X = process.env.ENTER_XCX, STEP = 50;
const CASES = { 按下去还没下完: { pack: 16000, late: 14000 }, 包慢: { pack: 5000, late: 9000 }, 包断网: { cut: 1, late: 9000 }, 跳转先报错: { first: 1, late: 7000 }, 在下面: { under: 1 }, 不在下面: {}, 分享进来: { share: 1 }, 断网: { off: 1 }, 连点返回: { under: 1, mash: 1 }, 慢: { slow: 3000 }, 慢在下面: { slow: 3000, under: 1 }, 失败: { fail: 1 }, 失败在下面: { fail: 1, under: 1 }, 三张票: { many: 1 }, 三张在下面: { many: 1, under: 1 }, 同伴席位: { seat: 1 }, 画布晚: { lateGl: 900 }, 画布晚三张: { lateGl: 900, many: 1 }, 画布晚又慢: { lateGl: 900, slow: 3000 }, 没有画布: { noGl: 1 }, 换不成: { stuck: 1 } };
const COVER = { stardust: 't24-night-owl-city', paper: 't01-hidden-menu', survival: 't05-three-step-puzzle', cyber: 't08-stamp-tour' };

function site() {
  const dir = process.env.SITE || fs.mkdtempSync(path.join(os.tmpdir(), 'hop-')), page = path.join(dir, 'page.html');
  if (!fs.existsSync(page)) {
    require(path.join(ROOT, 'artifacts-enter/all/看/build.js')).build(dir);   // 影子目录和小运行时用进场那一份
    const hop = path.join(dir, 'hop'), s = path.join(dir, 'site'); fs.mkdirSync(hop); fs.copyFileSync(path.join(ROOT, 'contract/dice-run/samples.json'), path.join(dir, 'samples.json'));
    fs.copyFileSync(path.join(HERE, 'story.js'), path.join(hop, 'index.js')); fs.copyFileSync(path.join(HERE, 'demo.js'), path.join(s, 'demo.js'));
    fs.writeFileSync(path.join(hop, 'index.json'), JSON.stringify({ component: true, usingComponents: { 'run-stage': '/pages/playrun/components/run-stage/index' } }));
    fs.writeFileSync(path.join(hop, 'index.wxml'), '<view class="red"></view><view class="st"><run-stage id="diceStage" look="{{dice.look}}" pal="default" pet="peng" page="{{dice.page}}" bind:page="onPage" bind:view="onView" /></view>');
    fs.writeFileSync(path.join(hop, 'index.wxss'), '.red { position: absolute; left: 0; top: 0; width: 100%; height: 100%; background: #f00; } .st { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }');
    fs.writeFileSync(path.join(s, 'index.json'), JSON.stringify({ component: true, usingComponents: { wallet: '/subpackageMember/signup/index', play: '/hop/index' } }));
    fs.writeFileSync(path.join(s, 'index.wxml'), '<view class="site"><view class="lay" wx:for="{{w}}" wx:key="k"><wallet /></view><view class="lay" wx:for="{{p}}" wx:key="k"><play /></view></view>');
    fs.appendFileSync(path.join(s, 'index.wxss'), '.lay { position: absolute; left: 0; top: 0; width: 100%; height: 100%; transform: translateZ(0); }');
    fs.writeFileSync(path.join(s, 'index.js'), 'Component({ data: { w: [], p: [] }, lifetimes: { attached() { wx.SITE = this; } }, methods: {} });');
    const { buildPage } = require(path.join(dir, 'scripts/dice-shot/page.js')); fs.writeFileSync(page, buildPage(s, true).html);
    fs.mkdirSync(path.join(dir, 'img')); for (const [k, f] of Object.entries(COVER)) execFileSync('python3', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=92)', path.join(ROOT, 'ops/template-cover-preview-20260829', f + '.webp'), path.join(dir, 'img', k + '.jpg')]);
  }
  return dir;
}
async function open(cfg, size = [390, 844]) {
  const dir = site(), { launch, openPage } = require(path.join(X, 'scripts/dice-shot/browser.js')), b = await launch(), P = await openPage(b, { w: size[0], h: size[1], scale: 1, mounts: { '/fs': '/', '/': fs.readFileSync(path.join(dir, 'page.html'), 'utf8') } }), pg = P.page;
  await pg.addInitScript((c) => {
    window.CFG = c; ['drawArrays', 'drawElements'].forEach((k) => { const f = WebGLRenderingContext.prototype[k]; WebGLRenderingContext.prototype[k] = function (...a) { if (!window.SKIP) f.apply(this, a); }; });
    const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, q) { if (/webgl/.test(t) && c.noGl && this.closest && this.closest('.gdeck')) return null; return get.call(this, t, /webgl/.test(t) ? { ...q, preserveDrawingBuffer: true } : q); };
  }, cfg);
  await pg.goto('http://dice.shot/'); if (P.errors.length) throw new Error(P.errors.join('\n').slice(0, 1500));
  await pg.evaluate((c) => window.SHOT.open({ scene: 'site', w: c[0], h: c[1], look: 'stardust', pal: 'default', reduced: !!window.CFG.reduced, force: window.CFG.reduced ? ['reduced'] : [] }), size);
  const T = { pg, errors: P.errors, run: (ms, step = 50) => pg.evaluate(([m, s]) => window.SHOT.vt.adv(m, s), [ms, step]), ev: (f, a) => pg.evaluate(f, a), shot: () => pg.screenshot({ type: 'png' }), close: () => b.close(),
    async until(f, why, ms = 20000) { for (let t = 0; t < ms; t += 50) { if (await pg.evaluate(f)) return; await T.run(50); } throw new Error('等不到：' + why); } };
  return T;
}
/** 从结局讲完走到护照演完那一格 */
async function passport(T) {
  await T.ev(() => { window.SKIP = 1; window.OPEN(); }); await T.run(1500); await T.ev(() => { window.OVER = 1; window.PLAY(); }); await T.run(100); await T.ev(() => { window.SKIP = 0; window.STORY.begin(); }); await T.run(600);
  await T.ev(() => window.STORY._diceTell('passport')); const btn = (t) => `[...document.querySelectorAll('.rp__btn.is-on')].some((e) => e.innerText.includes('${t}'))`, press = (t) => T.until(btn(t), t).then(() => T.run(200)).then(() => T.ev(() => document.querySelector('.rp__btn').dispatchEvent(new Event('x')) && window.STORY.selectComponent('#diceStage').selectComponent('#run-passport').onButton()));
  await T.until(`!!document.querySelector('.rp__scene:not(.is-off)')`, '护照备好'); await T.ev(() => { window.SKIP = 1; }); await press('盖章'); await press('回到票夹'); await T.ev(() => { window.SKIP = 0; }); if (!T.early) await T.until('!!window.DONE', '护照演完', 12000);
}
/** 这一格露了什么 */
const LOOK = async ([shot, last]) => {
  const px = async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
  const a = await px(shot), w = a.width, h = a.height, u = w / 750, T = Math.max(h / 2 - 414 * u, 290 * u); let red = 0, sum = 0, n = 0, d = 0, m = 0; const b = last ? await px(last) : a;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const j = (y * w + x) * 4, [r, g, q] = [a.data[j], a.data[j + 1], a.data[j + 2]]; n += 1; sum += (r + g + q) / 3; if (r > 240 && g < 25 && q < 25) red += 1; if (x > 100 * u && x < 650 * u && y > T + 14 * u && y < T + 850 * u) { m += 1; d += (Math.abs(r - b.data[j]) + Math.abs(g - b.data[j + 1]) + Math.abs(q - b.data[j + 2])) / 3; } }
  const top = [...document.querySelectorAll('.w-sk')].some((e) => e.offsetWidth);
  return { red: red / n, light: sum / n, card: d / m, sk: top, mask: !!document.getElementById('mask') };
};
const bad = (r) => [r.mask && '灰罩', r.red > .02 && '故事页', r.sk && '灰壳', r.light < 6 && '整屏黑', r.card > 26 && '票空着'].filter(Boolean);

async function film(cfg, dir, name) {
  const T = await open(cfg), rows = []; T.early = !!cfg.late;   // late：从按下「回到票夹」起就一格格看
  try {
    await passport(T);
    const last = (await T.shot()).toString('base64'); let settled = 0; const total = cfg.late || (cfg.stuck ? 600 : (cfg.slow || 0) + 2000);
    for (let t = 0; t <= total; t += STEP) {
      if (cfg.mash && t < 400) await T.ev(() => { if (window.STORY._diceBack) window.STORY._diceBack(); if (window.STORY._diceGoWallet) window.STORY._diceGoWallet(); });
      const b = await T.shot(), r = await T.ev(LOOK, [b.toString('base64'), last]); rows.push({ t, ...r, bad: bad(r).filter((k) => !T.early || k !== '票空着') }); if (dir && t % 100 === 0) fs.writeFileSync(path.join(dir, `${name}-${String(t).padStart(4, '0')}.png`), b);
      await T.run(STEP); settled = t;
    }
    const end = await T.ev(() => { const p = window.WX.PAGES[window.WX.PAGES.length - 1].self, d = p.data, t = (d.ticketList || [])[d.currentSwiperTicket] || {}; return { route: p.route, pages: window.WX.PAGES.length, state: d.walletState, glass: d.glassOn, wait: d.glassWait, wKey: t.wKey, tag: t.wTag, n: (d.ticketList || []).length, hand: !!p._hand || !!window.WX.app.globalData.walletHand, said: window.SAID, btn: ([...document.querySelectorAll('.rp__hold')].pop() || {}).innerText, scene: d.dice && d.dice.scene }; });
    return { rows, end, errors: T.errors.concat((await T.ev(() => window.SHOT.report().errors))).slice(0, 3), settled };
  } finally { await T.close(); }
}
module.exports = { open, passport, film, CASES, LOOK, site };
if (require.main === module) (async () => {
  if (name === '搭') { console.log(site()); return; }
  if (out) fs.mkdirSync(out, { recursive: true });
  const r = await film({ look, ...CASES[name] }, out, `${look}-${name}`), hit = {}; r.rows.forEach((q) => q.bad.forEach((k) => { hit[k] = (hit[k] || 0) + STEP; }));
  const ok = name === '换不成' || name === '包断网' ? r.end.route === 'pages/play/index' && !r.end.said.length && r.end.scene === 'passport' && !Object.keys(hit).length : !Object.keys(hit).length && r.end.state === 'ready' && r.end.route.includes('signup');
  console.log(ok ? '过' : '红', look, name, JSON.stringify(hit), '票那一块最多差', Math.max(...r.rows.map((q) => q.card)).toFixed(1), JSON.stringify(r.end), r.errors.length ? r.errors.join(' / ').slice(0, 400) : ''); process.exitCode = ok ? 0 : 1;
})().catch((e) => { console.error('红', look, name, e.message.slice(0, 1200)); process.exit(1); });
