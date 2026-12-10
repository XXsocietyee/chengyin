// 原型参考图(2026-12-09 proto/harness-r7,dev-only,不进包:scripts/_* 在 packOptions 外,根 .gitignore 单独放行本文件)。
// 在云端 / 本机用 Node + playwright 把 origin/design/prototype-web 的 prototype/web 经回环地址跑起来,
// 对原型暴露的每个 UI 状态函数各拍一张 390×844,与 _shot_states.js 的同名状态配对后交给 _pixdiff_batch.py。
// 只拍,不改原型;PNG 不进仓(OUT 默认在 .lane-logs/ 下)。
//
// ── 用法(在 chengyinhub-xcx/ 下)──────────────────────────────────────────────────────
//   node scripts/_proto_states.js                                  # 5 主题 × 全部状态 → OUT/<theme>-<state>.png
//   STATES=leaveConfirm,cast THEMES=yimao node scripts/_proto_states.js
//   MODE=games node scripts/_proto_states.js                       # 44 玩法 × 答对/答错 × 4 外观 → OUT/games/<style>-default-<key>-<phase>.png
//   MODE=games LOOKS=paper GAMES=qaPick,sort PHASES=start,correct,wrong node scripts/_proto_states.js
//   node scripts/_proto_states.js --plan                           # 只列文件名,不开浏览器
//   MOTION_SCALE=10 MODE=frames STATES=cast,charCard FRAMES=40 FRAME_MS=150 node scripts/_proto_states.js
//                                                                  # 慢放逐帧 → OUT/frames/<theme>-<state>/f000.png …(与 _shot_states.js 同名)
//
// ── 环境变量 ────────────────────────────────────────────────────────────────────────
//   PROTO_DIR  已检出的 prototype/web 目录;不给就 `git archive origin/design/prototype-web prototype/web` 解到临时目录
//   PROTO_REF  不给 PROTO_DIR 时用的 ref(默认 origin/design/prototype-web;先 `git fetch origin design/prototype-web`)
//   OUT        输出目录(默认 <repo>/.lane-logs/proto-states) · THEMES 主题键或中文名 · STATES 状态名子集
//   MODE       states|games · LOOKS stardust,paper,survival,cyber 子集 · GAMES 原型 KIT_GROUPS 键 · PHASES start,correct,wrong(默认 correct,wrong)
//   CONCURRENCY 并行页数(默认 4) · SETTLE_MS 每张额外等待
//   MOTION_SCALE 慢放倍数(默认 1;0.1–50)。页面里装一只虚拟时钟:performance.now / Date.now / rAF 时间戳 ÷ 倍数、
//                setTimeout / setInterval 延时 × 倍数(spring.js 的弹簧、sheet 覆写、pop() 都按它走),
//                Web Animations(el.animate)与 CSS animation / transition 一律 playbackRate = 1/倍数(= 时长 × 倍数)。
//                frames 模式只在调状态函数之前才设,开场 / openChapter 照原速走完
//   FRAMES 逐帧拍几帧(默认 24) · FRAME_MS 帧间隔(默认 100ms)
//
// ── 约束 ────────────────────────────────────────────────────────────────────────────
//   · 只开 127.0.0.1 上的静态服务;页面里任何非回环请求一律 abort(字体 / CDN 缺了就缺,记进 manifest 的 blocked)。
//   · 每个状态都是全新页面:OVR={style:null,pal:null}; startGame(GAMES[g]); openChapter(); 再调状态函数。
//   · 拍之前等动画落定:先等页面里有限时长的 Web Animation / CSS transition 全部结束(无限循环的不算),再按状态补等。
//   · 需要参数的状态函数用原型自己的数据(S.next()、S.stops、ITEMS、NICKS、arrivalLine…)给参数;返回元素的函数(endCard / nextCard)
//     先找正文里已有的那一个,没有才插到正文末尾,滚到视口中央。
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const XCX = path.resolve(__dirname, '..');
const ROOT = path.resolve(XCX, '..');
const H = require('./_shot_states.js');   // 主题键 / 玩法键 / NO_VERDICT 与小程序侧同一份

/* ===================== 纯数据 + 纯函数(tests/unit/proto-states-harness.test.js 覆盖) ===================== */

