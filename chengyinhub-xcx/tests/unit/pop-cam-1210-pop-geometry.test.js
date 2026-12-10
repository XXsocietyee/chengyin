'use strict';
/* pop-cam-1210 · 居中弹窗的几何只有一条规矩(原型 world.css:454 .popw / games.css:27-30 .gpopw + .gk--pop / moregames.css:16-19 .mg-popw + .mg-pop):
 *   壳:铺满整屏(fixed 四边 0)、flex、四边留白(.popw / .gpopw 24px = 46rpx;.mg-popw 20px = 38rpx);
 *   卡:margin:auto 在留白里上下左右居中;放不下时贴上沿留白,不顶出屏外(align-items:center 会上下各溢出一半,顶进顶栏);
 *   玩法卡 / 列表卡最高 80%(百分比按壳的内容盒算,与原型同一个基数),卡内自己滚。
 * 卡本体不许再写 top / margin-top / translateY 去「调位置」。对照表见 docs/handoff/proto-parity-1208/POP-CAM.md。 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** 取某个选择器开头的第一条规则体(单层花括号) */
function rule(css, selector) {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, 'missing rule ' + selector);
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}
function decl(body, prop) {
  const m = new RegExp('(?:^|[;\\s])' + prop.replace(/[-]/g, '\\-') + '\\s*:\\s*([^;]+)').exec(body);
  return m ? m[1].trim() : '';
}

/* 壳选择器、卡选择器、原型留白(rpx)、卡是否有 80% 封顶 */
const POPS = [
  { file: 'components/proto-pop/index.wxss', wrap: '.ppw {', card: '.pp {', pad: '46rpx', cap: '' },
  { file: 'pages/play/play-stage.wxss', wrap: '.lk-popwrap {', card: '.lk-popwrap .lk-pop {', pad: '46rpx', cap: '80%' },
  { file: 'pages/play/play-stage.wxss', wrap: '.lk-popwrap {', card: '.bp {', pad: '46rpx', cap: '80%' },
  { file: 'pages/play/play-help.wxss', wrap: '.phl-pop{', card: '.phl-pop__card{', pad: '46rpx', cap: '80%' },
  { file: 'pages/playkit/components/playkit-accusation/index.wxss', wrap: '.ac-cf {', card: '.ac-cf__panel {', pad: '38rpx', cap: '80%' },
];

test('pop-cam-1210:每个居中弹窗的壳铺满整屏、四边留白照原型,卡用 margin:auto 居中', () => {
  POPS.forEach((p) => {
    const css = read(p.file);
    const w = rule(css, p.wrap);
    assert.strictEqual(decl(w, 'position'), 'fixed', p.wrap + ' fixed');
    ['left', 'top', 'right', 'bottom'].forEach((side) => assert.strictEqual(decl(w, side), '0', p.wrap + ' ' + side + ':0'));
    assert.strictEqual(decl(w, 'display'), 'flex', p.wrap + ' flex');
    assert.strictEqual(decl(w, 'align-items'), 'flex-start', p.wrap + ' 不能是 center:卡比屏高时会顶出上沿');
    assert.strictEqual(decl(w, 'justify-content'), '', p.wrap + ' 横向也交给卡的 margin:auto');
    assert.strictEqual(decl(w, 'padding'), p.pad, p.wrap + ' 四边留白 ' + p.pad);
    const c = rule(css, p.card);
    assert.strictEqual(decl(c, 'margin'), 'auto', p.card + ' margin:auto');
    assert.strictEqual(decl(c, 'width'), '100%', p.card + ' 宽 = 壳的内容宽');
    if (p.cap) assert.strictEqual(decl(c, 'max-height'), p.cap, p.card + ' 最高 ' + p.cap + '(不用 vh:基数要与原型一样是壳的内容盒)');
    ['top', 'margin-top', 'transform'].forEach((k) => assert.strictEqual(decl(c, k), '', p.card + ' 不许用 ' + k + ' 调位置'));
  });
});

