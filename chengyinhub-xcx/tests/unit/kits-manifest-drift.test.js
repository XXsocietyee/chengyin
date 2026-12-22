// L13 / g5 #1:gameplay/kits.json 是唯一 kit 清单。小程序分发器 KIT_TYPES 与角标表 kit-kind.js 漂移就红
// (服务端 KitManifestDriftTest、iOS KitManifestDriftTests 各管各的表)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const MANIFEST = JSON.parse(fs.readFileSync(path.resolve(__dirname,
  '../../../chengyinhub-system/src/main/resources/gameplay/kits.json'), 'utf8'));
const { KIND_OF_TYPE } = require('../../pages/playkit/utils/kit-kind.js');

function kitTypes() {
  const src = fs.readFileSync(path.resolve(__dirname, '../../pages/playkit/components/playkit/index.js'), 'utf8');
  const body = src.match(/const KIT_TYPES = \[([\s\S]*?)\];/)[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  return body.match(/'[^']+'/g).map(s => s.slice(1, -1));
}

test('cy-playkit 分发器 KIT_TYPES == 清单里 dispatcher=true 的 clientType', () => {
  const want = MANIFEST.kits.filter(k => k.dispatcher).map(k => k.clientType).sort();
  assert.deepEqual(kitTypes().slice().sort(), want);
});

test('kit-kind 角标表 == 清单 kind(含 objectcard 别名)', () => {
  const want = {};
  MANIFEST.kits.filter(k => k.clientType).forEach(k => { want[k.clientType] = k.kind; });
  Object.keys(MANIFEST.clientKindAliases || {}).forEach(alias => {
    const entry = MANIFEST.clientKindAliases[alias];
    assert.ok(MANIFEST.kits.some(k => k.key === entry.key), alias + ' 指向的 kit 不在清单里');
    want[alias] = entry.kind;
  });
  const sort = o => Object.keys(o).sort().reduce((a, k) => { a[k] = o[k]; return a; }, {});
  assert.deepEqual(sort(KIND_OF_TYPE), sort(want));
});

test('kind 都登记在清单 kinds 里', () => {
  MANIFEST.kits.filter(k => k.kind).forEach(k => assert.ok(MANIFEST.kinds.includes(k.kind), k.key));
});
