'use strict';
/* proto/kitsA-1208 —— 判对 / 判错那一下(原型 games.js gameApi.ok / bad)。
 * 抖点波本身由台面画(play-stage,kitsB 车道;本车道第 1 轮写在台面里的那份已按 ROUND2 撤回),这里钉的是本车道这一半:
 * 触感逐值照原型(对 [15,40,25] 一次、错 60 一次、冷却条不再补一下)、同一下判定只报一次波、按压两段曲线、逐外观卡面。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadResult(calls) {
  const file = path.join(ROOT, 'pages/playkit/utils/gk-result.js');
  delete require.cache[require.resolve(file)];
  // 2026-12-09 AUDIT-GAMES:触感只在 judge-haptic.js 一处,去重窗口是模块级的,换一份干净的
  delete require.cache[require.resolve(path.join(ROOT, 'pages/playkit/utils/judge-haptic.js'))];
  global.wx = { vibrateShort(o) { calls.push(o.type); } };
  return require(file);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('触感:判对 = 原型 [15,40,25] —— 轻一下、55ms 后中一下,一局只来一遍;判错 = 60 —— 重一下', async () => {
  const calls = [];
  const gk = loadResult(calls);
  assert.deepEqual(gk.OK_PATTERN, [15, 40, 25]); assert.equal(gk.BAD_PULSE, 60);
  const comp = { data: { reducedMotion: false }, setData(p) { Object.assign(this.data, p); } };
  gk.judge(comp, false);
  assert.deepEqual(calls, ['light']);
  gk.judge(comp, false); gk.ok(comp, '对了'); gk.hapticOk(comp);
  await sleep(80);
  assert.deepEqual(calls, ['light', 'medium'], '经好几层进来也只有一组');
  gk.judge(comp, true); gk.bad(comp, '不对'); gk.hapticBad(comp);
  assert.deepEqual(calls, ['light', 'medium', 'heavy'], '错:只一下');
  gk.clearTimers(comp);
  const quiet = { data: { reducedMotion: true }, setData() {} };
  calls.length = 0;
  gk.judge(quiet, false); gk.judge(quiet, true);
  await sleep(80);
  assert.deepEqual(calls, [], '减弱动态不震');
  delete global.wx;
});

test('抖点波:交给台面画(ring(false) / nudge()),400ms 内同向只报一次;找不到台面不报', () => {
  const calls = [];
  const gk = loadResult(calls);
  const seen = [];
  const stage = { ring(b) { seen.push('ring:' + b); }, nudge() { seen.push('nudge'); } };
  const comp = { data: {}, setData() {}, selectComponent: (sel) => (sel === '#cy-play-stage' ? stage : null) };
  gk.judge(comp, false); gk.wave(comp, false);
  assert.deepEqual(seen, ['ring:false']);
  gk.judge(comp, true); gk.wave(comp, true);
  assert.deepEqual(seen, ['ring:false', 'nudge']);
  gk.wave({ data: {}, selectComponent: () => null }, false);
  assert.deepEqual(seen, ['ring:false', 'nudge']);
  delete global.wx;
});

test('各玩法:判对判错都走 gkResult(一处触感),不再各自乱震;冷却条不再补一下轻震', () => {
  const GAMES = ['qa', 'hangman', 'branch', 'sort', 'match', 'classify', 'barter', 'estimate', 'pricepair', 'hidden', 'predict', 'random', 'profile', 'note', 'mixer', 'bingo', 'album'];
  for (const k of GAMES) {
    const src = read('pages/playkit/components/playkit-' + k + '/index.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.ok(!/motion\.haptic\(/.test(src), k + ':原型 games.js 里这个玩法除了判对 / 判错没有别的震动');
    assert.ok(!/stage\.(ring|nudge)\(/.test(src) && !/st\.(ring|nudge)\(/.test(src), k + ':不直接叫台面,走 gkResult.judge');
  }
  const oc = read('pages/playkit/components/playkit-objectcard/index.js');
  assert.equal((oc.match(/motion\.haptic\(/g) || []).length, 1, '信息卡:只有拍下那一下(原型 games.js:220 vibrate(12))');
  assert.ok(!/haptic|vibrate/.test(read('pages/playkit/utils/mistake-cooldown.js').replace(/\/\*[\s\S]*?\*\//g, '')));
});

test('样式:按压两段曲线挂在皮肤上;没有新 @keyframes', () => {
  const skin = read('pages/playkit/style/gameskin.wxss');
  assert.match(skin, /--liq-in: \.14s cubic-bezier\(\.25, \.7, \.35, 1\);/);
  assert.match(skin, /--liq-out: \.52s cubic-bezier\(\.3, 2\.1, \.45, 1\);/);
  assert.match(skin, /\.gk-skin\.pk--reduced \{ --liq-in: 0s linear; --liq-out: 0s linear; \}/);
  assert.ok(!/@keyframes/.test(read('pages/playkit/style/gk-kit.wxss').replace(/\/\*[\s\S]*?\*\//g, '')));
});

test('卡面:末世 = 磨砂玻璃 + 左上切角;互动组内嵌卡按外观取卡面(.gk--inl 读 --gki-*)', () => {
  const looks = read('pages/playkit/style/gk-looks.wxss');
  for (const pal of ['blue', 'red', 'yellow']) assert.match(looks, new RegExp('\\.gk-look--survival\\.gk-pal--' + pal + ' \\{ --gk-card: rgba\\(18,26,36,\\.5\\); --gk-tile: rgba\\(255,255,255,\\.12\\);'));
  assert.match(looks, /\.gk-look--survival\.gk-pal--white \{ --gk-card: rgba\(255,255,255,\.55\); --gk-tile: rgba\(255,255,255,\.6\);/);
  assert.match(looks, /--gk-bd: blur\(35rpx\) saturate\(1\.3\); --gk-clip: polygon\(19rpx 0, 100% 0, 100% 100%, 0 100%, 0 19rpx\);/);
  assert.match(looks, /\.gk-look--stardust \{ --gki-sh: none;[^}]*--gki-edge: "";/);
  assert.match(looks, /\.gk-look--cyber \{ --gki-bgi: linear-gradient\(var\(--gk-hi\), var\(--gk-hi\)\); --gki-bgs: 100% 8rpx; \}/);
  assert.ok(!/\.gk-inl\b/.test(looks), '不再靠台面根上的类(台面归 kitsB)');
  const kit = read('pages/playkit/style/gk-kit.wxss');
  assert.match(kit, /\.gk--inl::after \{\s*content: var\(--gki-edge, none\);/);
  assert.match(kit, /\.gk--inl \{[^}]*background-color: var\(--gki-bg, var\(--gkb-bg, transparent\)\);/);
  assert.match(kit, /clip-path: var\(--gk-clip, none\);/);
  for (const k of ['album', 'bingo', 'estimate', 'hidden', 'mixer', 'note', 'predict', 'pricepair', 'profile', 'random']) {
    assert.match(read('pages/playkit/components/playkit-' + k + '/index.wxml'), /\{\{gkInl \? 'gk--inl' : (?:''|art \? 'opening' : '')\}\}/, k);
    assert.match(read('pages/playkit/components/playkit-' + k + '/index.js'), /behaviors: \[reducedMotionBehavior, gkInline[,\]]/, k);
  }
});

test('答对记号单项皮肤:读 look_json.answer(lookClass 里的 look-answer--*),不只认外观;不认主题 id', () => {
  /* 真机上 Behavior() 返回字符串标识:桩也返回字符串,导出上挂属性会像真机严格模式那样直接红 */
  const prev = global.Behavior; let def = null; global.Behavior = (b) => { def = b; return Object.freeze('behavior-id'); };
  const file = path.join(ROOT, 'pages/playkit/utils/gk-answer.js');
  delete require.cache[require.resolve(file)];
  const exported = require(file);
  global.Behavior = prev;
  assert.equal(exported, 'behavior-id', 'gk-answer.js 只导出 Behavior 本身');
  assert.match(read('pages/playkit/utils/gk-inline.js'), /^module\.exports = Behavior\(\{/m);
  const gkAnswer = Object.assign({ lifetimes: def.lifetimes }, require(path.join(ROOT, 'pages/playkit/utils/gk-look-host.js')));
  assert.equal(gkAnswer.answerClassOf('look--stardust look-palette--blue look-answer--paper story-font--kai'), 'gk-ans--paper');
  assert.equal(gkAnswer.answerClassOf('look--cyber look-palette--blue'), '', '没单独选 = 跟外观');
  assert.equal(gkAnswer.answerClassOf('look--cyber look-answer--bogus'), '');
  const themeLook = require(path.join(ROOT, 'pages/play/utils/theme-look.js'));
  const cls = themeLook.lookClass({ style: 'STARDUST', answer: 'SURVIVAL' });
  assert.equal(gkAnswer.answerClassOf(cls), 'gk-ans--' + themeLook.skinOf({ style: 'STARDUST', answer: 'SURVIVAL' }, 'answer').toLowerCase());
  const page = { data: { lookClass: cls } }, kit = { data: {}, selectOwnerComponent: () => page };
  const comp = { data: { gkAns: '' }, setData(p) { Object.assign(this.data, p); }, selectOwnerComponent: () => kit };
  gkAnswer.lifetimes.attached.call(comp);
  assert.equal(comp.data.gkAns, 'gk-ans--survival');
  const kitCss = read('pages/playkit/style/gk-kit.wxss');
  for (const s of ['stardust', 'paper', 'survival', 'cyber']) assert.match(kitCss, new RegExp('\\.gk-ans--' + s + ' \\{ --gk-i-s: '));
  // 2026-12-09 AUDIT-GAMES:选项列后面多挂冷却档 qa__opts--cool(原型 .opts.cool),皮肤类仍在
  assert.match(read('pages/playkit/components/playkit-qa/index.wxml'), /class="qa__opts gk-opts \{\{gkAns\}\} \{\{cooldownLeft > 0 \? 'qa__opts--cool' : ''\}\}"/);
  assert.match(read('pages/playkit/components/playkit-branch/index.wxml'), /class="br__opts gk-opts \{\{gkAns\}\}"/);
  assert.match(read('pages/playkit/components/playkit-predict/index.wxml'), /class="opts \{\{gkAns\}\}"/);
});

