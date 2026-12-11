'use strict';
/* 守卫 sweep-1211:玩法组件(pages/playkit)的列表属性全部 type: null + 读的地方过 toList。
 * 起因:lead 在 master 上跑守卫,cy-playkit-barter[goals] / [offers] 规则 4 报「开着、kit 里非空、组件属性是 []」——
 * 游玩页按点路径改 playKit.kit.*(story-kit-card.js 'playKit.kit.position'、playkit-r5-segments.js 'playKit.kit.uploaded' …),
 * 分发器按 {{kit.x}} 往下传的 Array 型属性被重置成 [],与 #298 / #314 同一个机制。
 *
 * 行为测试:每个玩法用生产构造器出的 kit(scripts/_shot_states.js kitFor,与 DevTools harness 同一份),按分发器
 * pages/playkit/components/playkit/index.wxml 的真实绑定 {{kit.x}} 喂给组件,跑组件自己的 observers;
 * 同一份数据以 [..] 和 {0:..} 各喂一次,组件算出来的渲染数据必须一样,而且确实出了行。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const guard = require('../../scripts/_shot_guard.js');
const harness = require('../../scripts/_shot_states.js');
const { toList } = require('../../pages/playkit/utils/kit-list.js');

/* ---------- 分发器绑定:标签 → { 组件路径, kit.type 条件, 属性 ← 表达式 } ---------- */
const DISPATCH = path.join(ROOT, 'pages/playkit/components/playkit/index');
const using = JSON.parse(fs.readFileSync(DISPATCH + '.json', 'utf8')).usingComponents;
const hosts = guard.parseWxml(fs.readFileSync(DISPATCH + '.wxml', 'utf8'), DISPATCH + '.wxml')
  .filter((n) => using[n.tag] && /playkit-/.test(using[n.tag]))
  .map((n) => {
    const cond = String(n.attrs['wx:if'] || n.attrs['wx:elif'] || '');
    const types = (cond.match(/kit\.type === '([^']+)'/g) || []).map((x) => x.replace(/kit\.type === '|'/g, ''));
    const binds = {};
    Object.keys(n.attrs).forEach((a) => { if (!/^(wx:|bind|catch|class|id|style|slot)/.test(a)) binds[a.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = n.attrs[a]; });
    return { tag: n.tag, base: path.join(path.dirname(DISPATCH), using[n.tag].startsWith('/') ? path.relative(path.dirname(DISPATCH), path.join(ROOT, using[n.tag].slice(1))) : using[n.tag]), types, binds };
  });

/** 列表属性 = 缺省值是 [] 的属性(不看 type:改动前是 type: Array,测试里再断言它现在是 null) */
function listProps(base) {
  const def = load(base);
  return Object.keys(def.properties || {}).filter((k) => { const p = def.properties[k]; return p && typeof p === 'object' && (p.type === null || p.type === Array) && Array.isArray(p.value); });
}

/* ---------- 最小运行环境 ---------- */
const noopProxy = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : noopProxy()), apply: () => noopProxy() });
function withGlobals(fn) {
  const saved = { Component: global.Component, Behavior: global.Behavior, getApp: global.getApp, getCurrentPages: global.getCurrentPages, wx: global.wx, setTimeout: global.setTimeout, setInterval: global.setInterval, requestAnimationFrame: global.requestAnimationFrame };
  let seed = 7;
  const rnd = Math.random;
  Math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  global.Behavior = (b) => b;
  global.getApp = () => ({ globalData: {} });
  global.getCurrentPages = () => [];
  global.wx = new Proxy({}, { get: (t, k) => {
    if (k === 'getWindowInfo' || k === 'getSystemInfoSync') return () => ({ windowWidth: 390, windowHeight: 844, screenWidth: 390, screenHeight: 844, pixelRatio: 2, statusBarHeight: 47, safeArea: { bottom: 810, top: 47 } });
    if (k === 'getStorageSync') return () => '';
    return noopProxy();
  } });
  global.setTimeout = () => 0;   // 动效计时器不跑:只比同步算出来的渲染数据
  global.setInterval = () => 0;
  global.requestAnimationFrame = () => 0;
  try { return fn(); } finally { Object.assign(global, saved); Math.random = rnd; }
}
function load(base) {
  let def = null;
  return withGlobals(() => {
    global.Component = (d) => { def = d; };
    delete require.cache[require.resolve(base + '.js')];
    require(base + '.js');
    return def;
  });
}
function instance(def) {
  const inst = Object.assign({ data: {}, is: 'test' }, def.methods || {});
  (def.behaviors || []).forEach((b) => { if (b && b.methods) Object.keys(b.methods).forEach((k) => { if (!inst[k]) inst[k] = b.methods[k]; }); if (b && b.data) Object.assign(inst.data, JSON.parse(JSON.stringify(b.data))); });
  const props = def.properties || {};
  Object.keys(props).forEach((k) => { const p = props[k]; inst.data[k] = p && typeof p === 'object' && 'value' in p ? JSON.parse(JSON.stringify(p.value === undefined ? null : p.value)) : undefined; });
  Object.assign(inst.data, JSON.parse(JSON.stringify(def.data || {})));
  inst.properties = inst.data;
  const obs = def.observers || {};
  let depth = 0;
  inst.setData = function (patch, cb) {
    const keys = Object.keys(patch);
    // 与运行时一样:type: Array 的属性收到非数组({0:..}、父对象点路径更新后的形状)被重置成 []
    keys.forEach((k) => { if (k.indexOf('.') < 0 && k.indexOf('[') < 0) this.data[k] = props[k] && props[k].type === Array && !Array.isArray(patch[k]) ? [] : patch[k]; });
    if (++depth < 25) {
      keys.forEach((k) => { const p = props[k]; if (p && typeof p.observer === 'function') p.observer.call(this, this.data[k]); });
      Object.keys(obs).forEach((spec) => {
        const fields = spec.split(',').map((x) => x.trim());
        if (fields.some((f) => keys.indexOf(f) >= 0)) obs[spec].apply(this, fields.map((f) => this.data[f]));
      });
    }
    depth--;
    if (typeof cb === 'function') cb();
  };
  ['triggerEvent', 'createSelectorQuery', 'selectComponent', 'selectAllComponents', 'createIntersectionObserver', 'animate', 'clearAnimation', 'getRelationNodes', 'selectOwnerComponent']
    .forEach((k) => { inst[k] = () => noopProxy(); });
  return inst;
}
const like = (v) => (Array.isArray(v) ? Object.assign({}, v) : v);

