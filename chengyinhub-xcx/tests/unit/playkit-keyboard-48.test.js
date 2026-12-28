'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host');

const root = path.resolve(__dirname, '../..');
const base = 'pages/playkit/components/';

// 跑分发器、真实组件和台面。宿主桩没有注入 owner，补齐挂载时读取的这一层。
function open(t, type, flags) {
  const env = createEnv({ root });
  const questions = Array.from({ length: 5 }, (_, i) => ({ key: String(i) }));
  const kit = { type, questions, target: type, seconds: 30, maxLength: 60 };
  const shell = env.make(base + 'playkit/index', { modern: true, ...flags });
  const load = env.require;
  env.require = file => {
    const mod = load(file);
    if (file === path.join(root, base, 'playkit-' + type, 'index.js')) {
      const life = env.def.lifetimes;
      const attach = life.attached;
      life.attached = function () {
        this.renderer = 'skyline';
        this.selectOwnerComponent = () => shell.self;
        attach.call(this);
      };
    }
    return mod;
  };
  shell.props({ show: true, kit });
  const child = [...shell.kids.values()].find(k => k.tag === 'cy-playkit-' + type);
  const c = child.self;
  const stage = c.selectComponent('#cy-play-stage');
  stage.selectOwnerComponent = () => c;
  c.setData({ reducedMotion: flags.reduced });
  if (type === 'typein') {
    c.onStart();
    shell.props({ kit: { ...kit, startConfirmed: true } });
  }
  t.after(() => {
    shell.destroy();
    assert.deepEqual(env.clock.errors, []);
    assert.deepEqual(env.calls, []);
  });
  const inputs = () => child.find(n => n.tag === 'input' || n.tag === 'textarea');
  const emit = (event, detail, i = 0) => {
    const a = inputs()[i].at;
    c[a['bind' + event]]({ detail, currentTarget: { id: a.id, dataset: { key: a['data-key'] } } });
  };
  const count = () => shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit').length;
  return { child, c, env, inputs, stage, emit, count };
}

for (const type of ['typein', 'note', 'profile']) {
  for (const dice of [false, true]) {
    test(type + ' 键盘开合、缩窗、确认只交一次 ' + (dice ? '掷骰' : '普通'), async t => {
      const { child, c, env, inputs, stage, emit, count } = open(t, type, { dice, reduced: dice });
      const fields = inputs();
      assert.equal(fields.length, type === 'profile' ? 5 : 1);
      const initial = env.size.h;
      const top = stage.data.contentTop;
      for (const [i, input] of fields.entries()) {
        assert.equal(input.at['adjust-position'], false);
        assert.equal(input.at['hold-keyboard'], true);
        const height = 310;
        if (dice) {
          env.size.h = initial - height;
          child.page('resize');
          emit('keyboardheightchange', { height }, i);
        }
        emit('focus', { height: dice ? 0 : height }, i);
        if (i) {
          emit('blur', {}, i - 1);
          emit('keyboardheightchange', { height: 0 }, i - 1);
        }
        await env.clock.tick(130);
        assert.equal(c.data.keyRoom, initial - height);
        if (type === 'profile') {
          assert.equal(child.find(n => n.tag === 'scroll-view')[0].at['scroll-into-view'], input.at.id);
        }
        env.size.h = initial - 100;
        child.page('resize');
        assert.equal(c.data.keyRoom, initial - height);
        emit('keyboardheightchange', { height: height + 30 }, i);
        assert.equal(c.data.keyRoom, initial - height - 30);
        assert.equal(stage.data.contentTop, top);
        const column = child.find(n => String(n.at.class).split(' ').includes('editing'))[0];
        assert.ok(column.at.style.includes('height:' + (initial - height - 30) + 'px;'));
        assert.ok(column.at.style.includes('padding-bottom:0;'));
        if (type === 'typein') assert.match(child.css, /\.ti--full\.editing \.g-btn \{ margin: 0; \}/);
        emit('input', { value: type }, i);
        assert.equal(count(), 0);
      }
      const last = fields.length - 1;
      emit('keyboardheightchange', { height: 0 }, last);
      emit('blur', {}, last);
      env.size.h = initial;
      child.page('resize');
      await env.clock.tick(130);
      assert.equal(c.data.keyRoom, 0);
      assert.equal(count(), 0);
      emit('focus', { height: 300 }, last);
      const btn = child.find(n => n.at.catchtap === 'onConfirm' || n.at.bindtap === 'onSubmit')[0];
      assert.ok(btn);
      if (dice) emit('confirm', { value: type }, last);
      child.tap(btn);
      emit('confirm', { value: type }, last);
      assert.equal(count(), 1);
      assert.equal(c.data.keyRoom, 0);
      assert.equal(stage.data.verdict, '');
      child.props(type === 'typein' ? { passed: true, attempts: 1 } : { done: true });
      assert.equal(stage.data.verdict, 'win');
      assert.equal(count(), 1);
    });
  }
  test(type + ' 键盘事件不改变内嵌和颂歌布局', t => {
    for (const flags of [{ inline: true }, { carol: true }]) {
      const { c, emit, inputs } = open(t, type, flags);
      assert.equal(inputs()[0].at['adjust-position'], true);
      emit('focus', { height: 310 });
      assert.ok(!c.data.keyRoom);
    }
  });
}

test('建档键盘切换时先失焦，未填完不交，离开后迟到的高度无效', async t => {
  const { c, env, child, emit, count } = open(t, 'profile', {});
  emit('focus', { height: 300 });
  emit('confirm', { value: t.name.slice(0, 2) });
  assert.equal(count(), 0);
  emit('blur', {});
  emit('keyboardheightchange', { height: 0 });
  emit('focus', { height: 0 }, 1);
  await env.clock.tick(200);
  assert.equal(c.data.keyAnchor, 'pf-1');
  child.page('hide');
  emit('keyboardheightchange', { height: 340 }, 1);
  assert.equal(c.data.keyRoom, 0);
});