/** 原型主题 = GAMES 下标(与 _shot_states.js THEME_KEYS 同序) */
const THEME_INDEX = { yimao: 0, chidao: 1, qifeng: 2, yeye: 3, jiuwu: 4 };
/** 原型 4 外观(panel.js restyle 的 fam;XMAS 只属圣诞寻树,不进来) */
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];

/**
 * 原型 UI 状态 → 在页面里怎么到达。
 *   call  在页面全局作用域里执行的表达式(已注入 __H 帮手);返回字符串 = 备注(没到达的原因)
 *   wait  拍前补等(ms,动画落定之后再加)· waitFor 等到该选择器出现 · appOnly 原型只在 app 版(P.app)有画面
 *   fresh 不先进正文(这个函数自己换整屏)
 */
const PROTO_STATES = [
  { name: 'showHome', call: 'showHome()', wait: 3200, fresh: true },                     // 金字塔 spinIn 3000ms
  { name: 'showBrief', call: 'showBrief()', fresh: true },
  { name: 'greet', call: 'showBrief(); greet()', waitFor: '.popw', wait: 2400 },            // 角色 350ms 后开口,逐字出完
  { name: 'leaveConfirm', call: 'leaveConfirm()', waitFor: '.popw' },
  { name: 'lightbox', call: '__H.lightbox()', waitFor: '.lbx.on', wait: 700 },              // spring2 230/20 ≈ 600ms
  { name: 'endCard', call: '__H.place(document.querySelector(".rd .endc") || endCard())' },
  { name: 'leaveChapter', call: 'leaveChapter()', wait: 3500 },                            // 正文溶解 → 第二章 chapterLeg 镜头落定
  { name: 'showGallery', call: 'showGallery()', wait: 600, fresh: true },
  { name: 'celebrate', call: '__H.celebrate()', waitFor: '[data-cy-celebrated]', wait: 700, timeout: 20000, noSettle: true },  // 开场飞完、路线卡出来前 700ms
  { name: 'introCard', call: 'themeOpening()', waitFor: '.op2__popw.on', wait: 600, timeout: 20000 },
  { name: 'themeOpening', call: 'themeOpening()', wait: 3000, noSettle: true },           // = fly-mid:开场后 3s(canvas 动画,不等落定)
  { name: 'nextCard', call: '__H.place(document.querySelector(".rd .nx[data-i=\\"" + __H.st().i + "\\"]") || nextCard(__H.st()))' },
  { name: 'openStop', call: 'openStop(__H.st())', waitFor: '.shw.on' },
  { name: 'arrive', call: 'arrive(__H.st())', wait: 600 },
  { name: 'challenge', call: 'challenge({ close() {} }, __H.st(), () => {})', wait: 600 },
  { name: 'hintLink', call: '__H.hintLink()', wait: 600 },
  { name: 'doneView', call: '__H.doneView()', waitFor: '.shw.on', wait: 500 },
  { name: 'cast', call: 'cast()', waitFor: '.shw.on' },
  { name: 'hintsList', call: 'hintsList()', waitFor: '.shw.on' },
  { name: 'cluesList', call: 'cluesList()', waitFor: '.shw.on' },
  { name: 'evidence', call: 'evidence()', waitFor: '.shw.on' },
  { name: 'rewards', call: 'rewards()', waitFor: '.shw.on' },
  { name: 'record', call: 'record()', waitFor: '.shw.on' },
  { name: 'settings', call: 'settings()', waitFor: '.shw.on' },
  { name: 'playersSheet', call: 'playersSheet()', waitFor: '.sheetw', appOnly: true },
  { name: 'chatWith', call: 'playersSheet(); chatWith(document.querySelector(".sheetw .sheet"), NICKS[0])', waitFor: '.chat', appOnly: true },
  { name: 'race', call: 'race()', waitFor: '.racebar', wait: 400, appOnly: true },
  { name: 'notify', call: 'notify("城印 · 已到达", __H.st().n.name, __H.arrivalLine())', waitFor: '.nb.on', wait: 300 },
  { name: 'watchSay', call: 'watchSay("↰", "左转", "30 米", true)', appOnly: true },       // mp 版没有 #watch:空画面
  { name: 'arTurn', call: 'arTurn(__H.st())', wait: 600, appOnly: true },
  { name: 'rewardCard', call: 'rewardCard("cake", true)', waitFor: '.rwd.on', wait: 300 },
  { name: 'charCard', call: 'charCard()', wait: 400 },
  { name: 'hintPop', call: 'hintPop(__H.hinted(), { ok() {}, bad() {}, done() {} })', wait: 400 },
  { name: 'eggCard', call: 'eggCard("得到一个念头", "「" + (__H.st().n.name) + "」", "收进了线索里")', waitFor: '.rwd.on', wait: 300 },
  { name: 'recapSheet', call: 'recapSheet()', wait: 400 },
  { name: 'islandNotify', call: 'islandNotify({ title: "获得 桂花糕", sub: "体力 +2 · 已装进背包", tile: "糕", color: "#E9B86A" })', appOnly: true },
  { name: 'shareCard', call: 'shareCard()', waitFor: '.sheetw' },
  { name: 'widgetPreview', call: 'widgetPreview()', waitFor: '.sheetw', appOnly: true },
  { name: 'openWalk', call: 'openWalk()', waitFor: '.walk', wait: 800 },
  { name: 'statsStrip', call: 'openBag()', waitFor: '.shw.on .stats' },                   // 原型里状态条只长在背包顶上(stats.js:70)
  { name: 'toast', call: 'toast("完成：" + (KIT_LABEL.qaPick || "选项问答"))', waitFor: '.toast', wait: 250 },
];
const STATE_NAMES = PROTO_STATES.map((s) => s.name);

