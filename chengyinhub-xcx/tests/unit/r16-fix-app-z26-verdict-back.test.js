'use strict';
// z26 真机(WebView):判定屏「继续故事」按安卓返回仍没反应,即便判定屏已挂 cy-back-guard(1e9f35ce)。
// 根因:共用登记表「后挂 = 最上层」只按登记先后。判定屏亮起后,玩法状态变化让整页守卫(「回到主题列表？」)
// 或玩法守卫的 show 再变 true,它们后登记、压到判定屏守卫上面 —— 返回落到它们,结果被判定屏盖住 = 看着没反应。
// 修:守卫可带 priority,判定屏守卫 priority=1,晚亮起的普通守卫不再越过它。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const GUARD = path.join(ROOT, 'utils/native-back-guard.js');
const tick = (g) => new Promise((r) => setTimeout(r, g.LEAVE_SETTLE_MS + 20));

function setup() {
  global.getCurrentPages = () => [{}, {}];
  delete require.cache[GUARD];
  const guard = require(GUARD); guard._reset();
  const hits = [];
  const def = (name) => guard.withNativeBackGuard({ properties: { show: { type: Boolean, value: false }, priority: { type: Number, value: 0 } }, data: {} }, () => hits.push(name));
  const mount = (name, priority) => {
    const d = def(name);
    const vm = Object.assign({}, d.methods, { data: Object.assign({}, d.data, { show: false, backGuard: true, priority: priority || 0 }) });
    vm.setData = (p, cb) => { Object.assign(vm.data, p); if (cb) cb(); };
    vm.set = (p) => { Object.assign(vm.data, p); d.observers['show, backGuard'].call(vm, vm.data.show, vm.data.backGuard); };
    d.lifetimes.attached.call(vm);
    return vm;
  };
  return { guard, hits, mount };
}

async function scenario(verdictPriority) {
  const { guard, hits, mount } = setup();
  const kit = mount('kit'), verdict = mount('verdict', verdictPriority), page = mount('leave-confirm');
  kit.set({ show: true }); await tick(guard);
  verdict.set({ show: true }); await tick(guard);
  page.set({ show: true }); await tick(guard);       // 判定屏亮起之后,整页守卫的条件才变 true
  const top = [kit, verdict, page].find((vm) => vm.data._backGuard);
  top._onBackGuardLeave(); await tick(guard);
  guard._reset();
  return hits;
}

test('z26 root cause: without priority a guard that turns on after the verdict takes Back', async () => {
  assert.deepEqual(await scenario(0), ['leave-confirm']);
});

test('z26 fix: verdict guard with priority 1 keeps Back even when later guards turn on', async () => {
  assert.deepEqual(await scenario(1), ['verdict']);
});

test('z26 wiring: cy-back-guard has priority, the play verdict guard uses 1', () => {
  const fs = require('node:fs');
  assert.match(fs.readFileSync(path.join(ROOT, 'components/cy/back-guard/index.js'), 'utf8'), /priority: \{ type: Number, value: 0 \}/);
  assert.match(fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8'), /<cy-back-guard show="\{\{r5Verdict\.show\}\}" priority="\{\{1\}\}" bind:back="closeR5Verdict" \/>/);
});
