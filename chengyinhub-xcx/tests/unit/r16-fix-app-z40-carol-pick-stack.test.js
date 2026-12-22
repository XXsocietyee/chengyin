'use strict';
// 真机 z40 Skyline 颂歌深圳(device Q85b):「下一棵树」打开站点列表底部卡(proto-sheets rewards)时,拾得卡「拾得 4/6 · 小丁姆的拐杖」弹在它上面;
// 放进背包 ×2、× 都没反应(底部卡托层 z 330 吃掉点按;Skyline z-index 只在兄弟间生效),Back 只关了底下的卡。
// 修:页面开着底部卡 / 弹层时拾得卡算 busy —— 先收着,关了再弹同一张。
// (原先另加的 root-portal 在 z46 iPhone Skyline 上让拾得卡整张点不动,已撤回。)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const XCX = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(XCX, f), 'utf8');

function loadPick() {
  let def;
  const prev = global.Component;
  global.Component = (d) => { def = d; };
  try {
    delete require.cache[require.resolve('../../pages/playkit/components/carol-pick/index.js')];
    require('../../pages/playkit/components/carol-pick/index.js');
  } finally { if (prev) global.Component = prev; else delete global.Component; }
  return def;
}
function instance(def, data) {
  const c = Object.assign({}, def.methods, { data: Object.assign(JSON.parse(JSON.stringify(def.data)), data), events: [] });
  c.setData = (p) => Object.assign(c.data, p);
  c.triggerEvent = (n, d) => c.events.push([n, d]);
  return c;
}

test('页面:站点列表 / 各站奖励 / 寻树卡等底部卡开着时,拾得卡算 busy', () => {
  const tag = read('pages/play/index.wxml').match(/<cy-carol-pick[^>]*>/)[0];
  const busy = tag.match(/busy="\{\{([^}]*)\}\}"/)[1].split('||').map((s) => s.trim());
  ['pSheet', 'journeyRewards.show', 'carolTreesShow', 'evidence.show', 'clueDrawer.show', 'casebook.show', 'cast.bill.show', 'sessionToolsOpen', 'mapPopup.show']
    .forEach((k) => assert.ok(busy.indexOf(k) >= 0, '缺 ' + k));
});

test('busy 时到期的拾得卡不弹,busy 解除后弹同一张', () => {
  const def = loadPick();
  const item = { id: 'cane', name: '小丁姆的拐杖', line: '…', kind: 'item' };
  const c = instance(def, { busy: true });
  c._res = { found: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'cane' }], items: [item] };
  c._ready = item;
  c._next();
  assert.equal(c.data.show, false, '底部卡开着:不弹');
  c.data.busy = false;
  def.observers.busy.call(c, false);
  assert.equal(c.data.show, true);
  assert.equal(c.data.cur.id, 'cane');
  assert.equal(c.data.kicker, '拾得 · 4 / 6');
});

test('拾得卡开着时页面变忙:先收起,忙完再弹同一张', () => {
  const def = loadPick();
  const item = { id: 'cane', name: '小丁姆的拐杖', line: '…', kind: 'item' };
  const c = instance(def, { show: true, cur: item, busy: false });
  c._res = { found: [{ id: 'cane' }], items: [item] };
  def.observers.busy.call(c, true);
  assert.equal(c.data.show, false);
  assert.equal(c._ready.id, 'cane');
  c.data.busy = false;
  def.observers.busy.call(c, false);
  assert.equal(c.data.show, true);
});

test('拾得卡不用 root-portal(z46 iPhone Skyline 加了之后整张卡点不动),留在页面原位;叠层由 busy 挡', () => {
  const wxml = read('pages/playkit/components/carol-pick/index.wxml');
  assert.doesNotMatch(wxml, /root-portal/);
  assert.match(wxml, /^<proto-pop wx:if="\{\{cur\}\}"/m);
  const def = loadPick();
  assert.equal(def.lifetimes.attached, undefined);
});