/** 慢放:页面里的虚拟时钟 + 动画 playbackRate(addInitScript,先于原型脚本)。window.__setMotionScale(s) 随时换倍数,时间连续不跳 */
const MOTION_PRELUDE = `(() => {
  if (window.__setMotionScale) return;
  let scale = 1;
  const P = performance, rNow = P.now.bind(P), rDate = Date.now, rRaf = window.requestAnimationFrame.bind(window);
  const rST = window.setTimeout.bind(window), rSI = window.setInterval.bind(window);
  let rBase = rNow(), vBase = rBase, dBase = rDate(), dvBase = dBase;
  const vAt = (r) => vBase + (r - rBase) / scale;
  P.now = () => vAt(rNow());
  Date.now = () => Math.round(dvBase + (rDate() - dBase) / scale);
  window.requestAnimationFrame = (cb) => rRaf((t) => cb(vAt(t)));
  window.setTimeout = (fn, d, ...a) => rST(fn, (Number(d) || 0) * scale, ...a);
  window.setInterval = (fn, d, ...a) => rSI(fn, (Number(d) || 0) * scale, ...a);
  const tag = (a) => { try { if (a.__ms !== scale) { a.playbackRate = (a.__base || (a.__base = a.playbackRate || 1)) / scale; a.__ms = scale; } } catch (e) {} };
  const sweep = () => { try { document.getAnimations().forEach(tag); } catch (e) {} };
  const ea = Element.prototype.animate;
  Element.prototype.animate = function () { const a = ea.apply(this, arguments); tag(a); return a; };
  const onStart = (e) => { const t = e.target; if (t && t.getAnimations) t.getAnimations().forEach(tag); };
  ['transitionrun', 'animationstart'].forEach((ev) => document.addEventListener(ev, onStart, true));
  (function loop() { if (scale !== 1 || document.getAnimations().some((a) => a.__ms && a.__ms !== 1)) sweep(); rRaf(loop); })();
  window.__setMotionScale = (s) => {
    const r = rNow(), d = rDate();
    vBase = vAt(r); rBase = r; dvBase = dvBase + (d - dBase) / scale; dBase = d;
    scale = s > 0 ? s : 1; sweep(); return scale;
  };
})();`;

const PHASES = ['start', 'correct', 'wrong'];

const parseList = H.parseList;
function pick(all, env, what) {
  const want = parseList(env);
  if (!want.length) return all.slice();
  want.forEach((w) => { if (all.indexOf(w) < 0) throw new Error('unknown ' + what + ' ' + w + ' (known: ' + all.join(',') + ')'); });
  return all.filter((x) => want.indexOf(x) >= 0);
}
const stateList = (env) => pick(STATE_NAMES, env, 'state');
const lookList = (env) => pick(LOOKS, env, 'look');
const phaseList = (env) => (parseList(env).length ? pick(PHASES, env, 'phase') : ['correct', 'wrong']);

