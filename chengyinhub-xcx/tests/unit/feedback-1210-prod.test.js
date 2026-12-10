'use strict';
// 车道 FEEDBACK 1210 · SETTINGS-ETC 夹具审计查出的线上问题(origin/proto/settings-etc-1210 HARNESS-FIXTURES-AUDIT-1210.md 第 1、2 条)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}

/* ---------- 1 相册:作者配图(后端 [{url, line}])真进组件绑定的 images ---------- */
test('相册 R5:完成前作者配图原样进 images(带 line,不再包成 {url:{url,line}});完成后是玩家证据', () => {
  const { albumKit, albumImages } = require('../../pages/play/utils/playkit-r5-segments.js');
  const author = [{ url: 'https://x/a.jpg', line: '弄堂口第一张' }, { url: 'https://x/b.jpg', line: '' }];
  const k = albumKit({ done: false, images: author });
  assert.deepEqual(k.images, author, '组件 images 就是作者配图');
  assert.equal(typeof k.images[0].url, 'string');
  const d = albumKit({ done: true, images: ['https://x/p.jpg'] });
  assert.deepEqual(d.images, [{ url: 'https://x/p.jpg' }]);
  assert.deepEqual(d.authorImages, []);
  assert.deepEqual(albumImages(['', null, 3, { url: '' }, 'u']), [{ url: 'u' }], '认不出的丢掉');
  // 分发器绑的就是 images,组件按 images[cur].url / .line 画
  const disp = read('pages/playkit/components/playkit/index.wxml');
  assert.match(disp, /<cy-playkit-album wx:elif="\{\{kit\.type === 'album'\}\}" show="\{\{show\}\}" title="\{\{kit\.title\}\}" images="\{\{kit\.images\}\}"/);
  const al = read('pages/playkit/components/playkit-album/index.wxml');
  assert.match(al, /src="\{\{images\[cur\]\.url\}\}"/);
  assert.match(al, /wx:if="\{\{images\[cur\]\.line\}\}">\{\{images\[cur\]\.line\}\}</);
});

/* ---------- 2 每日签到:领取前没有签文 → 先收下,刮层锁着;不刮一张空签 ---------- */
function signInst(over) {
  const def = load('pages/playkit/components/playkit-dailysign/index.js');
  const c = Object.assign({
    data: Object.assign({}, def.data, { show: true, lines: [], claimed: false, revealed: false, reducedMotion: true }, over || {}),
    setData(p) { Object.assign(this.data, p); },
    triggerEvent() {},
  }, def.methods);
  c._obs = def.observers;
  return c;
}
test('每日签到:领取前 lines=[] → 撕下来就能「收下这张签」,刮层锁着写「收下后刮开」,刮了也不算揭示', () => {
  const c = signInst();
  c._obs.lines.call(c, []);
  assert.equal(c.data.noLine, true);
  c.data.torn = true; c._syncStep();
  assert.equal(c.data.writing, true, '没有签文:撕下就能收');
  assert.equal(c.data.ctaDisabled, false);
  c.onReveal();
  assert.ok(!c._unlocked, '空签不算揭示');
  const w = read('pages/playkit/components/playkit-dailysign/index.wxml');
  assert.match(w, /<view class="ds__lock" wx:if="\{\{\(!torn \|\| noLine\) && !revealed\}\}"/);
  assert.match(w, /\{\{torn \? '收下后刮开' : '先撕下来'\}\}/);
  // 签号只在服务端给了才印,不出 NO. 0000
  assert.match(w, /wx:if="\{\{serialLabel\}\}"><text class="ds__k">签号<\/text>/);
  assert.match(read('pages/play/utils/playkit-view.js'), /serialLabel: Number\(seg\.serial\) > 0 \? 'NO\. ' \+ pad4\(seg\.serial\) : '',/);
});
test('每日签到:有签文时照原型 —— 撕下 → 刮开 → 才能收下', () => {
  const c = signInst();
  c._obs.lines.call(c, ['今日宜慢行']);
  assert.equal(c.data.noLine, false);
  c.data.torn = true; c._syncStep();
  assert.equal(c.data.writing, false); assert.equal(c.data.ctaDisabled, true);
  c.onReveal();
  assert.equal(c.data.writing, true); assert.equal(c.data.ctaDisabled, false);
});
