'use strict';
// motion-story 1/4:纸本的正文由一支笔一字一字写进来(原型 mp.html「writing: the story is written in, character by character,
// by a pen」paperWrite + games.css chWrite / chBead / mistClear + intro.js revealText)。
//  · 每字一条 clip 从左往右走 --w ms(字内 .35,.05,.45,1 先快后落),标点 ×0.45,逗号后停 120、句号后停 230(÷√2.4);
//  · 墨先湿:颜色按原型 paperInkColours(浅墨 R+14 G+6 B-30,深墨 ×0.55),700ms 干成墨色;
//  · 星尘对焦 / 末世凝字 + 整段 --mist 清出 / 城市打字,时长都 × 页根 --mk(utils/motion-scale.js 慢放);
//  · 只在视图层(CSS 过渡 + 每字 --i / --w),一章一次 setData,不按字 setData;点一下落定,减弱动态直接全文。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function host(look, scale) {
  global.getApp = () => ({ globalData: { motionScale: scale || 1 } });
  global.wx = global.wx || {};
  const playLook = require('../../pages/play/utils/play-look.js');
  return Object.assign({ data: { chapter: { id: 9 }, isPreview: true }, _look: look }, playLook.methods());
}

test('纸本:每字带笔走的时长 --w,下一字的起笔 = 上一字起笔 + 笔走 + 标点停顿', () => {
  const h = host({ style: 'PAPER' });
  const out = h._textFx({ kind: 'text', text: '风起，雨落。天晴' }, 0);
  assert.equal(out.fx, 'type');
  const cs = out.chars;
  assert.deepEqual(cs.map((c) => c.ch), ['风', '起，', '雨', '落。', '天', '晴']);
  for (const c of cs) assert.ok(c.w > 0, '每字都有笔走时长');
  // 字:32.3 × (0.78~1.28);带标点的字 32.3 × 0.45
  for (const c of [cs[0], cs[2], cs[4], cs[5]]) assert.ok(c.w >= 25.1 && c.w <= 41.4, c.ch + ' w=' + c.w);
  assert.ok(Math.abs(cs[1].w - 14.5) < 0.1 && Math.abs(cs[3].w - 14.5) < 0.1);
  // --i 的单位是 46ms:起笔(ms)= 上一字起笔 + 笔走 + 停顿(逗号 77、句号 148 = 原型 120 / 230 ÷ √2.4)
  const at = cs.map((c) => c.i * 46);
  const near = (a, b, k) => assert.ok(Math.abs(a - b) < 0.5, k + ': ' + a + ' vs ' + b);
  near(at[1], at[0] + cs[0].w, '字后不停');
  near(at[2], at[1] + cs[1].w + 77, '逗号后停一拍');
  near(at[4], at[3] + cs[3].w + 148, '句号后停更久');
});

test('末世:整段清出的时长 --mist = span + 500(原型 revealText survival)', () => {
  const h = host({ style: 'SURVIVAL' });
  const text = '玻璃上起了一层雾';
  const out = h._textFx({ kind: 'text', text }, 0);
  assert.equal(out.fx, 'mist');
  const n = out.chars.length, span = Math.min(1400, 500 + n * 9) / 1.4;
  assert.equal(out.mist, Math.round(span + 500));
  assert.equal(host({ style: 'STARDUST' })._textFx({ kind: 'text', text }, 0).mist, undefined);
});

