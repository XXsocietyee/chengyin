'use strict';
// 1.06(2026-12-17 业主真机 + 模拟器实测):上海《圣诞颂歌》进第一章后整页点不动。
// 根因:逐字动效的每个字用 wx:key="i",而 i 是动画起始时刻(星尘一行字同一个值 0 / 12.5 / 25 …),
// 一章几千个字重复 key,之后每次 setData(走路计时每秒、真机陀螺仪每 100ms)都要重比 ~420KB 字表并刷几万条告警,
// 单次 setData 从 10ms 涨到 200ms,真机渲染线程被占满。改为每字唯一的 k。
// 同时业主要求圣诞颂歌不要地图动画(站点现算的路线图不对)。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('故事逐字动效:每个字的 wx:key 是唯一的 k,不是动画时刻 i', () => {
  const wxml = read('pages/play/index.wxml');
  assert.ok(wxml.includes('wx:for="{{item.chars}}" wx:for-item="c" wx:key="k"'));
  assert.ok(!wxml.includes('wx:for="{{item.chars}}" wx:for-item="c" wx:key="i"'));
  const look = read('pages/play/utils/play-look.js');
  assert.match(look, /const rec = \{ k, i:/);
});

test('逐字表的 k 在一段里不重复(星尘一行同一时刻也不撞)', () => {
  global.wx = global.wx || {};
  const look = require(path.join(root, 'pages/play/utils/play-look.js'));
  const methods = typeof look.methods === 'function' ? look.methods() : look.methods;
  const fx = methods._textFx;
  assert.equal(typeof fx, 'function');
  const self = {
    _look: { style: 'STARDUST', palette: 'XMAS' },
    data: { chapter: { id: 1 } },
    _isTyped: () => false,
  };
  const text = '故事发生在很多年以前的伦敦。那时候的伦敦，冬天总是雾蒙蒙的，街上点着煤气灯。';
  const out = fx.call(self, { kind: 'text', text }, 0);
  if (!out.chars) return;   // 该风格不逐字:没有重复 key 的可能
  const ks = out.chars.map((c) => c.k);
  assert.equal(new Set(ks).size, ks.length);
});

test('圣诞颂歌:不播开场路线飞越,也不播章间骑行', () => {
  const fly = read('pages/play/utils/play-fly.js');
  assert.match(fly, /_flyReady\(\) \{ [^\n]*return !this\.data\.carol && [^\n]*\},\n/);
  assert.match(fly, /_flyReady\(\) \{ const L = this\._flyLayout; return !this\.data\.carol && /);
  assert.match(fly, /if \(!this\._flyReady\(\)\) return false;/);
  assert.match(fly, /this\.data\.reducedMotion \|\| this\._flyDone \|\| this\.data\.carol\) return false;/);
});

test('逐字总量每章封顶:前几段照旧逐字,超出预算后的段整段浮现,换章重新数', () => {
  global.wx = global.wx || {};
  const look = require(path.join(root, 'pages/play/utils/play-look.js'));
  const host = Object.assign({ data: { chapter: { id: 9 }, isPreview: true }, _look: { style: 'PAPER', textFx: 'ink' }, _isTyped: () => false }, look.methods());
  const para = '短句一行字，'.repeat(10);   // 60 字,低于 CHAR_FX_MAX_LEN
  const out = [];
  for (let i = 0; i < 40; i++) out.push(host._textFx({ kind: 'text', text: para }, i));
  const nodes = out.reduce((a, o) => a + (o.chars ? o.chars.length : 0), 0);
  assert.ok(nodes <= look.CHAR_FX_BUDGET + 60, 'char nodes ' + nodes);
  assert.ok(out[0].chars && out[1].chars && out[2].chars);
  assert.equal(out[39].fx, 'rise');
  assert.ok(host._textFx({ kind: 'text', text: para }, 0).chars);   // 换章 / 重铺从头再数
});

test('圣诞颂歌不听陀螺仪(真机每 100ms 一次 setData)', () => {
  const tilt = read('pages/play/utils/tilt.js');
  assert.match(tilt, /!this\.data\.chapterFull \|\| this\.data\.carol\) return/);
});