function shotName(theme, state) { return theme + '-' + state; }
const motionScale = H.motionScale;
const frameOpts = H.frameOpts;
const frameName = H.frameName;   // frames/<theme>-<state>/f000:与小程序侧逐字同名
/** 与 _shot_states.js gameShotName 同形(外观小写-配色小写-键-阶段),配色固定 default */
function gameShotName(look, key, phase) { return 'games/' + look + '-default-' + key + '-' + phase; }

function plan(env) {
  const mode = env.MODE || 'states';
  const out = [];
  motionScale(env.MOTION_SCALE);
  if (mode === 'frames') {
    const { n } = frameOpts(env);
    H.themeKeys(env.THEMES).forEach((t) => stateList(env.STATES).forEach((s) => { for (let i = 0; i < n; i++) out.push(frameName(t, s, i)); }));
    return out;
  }
  if (mode === 'states') {
    H.themeKeys(env.THEMES).forEach((t) => stateList(env.STATES).forEach((s) => out.push(shotName(t, s))));
    return out;
  }
  if (mode === 'games') {
    lookList(env.LOOKS).forEach((l) => H.gameList(env.GAMES).forEach((k) => phaseList(env.PHASES).forEach((ph) => {
      if (ph === 'wrong' && (H.NO_VERDICT.indexOf(k) >= 0 || H.NO_WRONG.indexOf(k) >= 0)) return;   // 没有对错之分的玩法:与小程序侧一样不拍 wrong
      out.push(gameShotName(l, k, ph));
    })));
    return out;
  }
  throw new Error('unknown MODE ' + mode + ' (states|games|frames)');
}

function isLoopback(u) { return H.isLoopback(u) || /^(data|blob|about):/i.test(String(u || '')); }

module.exports = { THEME_INDEX, LOOKS, PROTO_STATES, STATE_NAMES, PHASES, MOTION_PRELUDE, stateList, lookList, phaseList, shotName, gameShotName, frameName, plan, isLoopback };

/* ===================== 浏览器驱动 ===================== */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function protoDir(env) {
  if (env.PROTO_DIR) {
    const d = path.resolve(env.PROTO_DIR);
    if (!fs.existsSync(path.join(d, 'mp.html'))) throw new Error('PROTO_DIR has no mp.html: ' + d);
    return d;
  }
  const ref = env.PROTO_REF || 'origin/design/prototype-web';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cy-proto-'));
  const tar = execFileSync('git', ['-C', ROOT, 'archive', ref, 'prototype/web'], { maxBuffer: 1 << 30 });
  execFileSync('tar', ['-x', '-C', tmp], { input: tar });
  return path.join(tmp, 'prototype/web');
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
function serve(dir) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
      const f = path.join(dir, p === '/' ? 'mp.html' : p);
      if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, base: 'http://127.0.0.1:' + srv.address().port + '/' }));
  });
}

