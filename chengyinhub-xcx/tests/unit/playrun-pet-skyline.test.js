'use strict';
/* 手机的 Skyline 和工具、网页不一样的两条（12-24 红米查出）：fixed 的子元素跳到页面根上比层级；普通 view 默认就是定位基准，高 0 会把里面裁光。
   所以宠物这三个组件里不许有 fixed；绝对定位的元素，上一层要自己写明定位和高。 */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../pages/playrun/components'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const props = s => Object.fromEntries(s.split(';').filter(x => x.includes(':')).map(x => [x.slice(0, x.indexOf(':')).trim(), x.slice(x.indexOf(':') + 1).trim()]));
function rules(css) {
  const R = {};
  for (const [, sel, body] of css.replace(/\/\*[\s\S]*?\*\/|@import[^;]*;/g, '').matchAll(/([^{}@]+)\{([^{}]*)\}/g)) for (const q of sel.split(',')) { const m = q.trim().match(/^\.([\w-]+)$/); if (m) Object.assign(R[m[1]] = R[m[1]] || {}, props(body)); }
  return R;
}
function scan(wxml, css) {
  const R = rules(css), S = [], bad = [];
  const look = a => { const c = (a.match(/\bclass="([^"]*)"/) || [])[1] || '', i = (a.match(/\bstyle="([^"]*)"/) || [])[1] || ''; return Object.assign({ name: c }, ...c.replace(/\{\{.*?\}\}/g, ' ').split(/\s+/).map(k => R[k] || {}), props(i.replace(/\{\{.*?\}\}/g, 'X')), i.includes('{{') ? { js: 1 } : {}); };
  for (const [, end, tag, a, self] of wxml.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([\w-]+)((?:"[^"]*"|[^">])*?)(\/?)>/g)) {
    if (end) { while (S.length && S.pop().tag !== tag); continue; }
    const d = Object.assign(look(a), { tag }), up = S.filter(x => x.tag !== 'block').pop();
    if (d.position === 'fixed') bad.push('fixed ' + d.name);
    if (up && d.position === 'absolute' && !(/^(absolute|relative)$/.test(up.position) && (up.height || up.js || (up.top && up.bottom) || up.position === 'absolute'))) bad.push(d.name + ' 的上一层 ' + up.name);
    if (!self && !/^(image|input|import|include)$/.test(tag)) S.push(d);
  }
  return bad;
}
for (const c of ['run-pet', 'run-ground', 'run-pet-mode']) test('Skyline 两条：' + c, () => assert.deepEqual(scan(read(c + '/index.wxml'), read(c + '/index.wxss')), []));
test('反例要抓得到', () => {
  assert.deepEqual(scan('<view class="a"><view class="b"/></view>', '.a{color:red}.b{position:absolute;top:0}'), ['b 的上一层 a']);
  assert.deepEqual(scan('<view class="a"/>', '.a{position:fixed}'), ['fixed a']);
});