test('圣诞颂歌从票夹到故事流全程自动:出发前页自己进、第一章三棱锥自己进;第二章起要点', () => {
  const page = read('pages/play/index.js');
  assert.match(page, /if \(this\.data\.carol\) this\._fxTimers = .*this\.startStoryIntro\(\); \}, 3000\)\);/);
  const wxml = read('pages/play/index.wxml');
  assert.ok(wxml.includes('auto-go="{{carol && !chapterGate.endInfo && chapterGate.info.number - 0 <= 1}}"'));
  const cf = read('pages/playkit/components/chapter-flip/index.js');
  assert.match(cf, /autoGo: \{ type: Boolean, value: false \}/);
  assert.match(cf, /if \(this\.data\.autoGo && this\.data\.mode === 'gate' && !fromEnd\)/);
});

test('分包组件等 subpackagePlaykit 下到本机再创建(不走占位替换)', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { page } = require('../lib/play-page').loadPlay();
  page.onLoad({ preview: '1' });
  assert.equal(page.data.kitReady, false);
  t.mock.timers.tick(0);
  assert.equal(page.data.kitReady, true);
  page.onUnload();
  assert.match(read('pages/play/utils/play-boot.js'), /require\.async\('\.\.\/\.\.\/playkit\/utils\/reading-motion\.js'\)\.then\(done/);   // 小程序没有 wx.loadSubpackage
  const wxml = read('pages/play/index.wxml');
  assert.ok(wxml.includes('wx:for="{{plim.head(chapterParas, paraLimit)}}"'), '1.06:故事流按 paraLimit 分批画');
  ['<cy-carol-pick wx:if="{{kitReady && carol', 'wx:if="{{kitReady && chapterFull && (!order || order === \'read\') && walkPill.voice'].forEach((s) => assert.ok(wxml.includes(s), s));
  assert.ok(read('pages/play/theme-backpack.wxml').includes('<proto-bag wx:if="{{kitReady}}"'));
  assert.ok(read('pages/play/play-topbar.wxml').includes('<proto-sheets wx:if="{{kitReady}}"'));
});

test('圣诞颂歌:不出「出发前」蓝页,票夹开场片后直接三棱锥;开局不自动弹寻树(业主 12-17 暂停)', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /if \(playBoot\.carolSkipIntro\(this, seen, storyResume\)\) return;/);
  assert.match(read('pages/play/utils/play-boot.js'), /if \(!page\.data\.carol \|\| seen \|\| page\.data\.isPreview\) return false;/);
  const xp = read('pages/play/utils/xmas-play.js');
  assert.match(xp, /const CAROL_TREES_AUTO_POP = true;/);   // 1.06 业主「树要加回来」
  assert.match(read('pages/play/utils/carol-boot.js'), /if \(page\._playDisposed \|\| n\.carolTreesShow\) return;\n\s+if \(!n\.chapterFull \|\| !noOverlayOpen\(page\)\) \{ if \(left > 0\) scheduleTrees\(page, left - 1\); return; \}/);   // 1.06 安卓走查:层开着就再等,不再一次放弃
});

test('1.06 业主 21:47 录屏:圣诞颂歌不弹徽章屏 / Woo!、拍照站不自己开取景、体验版真机自报只在非正式版挂', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /\} else if \(hasMedalArt && \(medalRank \|\| previewMedal\) && this\.data\.carol\) \{/);
  assert.match(read('pages/play/utils/story-kit-card.js'), /const camFirst = !noAutoCam && !!cam && /);
  assert.match(js, /this\._castOn\(\), true, !!this\.data\.carol\)/);   // routes16 K1:所有路线拍照站都不自己开取景(先点相机卡、先问授权),只许现场拍仍只给圣诞颂歌
  const probe = read('pages/playkit/utils/perf-probe.js');
  assert.match(read('pages/play/utils/play-boot.js'), /if \(env === 'release' \|\| typeof require\.async !== 'function'\) return;/);
  assert.ok(probe.length > 0);
  assert.match(read('utils/analytics.js'), /client_perf: true,/);
});

