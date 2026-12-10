'use strict';
/* mp-i18n-roam:utils/i18n.js 垫片的契约行为(正式实现由 mp-i18n-core 提供,合并时以 core 为准;本测试按契约写,两边都应通过)。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function fresh(env) {
  const store = Object.assign({}, env.store);
  global.wx = {
    getStorageSync: (k) => store[k] || '',
    setStorageSync: (k, v) => { store[k] = v; },
    removeStorageSync: (k) => { delete store[k]; },
    getAppBaseInfo: () => ({ language: env.language })
  };
  const p = path.resolve(__dirname, '../../utils/i18n.js');
  delete require.cache[p];
  return require(p);
}

test('lang():用户选择优先,其次微信语言 zh* → zh,其余 en', () => {
  assert.equal(fresh({ language: 'zh_CN' }).lang(), 'zh');
  assert.equal(fresh({ language: 'en' }).lang(), 'en');
  assert.equal(fresh({ language: 'zh_CN', store: { 'cy.lang': 'en' } }).lang(), 'en');
  assert.equal(fresh({ language: 'en', store: { 'cy.lang': 'zh' } }).lang(), 'zh');
});

test('t():占位、复数、zh 回落', () => {
  const i18n = fresh({ language: 'en' });
  i18n.register('shimTest', { zh: { hi: '你好 {name}', n: '{count} 条', only: '仅中文' }, en: { isEn: true, hi: 'Hi {name}', 'n.one': '{count} record', 'n.other': '{count} records' } });
  assert.equal(i18n.t('shimTest', 'hi', { name: 'A' }), 'Hi A');
  assert.equal(i18n.t('shimTest', 'n', { count: 1 }), '1 record');
  assert.equal(i18n.t('shimTest', 'n', { count: 3 }), '3 records');
  assert.equal(i18n.t('shimTest', 'only'), '仅中文');
  i18n.setLang('zh');
  assert.equal(i18n.t('shimTest', 'n', { count: 3 }), '3 条');
});

test('attach():设置 L,语言切换后重设', () => {
  const i18n = fresh({ language: 'zh_CN' });
  i18n.register('shimTest2', { zh: { a: '甲' }, en: { isEn: true, a: 'A' } });
  const page = { data: {}, setData(p) { Object.assign(this.data, p); } };
  i18n.attach(page, 'shimTest2');
  assert.equal(page.data.L.a, '甲');
  assert.equal(page.data.L.isEn, undefined);
  i18n.setLang('en');
  assert.equal(page.data.L.a, 'A');
  assert.equal(page.data.L.isEn, true);
  page.onUnload();
  i18n.setLang('zh');
  assert.equal(page.data.L.a, 'A', '卸载后不再收到切换');
});

test('fmtMoney 两种语言都用 ¥', () => {
  assert.equal(fresh({ language: 'en' }).fmtMoney(1234), '¥12.34');
  assert.equal(fresh({ language: 'zh_CN' }).fmtMoney(5), '¥0.05');
});