test('pop-cam-1210:岔路弹窗不再另写留白,读同一条壳', () => {
  const css = read('pages/play/play-stage.wxss');
  assert.ok(!/\.lk-popwrap--branch\s*\{[^}]*padding/.test(css), '.lk-popwrap--branch 不另写 padding');
  assert.ok(!/\.lk-popwrap[^{]*\{[^}]*80vh/.test(css) && !/\.bp\s*\{[^}]*80vh/.test(css), '不用 80vh');
});

test('pop-cam-1210:proto-pop 的卡没有被别处改回 center', () => {
  const css = read('components/proto-pop/index.wxss');
  assert.ok(!/\.ppw[^{]*\{[^}]*align-items:\s*center/.test(css), '任何 .ppw 变体都不写 align-items:center');
  assert.ok(!/\.pp(--[a-z]+)?\s*\{[^}]*margin:(?!\s*auto\s*;)[^;]+;/.test(css), '任何 .pp 外观变体都不改外边距');
});

/* 同一条规矩在矮屏 / 高屏上的落点:纯算,与 Chromium 里按源码量出来的一致(POP-CAM.md 的表) */
function place(screenH, screenW, padRpx, cardH, capPct) {
  const pad = padRpx * screenW / 750;
  const box = screenH - pad * 2;
  const h = capPct ? Math.min(cardH, box * capPct / 100) : cardH;
  const top = h <= box ? pad + (box - h) / 2 : pad;
  return { top, h, dy: top + h / 2 - screenH / 2 };
}
test('pop-cam-1210:矮屏 / 高屏落点 —— 放得下就在屏幕正中,放不下贴上沿留白', () => {
  [[320, 568], [375, 667], [390, 844], [430, 932]].forEach(([w, h]) => {
    assert.ok(Math.abs(place(h, w, 46, 200, 80).dy) < 0.01, w + 'x' + h + ' 居中');
    const tall = place(h, w, 46, 1500, 80);
    assert.ok(Math.abs(tall.dy) < 0.01 && tall.top > 0, w + 'x' + h + ' 封顶后仍居中');
    const free = place(h, w, 46, 1500, 0);
    assert.ok(Math.abs(free.top - 46 * w / 750) < 0.01, w + 'x' + h + ' 不封顶的卡贴上沿留白,不是负数');
  });
  assert.ok(Math.abs(place(844, 390, 46, 1500, 80).h - 636.9) < 0.1, '390x844 玩法卡最高 636.9px = 原型 (844 - 48) × 80%');
});

/* 截图 harness:每个居中弹窗 / 每个拍照玩法都拍得到,并且量得出离屏幕正中的偏移 */
test('pop-cam-1210:harness 的 STATES=pops / GAMES=photo / LOOK=4 与几何探针', () => {
  const H = require('../../scripts/_shot_states.js');
  assert.deepStrictEqual(H.POP_STATES, ['greet', 'leaveConfirm', 'hintPop', 'charCard', 'introCard', 'chapters', 'kitStart', 'storyTasks', 'confirm']);
  H.POP_STATES.forEach((s) => assert.ok(Array.isArray(H.STATE_STEPS[s]) && H.STATE_STEPS[s].length, s + ' 有步骤'));
  assert.deepStrictEqual(H.stateList('pops'), H.POP_STATES);
  assert.ok(H.stateList('all').indexOf('chapters') < 0, 'STATES=all 的张数不变');
  assert.deepStrictEqual(H.GAME_ALIAS.photo, ['photoCheck', 'qaShot', 'objectCard']);
  Object.keys(H.GAME_ALIAS).forEach((k) => H.GAME_ALIAS[k].forEach((g) => assert.ok(H.GAME_KEYS.indexOf(g) >= 0, g)));
  assert.deepStrictEqual(H.lookList('4').map((l) => l.style), ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']);
  assert.strictEqual(H.plan({ MODE: 'games', LOOK: '4', GAMES: 'photo', PHASES: 'start' }).length, 12);
  // 居中:dx / dy 为 0;偏高 46px:dy = -46
  assert.deepStrictEqual(H.geomOffsets({ left: 24, top: 322, width: 342, height: 200 }, { width: 390, height: 844 }), { left: 24, top: 322, width: 342, height: 200, right: 24, bottom: 322, dx: 0, dy: 0 });
  assert.strictEqual(H.geomOffsets({ left: 24, top: 276, width: 342, height: 200 }, { width: 390, height: 844 }).dy, -46);
  ['proto-pop', 'kit-start', 'branch-pop', 'accusation-confirm', 'cam-viewfinder', 'cam-shutter'].forEach((k) => assert.ok(H.GEOM_TARGETS.some((t) => t.key === k), k));
});
