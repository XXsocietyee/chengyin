'use strict';
// r17-L32 户外可读 + 无障碍合同:阳光下对比度(四种外观 × 全部配色)、单手热区、读屏标签、对错不只靠颜色。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const gen = require('../../scripts/gen-look-palettes.js');

test('四种外观全部配色:正文 / 弱字 / 次字对 底·卡·弹窗·控件 >= 4.5:1(WCAG AA)', () => {
  gen.all().forEach((p) => {
    ['ink', 'mute', 'dim'].forEach((t) => ['bg', 'card', 'pop', 'ctl'].forEach((g) => {
      const r = gen.contrast(p[t], p[g]);
      assert.ok(r >= 4.5, `${p.style}·${p.key} ${t} ${p[t]} / ${g} ${p[g]} = ${r.toFixed(2)}`);
    }));
  });
});

test('主色 / 次色当小字用:对 底·卡·弹窗 >= 4.5:1;唯一例外牛皮纸主色(徽章要在玩家黑上可见)>= 3.8:1', () => {
  gen.all().forEach((p) => {
    ['a', 'b'].forEach((t) => ['bg', 'card', 'pop'].forEach((g) => {
      const r = gen.contrast(p[t], p[g]);
      const min = p.style === 'PAPER' && p.key === 'BLUE' && t === 'a' && g === 'bg' ? 3.8 : 4.5;
      assert.ok(r >= min, `${p.style}·${p.key} ${t} ${p[t]} / ${g} ${p[g]} = ${r.toFixed(2)}`);
    }));
    assert.ok(gen.contrast(p.onA, p.a) >= 4.5, `${p.style}·${p.key} on-a`);
    // integ/r17:合最新 r16-z25 后主色按基线 sky-b P1-1/2 每档 ≥ 4.5:1,牛皮纸主色压到 #521811,徽章亮度下限与之互斥 —— 待业主二选一(见 INTEGRATION.md)
    assert.ok(gen.luminance(p.a) > 0.035 || (p.style === 'STARDUST' && p.key === 'WHITE') || (p.style === 'PAPER' && p.key === 'BLUE'), `${p.style}·${p.key} 主色在玩家黑上可见`);
  });
});

test('生成段与生成器一致(改 PAL 必须重跑 gen-look-palettes)', () => {
  const stale = gen.plan().filter((x) => x.want !== x.have).map((x) => x.file);
  assert.deepEqual(stale, []);
});

test('单手热区 >= 88rpx:归零挑战、角色行、右上圆钮', () => {
  assert.match(read('pages/play/theme-backpack.wxss'), /\.theme-challenge-entry\{[^}]*min-height:88rpx/);
  assert.match(read('pages/play/play-overlays.wxss'), /\.hud2-line\{[^}]*min-height:88rpx/);
  assert.match(read('pages/play/index.wxss'), /\.fx-story__acts > \.fx-story__act::after\{ content:''; position:absolute;[^}]*width:88rpx; height:88rpx;/);
  assert.match(read('pages/play/theme-backpack.wxss'), /\.fx-story__acts > \.fx-story__act \{ position: relative; \}/, '热区伪元素要有定位父级');
});

test('读屏:微信只认 aria-role,玩法页与玩法包里不再有裸 role=', () => {
  const walk = (d, o = []) => { fs.readdirSync(d).forEach((f) => { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p, o) : p.endsWith('.wxml') && o.push(p); }); return o; };
  const bad = [];
  ['pages/play', 'pages/playkit'].forEach((r) => walk(path.join(ROOT, r)).forEach((f) => {
    if (/(^|[^-\w])role="/m.test(fs.readFileSync(f, 'utf8'))) bad.push(path.relative(ROOT, f));
  }));
  assert.deepEqual(bad, []);
  assert.match(read('pages/play/index.wxml'), /class="sheet-cover" bindtap="previewNodeImages"[^>]*aria-role="button" aria-label="查看大图"/);
  assert.match(read('pages/playkit/components/xmas-finale/index.wxml'), /xbau-tapsurface[^>]*bindtap="skip" aria-role="button" aria-label="继续"/);
});

test('对错不只靠颜色:选项读屏带结果,图片格也出 ✓ / ✗ 形状,结果区会播报', () => {
  const wxml = read('pages/playkit/components/playkit-qa/index.wxml');
  const labels = wxml.match(/aria-label="选项 \{\{item\.key\}\}[^"]*"/g) || [];
  assert.equal(labels.length, 2);
  labels.forEach((l) => assert.match(l, /item\.state === 'is-right' \? '，正确' : \(item\.state === 'is-wrong' \? '，不对' : ''\)/));
  assert.match(wxml, /<cy-gk-mark wx:if="\{\{item\.state === 'is-right' \|\| item\.state === 'is-wrong'\}\}" class="qa__pic-m"/);
  assert.match(read('pages/playkit/components/playkit-qa/index.wxss'), /\.qa__pic-m \{ position: absolute;[^}]*width: 42rpx; height: 42rpx; \}/);
  assert.match(wxml, /class="qa__fb qa__fb-enter[^\n]*\n\s*wx:if="\{\{!fbGone [^\n]*" aria-live="polite">/);
});
