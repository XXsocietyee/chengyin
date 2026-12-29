'use strict';
/* r17-L20:c4 UI / 动效评审(cloud-4-ui-motion.md)里不归 wave-1 车道的 P1 / P2 项。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const XCX = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(XCX, f), 'utf8');
const gen = require('../../scripts/gen-look-palettes.js');

function fresh(rel) { const p = require.resolve('../../' + rel); delete require.cache[p]; return require(p); }

/* ---------- cy-icon:iOS Skyline 方块白框加固 ---------- */
test('cy-icon ::before:写齐 -webkit-mask 长写法(WebView 等值),不写未验证的 --cyi-m: inherit', () => {
  const css = read('components/cy/icon/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '');
  const body = /\.cyi::before\s*\{([^}]*)\}/.exec(css)[1];
  // 自检:Skyline 是否解析自定义属性上的 inherit 未经验证;解析失败全部图标变实心方块 → 不许出现
  assert.doesNotMatch(css, /--cyi-m\s*:\s*inherit/);
  for (const d of ['-webkit-mask-image:\\s*var\\(--cyi-m\\)', '-webkit-mask-size:\\s*contain', '-webkit-mask-repeat:\\s*no-repeat', '-webkit-mask-position:\\s*center', 'mask-image:\\s*var\\(--cyi-m\\)']) {
    assert.match(body, new RegExp(d), d);
  }
  // 简写仍在(老 WebView 只认简写),长写法在它之后才不会被简写重置
  assert.ok(body.indexOf('-webkit-mask:') < body.indexOf('-webkit-mask-size'), '长写法要排在简写之后');
});

/* ---------- P2-1:强调色当小字 ---------- */
test('P2-1:每档配色的小字强调色(--lk-a-text,回落 --lk-a)对底与卡面都 ≥ 4.5:1', () => {
  const tokens = read('pages/play/index.wxss');   // 生成在 index.wxss 的配色块里(gen-look-palettes.js blockAtmo),不另开选择器
  for (const p of gen.all()) {
    const t = gen.aText(p);
    assert.ok(gen.contrast(t, p.bg) >= 4.5 && gen.contrast(t, p.card) >= 4.5, `${p.style}·${p.key}`);
    const st = p.style.toLowerCase(), k = p.key.toLowerCase();
    const rule = (sel) => (new RegExp('^' + sel.replace(/\./g, '\\.') + '\\{[^}]*\\}', 'm').exec(tokens) || [''])[0];
    for (const sel of [`.look--${st}.look-palette--${k}`, `.look--${st} .atmosphere--${k}`]) {
      if (p.key === 'XMAS' && sel.includes('atmosphere')) continue;
      assert.equal(rule(sel).includes(`--lk-a-text:${t};`), t !== p.a, `${sel}:只在强调色不够时写 --lk-a-text`);
    }
  }
  // 合入 z25(sky-b 复审已把牛皮纸 / 雾 / 白天的 --look-a 本身压到 ≥4.5)后,生成器不再需要写任何 --lk-a-text;回落链保留
  assert.equal(gen.all().filter((p) => gen.aText(p) !== p.a).length, 0, 'z25 之后强调色本身都已达标');
});

