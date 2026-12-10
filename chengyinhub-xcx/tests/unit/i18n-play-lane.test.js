'use strict';
// Lane mp-i18n-play (docs/cloud-1209/mp-i18n-contract.md): play-side dictionaries are complete and every
// key the pages use exists; the Chinese view of the wired sources is the Chinese copy players saw before.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { zhSource, loadDict } = require('../helpers/i18n-zh-source.js');

const XCX = path.resolve(__dirname, '../..');
const ROOTS = ['pages/play', 'pages/playkit', 'pages/publishkit', 'pages/topic', 'pages/activity', 'pages/publish',
  'subpackageJourney', 'subpackagePass', 'subpackageP3'];
const HAN = /[一-鿿]/;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(path.join(XCX, dir), { withFileTypes: true })) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) walk(rel, out); else out.push(rel);
  }
  return out;
}

// Evaluate a dictionary module with a stub runtime: returns { ns, zh, en, asyncEn } without touching shared state.
function readDict(rel) {
  const abs = path.join(XCX, rel);
  const seen = {};
  const req = (id) => {
    if (/utils\/i18n(\.js)?$/.test(id)) return { lang: () => 'en', register: (ns, d) => { seen.ns = ns; seen.zh = d.zh; seen.en = d.en; } };
    throw new Error('dictionary may only require the i18n runtime: ' + id);
  };
  req.async = (id) => { seen.asyncEn = path.relative(XCX, path.resolve(path.dirname(abs), id)); return new Promise(() => {}); };
  const mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(abs, 'utf8'), { require: req, module: mod, exports: mod.exports }, { filename: abs });
  seen.exported = mod.exports;
  return seen;
}

const files = ROOTS.flatMap((r) => walk(r));
const dicts = files.filter((f) => /\/i18n\/[\w-]+\.js$/.test(f) && !/-en\.js$/.test(f));

test('each play-side package registers its dictionaries inside its own package', () => {
  assert.ok(dicts.length >= 10, dicts.join(','));
  for (const rel of dicts) {
    const d = readDict(rel);
    assert.equal(d.exported, d.ns, rel + ' exports its namespace');
    assert.ok(Object.keys(d.zh).length > 0, rel);
  }
});

test('English covers every key, carries no Chinese, and keeps {placeholders}', () => {
  for (const rel of dicts) {
    const d = readDict(rel);
    let en = d.en;
    if (d.asyncEn) {
      assert.ok(fs.existsSync(path.join(XCX, d.asyncEn)), rel + ' async English table exists');
      en = require(path.join(XCX, d.asyncEn));
    }
    assert.deepEqual(Object.keys(en).sort(), Object.keys(d.zh).sort(), rel + ' zh/en keys');
    for (const [k, v] of Object.entries(en)) {
      assert.ok(!HAN.test(v), `${rel} en.${k} still Chinese: ${v}`);
      const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
      assert.equal(ph(v), ph(d.zh[k]), `${rel} en.${k} placeholders`);
    }
  }
});

test('every L.key in WXML and t(I18N_NS, key) in JS exists in the dictionary the file uses', () => {
  for (const rel of files.filter((f) => /\.(wxml|js)$/.test(f) && !f.includes('/i18n/'))) {
    const src = fs.readFileSync(path.join(XCX, rel), 'utf8');
    const used = rel.endsWith('.wxml')
      ? [...src.matchAll(/\{\{[\s\S]*?\}\}/g)].flatMap((m) => [...m[0].matchAll(/\bL\.(\w+)/g)].map((x) => x[1]))
      : [...src.matchAll(/\bt\(I18N_NS, '(\w+)'/g)].map((x) => x[1]);
    if (!used.length) continue;
    const dict = loadDict(path.join(XCX, rel));
    assert.ok(dict, rel + ' has a dictionary');
    for (const k of used) assert.ok(Object.prototype.hasOwnProperty.call(dict, k), `${rel} uses missing key ${k}`);
    assert.doesNotThrow(() => zhSource(rel), rel);
  }
});

test('pages/components that render L attach the dictionary', () => {
  for (const rel of files.filter((f) => f.endsWith('.wxml'))) {
    if (!/\{\{[^}]*\bL\./.test(fs.readFileSync(path.join(XCX, rel), 'utf8'))) continue;
    const js = rel.replace(/\.wxml$/, '.js');
    if (!fs.existsSync(path.join(XCX, js))) continue; // <include> fragment: rendered with its host page's data
    const src = fs.readFileSync(path.join(XCX, js), 'utf8');
    assert.match(src, /attach\(this, I18N_NS\)/, js);
    // a second `lifetimes:` key would silently drop one of them (the later wins) — L would never be set
    assert.ok((src.match(/^\s*lifetimes\s*:/gm) || []).length <= 1, js + ' has one lifetimes block');
  }
});

test('copied components keep identical dictionaries in every package', () => {
  for (const name of ['theme-records.js', 'spin-card.js']) {
    const copies = dicts.filter((d) => d.endsWith('/i18n/' + name)).map((d) => JSON.parse(JSON.stringify(readDict(d))));
    assert.ok(copies.length >= 2, name);
    for (const c of copies.slice(1)) assert.deepEqual(c, copies[0], name);
  }
});

test('runtime: Chinese by default, English on request, register() again refreshes attached pages', () => {
  const store = {};
  const ctx = { wx: { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = v; }, getAppBaseInfo: () => ({ language: 'zh_CN' }) } };
  const mod = { exports: {} };
  const file = path.join(XCX, 'utils/i18n.js');
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), Object.assign(ctx, { module: mod, exports: mod.exports }), { filename: file });
  const i18n = mod.exports;
  assert.equal(i18n.lang(), 'zh');
  i18n.register('demo', { zh: { hi: '你好，{name}', n: '{count} 张' }, en: {} });
  const page = { data: {}, setData(p) { Object.assign(this.data, p); } };
  i18n.attach(page, 'demo');
  assert.equal(page.data.L.hi, '你好，{name}');
  i18n.setLang('en');
  assert.equal(store['cy.lang'], 'en');
  assert.equal(page.data.L.hi, '你好，{name}', 'missing English falls back to Chinese');
  i18n.register('demo', { zh: { hi: '你好，{name}', n: '{count} 张' }, en: { hi: 'Hi, {name}', 'n.one': '{count} card', 'n.other': '{count} cards' } });
  assert.equal(page.data.L.hi, 'Hi, {name}');
  assert.equal(i18n.t('demo', 'hi', { name: 'Ada' }), 'Hi, Ada');
  assert.equal(i18n.t('demo', 'n', { count: 1 }), '1 card');
  assert.equal(i18n.t('demo', 'n', { count: 3 }), '3 cards');
  page.onUnload();
  i18n.setLang('zh');
  assert.equal(page.data.L.hi, 'Hi, {name}', 'unloaded pages stop listening');
});