/** 一个玩法:按分发器绑定把 kit 摊成组件属性,listAsLike 时把列表属性换成 {0:..};返回组件 data(不含输入属性本身) */
function run(host, kit, lists, listAsLike) {
  const def = load(host.base);
  return withGlobals(() => {
    const inst = instance(def);
    (def.lifetimes && def.lifetimes.attached ? [def.lifetimes.attached] : def.attached ? [def.attached] : []).forEach((f) => { try { f.call(inst); } catch (e) { /* 生命周期里的场地测量在这里没有 */ } });
    const patch = {};
    Object.keys(host.binds).forEach((p) => {
      const raw = String(host.binds[p]);
      let v;
      const m = /^\{\{\s*kit\.([\w$]+)\s*\}\}$/.exec(raw);
      if (m) v = kit[m[1]];
      else if (/^\{\{\s*show\s*\}\}$/.test(raw)) v = true;
      else if (/^\{\{\s*inline\s*\}\}$/.test(raw)) v = false;
      else return;
      if (v === undefined) return;
      v = JSON.parse(JSON.stringify(v));
      patch[p] = listAsLike && lists.indexOf(p) >= 0 ? like(v) : v;
    });
    if (!Object.prototype.hasOwnProperty.call(patch, 'show') && def.properties && def.properties.show) patch.show = true;
    inst.setData(patch);
    const out = {};
    Object.keys(inst.data).forEach((k) => { out[k] = lists.indexOf(k) >= 0 ? toList(inst.data[k]) : inst.data[k]; });   // 列表属性本身按 toList 比:WXML 直接读的已写回成数组,只在 JS 里读的保持原样
    return { data: JSON.parse(JSON.stringify(out)), patch };
  });
}

const hasRows = (data) => Object.keys(data).some((k) => { const v = data[k]; return (Array.isArray(v) && v.length > 0) || (v && typeof v === 'object' && Object.values(v).some((x) => Array.isArray(x) && x.length > 0)); });

/* 每个有列表属性的玩法组件挑一个能出 kit 的玩法键 */
const byTag = {};
for (const key of harness.GAME_KEYS) {
  let kit;
  try { kit = harness.kitFor(key); } catch (e) { continue; }
  const host = hosts.find((h) => h.types.indexOf(kit.type) >= 0);
  if (!host || byTag[host.tag]) continue;
  const lists = listProps(host.base);
  if (!lists.length) continue;
  if (!lists.some((p) => { const b = host.binds[p]; const m = /^\{\{\s*kit\.([\w$]+)\s*\}\}$/.exec(String(b || '')); return m && Array.isArray(kit[m[1]]) && kit[m[1]].length; })) continue;
  byTag[host.tag] = { key, kit, host, lists };
}

test('覆盖:分发器里每个带列表属性的玩法组件都有一份生产 kit 能喂出非空列表', () => {
  const withLists = hosts.filter((h) => listProps(h.base).length).map((h) => h.tag);
  const covered = Object.keys(byTag);
  const missing = withLists.filter((t) => covered.indexOf(t) < 0);
  // 这几个组件的生产 kit 不带非空列表(列表是回执 / 作者可选),下面单独用最小数据测
  assert.deepEqual(missing.filter((t) => EXTRA.map((e) => e.tag).indexOf(t) < 0), [], 'no production kit and no minimal data for: ' + missing.join(', '));
  assert.ok(covered.length >= 15, 'covered ' + covered.length + ': ' + covered.join(', '));
});