/** 页面里的帮手(每次新页面注入) */
const PRELUDE = `window.__H = {
  arrivalLine() { return { stardust: '星尘落定，故事在等你', paper: '信到了，拆开看看', survival: '雨小了，进来避一避', cyber: '信号锁定，罢工现场就在眼前' }[S.fam]; },   // = kits.js arrivalLine(kits.js 未打进 mp.html)
  st() { return (S.next && S.next()) || S.stops.find((s) => !s.done) || S.stops[0]; },
  hinted() { const hs = (s) => !s.done && (s.n.hints || []).length; // 「要个提示」只长在选项问答里(hints.js 包了 KIT.qaPick):先找有提示的 qaPick 站
    const qp = (s) => typeof kitKey === 'function' && kitKey(s.n) === 'qaPick';
    return S.stops.find((s) => hs(s) && qp(s) && s.ci === S.ci) || S.stops.find((s) => hs(s) && qp(s)) || S.stops.find(hs) || this.st(); },
  place(el) {
    if (!el) return 'function returned nothing';
    let note = '';
    if (!el.isConnected) { const inn = document.querySelector('.rd .rd__in'); if (!inn) return 'no reading page'; inn.insertBefore(el, inn.querySelector('.rd__end')); note = 'inserted at chapter end'; }
    // 章末卡在原型里等本章各站走完才揭开([hidden] 祖先);拍它就把这层揭开,与走完后的样子一致
    for (let a = el.closest('[hidden]'); a; a = el.closest('[hidden]')) { a.hidden = false; note = note || 'unhid [hidden] ancestor (shown once the chapter is done)'; }
    el.scrollIntoView({ block: 'center' }); return note;
  },
  lightbox() {
    let im = document.querySelector('.rd .hero img');
    let note = '';
    if (!im) { this.place(hero(S.route[S.ci].img || S.g.cover, S.route[S.ci].name)); im = document.querySelector('.rd .hero img'); note = 'no hero in chapter; inserted hero(cover)'; }
    im.scrollIntoView({ block: 'center' });
    const cap = im.closest('.hero') && im.closest('.hero').getAttribute('aria-label');
    lightbox(im, (im.alt || (cap || '').replace(/，点开看大图$/, '')) || null); return note;
  },
  // 庆祝那一刻 = 开场飞完、路线卡出来之前:栅格开场在这里放彩纸(map.js celebrate),矢量开场(vmap.js)是旗子 + 沿线扫光、不放彩纸。
  // 把 introCard 推后 6s,拍的就是卡片出来前的那一帧;celebrate 有没有真放过记进备注
  celebrate() {
    const c0 = celebrate, i0 = introCard;
    celebrate = function () { document.body.setAttribute('data-cy-confetti', '1'); return c0.apply(this, arguments); };
    introCard = function () { const a = arguments, t = this; document.body.setAttribute('data-cy-celebrated', '1'); setTimeout(() => i0.apply(t, a), 6000); };
    themeOpening(); return '';
  },
  hintLink() {
    const st = this.hinted(); if (!(st.n.hints || []).length) return 'no stop with hints in this theme';
    arrive(st);
    // 后面的站卡在前一站做完前是 [hidden];揭开后滚到「要个提示」
    const go = (n) => { const l = document.querySelector('.hintlnk'); if (!l) return n > 0 && setTimeout(() => go(n - 1), 150); for (let a = l.closest('[hidden]'); a; a = l.closest('[hidden]')) a.hidden = false; l.scrollIntoView({ block: 'center' }); };
    setTimeout(() => go(20), 150);
    return kitKey(st.n) === 'qaPick' ? '' : 'no qaPick stop with hints; used ' + kitKey(st.n);
  },
  doneView() {
    const st = this.st(); const k = st.n.kit || {};
    const ok = (k.options || []).find((o) => o.ok);
    // 结果与反馈用原型各视图自己传给 doneView 的那两句(stop.js qaView / photoView / branchView)
    const r = k.type === 'qa' && ok ? ['答对 · ' + ok.t, ok.fb] : k.type === 'photo' ? ['已打卡', '照片收进了证据卡。'] : ['已完成', undefined];
    const api = sheet(() => {}, {});
    doneView({ view: api.view, close: api.close }, st, () => {}, r[0], r[1]); return '';
  },
};`;

async function settle(page, maxMs) {
  // 等有限时长的动画 / 过渡走完(无限循环的呼吸灯不算),最多 maxMs;再给两帧
  await page.evaluate((max) => new Promise((res) => {
    const t0 = performance.now();
    const busy = () => document.getAnimations().some((a) => {
      if (a.playState !== 'running') return false;
      const t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming();
      return t && Number.isFinite(t.endTime);
    });
    const tick = () => { if (!busy() || performance.now() - t0 > max) requestAnimationFrame(() => requestAnimationFrame(res)); else setTimeout(tick, 80); };
    tick();
  }), maxMs || 4000);
}

async function newPage(browser, base, blocked, opts) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });   // pointer:coarse + ≤520px → fitPhone 取 1,手机框铺满视口
  if (opts && opts.motion) await ctx.addInitScript(MOTION_PRELUDE);
  await ctx.route('**/*', (r) => { const u = r.request().url(); if (isLoopback(u)) return r.continue(); blocked.add(u.slice(0, 120)); return r.abort(); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 200)));
  await page.goto(base + 'mp.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof startGame === 'function' && Array.isArray(GAMES) && GAMES.length >= 5);
  await page.evaluate(PRELUDE);
  return { ctx, page, errors };
}

/** 截图只取手机框(.ph)那 390×844;原型页右侧还有设置面板 */
async function shoot(page, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const ph = await page.$('#ph, .ph');
  if (ph) { await ph.screenshot({ path: file }); return; }
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 390, height: 844 } });
}

