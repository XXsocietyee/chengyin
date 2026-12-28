'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host');
const { eventHandlerNames } = require('../../scripts/uiaudit/build-action-ledger');

const root = path.resolve(__dirname, '../..');
for (const type of ['profile', 'note']) {
  const base = 'pages/playkit/components/playkit-' + type + '/index';
  test(type + ' 键盘确认使用静态方法，动作清单能解析全部绑定', () => {
    const src = fs.readFileSync(path.join(root, base + '.wxml'), 'utf8');
    const modules = new Set([...src.matchAll(/<wxs\b[^>]*\bmodule="(\w+)"/g)].map(m => m[1]));
    const confirm = [];
    for (const [, event, value] of src.matchAll(/\b((?:bind|catch):?\w+)="([^"]*)"/g)) {
      const names = eventHandlerNames(value, modules);
      if (event === 'bindconfirm') {
        assert.match(value, /^\w+$/);
        confirm.push(...names);
      }
    }
    assert.equal(confirm.length, 1);
  });

  for (const fullPlay of [false, true]) {
    test(type + (fullPlay ? ' 整屏接收键盘末次输入，只交一次' : type === 'profile' ? ' 非整屏确认不提交建档' : ' 非整屏只提交已就绪的留言'), t => {
      const env = createEnv({ root });
      const child = env.make(base, { show: true, questions: [{ key: type }] });
      t.after(() => {
        child.destroy();
        assert.deepEqual(env.clock.errors, []);
        assert.deepEqual(env.calls, []);
      });
      const c = child.self;
      c.setData({ fullPlay });
      const emit = (event, value) => {
        const { at } = child.find(n => n.tag === 'input' || n.tag === 'textarea')[0];
        c[at['bind' + event]]({ detail: { value }, currentTarget: { id: at.id, dataset: { key: at['data-key'] } } });
      };
      const submitted = () => child.events.filter(e => e.n === 'submit');
      assert.equal(c.data.ready, false);
      emit('confirm', fullPlay ? ' ' : type);
      assert.equal(c.data.ready, false);
      assert.equal(submitted().length, 0);
      if (!fullPlay) {
        emit('input', type);
        assert.equal(c.data.ready, true);
        assert.equal(submitted().length, 0);
      }
      const last = type.toUpperCase();
      emit('confirm', last);
      emit('confirm', last);
      const value = type === 'profile' ? c.data.form[type] : c.data.text;
      assert.equal(value, fullPlay ? last : type);
      const events = submitted();
      assert.equal(events.length, fullPlay || type === 'note' ? 1 : 0);
      if (events.length) assert.equal(type === 'profile' ? events[0].d.answers[type] : events[0].d.text, value);
    });
  }
}
