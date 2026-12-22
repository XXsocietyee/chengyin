'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const flow = require('../../pages/play/utils/flow-walk.js');
const { createStoryNarration } = require('../../pages/play/utils/story-narration.js');

test('购票成功页显示「主题门票已到账」;能直接开局时主按钮「开始游戏」、次按钮「放进票夹」,圣诞颂歌仍只给「查看票夹」(r17-L05 ③)', () => {
  const wxml = read('pages/topic/components/cy/pass-reveal/index.wxml');
  const js = read('pages/topic/components/cy/pass-reveal/index.js');
  const topicWxml = read('pages/topic/index/index.wxml');
  const topicJs = read('pages/topic/index/index.js');

  assert.doesNotMatch(wxml, /通行证已到账/);
  assert.match(wxml, /aria-label="主题门票已到账"/);
  assert.match(wxml, /<view wx:if="\{\{canPlay\}\}" class="pr__btn pr__btn--s" bindtap="onWallet"[^>]*>放进票夹<\/view>\s*<view class="pr__btn pr__btn--w" bindtap="onMain"[^>]*>\{\{canPlay \? '开始游戏' : '查看票夹'\}\}<\/view>/);
  assert.match(js, /canPlay: \{ type: Boolean, value: false \}/, '默认不给「开始游戏」,由页面判定');
  assert.match(js, /onMain\(\) \{\s*if \(!this\.data\.canPlay\) \{ this\.onWallet\(\); return; \}[\s\S]*?triggerEvent\('play'\)/);

  assert.doesNotMatch(js, /chars\('通行证已到账'\)/);
  assert.equal((js.match(/chars\('主题门票已到账'\)/g) || []).length, 2, '开场与跳过终态均显示主题门票已到账');

  assert.match(topicWxml, /can-play="\{\{reveal\.canPlay\}\}"[^/]*bind:play="onRevealPlay"/);
  assert.match(topicJs, /onRevealPlay\(\) \{ this\._finishReveal\('play'\); \}/);
  assert.match(topicJs, /canPlay: !!registrationId && !xmasGate\.isCarol\(topicId\)/, '颂歌在票夹选一带、播开场');
  assert.match(topicJs, /kindText:\s*'城瘾 · '\s*\+\s*\(Number\(info\.productType\)\s*===\s*2\s*\?\s*'自由探索'\s*:\s*'城市定向'\)\s*\+\s*'主题门票'/);
});

test('票夹播完圣诞开场进游玩页后，首屏拿到首章混音立刻从 10.1 秒接播，进正文不重播', () => {
  const calls = [];
  const mgr = {
    paused: true,
    src: '',
    startTime: 0,
    play() { this.paused = false; calls.push({ op: 'play', src: this.src, startTime: this.startTime }); },
    pause() { this.paused = true; },
    stop() { this.paused = true; },
    onPlay() {}, onPause() {}, onStop() {}, onEnded() {}, onError() {},
  };
  Object.defineProperty(mgr, 'src', {
    get() { return this._src || ''; },
    set(v) { this._src = v; this.paused = false; calls.push({ op: 'src', src: v, startTime: this.startTime }); },
  });

  const narration = createStoryNarration({ wx: { getBackgroundAudioManager: () => mgr } });
  const page = Object.assign({
    _carolLead: true,
    data: {
      carol: true,
      isPreview: false,
      isMock: false,
      allDone: false,
      topicId: 9920001,
      chapter: {
        id: 9920011,
        blocks: [
          { key: 'plate', type: 'image' },
          { key: 'cap-open', type: 'cap', voice: 'http://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/narr-1213/xmas-narr-1-91bcda-s1.m4a?sig=1' },
        ],
      },
      nodes: [{ nodeId: 1, chapterId: 9920011, done: false }],
    },
    _narration() { return narration; },
  }, flow.methods());

  page._resumeCarolLead();
  assert.equal(page._carolLead, false, '接播一次后消费标记');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].startTime, 10.1);
  assert.match(calls[0].src, /^https:\/\/.*xmas-narr-1-91bcda-s1\.m4a\?sig=1$/);

  // 进入第一章正文后，_settleStory 对同一段再次 reveal 不得重新设 src 或打断播放
  const sameKey = '9920011|cap-open';
  assert.equal(narration.reveal([{ key: sameKey, url: calls[0].src }]), false);
  assert.equal(calls.length, 1, '正文测量不重复起播');

  const playJs = read('pages/play/index.js');
  assert.match(playJs, /that\.rebuild\(\); that\._resumeCarolLead\(\);/);
});