test('纸本的玩法题目是楷体(games-r5 qaText:原型 games.css:813),其余外观不设', () => {
  const fs2 = require('fs'); const path2 = require('path');
  const rd = (p) => fs2.readFileSync(path2.join(__dirname, '../..', p), 'utf8');
  const looks = rd('pages/playkit/style/gk-looks.wxss');
  // AUDIT-SYSTEM:原型 games.css:812-813 文楷排最前
  assert.match(looks, /\.gk-look--paper \{ --gk-t-font: "CyWenKai", "Kaiti SC"/);
  assert.equal((looks.match(/--gk-t-font:/g) || []).length, 1);
  assert.match(rd('pages/playkit/style/gk-kit.wxss'), /\.gk__t \{[^}]*font-family: var\(--gk-t-font, inherit\)/);
  assert.match(rd('pages/playkit/components/playkit-qa/index.wxss'), /\.qa--in \.qa__q \{ font-family: var\(--gk-t-font, inherit\)/);
  assert.match(rd('pages/playkit/components/playkit-hangman/index.wxss'), /\.hm--inline \.hm__q \{ font-family: var\(--gk-t-font, inherit\)/);
});

test('纸本:听歌识曲的播放器是 6px 圆角加细线,故事流里的选项也是楷体(games-r6 music;原型 games.css:551 / :813)', () => {
  const rd = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');
  const looks = rd('pages/playkit/style/gk-looks.wxss');
  assert.match(looks, /\.gk-look--paper \{[^}]*--gk-pl-r: 12rpx; --gk-pl-bg: rgba\(var\(--gk-ink-rgb\), \.05\); --gk-pl-sh: inset 0 0 0 1rpx rgba\(var\(--gk-ink-rgb\), \.25\)/);
  const qa = rd('pages/playkit/components/playkit-qa/index.wxss');
  assert.match(qa, /\.qa__player \{[^}]*border-radius: var\(--gk-pl-r, 46rpx\); background: var\(--gk-pl-bg, rgba\(127, 127, 127, \.12\)\); box-shadow: var\(--gk-pl-sh, none\)/);
  assert.match(qa, /\.qa__opt \{ width: 100%;[^}]*font-family: var\(--gk-t-font, inherit\)/);
});
