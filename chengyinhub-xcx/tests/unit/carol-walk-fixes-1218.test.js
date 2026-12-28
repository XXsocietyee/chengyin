'use strict';
// 1.06 双机走查(2026-12-18)一批修复的钉子:开门片可跳过、结局底部「完成」、拾得卡间隔与让章节门、无站章不回拉、站号同口径、无定位不报距离。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');

test('结局片有「跳过」,点了直接收片回结局正文', () => {
  assert.match(read('pages/playkit/components/carol-film/index.wxml'), /class="film__skip" catchtap="skip"[^>]*aria-label="跳过"/);
  const js = read('pages/playkit/components/carol-film/index.js');
  assert.match(js, /skip\(\) \{[\s\S]*?clearTimeout\(this\._tick\);[\s\S]*?this\.triggerEvent\('end'\);/);
  assert.match(js, /_step\(\) \{\n\s+if \(this\._gone \|\| this\._skipped\) return;/);
});

test('结局章读到底有「完成」,走与点屏到底同一条路', () => {
  assert.match(read('pages/play/index.wxml'), /wx:if="\{\{chapter\.ending && !isPreview && plim\.end\(chapterParas\)\}\}" class="chfull__done"><cy-btn variant="primary" catchtap="onStoryDone">完成<\/cy-btn>/);
  assert.match(read('pages/play/index.js'), /onStoryDone\(\) \{ (?:if \(this\._diceTail\(\)\) return; )?if \(storyEndReady\(this\.data\.chapterParas\)\) this\.continueChapterStory\(\); \}/);
});

test('拾得卡两张之间至少隔 25 秒(钥匙不等),页面变忙时先收起', () => {
  const js = read('pages/playkit/components/carol-pick/index.js');
  assert.match(js, /const SPACE_MS = 25000;/);
  assert.match(js, /const hold = head === 'key' \? Math\.min\(wait, KEY_SPACE_MS\) : wait;/);   // 1.06 安卓走查:钥匙也隔(8 秒)
  assert.match(js, /if \(head && hold > 0\)/);
  assert.match(js, /_close\(\) \{\n\s+if \(!this\.data\.show\) return;\n\s+this\._quietTill = Date\.now\(\) \+ SPACE_MS;/);
  assert.match(js, /_park\(\) \{[\s\S]*?this\._ready = this\.data\.cur;/);
});

test('无站章:后面的章已有站走完,本机没「读过」记录也不拉回去', () => {
  const ct = require('../../pages/play/utils/chapter-trail.js');
  const txt = { type: 'text', content: '正文' };
  const cards = [{ id: 1, blocks: [txt] }, { id: 2, blocks: [txt, { type: 'node', nodeId: 21 }] }, { id: 3, blocks: [txt, { type: 'node', nodeId: 31 }] }];
  assert.equal(ct.gapBefore(cards, 2, {}).id, 1, '还没走完站:先读第一章');
  assert.equal(ct.gapBefore(cards, 3, {}, [{ nodeId: 21, done: true }]), null, '第二章的站走完了:第一章不再回拉');
});

test('章首路线清单与到站半屏同一个站号;没有真定位不报距离', () => {
  assert.match(read('pages/play/utils/flow-walk.js'), /n: n\.placeNum != null \? \(Number\(n\.placeNum\) \|\| ''\) : i >= 0 \? i \+ 1 : 0/);
  const js = read('pages/play/index.js');
  assert.match(js, /if \(!node\.lat \|\| !node\.lng \|\| !this\._loc \|\| \(typeof this\._deskStart === 'function' && this\._deskStart\(\)\)\) return '';/);   // routes16 真机:桌面完成也不报距离
  assert.doesNotMatch(js, /if \(last && last\.lat && last\.lng\) dm = this\.haversine\(last\.lat, last\.lng/);
});

test('终点站拍完不再说「下一站」;上海纪念卡写新路线', () => {
  const sql = read('../chengyinhub-admin/sql/migration_20261218_xmas_final_stop_feedback.sql');
  assert.match(sql, /SET feedback_text = '拍好了。这是今晚最后一棵树，故事只剩最后一页。'/);
  assert.equal((sql.match(/99\d{5}/g) || []).length, 16);
  assert.match(read('pages/play/utils/xmas-topics.js'), /"南京西路 · 静安寺一带"/);
});

test('业主 B / D / E:一个人走写「你」;收尾页「再玩一次」走通用重玩;罗盘距离垫胶囊', () => {
  const xp = read('pages/play/utils/xmas-play.js') + '\n' + read('pages/playkit/utils/xmas-play-acts.js');
  assert.match(xp, /model\.who = d\.lead && d\.lead\.exists \? '你们' : '你';/);
  assert.match(read('pages/playkit/utils/xmas-end.js'), /'这一晚，' \+ \(i\.who \|\| '你'\) \+ '走过 '/);
  assert.match(xp, /onCarolReplay\(\) \{[\s\S]*?replayAllowed: true[\s\S]*?this\.replayThemeSession\(\)/);
  assert.match(read('pages/playkit/components/carol-end/index.wxml'), /wx:if="\{\{info\.replay\}\}"[^>]*bindtap="replay"[^>]*>再玩一次<\/view>/);
  assert.match(read('pages/play/index.wxml'), /bind:replay="onCarolReplay" id="xmasFinale"/);
  assert.match(read('../chengyinhub-admin/sql/migration_20261218_xmas_carol_replay.sql'), /JSON_SET\(published_theme_runtime_config_json, '\$\.replayEnabled', true\)/);
  assert.match(read('pages/play/index.wxss'), /\.chfull\.is-proto \.compass__dist \{ margin-top: 8rpx; padding: 6rpx 14rpx;/);
});

test('已结束的局直接落在收尾总结页:「返回票夹」下面也有「再玩一次」', () => {
  assert.match(read('pages/playkit/components/carol-end/index.wxml'), /\{\{finished \? '返回票夹' : '结束游戏'\}\}<\/view><view wx:if="\{\{finished && info\.replay\}\}"[^>]*bindtap="replay"[^>]*>再玩一次<\/view>/);
});

test('1.06z 复查:AI 拍照审核打开相机前先问照片处理同意;骨架撑到故事流铺开;同意之后才盖「正在上传」', () => {
  const pops = read('pages/play/utils/play-stage-pops.js') + '\n' + read('subpackagePass/play/utils/play-stage-pops-acts.js');
  assert.match(pops, /k\.type === 'photocheck' && k\.mode !== 'RECORD'[\s\S]*?this\._ensurePhotoConsent\(\(\) => !this\._playDisposed\)\.then\(\(\) => \{ if \(!this\._playDisposed\) this\.expandPlayKit\(\); \}/);
  const boot = read('pages/play/utils/play-boot.js');
  assert.match(boot, /patch\.chapterFull === true \|\| patch\.showFinish === true/);
  assert.match(boot, /page\.setData\(\{ bootHold: false \}\); \}, 3500\)/);
  assert.match(read('pages/play/index.wxml'), /wx:if="\{\{loading \|\| \(!kitReady && !kitGrace\) \|\| bootHold\}\}"/);
});

test('业主 12-18:圣诞颂歌不规定路线 —— 主题页不出「路线」页签,故事里不出罗盘与「本章要走 N 站」;上海先改成区域', () => {
  assert.match(read('pages/topic/index/index.js'), /concat\(xmasTicket\.isXmasTopic\(data\.id\) \? \[\] : \[\{ key: '2'/);
  assert.match(read('pages/play/index.wxml'), /<view wx:if="\{\{modern && dice\.mini && [^"]*\}\}" class="fx-story__compass/);
  assert.match(read('pages/play/index.js'), /this\.data\.lookOn && !chap0\.ending && !this\.data\.carol\) \? flowWalk\.readingRoute/);
  assert.match(read('pages/play/utils/flow-walk.js'), /d\.chapterFull && d\.lookOn && !d\.carol && d\.chapter/);
  const sql = read('../chengyinhub-admin/sql/migration_20261218_xmas_sh_area.sql');
  assert.equal((sql.match(/longitude = NULL, latitude = NULL/g) || []).length, 4);
});