test('边走边听按钮样式不使用嵌套 calc(var(--o) * ...)，避免 iOS 真机圆头丢失', () => {
  const wxss = read('pages/playkit/components/walk-player/index.wxss');
  assert.doesNotMatch(wxss, /--o:\s*calc\(/);
  assert.doesNotMatch(wxss, /calc\(var\(--o\)\s*\*/);
});

test('原生返回守卫在页面 hide 时立即收起 page-container，防止离开或返回后残留卡死', () => {
  const guardPath = path.join(ROOT, 'utils/native-back-guard.js');
  delete require.cache[guardPath];
  global.getCurrentPages = () => [{}];
  const guard = require(guardPath);
  guard._reset();
  const def = guard.withNativeBackGuard({ properties: { show: { type: Boolean, value: false } } }, () => {});
  const vm = {
    data: { show: false, backGuard: true, _backGuard: false },
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb(); },
  };
  def.lifetimes.attached.call(vm);
  vm.data.show = true;
  def.observers['show, backGuard'].call(vm, true, true);
  assert.equal(vm.data._backGuard, true);

  // 未先收到 afterleave 就直接页面 hide 时，守卫也必须立即收起
  def.pageLifetimes.hide.call(vm);
  assert.equal(vm.data._backGuard, false, '页面隐藏时立即收起 page-container');
  def.pageLifetimes.show.call(vm);
  assert.equal(vm.data._backGuard, true, '回到页面再重新挂上');
  def.lifetimes.detached.call(vm);
  guard._reset();
});

test('主页返回及订单列表回包时，订单预览卡不得停留在 cy-fly-wait 隐藏态', () => {
  const profileJs = read('subpackageMember/components/cy/profile/index.js');
  const memberJs = read('pages/member/index/index.js');
  assert.match(profileJs, /ensureOrderCardsVisible:\s*function/);
  assert.match(profileJs, /if \(list\.length && that\.data && that\.data\.ordFly === 'cy-fly-wait'\) that\.ensureOrderCardsVisible\(\);/);
  assert.match(memberJs, /profile\.ensureOrderCardsVisible\(\)/);
});

test('圣诞寻树地点动态化：游玩收尾优先服务端 topicName/nodes，选城页与首页支持 OSS catalog.json 覆盖无需重传', () => {
  const xmasPlay = require('../../pages/play/utils/xmas-play.js');
  const info = xmasPlay.infoFor(9920001, '圣诞寻树 · 上海 · 新天地到外滩源', [
    { nodeId: 1, name: '新天地' },
    { nodeId: 2, name: '思南公馆' },
    { nodeId: 3, name: '外滩源' },
    { nodeId: 4, name: '幽灵选择', hookText: '跟哪个幽灵走' },
    { nodeId: 5, name: '终点 · 陆家嘴' },
  ]);
  assert.equal(info.cityName, '上海');
  assert.equal(info.routeName, '新天地到外滩源');
  assert.ok(info.trees >= 4, '按服务端非选择站节点数计算，不被静态表锁死');   // 2026-12-18 上海两区域,静态表 6 棵

  const homeXmas = require('../../utils/index/home-xmas.js');
  const homeParsed = homeXmas.citiesFromCatalog({
    cities: [{ id: 'sh', name: '上海', blurb: '外滩源到陆家嘴新路线', best: '17:00 出发', trees: [{ id: 'sh-new-1' }, { id: 'sh-new-2' }, { id: 'sh-new-3' }, { id: 'sh-new-4' }] }],
  });
  const shHome = homeParsed.cities.find((c) => c.id === 'sh');
  assert.equal(shHome.blurb, '静安寺、愚园路两个区域，选一带自己找树');   // 2026-12-18 业主:区域一句以包内为准,远端清单只换图和树
  assert.equal(shHome.trees, 4);

  const pickerPath = path.join(ROOT, 'subpackageJourney/pages/xmas/xmas-picker.js');
  const dataPath = path.join(ROOT, 'subpackageJourney/data/xmas-tree-hunt.js');
  const bookPath = path.join(ROOT, 'subpackageJourney/pages/xmas/xmas-book.js');
  delete require.cache[pickerPath]; delete require.cache[dataPath]; delete require.cache[bookPath];
  const picker = require(pickerPath);
  const ok = picker.applyCatalog({
    cities: [{
      id: 'sh', name: '上海', blurb: '外滩源新线', best: '17:00', cover: 'https://x/sh.jpg',
      trees: [{ id: 'sh-n-1', n: '外滩源', lng: 121.488, lat: 31.243, addr: '圆明园路', paid: 0 }],
      routes: [{ id: 'sh-n', topicId: 9920001, name: '外滩源新线', km: 1.5, mins: 20, story: 60, from: '外滩源', how: '地铁', start: [121.488, 31.243], stops: [0], photos: 1, fit: '', paid: [], old: 0, rest: 0, cold: '', line: [[121.488, 31.243]] }],
    }],
    book: { cities: { sh: { bt: '17:00', t: { 'sh-n-1': ['外滩源 · 教堂广场', '', 0, 0, ''] } } } },
  });
  assert.equal(ok, true);
  assert.equal(picker.city('sh').blurb, '静安寺、愚园路两个区域，选一带自己找树');   // 2026-12-18 业主:城市一句与区域名以包内为准
  assert.equal(picker.book(picker.city('sh'), {}).cells[0].name, '外滩源 · 教堂广场');
  delete require.cache[pickerPath]; delete require.cache[dataPath]; delete require.cache[bookPath];
});

test('上海圣诞颂歌开局 5 棵圣诞树寻宝弹窗：不透露位置、展示千元礼品、支持拍照收集到 5/5', () => {
  const wxml = read('pages/playkit/components/carol-trees/index.wxml');
  const js = read('pages/playkit/components/carol-trees/index.js');
  const playWxml = read('pages/play/index.wxml');
  const playJson = read('pages/play/index.json');
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, '../assets/xfer-20261207/xmas/catalog.json'), 'utf8'));

  assert.match(playJson, /"cy-carol-trees":\s*"\/pages\/playkit\/components\/carol-trees\/index"/);
  assert.match(playWxml, /<cy-carol-trees wx:if="\{\{carol\}\}"/);
  assert.match(wxml, /bindtap="onPickTree"/);
  assert.match(js, /千元抽奖/);   // 2026-12-18 业主:集齐 5 棵 + 走完 = 参加千元抽奖
  assert.doesNotMatch(js, /嘉里中心|久光|CP 静安/, '寻树弹窗不得透露圣诞树位置');   // 2026-12-18:愚园路是公开的找树区域名(一城一票、开局选一带)

  const sh = catalog.cities.find((c) => c.id === 'sh');
  assert.equal(sh.huntTrees.length, 5);
  assert.match(sh.huntPrize, /千元礼品/);
});



