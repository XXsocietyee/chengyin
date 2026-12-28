'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host');
const { text } = require('../playrun/pet/lib/wxml');

const root = path.resolve(__dirname, '../..');
const base = 'pages/playkit/components/';

function open(t, type, flags, fields) {
  const env = createEnv({ root });
  const host = env.make(base + 'playkit/index', { modern: true, ...flags });
  // 与键盘回归相同，补上宿主桩没有的组件归属关系。
  const load = env.require;
  env.require = file => {
    const mod = load(file);
    if (file === path.join(root, base, 'playkit-' + type, 'index.js')) {
      const life = env.def.lifetimes;
      const attach = life.attached;
      life.attached = function () {
        this.selectOwnerComponent = () => host.self;
        attach.call(this);
      };
    }
    return mod;
  };
  host.props({ show: true, kit: { type, ...fields } });
  const child = [...host.kids.values()].find(k => k.tag === 'cy-playkit-' + type);
  const action = () => child.find(n => n.at['aria-label'] === '建档' || n.at.catchtap === 'onCta' || n.at.bindtap === 'onCta')[0];
  const count = name => host.events.filter(e => e.n === 'kitaction' && e.d.action === name).length;
  child.self.setData({ reducedMotion: !!flags.reduced });
  t.after(() => {
    host.destroy();
    assert.deepEqual(env.clock.errors, []);
    assert.deepEqual(env.calls, []);
  });
  return { child, action, count, clock: env.clock };
}

function state(button, enabled) {
  assert.equal(button.at['aria-disabled'], !enabled);
  assert.equal(button.at['hover-class'] === 'none', !enabled);
  assert.equal(Number(button.at['hover-start-time']), 0);
}

for (const dice of [false, true]) {
  const flags = { dice, reduced: dice };
  const mode = dice ? '掷骰减动' : '普通';
  test('D19 建档校验、亮起、提交锁与恢复 ' + mode, async t => {
    const key = String(t.name.length);
    const { child, action, count, clock } = open(t, 'profile', flags, {
      questions: [{ key, maxLength: 2 }], avatar: { enabled: true, required: true },
    });
    const input = value => child.self.onInput({ currentTarget: { dataset: { key } }, detail: { value } });
    input(key);
    state(action(), false);
    child.props({ avatarUrl: key });
    for (const value of [' ', key.repeat(2)]) {
      input(value);
      state(action(), false);
      assert.equal(action().at['data-off'], 1);
      child.tap(action());
    }
    assert.equal(count('submit'), 0);
    input(key);
    state(action(), true);
    assert.match(action().at.class, /pf__ready/);
    assert.equal(action().at['hover-class'], 'sbtn2--press');
    assert.equal(action().at['data-rm'], dice ? 1 : 0);
    assert.match(child.css, /\.pf__ready\.sbtn2--press\s*\{[^}]*opacity: \.8/);
    assert.match(child.css, /\.pf__ready\s*\{[^}]*--gk-hi[^}]*--gk-on[^}]*opacity: 1/);
    child.tap(action());
    state(action(), false);
    child.tap(action());
    assert.equal(count('submit'), 1);
    await clock.tick(8001);
    state(action(), true);
    child.tap(action());
    assert.equal(count('submit'), 2);
    child.props({ done: true });
    assert.equal(action(), undefined);
  });

  test('D13 同步按钮可按、忙态、跳过锁与达标落章 ' + mode, async t => {
    const goal = t.name.length;
    const { child, action, count, clock } = open(t, 'walk', flags, { goalLocked: true, goal, canSkip: true });
    state(action(), true);
    assert.equal(text(action()).trim(), '同步微信运动');
    assert.match(action().at.class, /wk__sync/);
    assert.equal(action().at['hover-class'], 'meter__down');
    assert.match(child.css, /\.wk__sync\.meter__down\s*\{[^}]*opacity: \.8/);
    assert.match(child.css, /\.pk--reduced \.meter__action\.meter__down\s*\{ transform: none/);
    assert.match(child.css, /\.wk__sync\s*\{[^}]*--gk-hi[^}]*--gk-on/);
    child.tap(action());
    child.tap(action());
    assert.equal(count('sync'), 1);
    child.props({ syncing: true });
    state(action(), false);
    assert.match(action().at.class, /wk__busy/);
    await clock.tick(600);
    child.tap(action());
    assert.equal(count('sync'), 1);
    child.props({ syncing: false });
    state(action(), true);
    child.tap(child.find(n => n.at.bindtap === 'onSkip')[0]);
    state(action(), false);
    child.tap(action());
    assert.equal(count('sync'), 1);
    await clock.tick(1501);
    state(action(), true);
    child.props({ steps: goal });
    assert.equal(text(action()).trim(), '落章');
    child.tap(action());
    assert.equal(count('claim'), 1);
    assert.equal(action(), undefined);
  });
}

test('内嵌与颂歌不使用整屏主操作', t => {
  for (const flags of [{ inline: true }, { carol: true }]) {
    const key = String(t.name.length);
    const profile = open(t, 'profile', flags, { questions: [{ key }] });
    profile.child.self.onInput({ currentTarget: { dataset: { key } }, detail: { value: key } });
    assert.equal(profile.action().at.bindtap, 'onSubmit');
    assert.doesNotMatch(profile.action().at.class, /pf__ready/);
    const walk = open(t, 'walk', flags, { goalLocked: true, goal: t.name.length, canSkip: true });
    assert.match(walk.action().at.class, /g-btn/);
  }
});