test('1.06 安卓真机(Redmi + vConsole 实录):弹层 / 半屏的按下弹簧只能 bind,不许 catch touchstart/touchend —— 祖先吞掉触摸,里面的按钮在真机上不出 tap(收到 / ✕ / 背包页签 / ⋯ 菜单都点不动)', () => {
  const glob = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => d.isDirectory() ? (d.name === 'node_modules' ? [] : glob(dir + '/' + d.name)) : (d.name.endsWith('.wxml') ? [dir + '/' + d.name] : []))
  const bad = ['components', 'pages', 'subpackageMember'].flatMap(glob).filter((f) => /catchtouch(start|end|cancel)="\{\{press\./.test(read(f)))
  assert.deepEqual(bad, [])
  assert.match(read('components/proto-pop/index.wxml'), /bindtouchstart="\{\{press\.down\}\}" bindtouchend="\{\{press\.up\}\}"/)
})

test('1.06 安卓真机:拍照卡拍完 / 提交后相机不卸(照片盖在上面),takePhoto 不回调 6 秒放开快门', () => {
  const wxml = read('pages/playkit/components/playkit-photocheck/index.wxml'), js = read('pages/playkit/components/playkit-photocheck/index.js')
  assert.ok(wxml.indexOf('<camera wx:if="{{liveCam && !passed}}"') >= 0 && wxml.indexOf('<camera wx:if') < wxml.indexOf('<view class="pc__img"'), '相机在照片层下面且不随照片卸载')
  assert.match(js, /this\._shotT = setTimeout\(\(\) => \{ this\._shotT = null; if \(this\.data\.busy\)/)
})

test('1.06 安卓真机:章节站点成了当前玩法(advancedPlay.show)但还是故事流里的一张卡时,边走边听胶囊不消失', () => {
  const tag = read('pages/play/index.wxml').match(/<cy-walk-player[^>]*>/)[0]
  assert.match(tag, /!\(advancedPlay\.show && !playKit\.kit && !advancedPlay\.inline\)/)
  assert.doesNotMatch(tag, /&& !advancedPlay\.show &&/)
})

test('1.06 iPhone 走查:幽灵选择站(hookText「这一站在故事里」)不占站号,也不把借了它坐标的下一站标成同地;半屏写「故事」', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /const inStory = String\(x\.hookText \|\| ''\)\.indexOf\('这一站在故事里'\) === 0; x\.sameSpot = inStory \|\| ll === prevLL; if \(!inStory\) prevLL = ll;/)
  assert.match(read('pages/playkit/components/carol-arrive/index.wxml'), /node\.placeNum \? '第 ' \+ node\.placeNum \+ ' 站' : \(node\.sameSpot \? '故事' : '第 ' \+ node\.num \+ ' 站'\)/)
})

test('1.06 iPhone 走查:圣诞颂歌拍照站只许现场拍(与寻树同口径),取景层 ⋯ 没东西可选时不出', () => {
  const card = require('../../pages/play/utils/story-kit-card.js')
  const kit = { type: 'photocheck', mode: 'CARD', sessionId: 1 }
  assert.equal(card.playKitState({}, kit, true, false, false, false, true, true).kit.cameraOnly, true)
  assert.notEqual(card.playKitState({}, kit, true, false, false, false, true, false).kit.cameraOnly, true, '别的主题不受影响')
  // 12-19 routes16:所有路线拍照站都不自己开取景(先点相机卡 → 先问授权),但只有圣诞颂歌只许现场拍
  assert.equal(card.playKitState({}, kit, true, false, false, false, true, false).show, false)
  assert.match(read('pages/playkit/components/playkit/index.wxml'), /record-only="\{\{kit\.recordOnly\}\}" text-confirmed="\{\{kit\.textConfirmed\}\}" camera-only="\{\{kit\.cameraOnly\}\}"/)
  assert.match(read('pages/playkit/components/playkit-photocheck/index.wxml'), /<view class="pc__round" wx:if="\{\{\(!cameraOnly && !judging/)
})

test('1.06 iPhone 走查:结局码线上是小写 xmas_past,结局片 / 开门镜头按大写比对前先转大写', () => {
  assert.match(read('pages/playkit/utils/xmas-play-acts.js'), /code = String\(\(this\._lifeEndingMeta \|\| \{\}\)\.code \|\| ''\)\.toUpperCase\(\);/)
})
