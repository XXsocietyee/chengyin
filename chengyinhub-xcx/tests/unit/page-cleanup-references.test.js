'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// gate-route-provenance:清理审计只把真实导航消费者传入的路由算作引用;仅被提到(常量、说明、闲置 data-url)只进 mentions。
test('page cleanup audit counts only navigation consumers as references; idle mentions stay mentions', () => {
  const root = path.resolve(__dirname, '../..');
  const { navigationEntries, runtimeSources } = require('../tools/nav-route-provenance');
  const audit = JSON.parse(execFileSync(process.execPath, [path.join(root, 'tests/tools/audit-page-cleanup.js')], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
  const consumers = new Set(navigationEntries(runtimeSources(root)).map(entry => 'chengyinhub-xcx/' + entry.rel + ':' + entry.line + '#/' + entry.route.slice(1)));
  for (const row of audit.rows) {
    for (const reference of row.references) {
      assert.ok(consumers.has(reference + '#/' + row.page) || reference.startsWith('chengyinhub-xcx/utils/scene-registry.js:'),
        `${row.page} 的引用 ${reference} 不是真实导航消费者`);
    }
  }
  // 负控:协议页只在 danger-confirm 等处被字面量提到(无导航调用),必须仍是零引用
  const agreement = audit.rows.find(row => row.page === 'pages/agreement/index');
  assert.ok(agreement.mentions.length > 0, '负控前提:协议页确有闲置提及');
  assert.deepEqual(agreement.references, []);
  const unreferenced = audit.rows.filter(row => !row.references.length).map(row => row.page);
  assert.ok(unreferenced.includes('pages/merchant/profile/index'));
});
