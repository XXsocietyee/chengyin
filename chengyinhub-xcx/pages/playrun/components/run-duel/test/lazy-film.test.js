'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const vm = require('node:vm');

function setup() {
  const file = require.resolve('../../run-die-film/engine/film.js');
  const local = createRequire(file), jobs = [], mod = {};
  local.async = path => new Promise((resolve, reject) => {
    jobs.push({ finish: () => resolve(local(path)), reject });
  });
  vm.runInNewContext(readFileSync(file, 'utf8'), { module: mod, require: local });
  const film = mod.exports, entry = require.resolve('../index.js'), from = createRequire(entry);
  const wx = { getWindowInfo: () => ({}), getStorageSync: () => 'film:none' };
  let def;
  vm.runInNewContext(readFileSync(entry, 'utf8'), {
    wx, clearTimeout, Component: d => { def = d; },
    require(path) {
      if (path.endsWith('/base-behavior.js')) return {};
      return path.endsWith('/engine/film.js') ? film : from(path);
    }
  });
  const data = { run: {}, data: { film: {} } }, starts = [], timers = [];
  const c = {
    properties: data, data, _free: def.methods._free, _timers: [], _things() {}, _paint: () => ({}), _drop() {},
    _kind: () => 'mid', _later: (fn, ms) => timers.push({ fn, ms }),
    _show: (v, done) => done(), setData(v, done) { Object.assign(data, v); if (done) done(); },
    createSelectorQuery() {
      return { select() { return this; }, boundingClientRect() { return this; },
        fields() { return this; }, exec(fn) { fn([{ node: {} }]); } };
    },
    _begin(kind, run, box, canvas) { starts.push({ canvas, film: data.film }); this._opening = false; }
  };
  return {
    jobs, starts, timers, film, data,
    open: () => def.methods._open.call(c),
    close: () => def.lifetimes.detached.call(c)
  };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('没有放图清单不取分包，画布直接开演', async () => {
  const s = setup();
  delete s.data.data.film;
  s.open();
  assert.equal(s.starts.length, 1);
  await flush();
  assert.equal(s.jobs.length, 0);
});

test('取包失败沿用原画布，重开可重试，成功后同步建骰子', async () => {
  const s = setup();
  s.open();
  await flush();
  s.jobs[0].reject(new Error());
  await flush();
  assert.equal(s.starts.length, 1);
  assert.equal(s.starts[0].film, false);
  s.close();
  s.open();
  await flush();
  s.jobs[1].finish();
  await flush();
  assert.equal(s.starts.length, 2);
  assert.equal(s.starts[1].film, true);
  assert.equal(s.film.load(), null);
  assert.equal(s.film.makeDie, s.film.makeFilm);
  assert.equal(s.film.restDie, s.film.restFilm);
});

test('拆掉和重开后旧回调都不能开演', async () => {
  for (const reopen of [false, true]) {
    const s = setup();
    s.open();
    await flush();
    s.close();
    if (reopen) s.open();
    s.jobs[0].finish();
    await flush();
    assert.equal(s.jobs.length, 1);
    assert.equal(s.starts.length, Number(reopen));
  }
});

test('到原画布时限就用平面，旧请求的失败不影响下一次', async () => {
  const s = setup();
  s.open();
  await flush();
  s.timers.find(t => t.ms === 1500).fn();
  assert.equal(s.starts[0].canvas, null);
  s.close();
  s.open();
  await flush();
  s.jobs[0].reject(new Error());
  await flush();
  assert.equal(s.starts.length, 1);
  s.jobs[1].finish();
  await flush();
  assert.equal(s.starts.length, 2);
  assert.equal(s.starts[1].film, true);
});
