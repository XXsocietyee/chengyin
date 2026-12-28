'use strict';
// 第二十批：五个带 CSS infinite 氛围动画的 playkit 组件，静止 12 秒后停在可见帧，碰一下立即恢复，切后台/卸载清理定时器。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const KITS = path.join(__dirname, '../../pages/playkit/components');
const CASES = [
  ['playkit-random', 'deck--rest', 'deck--rest .deck__arrow { animation: none; opacity: 1; }'],
  ['medal-screen', 'md--rest', '.md--rest .md__rays, .md--rest .spark, .md--rest .hex__shine { animation-play-state: paused; }'],
  ['playkit-mixer', 'is-rest', '.is-rest .tape .wheel {animation-play-state:paused}'],
  ['playkit-estimate', 'is-rest', '.is-rest .trace {animation-play-state:paused}'],
  ['map-popup', 'is-rest', '.is-rest .mapv__pulse { animation: none; }'],
];

for (const [name, cls, cssRule] of CASES) {
  test(`${name}: 静止 12s 后进入 ${cls} 暂停无限动画，一碰立即恢复，切后台暂停`, (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const dir = path.join(KITS, name);
    const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');
    const wxss = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8');
    assert.ok(wxml.includes(cls), `${name} wxml 缺少 ${cls}`);
    assert.ok(wxml.includes('bindtouchstart="onIdleWake"'), `${name} wxml 缺少 bindtouchstart="onIdleWake"`);
    assert.ok(wxss.includes(cssRule), `${name} wxss 缺少暂停规则`);

    let def = null;
    const prevComp = global.Component;
    const prevBeh = global.Behavior;
    const prevWx = global.wx;
    global.Component = (d) => { def = d; };
    global.Behavior = (b) => b;
    global.wx = { getSystemInfoSync: () => ({}), getAppBaseInfo: () => ({}), getWindowInfo: () => ({}) };
    try {
      const file = path.join(dir, 'index.js');
      delete require.cache[require.resolve(file)];
      require(file);
    } finally {
      global.Component = prevComp;
      global.Behavior = prevBeh;
      global.wx = prevWx;
    }

    const inst = Object.assign({
      data: Object.assign({}, def.data),
      setData(p) { Object.assign(this.data, p); },
    }, def.methods);
    assert.equal(inst.data.idleRest, false);
    inst.onIdleWake();
    assert.equal(inst.data.idleRest, false);
    t.mock.timers.tick(11999);
    assert.equal(inst.data.idleRest, false);
    t.mock.timers.tick(1);
    assert.equal(inst.data.idleRest, true, '12s 后应进入 rest');
    inst.onIdleWake();
    assert.equal(inst.data.idleRest, false, '碰一下应立即恢复');
    if (def.pageLifetimes && def.pageLifetimes.hide) {
      def.pageLifetimes.hide.call(inst);
      assert.equal(inst.data.idleRest, true, '切后台应暂停');
    }
    if (def.lifetimes && def.lifetimes.detached) {
      inst._gone = true;
      inst._clearMotion = inst._clearMotion || (() => {});
      inst._clear = inst._clear || (() => {});
      inst._quiet = inst._quiet || (() => {});
      inst._destroyAudio = inst._destroyAudio || (() => {});
      inst._endDrag = inst._endDrag || (() => {});
      def.lifetimes.detached.call(inst);
    }
  });
}
