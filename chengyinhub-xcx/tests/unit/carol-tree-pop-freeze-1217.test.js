'use strict';
// 2026-12-17 owner (real iPhone): the Shanghai「寻找 5 棵神秘圣诞树」pop opened at chapter start and the whole page stopped
// responding (buttons pressed visually, no handler ran; narration kept playing). The simulator could not reproduce it.
// The pop swapped the page's native back guard (page-container) for its own in the same frame the chapter opened.
// Fix: carol pops never mount their own page-container (the page guard stays), and the automatic tree pop waits for
// the chapter to settle. Also: the ticket-wallet opening film has no pause button (owner 12-17).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('proto-pop lets a host turn its back guard off', () => {
  assert.match(read('components/proto-pop/index.js'), /backGuard:\s*\{\s*type:\s*Boolean,\s*value:\s*true\s*\}/);
  assert.match(read('components/proto-pop/index.wxml'), /<cy-back-guard show="\{\{show\}\}" back-guard="\{\{backGuard\}\}"/);
});

test('carol tree pop and pick card do not swap the page back guard', () => {
  assert.match(read('pages/playkit/components/carol-trees/index.wxml'), /<proto-pop[^>]*show="\{\{popOn\}\}" back-guard="\{\{false\}\}"/);
  assert.match(read('pages/playkit/components/carol-pick/index.wxml'), /<proto-pop[^>]*back-guard="\{\{false\}\}"/);
  const guard = read('pages/play/index.wxml').split('\n').find((l) => l.startsWith('<cy-back-guard show="{{chapterFull'));
  assert.ok(guard, 'page back guard line exists');
  assert.ok(!/carolTreesShow/.test(guard), 'page guard stays on while the tree pop is open');
});

test('automatic tree pop waits for the chapter to settle; later opens are immediate', async () => {
  const src = read('pages/playkit/components/carol-trees/index.js');
  let def;
  const sandbox = { Component: (d) => { def = d; }, require: (p) => {
    if (/toast/.test(p)) return Object.assign(() => {}, { success() {} });
    if (/motion/.test(p)) return { haptic() {} };
    return { req: () => Promise.resolve({}) };
  }, wx: { getStorageSync: () => ({}), setStorageSync() {}, request() {} }, setTimeout, clearTimeout, console };
  new Function(...Object.keys(sandbox), src)(...Object.values(sandbox));
  const vm = { data: Object.assign({}, def.data, { show: false, inline: false, reducedMotion: true, topicId: '9920001', city: 'sh' }),
    setData(o) { Object.assign(this.data, o); }, triggerEvent() {} };
  Object.assign(vm, def.methods);
  vm.data.show = true; def.observers.show.call(vm, true);
  assert.strictEqual(vm.data.popOn, false, 'not shown in the same frame');
  await new Promise((r) => setTimeout(r, 1300));
  assert.strictEqual(vm.data.popOn, true);
  vm.data.show = false; def.observers.show.call(vm, false);
  assert.strictEqual(vm.data.popOn, false);
  vm.data.show = true; def.observers.show.call(vm, true);
  await new Promise((r) => setTimeout(r, 30));
  assert.strictEqual(vm.data.popOn, true, 'manual reopen is immediate');
  def.lifetimes.detached.call(vm);
});

test('ticket wallet opening film has no pause button', () => {
  const w = read('subpackageMember/signup/index.wxml');
  assert.ok(!/bindtap="toggleCarol"/.test(w) && !/暂停/.test(w), 'no pause / resume control');
});
