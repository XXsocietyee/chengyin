#!/usr/bin/env node
'use strict';
/**
 * r17-L26 round-2:路线走查的两套测试只在 Main CI(.github/workflows/ci.yml)里跑,route-playthrough.yml 不再重复跑。
 * 这里证明「Main CI 真的会跑到它们,而且不是零条」—— 任何一条不成立就红:
 *   1. 小程序走查 tests/unit/route-playthrough-harness.test.js 在 Main CI 的单测发现清单里(ci/xcx-unit-manifest.js),
 *      且改夹具 / SQL / play 页面时 PR 影响面会选中它(ci/test-impact.js);文件里至少有一条 test(…)。
 *   2. 后端走查 RoutePlaythroughHarnessTest 在 chengyinhub-admin 的 src/test 下、类名以 Test 结尾(surefire 默认收录),
 *      至少一个 @Test / @TestFactory;改夹具时 Main CI 的 backend job 会被触发(paths-filter backend 里有 ci/route-playthrough/**)
 *      并跑到 chengyinhub-admin(ci/test-impact.js backendModules)。
 *   node ci/route-playthrough/check-wiring.js
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const MINI_TEST = 'tests/unit/route-playthrough-harness.test.js';
const JAVA_TEST = 'chengyinhub-admin/src/test/java/com/chengyinhub/business/service/impl/RoutePlaythroughHarnessTest.java';

/** override:{ 仓内相对路径: 替代内容 },给负对照用(把测试文件换成零条、把 ci.yml 过滤删掉) */
function check(root, override) {
  const problems = [];
  const r = (p) => path.join(root, p);
  const read = (p) => (override && override[p] != null ? override[p] : (fs.existsSync(r(p)) ? fs.readFileSync(r(p), 'utf8') : ''));
  // 1. 小程序
  const { discoverUnitTests } = require(r('ci/xcx-unit-manifest.js'));
  const discovered = discoverUnitTests(r('chengyinhub-xcx'));
  if (!discovered.includes(MINI_TEST)) problems.push('Main CI 的小程序单测发现清单里没有 ' + MINI_TEST);
  const miniSrc = read('chengyinhub-xcx/' + MINI_TEST);
  if (!/\btest\(/.test(miniSrc)) problems.push(MINI_TEST + ' 里一条 test(…) 都没有(零条测试不算通过)');
  const { plan } = require(r('ci/test-impact.js'));
  for (const changed of ['ci/route-playthrough/routes.fixture.json', 'sql/applied_20261213_xmas_sale_open.sql', 'chengyinhub-xcx/pages/play/index.wxml']) {
    if (!plan([changed]).tests.includes(MINI_TEST)) problems.push('PR 只改 ' + changed + ' 时 Main CI 不会选中小程序走查');
  }
  // 2. 后端
  const javaSrc = read(JAVA_TEST);
  if (!javaSrc) problems.push('找不到 ' + JAVA_TEST);
  else {
    if (!/class\s+RoutePlaythroughHarnessTest\b/.test(javaSrc)) problems.push(JAVA_TEST + ' 里没有 RoutePlaythroughHarnessTest 类');
    const n = (javaSrc.match(/^\s*@(?:Test|TestFactory)\b/gm) || []).length;
    if (n === 0) problems.push(JAVA_TEST + ' 里一个 @Test / @TestFactory 都没有(零条测试不算通过)');
  }
  const fixturePlan = plan(['ci/route-playthrough/routes.fixture.json']);
  if (!fixturePlan.backendModules.includes('chengyinhub-admin')) problems.push('PR 只改夹具时 Main CI backend 不跑 chengyinhub-admin');
  const ci = read('.github/workflows/ci.yml');
  const backendFilter = (/\n {12}backend:\n([\s\S]*?)\n {12}[a-z]+:\n/.exec(ci) || [])[1] || '';
  if (!/- 'ci\/route-playthrough\/\*\*'/.test(backendFilter)) problems.push('ci.yml changes 的 backend 过滤里没有 ci/route-playthrough/**(只改夹具时 backend job 会 skipped)');
  return { problems, discovered: discovered.length };
}

if (require.main === module) {
  const { problems } = check(ROOT);
  if (problems.length) {
    problems.forEach((p) => console.error('✗ ' + p));
    process.exit(1);
  }
  console.log('路线走查接线:小程序走查与后端走查都由 Main CI 跑到(非零条),本工作流只做夹具一致性');
}
module.exports = { check, MINI_TEST, JAVA_TEST };
