'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../../../pages/play', name), 'utf8');
const page = read('index.wxml');
const row = page.match(/<view class="chfull ([^"]+)"/)[1];
const toast = read('cast-play.wxml').match(/<view class="casttoast"[^>]+>/)[0];
const nt = { exports: {} };
new Function('module', read('utils/wxs/note-top.wxs'))(nt);
const render = (s, state) => s.replace(/\{\{(.*?)\}\}/g, (_, exp) =>
  new Function('d', 'with(d){return (' + exp + ')}')(new Proxy(state, {
    has: (_, k) => typeof k === 'string',
    get: (o, k) => typeof k === 'string' ? o[k] ?? {} : undefined
  })));

test('断网给章标题让位，恢复后收回，不改变倒计时和颂歌', () => {
  const first = { dice: { on: true }, carol: false, netOff: false, timeBanner: '', cast: { on: false } };
  const bar = opts => render(row, { ...first, ...opts }).split(/\s+/).includes('is-bar');
  assert.equal(bar({ netOff: true }), true);
  assert.equal(bar({}), false);
  assert.equal(bar({ timeBanner: '1:20' }), true);
  assert.equal(bar({ netOff: true, carol: true }), false);
  assert.equal(bar({ netOff: true, dice: { on: false } }), false);
});

test('角色消息借用顶栏下方的横条位置，章名只在消息出现时让开', () => {
  const d = { dice: { on: true, scene: 'story' }, carol: false, cast: { on: true, toast: { active: { text: '「风」' } } },
    nt: nt.exports, chrome: { contentTop: 76 }, navMap: false, netOff: false, timeBanner: '' };
  assert.ok(render(toast, d).includes('top:' + nt.exports.top(76, d.dice, false)));
  assert.match(render(row, d), /is-cast/);
  d.cast.toast.active = null;
  assert.doesNotMatch(render(row, d), /is-cast/);
});