async function runState(browser, base, OUT, theme, st, env, blocked) {
  const scale = motionScale(env.MOTION_SCALE);
  const { ctx, page, errors } = await newPage(browser, base, blocked, { motion: scale !== 1 });
  const notes = [];
  try {
    await page.evaluate((g) => { OVR = { style: null, pal: null }; startGame(GAMES[g]); }, THEME_INDEX[theme]);
    if (!st.fresh) { await page.evaluate(() => openChapter()); await settle(page, 5000); }
    if (scale !== 1) await page.evaluate((s) => window.__setMotionScale(s), scale);
    const n = await page.evaluate('(() => { const r = (' + st.call.replace(/;\s*/g, ', ') + '); return typeof r === "string" ? r : ""; })()');
    if (typeof n === 'string' && n) notes.push(n);
    if (st.waitFor) {
      try { await page.waitForSelector(st.waitFor, { timeout: st.timeout || 6000, state: 'attached' }); } catch (e) { notes.push('never saw ' + st.waitFor); }
    }
    if (!st.noSettle) await settle(page, 4000);
    if (st.name === 'celebrate') notes.push(await page.evaluate(() => (document.body.hasAttribute('data-cy-confetti') ? 'confetti (raster opening)' : 'vector opening: flag + sweep, no confetti')));
    await sleep((st.wait || 0) + Number(env.SETTLE_MS || 0));
    if (st.appOnly) notes.push('app-only in prototype (P.app); mp.html may show nothing');
    const name = shotName(theme, st.name);
    await shoot(page, path.join(OUT, name + '.png'));
    return { name, theme, state: st.name, notes, errors };
  } finally { await ctx.close(); }
}

/** MODE=frames:走到状态函数之前 → 设慢放 → 调状态函数 → 每 FRAME_MS 拍一帧(不等动画落定) */
async function runFrames(browser, base, OUT, theme, st, env, blocked) {
  const scale = motionScale(env.MOTION_SCALE);
  const { n, gap } = frameOpts(env);
  const { ctx, page, errors } = await newPage(browser, base, blocked, { motion: true });
  const notes = [];
  try {
    await page.evaluate((g) => { OVR = { style: null, pal: null }; startGame(GAMES[g]); }, THEME_INDEX[theme]);
    if (!st.fresh) { await page.evaluate(() => openChapter()); await settle(page, 5000); }
    await sleep(Number(env.SETTLE_MS || 0));
    await page.evaluate((s) => window.__setMotionScale(s), scale);
    const t0 = Date.now();
    const r = await page.evaluate('(() => { const r = (' + st.call.replace(/;\s*/g, ', ') + '); return typeof r === "string" ? r : ""; })()');
    if (typeof r === 'string' && r) notes.push(r);
    if (st.appOnly) notes.push('app-only in prototype (P.app); mp.html may show nothing');
    const at = [];
    for (let i = 0; i < n; i++) {
      const w = t0 + i * gap - Date.now();
      if (w > 0) await sleep(w);
      at.push(Date.now() - t0);
      await shoot(page, path.join(OUT, frameName(theme, st.name, i) + '.png'));
    }
    return { name: theme + '-' + st.name, theme, state: st.name, scale, frames: n, gapMs: gap, atMs: at, notes, errors };
  } finally { await ctx.close(); }
}

