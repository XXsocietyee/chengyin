// L13 台词表(作者端):写回 journeyStory 只动 reactive 段;组件只调服务端 /api/topic/reactive/table(检查与发布门同一套)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withReactive, methods } = require('../../pages/publish/fabu/theme-lines-table.js');

const line = text => [{ id: 'a', text }];

test('写回 journeyStory 只动 reactive 段', () => {
  const story = JSON.stringify({ schemaVersion: 1, call: { npcId: 7, opener: '开场' }, ending: { endings: [{ code: 'a', title: 'A', fallback: true }] } });
  const reactive = { version: 1, rules: [{ id: 'f', concept: 'ARRIVE', channel: 'npc', lines: line('到了') }] };
  const next = JSON.parse(withReactive(story, reactive));
  assert.deepEqual(next.call, { npcId: 7, opener: '开场' });
  assert.deepEqual(next.ending, JSON.parse(story).ending);
  assert.deepEqual(next.reactive, reactive);
  assert.deepEqual(JSON.parse(withReactive(JSON.stringify(next), { rules: [] })), JSON.parse(story), '清空规则去掉整段');
  assert.equal(withReactive('', { rules: [] }), '');
  assert.deepEqual(JSON.parse(withReactive('', reactive)), { schemaVersion: 1, reactive });
});

test('只读(白名单代管)不写回', () => {
  let set = null;
  const page = { data: { editScope: 'WHITELIST', formData: { journeyStory: '' } }, setData(v) { set = v; } };
  methods.onLinesTableChange.call(page, { detail: { reactive: { rules: [{ id: 'x' }] } } });
  assert.equal(set, null);
  page.data.editScope = '';
  methods.onLinesTableChange.call(page, { detail: { reactive: { rules: [{ id: 'x', lines: line('a') }] } } });
  assert.ok(JSON.parse(set['formData.journeyStory']).reactive);
});

test('组件只调真实存在的服务端台词表接口,不在客户端判检查', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../../pages/publishkit/components/lines-table/index.js'), 'utf8');
  assert.match(src, /url: '\/api\/topic\/reactive\/table', method: 'POST'/);
  const controller = fs.readFileSync(path.resolve(__dirname,
    '../../../chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiTopicReactiveController.java'), 'utf8');
  assert.match(controller, /@RequestMapping\("\/api\/topic\/reactive"\)/);
  assert.match(controller, /@PostMapping\("\/table"\)/);
  const fabu = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../pages/publish/fabu/index.json'), 'utf8'));
  assert.equal(fabu.usingComponents['lines-table'], '/pages/publishkit/components/lines-table/index');
  assert.equal(fabu.componentPlaceholder['lines-table'], 'view', '跨分包组件要有占位');
});

test('L13 自检:读不懂的剧情配置原样保留,台词表绝不拿空壳覆盖(D5)', () => {
  const { withReactive } = require('../../pages/publish/fabu/theme-lines-table.js')
  const rules = { rules: [{ id: 'r1' }] }
  assert.equal(withReactive('{"stages": [', rules), '{"stages": [')
  assert.equal(withReactive('[1,2]', rules), '[1,2]')
  const merged = JSON.parse(withReactive('{"schemaVersion":1,"ending":{"text":"原文"}}', rules))
  assert.equal(merged.ending.text, '原文')
  assert.deepEqual(merged.reactive.rules, rules.rules)
  assert.equal(JSON.parse(withReactive('', rules)).reactive.version, 1)
})