for (const tag of Object.keys(byTag)) {
  const { key, kit, host, lists } = byTag[tag];
  test(tag + '(' + key + '):' + lists.join(' / ') + ' 以 [..] 与 {0:..} 进来,渲染数据一样且出了行', () => {
    const def = load(host.base);
    lists.forEach((p) => assert.equal(def.properties[p].type, null, p + ' 仍是 type: Array'));
    const a = run(host, kit, lists, false);
    const b = run(host, kit, lists, true);
    assert.ok(lists.some((p) => b.patch[p] && !Array.isArray(b.patch[p]) && typeof b.patch[p] === 'object'), '确实喂了 {0:..}');
    assert.deepEqual(b.data, a.data);
    assert.ok(hasRows(a.data), 'rendered no rows: ' + Object.keys(a.data).join(','));
  });
}

/* 生产 kit 里这些列表是空的(回执 / 服务端揭晓才有):照组件注释给最小数据,同样 [..] 与 {0:..} 各跑一次 */
const EXTRA = [
  { tag: 'cy-playkit-note', props: { show: true, presets: ['路过', '想起你'], previous: [{ text: '上次写的', at: 1 }] }, out: (d) => [d.presetCount, d.prevCount, d.presetList, d.prevList] },
  { tag: 'cy-playkit-album', props: { show: true, images: ['1.jpg', '2.jpg', '3.jpg'] }, out: (d) => [d.count] },
  { tag: 'cy-playkit-dailysign', props: { show: true, lines: ['宜出门', '忌回头'] }, out: (d) => [d.noLine, d.lineList] },
  { tag: 'cy-playkit-random', props: { show: true, drawCount: 1, cards: [{ id: 'a', title: '向左走' }, { id: 'b', title: '向右走' }, { id: 'c', title: '原地等' }] }, out: (d) => Object.keys(d).filter((k) => Array.isArray(d[k]) && k !== 'cards').map((k) => [k, d[k]]) },
  { tag: 'cy-playkit-compare', props: { show: true, attempts: 1, lastMarked: ['l1'] }, out: (d) => Object.keys(d).filter((k) => Array.isArray(d[k]) && k !== 'lastMarked').map((k) => [k, d[k]]) },
  { tag: 'cy-playkit-qa', props: { show: true, finished: true, multi: true, reveal: true, options: [{ id: 'o1', text: '甲' }, { id: 'o2', text: '乙' }], answerIds: ['o1'], lastOptionIds: ['o1', 'o2'], feedbackImages: ['f.jpg'] },
    out: (d) => Object.keys(d).filter((k) => Array.isArray(d[k]) && ['options', 'answerIds', 'lastOptionIds', 'feedbackImages', 'rules'].indexOf(k) < 0).map((k) => [k, d[k]]) },
];
for (const e of EXTRA) {
  test(e.tag + '(最小数据):[..] 与 {0:..} 进来,组件算出来的一样', () => {
    const host = hosts.find((h) => h.tag === e.tag);
    assert.ok(host, e.tag + ' 不在分发器里');
    const lists = listProps(host.base);
    const def = load(host.base);
    lists.forEach((p) => assert.equal(def.properties[p].type, null, p + ' 仍是 type: Array'));
    const go = (asLike) => withGlobals(() => {
      const inst = instance(def);
      const patch = {};
      Object.keys(e.props).forEach((k) => { patch[k] = asLike && lists.indexOf(k) >= 0 ? like(e.props[k]) : e.props[k]; });
      inst.setData(patch);
      return JSON.parse(JSON.stringify(inst.data));
    });
    const a = go(false);
    const b = go(true);
    assert.deepEqual(JSON.parse(JSON.stringify(e.out(b))), JSON.parse(JSON.stringify(e.out(a))));
  });
}

test('cy-spin-card[frames]:拍照取景层按 {{card.frames}} 传入,type:null,{0:..} 也能逐帧取图', () => {
  const base = path.join(ROOT, 'pages/playkit/components/cy/spin-card/index');
  const def = load(base);
  assert.equal(def.properties.frames.type, null);
  const go = (frames) => withGlobals(() => { const inst = instance(def); inst.setData({ frames }); return JSON.parse(JSON.stringify(inst.data)); });
  const a = go(['a.jpg', 'b.jpg', 'c.jpg']);
  const b = go({ 0: 'a.jpg', 1: 'b.jpg', 2: 'c.jpg' });
  delete a.frames; delete b.frames;
  assert.deepEqual(b, a);
});

test('pages/playkit 里没有 type: Array 的组件属性了(静态,守卫规则 5 的 array-prop-kit-path 同一条)', () => {
  const f = guard.staticArrayPropScan(ROOT).filter((x) => /pages\/playkit\//.test(x.component));
  assert.deepEqual(f.map((x) => x.file + ':' + x.line + ' ' + x.tag + '[' + x.prop + '] ' + x.expr), []);
});