async function runGame(browser, base, OUT, look, key, phase, env, blocked) {
  const { ctx, page, errors } = await newPage(browser, base, blocked);
  const notes = [];
  try {
    await page.evaluate((fam) => { OVR = { style: fam, pal: 'default' }; startGame(GAMES[0]); openChapter(); }, look);
    await settle(page, 5000);
    await page.evaluate((k) => tryGame(k), key);
    await page.waitForSelector('.gk', { timeout: 8000 });
    await sleep(700);   // tryGame:整屏 / 弹窗 400ms 后自动点开
    await settle(page, 3000);
    if (phase !== 'start') {
      const how = await page.evaluate(({ k, ok }) => {
        const box = [...document.querySelectorAll('.gk')].pop(); if (!box) return 'no .gk';
        const d = DEMO[k] ? DEMO[k]() : {};
        const opts = [...box.querySelectorAll('.opt')];
        // 有标了对错的选项:真点(选 → 确认),走原型自己的判定和反馈
        if (Array.isArray(d.options) && d.options.some((o) => o.ok) && opts.length === d.options.length) {
          const i = d.options.findIndex((o) => (ok ? o.ok : !o.ok));
          LAST_PRESS = opts[i].getBoundingClientRect(); opts[i].click();
          const go = [...box.querySelectorAll('button')].find((b) => b.textContent.trim() === '确认');
          if (go) { go.disabled = false; go.click(); return 'ui'; }
        }
        // 其余玩法:用这个 kit 的 gameApi 出答对 / 答错反馈(gres 标记 + ditherWave + 答对收拢)
        LAST_PRESS = box.getBoundingClientRect();
        const api = gameApi(box, () => {}, null);
        if (ok) api.ok('答对了', KIT_LABEL[k] || k); else api.bad('不对，再想想。');
        return 'gameApi';
      }, { k: key, ok: phase === 'correct' });
      notes.push('via ' + how);
      await sleep(phase === 'correct' ? 1500 : 700);   // 答对:750ms 后闪色收拢 + morphH;答错:gres.bad 2200ms 起淡出,赶在它之前
      if (phase === 'correct') await settle(page, 3000);
    }
    const name = gameShotName(look, key, phase);
    await shoot(page, path.join(OUT, name + '.png'));
    return { name, look, key, phase, notes, errors };
  } finally { await ctx.close(); }
}

async function pool(jobs, n) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: Math.max(1, n) }, async () => {
    while (i < jobs.length) { const j = jobs[i++]; try { out.push(await j()); } catch (e) { out.push({ name: j.label, error: String(e && e.message || e).slice(0, 300) }); } }
  }));
  return out;
}

async function main(env) {
  const mode = env.MODE || 'states';
  plan(env);
  const OUT = path.resolve(env.OUT || path.join(ROOT, '.lane-logs/proto-states'));
  fs.mkdirSync(OUT, { recursive: true });
  const dir = protoDir(env);
  const { srv, base } = await serve(dir);
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const blocked = new Set();
  const jobs = [];
  if (mode === 'frames') {
    for (const theme of H.themeKeys(env.THEMES)) for (const s of stateList(env.STATES)) {
      const st = PROTO_STATES.find((x) => x.name === s);
      jobs.push(Object.assign(() => runFrames(browser, base, OUT, theme, st, env, blocked).then((r) => (console.log('frames', r.name, r.frames + ' × ' + r.gapMs + 'ms @ ×' + r.scale, r.notes.join('; ')), r)), { label: theme + '-' + s }));
    }
  } else if (mode === 'states') {
    for (const theme of H.themeKeys(env.THEMES)) for (const s of stateList(env.STATES)) {
      const st = PROTO_STATES.find((x) => x.name === s);
      jobs.push(Object.assign(() => runState(browser, base, OUT, theme, st, env, blocked).then((r) => (console.log('shot', r.name, r.notes.join('; ')), r)), { label: shotName(theme, s) }));
    }
  } else {
    for (const look of lookList(env.LOOKS)) for (const key of H.gameList(env.GAMES)) for (const ph of phaseList(env.PHASES)) {
      if (ph === 'wrong' && (H.NO_VERDICT.indexOf(key) >= 0 || H.NO_WRONG.indexOf(key) >= 0)) continue;
      jobs.push(Object.assign(() => runGame(browser, base, OUT, look, key, ph, env, blocked).then((r) => (console.log('shot', r.name, r.notes.join('; ')), r)), { label: gameShotName(look, key, ph) }));
    }
  }
  try {
    const manifest = await pool(jobs, Number(env.CONCURRENCY || 4));
    fs.writeFileSync(path.join(OUT, 'manifest-proto-' + mode + '.json'), JSON.stringify({ protoDir: dir, blocked: [...blocked], shots: manifest }, null, 1));
    const bad = manifest.filter((m) => m.error);
    bad.forEach((m) => console.error('FAIL', m.name, m.error));
    return bad.length ? 1 : 0;
  } finally { await browser.close(); srv.close(); }
}

if (require.main === module) {
  if (process.argv.includes('--plan')) { plan(process.env).forEach((n) => console.log(n)); process.exit(0); }
  main(process.env).then((c) => process.exit(c), (e) => { console.error('FAIL', e && e.stack || e); process.exit(1); });
}
