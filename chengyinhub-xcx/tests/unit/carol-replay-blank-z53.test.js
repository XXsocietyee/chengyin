'use strict';
/* 真机 z53 安卓 Q110b:票夹 → 圣诞颂歌(已通关)→ 查看记录 → 结局读完点「完成」→ 整页夜蓝(#0B1026)空白,系统返回也出不去。
 * ① 空白:.xf(xmas-finale)上屏了,里面的 cy-carol-end 高 0。Skyline 的 position 默认 relative、没有 static
 *    (developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html 属性表),组件宿主节点自己成了定位父级,
 *    .ce 的 absolute 铺满铺的是高 0 的宿主。WebView 宿主是 static,一直正常,所以只在 Skyline 坏。
 * ② 出不去:整页守卫吃掉返回 → openLeaveConfirm → _queueCarol 见 showFinish 直接吞掉。
 * ③ 同一屏「返回票夹」:守卫没撤就 navigateBack,只退掉守卫。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const KIT = 'pages/playkit/components/';
const NBG = path.join(ROOT, 'utils/native-back-guard.js');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

/** 选择器(整条相等)的声明,后写的赢 */
function decls(css, selector) {
  const out = {};
  for (const [, sels, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;]*;/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!sels.split(',').some((s) => s.trim() === selector)) continue;
    body.split(';').forEach((d) => { const k = d.indexOf(':'); if (k > 0) out[d.slice(0, k).trim()] = d.slice(k + 1).trim(); });
  }
  return out;
}
const fills = (d) => d.position === 'absolute' && ['top', 'right', 'bottom', 'left'].every((k) => d[k] === '0');
const tagOf = (wxml, name, cond) => (wxml.match(new RegExp('<' + name + '\\b[^>]*' + cond + '[^>]*>')) || [''])[0];

function component(rel) {
  let def;
  const prev = global.Component;
  global.Component = (d) => { def = d; };
  try { const f = path.join(ROOT, rel, 'index.js'); delete require.cache[f]; require(f); } finally { global.Component = prev; }
  return def;
}

test('① Skyline:结尾页的宿主节点铺满 .xf,.ce 不再量成 0 高;WebView 不挂', () => {
  const wxml = read(KIT + 'xmas-finale/index.wxml'), css = read(KIT + 'xmas-finale/index.wxss');
  assert.equal(decls(read(KIT + 'carol-end/index.wxss'), '.ce').position, 'absolute', '.ce 靠定位父级撑开');
  assert.match(tagOf(wxml, 'cy-carol-end', "stage === 'pages'"), /class="xf-fill"/);
  assert.ok(fills(decls(css, '.is-sky .xf-fill')), '宿主须 absolute 四边 0');
  assert.deepEqual(decls(css, '.xf-fill'), {}, '不带门的规则会动 WebView');
  assert.match(wxml, /<view class="xf \{\{_sky \? 'is-sky' : ''\}\}/);
});

test('① 圣诞礼物卡 / 照片卡在 .xf(fixed)里:Skyline 下宿主铺满、遮罩改 absolute;票面不靠 min()', () => {
  const ce = read(KIT + 'carol-end/index.wxss');
  assert.match(tagOf(read(KIT + 'carol-end/index.wxml'), 'proto-sheet', 'shareShow'), /class="ce-sheet"/);
  assert.match(tagOf(read(KIT + 'xmas-finale/index.wxml'), 'proto-sheet', 'lotShow'), /class="xf-fill xf-fill--top"/);
  const sheet = decls(ce, '.ce.is-sky .ce-sheet');
  assert.ok(fills(sheet));
  assert.ok(Number(sheet['z-index']) > Number(decls(ce, '.ce-v')['z-index']), '压过同层的底部按钮与大图');
  assert.equal(sheet['--shw-pos'], 'absolute');
  assert.equal(decls(read(KIT + 'xmas-finale/index.wxss'), '.is-sky .xf-fill--top')['--shw-pos'], 'absolute');
  const shw = read('components/proto-pop/sheet/index.wxss');
  assert.equal(decls(shw, '.shw.is-sky').position, 'var(--shw-pos,fixed)', '没给变量的底部卡照旧 fixed');
  assert.equal(decls(shw, '.shw').position, 'fixed', 'WebView 不变');
  const stub = decls(ce, '.ce.is-sky .ce-stub');
  assert.deepEqual([stub.height, stub['max-height']], ['830rpx', '58vh']);
});

test('① 两个组件只在 renderer = skyline 时挂 _sky', () => {
  for (const c of ['xmas-finale', 'carol-end']) {
    const def = component(KIT + c);
    for (const renderer of ['skyline', 'webview']) {
      const vm = { renderer, data: {}, setData(p) { Object.assign(this.data, p); } };
      def.lifetimes.attached.call(vm);
      assert.equal(!!vm.data._sky, renderer === 'skyline', c + ' / ' + renderer);
    }
  }
});

function host(data) {
  const calls = [];
  return Object.assign({}, require('../../pages/play/utils/xmas-play.js').methods(), require('../../pages/play/utils/play-look.js').methods(), {
    calls, data: Object.assign({ leavePop: {}, playKit: {} }, data),
    setData(p) { calls.push(['setData', p]); Object.assign(this.data, p); },
    goBackDetail() { calls.push(['leave']); },
  });
}

test('② 收尾层开着按返回 = 离开回票夹,不再被 _queueCarol 吞掉', () => {
  const carol = host({ carol: true, showFinish: true, xmasFinale: { show: true } });
  carol.openLeaveConfirm();
  assert.deepEqual(carol.calls, [['leave']]);
  const other = host({ carol: false, showFinish: true, xmasFinale: { show: true } });
  other.openLeaveConfirm();
  assert.deepEqual(other.calls, [['leave']], '其他圣诞主题的收尾同样盖着确认框');
});

test('② 没走完时照旧先问;非圣诞的完成面板也照旧', () => {
  for (const d of [{ carol: true, xmasFinale: { show: false } }, { carol: false, showFinish: true, xmasFinale: { show: false } }]) {
    const h = host(d);
    h.openLeaveConfirm();
    assert.deepEqual(h.calls, [['setData', { 'leavePop.show': true, 'leavePop.keep': true }]]);
  }
});

test('③「返回票夹」与收尾页 ‹:先撤下还挂着的返回守卫,再 navigateBack', async () => {
  const g = require(NBG), prev = { wx: global.wx, pages: global.getCurrentPages };
  const guard = { data: { _backGuard: true }, setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); } };
  const seen = [];
  global.getCurrentPages = () => [{ route: 'subpackageMember/signup/index' }, { route: 'pages/play/index' }];
  global.wx = { navigateBack() { seen.push(guard.data._backGuard); }, redirectTo() { seen.push('redirect'); } };
  try {
    for (const m of ['onWallet', 'goBack']) {
      g._reset(); guard.data._backGuard = true; g._stack.push(guard);
      const def = component(KIT + 'xmas-finale');
      def.methods[m].call({ data: { info: { topicId: '9921501' } }, triggerEvent() {} });
      await tick(0);
    }
    assert.deepEqual(seen, [false, false], 'navigateBack 那一刻守卫必须已撤');
  } finally { g._reset(); global.wx = prev.wx; global.getCurrentPages = prev.pages; }
});