test('P2-1:23rpx 小字的强调色都读 --lk-a-text', () => {
  const sites = [
    ['pages/play/index.wxss', '.chfull.is-proto .chh__k'],
    ['pages/play/index.wxss', '.chfull.is-proto .chfull__opt-who'],
    ['pages/play/flow.wxss', '.chprior__h .chh__k'],
  ];
  for (const [f, sel] of sites) {
    const css = read(f);
    const i = css.indexOf(sel + '{') >= 0 ? css.indexOf(sel + '{') : css.indexOf(sel + ' {');
    assert.ok(i >= 0, sel);
    const body = css.slice(i, css.indexOf('}', i));
    assert.match(body, /color:\s*var\(--lk-a-text, var\(--lk-a/, sel);
  }
});

test('卡面强调色 --gk-hi 当小字用:城市·白天、纸本·牛皮纸对卡面 ≥ 4.5:1', () => {
  const css = read('pages/playkit/style/gk-looks.wxss');
  const hi = (sel) => new RegExp(sel.replace(/\./g, '\\.') + ' \\{[^}]*--gk-card: (#[0-9A-F]{6});[^}]*--gk-hi: (#[0-9A-F]{6});').exec(css);
  for (const sel of ['.gk-look--cyber.gk-pal--white', '.gk-look--paper.gk-pal--blue']) {
    const m = hi(sel);
    assert.ok(m, sel);
    assert.ok(gen.contrast(m[2], m[1]) >= 4.5, `${sel} ${m[2]} on ${m[1]} = ${gen.contrast(m[2], m[1]).toFixed(2)}`);
  }
});

/* ---------- P2-2:信息字不小于 caption ---------- */
test('P2-2:压图小标 / 署名 / 北针 / 商家标签不小于 --cy-type-caption;署名有压暗底', () => {
  const play = read('pages/play/index.wxss');
  for (const sel of ['.fx-ring__l', '.fx-tile__chap', '.fx-tile__biz', '.fx-tile__st', '.fx-hero__stt', '.look-city__credit ']) {
    const i = play.indexOf(sel.trim() + (sel.endsWith(' ') ? ' {' : '{'));
    assert.ok(i >= 0, sel);
    assert.match(play.slice(i, play.indexOf('}', i)), /font-size:var\(--cy-type-caption\)/, sel);
  }
  assert.match(play, /\.look-city__credit \{[^}]*background:rgba\(0,0,0,\.4\)/);
  assert.match(read('pages/playkit/components/chapter-flip/index.wxss'), /\.cfs__cr \{[^}]*font-size: var\(--cy-type-caption\);[^}]*background: rgba\(0,0,0,\.4\)/);
  assert.match(read('pages/play/play-topbar.wxss'), /font-size:var\(--cy-type-caption\); font-weight:700; line-height:30rpx;/);
  const bag = read('pages/playkit/components/proto-bag/index.wxss');
  assert.match(bag, /\.pst__b \{[^}]*font-size: var\(--cy-type-micro\)/, '邮票名不小于 micro(20rpx)');
  // round-2:城市 / 编号行不能隐藏(复核意见 3),改成 micro 字号照常显示
  const ft = (/\.pst__ft \{[^}]*\}/.exec(bag) || [''])[0];
  assert.match(ft, /display: flex;/, '邮票城市 / 编号行照常显示');
  assert.doesNotMatch(ft, /display: none/);
  assert.match(ft, /font-size: var\(--cy-type-micro\)/, '城市 / 编号行不小于 micro(20rpx)');
  assert.doesNotMatch(bag, /\.pst__ft[^{]*\{[^}]*font-size: (1[0-9]|[0-9])rpx/, '不再有 11rpx 的城市 / 编号字');
  assert.match(read('pages/playkit/components/proto-bag/stamps.wxml'), /<view class="pst__ft"><text>\{\{item\.city\}\}<\/text><text>\{\{item\.no\}\}<\/text><\/view>/);
});

/* ---------- P2-3:撕口只动 transform;地环有限圈 ---------- */
test('P2-3:撕口不再动 width;NPC 地环两圈后停', () => {
  const css = read('pages/play/index.wxss');
  assert.doesNotMatch(css, /@keyframes fxMouth\{[^}]*width/);
  assert.doesNotMatch(css, /\.fx-pack__mouth\{[^}]*transition:width/);
  assert.match(css, /@keyframes fxMouth\{ 0%\{ transform:translateX\(-424rpx\); \} 100%\{ transform:translateX\(0\); \} \}/);
  assert.match(css, /@keyframes fxTeeth\{ 0%\{ transform:translateX\(424rpx\); \} 100%\{ transform:translateX\(0\); \} \}/);
  // 自检:Skyline 上 translate 百分比未验证 → 撕口 / 齿边一律用 rpx(worklet 换 px)
  const tear = css.split('\n').filter((l) => /fx-pack__(mouth|teeth)|fxMouth|fxTeeth/.test(l)).join('\n');
  assert.doesNotMatch(tear, /translateX?\([^)]*%/);
  const js = read('pages/play/index.js') + read('pages/play/utils/pack-tear-sky.js');
  assert.doesNotMatch(js, /translateX\(' \+[^;]*'%\)/);
  assert.match(css, /animation:npcRingSpin 14s linear 2;/);
  assert.doesNotMatch(css, /npcRingSpin[^;]*infinite/);
});

/* ---------- P2-4:几处裸 ease / 写死时长改读动效 token ---------- */
test('P2-4:玩家页几处入场 / 换景改读 --cy-motion-* / --cy-ease-*', () => {
  const css = read('pages/play/index.wxss');
  for (const re of [/\.nighthint\s*\{[^}]*animation:cy-fade-in var\(--cy-motion-standard\) var\(--cy-ease-out\);/, /animation:bubbleIn var\(--cy-motion-standard\) var\(--cy-ease-out\);/,
/animation: floatUp var\(--cy-motion-slow\) var\(--cy-ease-out\) both;/]) {
    assert.match(css, re);
  }
  assert.doesNotMatch(css, /animation:(?:fade|cy-fade-in) \.25s ease;|animation:bubbleIn \.24s ease-out;/);
});

/* ---------- P1-3:Skyline 转场不再硬切 ---------- */
function skyPage(log) {
  return {
    renderer: 'skyline',
    applyAnimatedStyle(sel, fn, cfg, cb) { log.push(['apply', sel, fn]); if (cb) cb({ styleId: log.length }); },
    clearAnimatedStyle(sel, ids) { log.push(['clear', sel, ids]); },
  };
}
function withWorklet(t) {
  const prev = global.wx;
  const timings = [];
  global.wx = { worklet: {
    // 真机里 shared.value = timing(...) 存的是动画描述,不会立刻跳到终点;这里同样只记下来
    shared: (v) => { let cur = v; return { get value() { return cur; }, set value(x) { if (typeof x === 'number') cur = x; } }; },
    timing: (to, opt) => { timings.push(Object.assign({ to }, opt)); return { anim: to }; },
    Easing: { out: (e) => 'out:' + e, quad: 'quad' },
  } };
  t.after(() => { global.wx = prev; });
  return timings;
}

test('P1-3:skyFade 在 UI 线程把 opacity 0→1(200ms),重挂前清掉旧样式;没有 worklet 返回 false', (t) => {
  const timings = withWorklet(t);
  const sky = fresh('pages/play/utils/story-sky.js');
  const log = [], page = skyPage(log);
  assert.equal(sky.skyFade(page, '.chfull', 200), true);
  assert.equal(log[0][0], 'apply');
  assert.deepEqual(log[0][2](), { opacity: 0 }, '起点透明');
  assert.equal(timings[0].to, 1);
  assert.equal(timings[0].duration, 200);
  sky.skyFade(page, '.chfull', 200);
  assert.ok(log.some((x) => x[0] === 'clear' && x[1] === '.chfull'), '第二次淡切先清旧绑定');
  assert.equal(sky.skyFade({ renderer: 'webview' }, '.chfull', 200), false);
});

test('P1-3:故事流淡入在 Skyline 上走 skyFade,减弱动态仍直接出现', (t) => {
  withWorklet(t);
  fresh('pages/play/utils/story-sky.js');
  const shell = fresh('pages/play/utils/game-shell.js');
  const api = shell.methods();
  const log = [];
  api._storyCrossFade.call(Object.assign(skyPage(log), { data: { chapterFull: true, reducedMotion: false } }));
  assert.equal(log.length, 1);
  assert.equal(log[0][1], '.chfull');
  const log2 = [];
  api._storyCrossFade.call(Object.assign(skyPage(log2), { data: { chapterFull: true, reducedMotion: true } }));
  assert.equal(log2.length, 0);
});

/* ---------- P1-4:出发前问一次「减少动态效果」 ---------- */
function store(init) {
  const m = Object.assign({}, init);
  return { m, getStorageSync: (k) => m[k], setStorageSync: (k, v) => { m[k] = v; } };
}
test('P1-4:没存过动效偏好才问;系统大字号时默认打开', () => {
  const ask = fresh('pages/play/utils/motion-ask.js');
  assert.deepEqual(ask.ask(store({}), { getAppBaseInfo: () => ({ fontSizeSetting: 17 }) }), { on: false });
  assert.deepEqual(ask.ask(store({}), { getAppBaseInfo: () => ({ fontSizeSetting: 22 }) }), { on: true });
  assert.equal(ask.ask(store({ play_reduced_motion: false })), null, '存过「正常」就不再问');
  assert.equal(ask.ask(store({ play_reduced_motion: true })), null);
});

test('P1-4:出发前开关只改本页,点「开始」才写进同一个键', (t) => {
  const prev = global.wx;
  const st = store({});
  global.wx = st;
  t.after(() => { global.wx = prev; });
  fresh('utils/motion-preference.js');
  const ask = fresh('pages/play/utils/motion-ask.js');
  const api = ask.methods();
  const page = { data: { reducedMotion: false, storyIntro: { rmAsk: { on: false } } }, setData(d) {
    for (const [k, v] of Object.entries(d)) { if (k === 'storyIntro.rmAsk.on') this.data.storyIntro.rmAsk.on = v; else this.data[k] = v; }
  } };
  api.toggleBriefMotion.call(page);
  assert.equal(page.data.reducedMotion, true);
  assert.equal(st.m.play_reduced_motion, undefined, '拨开关时还没写存储');
  api._rmAskCommit.call(page);
  assert.equal(st.m.play_reduced_motion, true);
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /class="st-intro__rm" wx:if="\{\{storyIntro\.rmAsk\}\}"/);
  // round-2(复核意见 4):开关不在按钮组里,按钮组与 z25 一致 —— 开关出现不会把「开始」/「先听…」顶上去
  const acts = (/<view class="st-intro__acts">[\s\S]*?<proto-pop/.exec(wxml) || [''])[0];
  assert.ok(acts.length > 0);
  assert.doesNotMatch(acts, /st-intro__rm|toggleBriefMotion/, '按钮组里没有开关行');
  assert.match(acts, /^<view class="st-intro__acts"><view class="st-intro__go" bindtap="startStoryIntro"/);
  const body = (/<view class="st-intro__body">[\s\S]*?\n  <\/view>/.exec(wxml) || [''])[0];
  assert.match(body, /class="st-intro__rm"/, '开关在正文块末尾');
  assert.match(wxml, /catchtap="toggleBriefMotion" aria-role="switch"/);
  assert.match(read('pages/play/index.js'), /if \(this\._rmAskCommit\) this\._rmAskCommit\(\);/);
});

test('P1-4 round-2:试玩 / 演示里点「开始」不写动效偏好(复核意见 2)', (t) => {
  const prev = global.wx;
  t.after(() => { global.wx = prev; });
  for (const flag of ['isPreview', 'isMock']) {
    const st = store({});
    global.wx = st;
    fresh('utils/motion-preference.js');
    const api = fresh('pages/play/utils/motion-ask.js').methods();
    const page = { data: { [flag]: true, reducedMotion: false, storyIntro: { rmAsk: { on: false } } }, setData(d) {
      for (const [k, v] of Object.entries(d)) { if (k === 'storyIntro.rmAsk.on') this.data.storyIntro.rmAsk.on = v; else this.data[k] = v; }
    } };
    api.toggleBriefMotion.call(page);
    assert.equal(page.data.reducedMotion, true, flag + ':本局照样按开关播');
    api._rmAskCommit.call(page);
    assert.equal(st.m.play_reduced_motion, undefined, flag + ':不落存储,真开局时还会问');
    assert.equal(st.m.roam_reduced_motion, undefined);
  }
});