test('页根写 --mk = motionScale();每字写 --i / --w,段写 --mist', () => {
  const h = host({ style: 'PAPER' }, 4);
  const sets = [];
  Object.assign(h, { setData(o) { sets.push(o); }, _applyMapLook() {}, _chapterWeather() { return ''; } });
  try { h._applyLook({ style: 'PAPER' }); } catch (e) { /* 之后的地图 / 天气接线与本测无关 */ }
  assert.equal(sets[0].mk, 4, '慢放 4 倍');
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /<view class="play [^>]*style="[^"]*--mk:\{\{mk \|\| 1\}\}"/);
  assert.match(wxml, /class="tfx__c[^>]*style="--i:\{\{c\.i\}\};[^"]*--w:\{\{c\.w\}\}"/);
  assert.match(wxml, /--mist:' \+ item\.mist \+ 'ms'/);
});

const CSS = read('pages/play/index.wxss');
const rule = (sel) => { const i = CSS.indexOf('\n' + sel + '{'); assert.ok(i >= 0, sel); return CSS.slice(i, CSS.indexOf('}', i) + 1); };

test('曲线读 tokens.wxss:对焦 .2,.8,.2,1 / 墨 .3,.6,.3,1 / 笔 .35,.05,.45,1', () => {
  const tk = read('style/tokens.wxss');
  assert.match(tk, /--cy-ease-story-focus: cubic-bezier\(\.2, \.8, \.2, 1\);/);
  assert.match(tk, /--cy-ease-story-ink: cubic-bezier\(\.3, \.6, \.3, 1\);/);
  assert.match(tk, /--cy-ease-story-pen: cubic-bezier\(\.35, \.05, \.45, 1\);/);
  assert.match(rule('.play .tfx--gather .tfx__c'), /var\(--cy-ease-story-focus\)/);
});

test('纸本笔:clip 从 100% 走到 0,时长 --w × --mk,字内先快后落;湿墨 700ms 干', () => {
  const a = rule('.play.look--paper .tfx--type .tfx__c');
  assert.match(a, /opacity:1; clip-path:inset\(-30% 100% -30% -4rpx\); color:var\(--lk-wet\);/);
  assert.match(a, /clip-path calc\(var\(--w, 30\) \* 1ms \* var\(--mk, 1\)\) var\(--cy-ease-story-pen\) calc\(var\(--i\) \* 46ms \* var\(--mk, 1\)\)/);
  assert.match(a, /color calc\(700ms \* var\(--mk, 1\)\) var\(--cy-ease-story-ink\)/);
  const b = rule('.play.look--paper .tfx--type.is-in .tfx__c');
  assert.match(b, /clip-path:inset\(-30% 0 -30% -4rpx\); color:inherit;/);
});

test('湿墨颜色 = 原型 paperInkColours(look-tokens 里每种纸的墨色)', () => {
  const tokens = read('pages/play/look-tokens.wxss');
  const inkOf = (pal) => tokens.match(new RegExp('\\.look--paper\\.look-palette--' + pal + ', [^{]*\\{[^}]*--lk-ink-rgb:(\\d+),(\\d+),(\\d+);'))
    .slice(1).map(Number);
  const hex = (r, g, b) => '#' + [r, g, b].map((v) => v.toString(16).toUpperCase().padStart(2, '0')).join('');
  const wet = ([R, G, B]) => ((R * 0.3 + G * 0.59 + B * 0.11) > 128
    ? hex(Math.min(255, R + 14), Math.min(255, G + 6), Math.max(0, B - 30))
    : hex(R * 0.55 | 0, G * 0.55 | 0, B * 0.55 | 0));
  assert.match(CSS, new RegExp('\\n\\.play\\.look--paper \\{ --lk-wet:' + wet(inkOf('default')) + '; \\}'));
  for (const pal of ['blue', 'red', 'yellow', 'white']) {
    assert.match(CSS, new RegExp('\\n\\.play\\.look--paper\\.look-palette--' + pal + ' \\{ --lk-wet:' + wet(inkOf(pal)) + '; \\}'), pal);
  }
});

test('四种外观的显形时长都 × --mk;点一下 / 减弱动态落定;不加关键帧', () => {
  for (const sel of ['.play .tfx--type .tfx__c', '.play.look--cyber .tfx--type .tfx__c', '.play .tfx--gather .tfx__c', '.play .chfull__para.tfx--mist', '.play .tfx--mist .tfx__c']) {
    const r = rule(sel);
    const times = r.match(/calc\([^;]*?\)/g) || [];
    assert.ok(times.length, sel);
    for (const t of r.replace(/ 1ms steps|, 1500ms\)/g, '').match(/\d+ms(?! \* var\(--mk)/g) || []) assert.fail(sel + ' 有没乘 --mk 的时长 ' + t + ':' + r);
  }
  assert.match(rule('.play .chfull__para.tfx--mist'), /calc\(var\(--mist, 1500ms\) \* var\(--mk, 1\)\) ease-out/);
  assert.match(CSS, /\n\.play \.chfull\.is-read-skip \.chfull__para\.tfx \.tfx__c, \.play\.play--reduced-motion \.chfull__para\.tfx \.tfx__c\{ transition:none; \}/);
  assert.match(rule('.play.play--reduced-motion .chfull__para.tfx .tfx__c'), /opacity:1; clip-path:none;/);
  const fx = CSS.slice(CSS.indexOf('.tfx__c{'), CSS.indexOf('.chapter-video {')).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(fx, /@keyframes|animation\s*:/);
});
