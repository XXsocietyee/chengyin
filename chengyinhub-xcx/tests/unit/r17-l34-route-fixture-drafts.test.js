'use strict';
/**
 * r17-L34 集成 QA:路线走查夹具必须重放集成后的全部「改路线玩法数据」草稿,而不只是 L11 一份。
 * - 重放器新支持的语句形态(会话变量闸门、派生表 JOIN + UNION ALL、JSON_LENGTH)各有一条小用例;
 * - sql/r17/ 里每份草稿要么在夹具来源里,要么在下面的「不重放」名单里写明理由(新草稿忘了登记就红);
 * - L01 的草稿自带「L02 两份已执行」闸门:夹具里它必须排在 L02 之后且真改到行(否则走查看到的是没对齐的内容)。
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');
const { Db, applyFile } = require(path.join(ROOT, 'ci/route-playthrough/sql-replay.js'));
const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'ci/route-playthrough/routes.fixture.json'), 'utf8'));

function db() {
  const d = new Db();
  d.insertRow('t', { id: 1, name: 'a', cfg: '{"xs":[1,2,3],"o":{"k":1,"j":2}}' });
  d.insertRow('t', { id: 2, name: 'b', cfg: '{"xs":[]}' });
  return d;
}

test('重放器:SET @var := (SELECT …) 做闸门,UPDATE … AND @var = 2 按值生效', () => {
  const d = db();
  applyFile(d, "SET @gate := (SELECT COUNT(*) FROM t WHERE id IN (1, 2));\nUPDATE t SET name = 'x' WHERE id = 1 AND @gate = 2;", 'gate-open');
  assert.strictEqual(d.table('t')[0].name, 'x');
  applyFile(d, "SET @gate := (SELECT COUNT(*) FROM t WHERE id = 9);\nUPDATE t SET name = 'y' WHERE id = 2 AND @gate = 2;", 'gate-closed');
  assert.strictEqual(d.table('t')[1].name, 'b', '闸门没开时一行都不改');
  const r = applyFile(d, "UPDATE t SET name = 'z' WHERE id = 2 AND @never_set = 2;", 'unset');
  assert.strictEqual(r.changed, 0, '没 SET 过的会话变量是 NULL');
});

test('重放器:JOIN (SELECT … UNION ALL SELECT …) 派生表与 JSON_LENGTH', () => {
  const d = db();
  applyFile(d, "CREATE TEMPORARY TABLE chk AS SELECT t.id, g.want FROM t JOIN (\n  SELECT 1 AS id, 'w1' AS want\n  UNION ALL SELECT 2 AS id, 'w2' AS want\n) g ON g.id = t.id;", 'derived-join');
  assert.deepStrictEqual(d.table('chk').map((r) => r.want), ['w1', 'w2']);
  applyFile(d, "CREATE TEMPORARY TABLE len AS SELECT id, JSON_LENGTH(cfg, '$.xs') AS n, JSON_LENGTH(cfg, '$.o') AS m FROM t;", 'json-length');
  assert.deepStrictEqual(d.table('len').map((r) => [r.n, r.m]), [[3, 2], [0, null]]);
});

// 不重放的草稿与理由:都不碰站点 / 玩法 / 分支 / 结局,夹具里没有它们改的列。
const NOT_REPLAYED = {
  draft_20261222_r17_l12_finish_grace_guard: 'sys_config',
  draft_20261222_support_feedback_admin_menu: 'sys_menu',
  draft_20261222_daily_question_pool_sample: 'sys_config 样例',
  draft_20261222_play_stuck_monitor_indexes: '索引',
  draft_20261222_r17_l10_corridor_beats: 'journey_story_json.corridorBeats(沿途语音)',
  draft_r17_L31_route_pacing: 'cms_topic 对外时长 / 里程两列',
};

test('夹具来源:sql/r17 里的每份草稿要么被重放,要么写明不重放的理由', () => {
  const replayed = new Set(fixture.sources.map((s) => path.basename(s.file, '.sql')));
  const missing = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'sql/r17'))) {
    if (!f.endsWith('.sql')) continue;
    const base = f.replace(/^\d\d_/, '').replace(/\.sql$/, '');
    if (!replayed.has(base) && !NOT_REPLAYED[base]) missing.push(base);
  }
  assert.deepStrictEqual(missing, [], '这些 r17 草稿既没进路线走查夹具也没写不重放的理由:' + missing.join(', '));
});

test('夹具来源:L01 对齐草稿排在 L02 两份之后,且真改到了行(它自带「L02 已执行」闸门)', () => {
  const files = fixture.sources.map((s) => s.file);
  const at = (n) => files.indexOf(n);
  const l01 = at('sql/draft_r17_content_align.sql');
  assert.ok(l01 > 0, 'L01 草稿不在夹具来源里');
  assert.ok(at('sql/draft_20261222_r17_l02_stopgames_reviewed.sql') >= 0 && at('sql/draft_20261222_r17_l02_stopgames_reviewed.sql') < l01, 'L02 stopgames 必须先于 L01');
  assert.ok(at('sql/draft_20261222_r17_l02_weak5_onsite.sql') >= 0 && at('sql/draft_20261222_r17_l02_weak5_onsite.sql') < l01, 'L02 weak5 必须先于 L01');
  assert.ok(at('sql/draft_r17_l19_content.sql') > l01, 'L19 必须在 L01 之后');
  const src = fixture.sources[l01];
  assert.strictEqual(src.changedRows, 57, 'L01 草稿应改 57 行(闸门没开就是 0 行)');
  for (const s of fixture.sources) assert.ok(!s.rolledBack, s.file + ' 在重放里回滚了:' + s.rolledBack);
});
