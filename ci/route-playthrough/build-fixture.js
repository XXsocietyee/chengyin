#!/usr/bin/env node
'use strict';
/**
 * r17-L26 路线走查夹具:把每条城市路线和圣诞颂歌路线从 sql/ 的种子与迁移重放出来,写成三端共用的一份 JSON。
 *
 *   node ci/route-playthrough/build-fixture.js          重新生成 ci/route-playthrough/routes.fixture.json
 *   node ci/route-playthrough/build-fixture.js --check  夹具与 SQL 不一致就失败(CI 用:改了种子 / 迁移忘了重生成)
 *   node ci/route-playthrough/build-fixture.js --app-out <chein-app>/Tests/Fixtures/RoutePlaythrough/routes.app.json
 *       同时写一份给 chein-app 的精简版(只留章节块流与站点顺序;带主夹具的 sha256,两边对得上)
 *
 * 来源与顺序(与线上执行顺序一致,见 ci/migration_ledger.py 与各文件头注释):
 *   1. 20 条城市路线的线上导出 docs/handoff/official-20-topics-snapshot.json(12-04 大改之后的生产快照,
 *      仓里没有这些路线的 INSERT,只有 UPDATE)作为底;
 *   2. 之后按日期重放 sql/ 与 chengyinhub-admin/sql/ 里碰到路线拓扑的文件(见 SOURCES)。
 * 夹具只留走查需要的东西:章节块流的结构(正文统一替换成占位「·」,D5 不动剧情文字,也不在这里复制一份)、
 * 站点顺序 / 章节 / 坐标 / 玩法配置、结局配置。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Db, applyFile } = require('./sql-replay');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, 'routes.fixture.json');
const SNAPSHOT = 'docs/handoff/official-20-topics-snapshot.json';

const sorted = (dir, filter) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.sql') && (!filter || filter(f))).sort().map((f) => dir + '/' + f);
/** 颂歌迁移:按 ci/migration-dependencies.json 的依赖拓扑排序(同一天的文件字母序不是执行序),无依赖时按该表登记顺序 */
const adminXmas = () => {
  const files = sorted('chengyinhub-admin/sql', (f) => /^migration_2026121[4-9]_xmas|^migration_202612[2-3]\d_xmas/.test(f));
  const deps = JSON.parse(fs.readFileSync(path.join(ROOT, 'ci/migration-dependencies.json'), 'utf8')).dependencies;
  const order = Object.keys(deps);
  const keyOf = (f) => path.basename(f, '.sql').replace(/^migration_/, '');
  const pending = new Map(files.map((f) => [keyOf(f), f]));
  for (const k of pending.keys()) if (!(k in deps)) throw new Error('ci/migration-dependencies.json 没登记 ' + k);
  const out = [];
  while (pending.size) {
    const ready = [...pending.keys()].filter((k) => (deps[k] || []).every((d) => !pending.has(d)))
      .sort((x, y) => order.indexOf(x) - order.indexOf(y));
    if (!ready.length) throw new Error('迁移依赖成环:' + [...pending.keys()].join(', '));
    out.push(pending.get(ready[0])); pending.delete(ready[0]);
  }
  return out;
};
function dateOf(f) { const m = /(2026\d{4})/.exec(f); return m ? m[1] : '00000000'; }

/**
 * 有序来源:**只重放已经在线上执行过的 SQL**(r17-L26 round-2)。走查的是玩家手机上真的会拿到的路线;
 * 没执行的草稿(含 r17 各 lane 新写的,例如 L11 终局汇总谜题)不进夹具 —— 草稿上线那天连同执行记录一起改名 / 登记,
 * 夹具 --check 当场变红,按提示重生成,新数据就在那一刻被走查。
 *
 * 「已执行」只认三种,见 appliedReason():
 *   1. 文件名 applied_*,或在 *-applied/ 目录里(执行记录);
 *   2. chengyinhub-admin/sql/migration_*.sql(发布台账托管,部署时由 runner 执行,见 ci/migration_ledger.py);
 *   3. APPLIED_BY_EVIDENCE 里逐份登记、写明线上证据的 draft_*(名字没改过来,但后续已执行的 SQL 以它写的行为前提)。
 */
function sources() {
  return [
    // 圣诞颂歌种子(12-10 按 xmas-seed-parts-20261210 逐份执行;仓里这份 #400 重生成过,见 YUYUAN_RECONCILE)
    'sql/draft_20261207_xmas_tree_hunt_31_topics.sql',
    YUYUAN_RECONCILE,
    // 颂歌上架(12-10 执行;12-13 applied_20261213_xmas_sale_open 以 status = 1 为前提)
    'sql/draft_20261210_xmas_list_for_sale.sql',
    // 12-12 颂歌改朗读稿 / 4 条路线改版 / 12-13 逛街找树、终点、朗读、开售
    ...sorted('sql/xmas-script-20261212-applied'),
    ...sorted('sql/xmas-routes-20261212-applied'),
    ...sorted('sql/xmas-routes-20261213-applied'),
    ...sorted('sql/xmas-narration-20261213-applied'),
    'sql/applied_20261213_xmas_sale_open.sql',
    // 12-14 之后的颂歌迁移(区域化 / 去坐标 / 拍照判定 / 愚园路新路线 …)
    ...adminXmas(),
  ];
}

/** 名字还叫 draft_ 但线上已执行的文件:逐份登记证据。新加一份必须写明是哪份已执行 SQL 以它为前提。 */
const APPLIED_BY_EVIDENCE = {
  'sql/draft_20261207_xmas_tree_hunt_31_topics.sql': '12-10 按 sql/xmas-seed-parts-20261210/(由本文件切出)逐份执行;sql/xmas-routes-20261212-applied/*-delete.sql 按 create_by = seed_xmas_tree_hunt_20261207 删它写的行',
  'sql/draft_20261210_xmas_list_for_sale.sql': '12-10 执行;sql/applied_20261213_xmas_sale_open.sql 的 WHERE 带 status = 1(上架后才命中,该文件 assert=rowcount-positive)',
};

/** 这份 SQL 为什么算「线上已执行」;不算就返回 null */
function appliedReason(file) {
  if (APPLIED_BY_EVIDENCE[file]) return APPLIED_BY_EVIDENCE[file];
  if (/(^|\/)applied_[^/]*\.sql$/.test(file) || /-applied\/[^/]+\.sql$/.test(file)) return '执行记录(applied_* / *-applied/)';
  if (/^chengyinhub-admin\/sql\/migration_[^/]+\.sql$/.test(file)) return '发布台账托管迁移(部署时由 runner 执行)';
  return null;
}

/**
 * 仓里的颂歌种子 draft_20261207 是 #400(12-18)按 build-xmas-topics.js 重新生成过的,多出了愚园路 sh-y(主题 9921601);
 * 线上 12-10 执行的是 16 主题版,9921601 由 migration_20261218_xmas_sh_yuyuan 从上海整份复制而来(该迁移先断言 9921601 不存在)。
 * 所以种子一装完就把它带进来的那一份去掉(12-12 的 final-check 也断言恰好 16 个主题),由愚园路迁移按线上的方式重建。
 */
const YUYUAN_RECONCILE = { label: 'reconcile:draft_20261207 里 #400 补进的 9921601 线上并不存在(由 sh_yuyuan 迁移复制生成)',
  sql: `DELETE FROM cms_member_template WHERE id BETWEEN 9921601 AND 9921699;
DELETE FROM cms_topic_node WHERE topic_id = 9921601;
DELETE FROM cms_topic_chapter WHERE topic_id = 9921601;
DELETE FROM product_role WHERE topic_id = 9921601;
DELETE FROM cms_topic WHERE id = 9921601;` };

const EXCLUDED = {
  'sql/draft_20261210_xmas_remove_old_31_seed.sql': '删的是 12-07 首版 31 主题旧种子,新版种子装之前跑;重放从空库起步,没有旧种子可删',
  'sql/xmas-seed-parts-20261210/': '是 draft_20261207_xmas_tree_hunt_31_topics.sql 的逐份切片,内容相同,重放整份即可',
  'sql/draft_20261212_xmas_routes_popular.sql': '文件头写明只是 xmas-routes-20261212-applied/ 的合并源,不再整份执行',
  'chengyinhub-admin/sql/migration_xmas_tree_line_20261214.sql': '只建「树下留言」新表(DDL + information_schema 断言),不碰路线拓扑',
  'sql/applied_20261203_* / applied_20261204_*': '早于城市快照(12-04 大改后的生产导出),已包含在快照里',
  // round-2:未执行的草稿一律不重放(此前为「上手机前拦死路」重放过,结果是走查的路线和线上不一致)
  'sql/draft_20261207_parity2_look_story.sql': '未执行草稿(文件头「草稿,未执行」)',
  'sql/draft_20261207_parity_proto_images.sql': '未执行草稿',
  'sql/draft_20261207_stop_copy_fixes.sql': '未执行草稿(ci/migration_ledger.py AUXILIARY_NOT_EXECUTED,无执行记录)',
  'sql/draft_20261207_stopgames_content.sql': '未执行草稿(同上)',
  'sql/draft_20261207_theme_fixes.sql': '未执行草稿(文件头「草稿,未执行」)',
  'sql/draft_20261209_chidao_cover_bank.sql': '未执行草稿',
  'sql/draft_20261209_content_en_official_1..4.sql / content_en_xmas.sql': '未执行草稿(英文译文,也不碰拓扑)',
  'sql/draft_20261220_match_fail_reply_count_neutral.sql': '未执行草稿(文件头「未执行」)',
  'sql/draft_20261222_r17_mystery_meta_finale.sql': 'r17 L11 草稿,未执行;上线(改名 applied_ 或进台账)后重生成夹具',
};

function loadSnapshot(db) {
  const snap = JSON.parse(fs.readFileSync(path.join(ROOT, SNAPSHOT), 'utf8'));
  for (const t of snap) {
    db.insertRow('cms_topic', { id: Number(t.id), name: t.name, subtitle: t.subtitle, description: t.description, address_name: t.addressName,
      total_time: t.totalTime, total_mileage: t.totalMileage, audio_url: t.audioUrl, status: 1, del_flag: 0, create_by: 'snapshot_official_20' });
    for (const c of t.chapters) {
      db.insertRow('cms_topic_chapter', { id: Number(c.id), topic_id: Number(t.id), sort_id: Number(c.sortId), name: c.name, description: c.description,
        blocks: JSON.stringify(c.blocks || []), del_flag: 0, create_by: 'snapshot_official_20' });
    }
    t.nodes.forEach((n, i) => {
      db.insertRow('cms_topic_node', { id: Number(n.id), topic_id: Number(t.id), chapter_id: Number(n.chapterId), name: n.name, address: n.address,
        description: n.description, template_id: Number(n.tplId), sort_id: i + 1, status: 1, del_flag: 0, longitude: null, latitude: null,
        create_by: 'snapshot_official_20' });
      db.insertRow('cms_member_template', { id: Number(n.tplId), title: n.tplTitle, description: n.tplDesc, photo_require_desc: n.photoRequireDesc,
        question_name: n.questionName, question_answer: n.questionAnswer, correct_answer: n.correctAnswer, story_text: n.storyText,
        advanced_config_json: n.adv == null ? null : JSON.stringify(n.adv), status: 1, del_flag: 0, create_by: 'snapshot_official_20' });
    });
  }
  return snap.map((t) => Number(t.id));
}

const json = (v) => { if (v == null || v === '') return null; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch (e) { return { invalidJson: true }; } };
const num = (v) => (v == null || v === '' ? null : Number(v));
const live = (r) => (r.del_flag == null || String(r.del_flag) === '0') && (r.status == null || String(r.status) === '1');

/** 块流结构:正文换成占位、媒体换成同形占位,丢掉 key 等纯编辑器字段;连续的普通正文块并成一块(只影响段数,不影响站点位置与「有没有可读内容」) */
const MEDIA = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/fixture/route-playthrough.jpg';
function slimBlock(b) {
  if (!b || typeof b !== 'object') return b;
  const out = {};
  for (const [k, v] of Object.entries(b)) {
    if (k === 'key' || k === 'altText' || k === 'voice' || k === 'audioUrl' || k === 'beat' || k === 'field' || k === 'qid') continue;
    if (k === 'content' || k === 'text' || k === 'line' || k === 'title' || k === 'who' || k === 'condLabel') out[k] = (typeof v === 'string' && v.trim()) ? '·' : v;
    else if (k === 'url') out[k] = v ? MEDIA : v;
    else if (k === 'images' && Array.isArray(v)) out[k] = v.map((im) => (im && typeof im === 'object' ? { url: im.url ? MEDIA : im.url, line: im.line ? '·' : '' } : im));
    else out[k] = v;
  }
  return out;
}
function slimBlocks(blocks) {
  const out = [];
  for (const raw of blocks || []) {
    const b = slimBlock(raw);
    const prev = out[out.length - 1];
    const plainText = (x) => x && x.type === 'text' && Object.keys(x).every((k) => k === 'type' || k === 'content');
    if (plainText(b) && plainText(prev) && prev.content === b.content) continue;
    out.push(b);
  }
  return out;
}

function extract(db, cityIds) {
  const topics = db.table('cms_topic');
  const chapters = db.table('cms_topic_chapter');
  const nodes = db.table('cms_topic_node');
  const tpls = new Map(db.table('cms_member_template').map((t) => [Number(t.id), t]));
  const carolIds = topics.filter((t) => t.name === '圣诞颂歌').map((t) => Number(t.id));
  const want = [...cityIds.map((id) => ({ id, kind: 'city' })), ...carolIds.sort((a, b) => a - b).map((id) => ({ id, kind: 'carol' }))];
  return want.map(({ id, kind }) => {
    const t = topics.find((x) => Number(x.id) === id);
    const chs = chapters.filter((c) => Number(c.topic_id) === id && (c.del_flag == null || String(c.del_flag) === '0'))
      .sort((a, b) => (num(a.sort_id) - num(b.sort_id)) || (Number(a.id) - Number(b.id)));
    const ns = nodes.filter((n) => Number(n.topic_id) === id && live(n));
    const story = json(t.journey_story_json) || {};
    const endingChapters = new Set(((story.ending || {}).endings || []).map((e) => Number(e.chapterId)).filter(Boolean));
    return {
      topicId: id, kind, name: t.name, subtitle: t.subtitle || '',
      chapters: chs.map((c) => ({ id: Number(c.id), sortId: num(c.sort_id), name: c.name || '', ending: endingChapters.has(Number(c.id)),
        blocks: slimBlocks(json(c.blocks) || []) })),
      nodes: ns.map((n) => {
        const tpl = tpls.get(Number(n.template_id)) || null;
        return {
          id: Number(n.id), chapterId: num(n.chapter_id), sortId: num(n.sort_id), name: n.name || '',
          lat: num(n.latitude), lng: num(n.longitude), unlockAfterNodeId: num(n.unlock_after_node_id),
          hookText: n.hook_text || '',
          templateId: num(n.template_id), templateLive: !!tpl && (tpl.del_flag == null || String(tpl.del_flag) === '0'),
          gameplay: tpl ? json(tpl.advanced_config_json) : null,
          legacyAnswer: tpl ? { questionAnswer: tpl.question_answer || '', correctAnswer: tpl.correct_answer || '' } : null,
        };
      }),
      ending: story.ending || null,
      themeEndings: ((json(t.published_theme_runtime_config_json) || json(t.theme_runtime_config_json) || {}).endings) || null,
    };
  });
}

function build() {
  const db = new Db();
  const cityIds = loadSnapshot(db);
  const applied = [];
  for (const src of sources()) {
    if (typeof src === 'string' && !appliedReason(src)) throw new Error(src + ' 不是线上已执行的 SQL(见 appliedReason),夹具只重放已执行的');
    const rel = typeof src === 'string' ? src : src.label;
    const text = typeof src === 'string' ? fs.readFileSync(path.join(ROOT, src), 'utf8') : src.sql;
    const r = applyFile(db, text, rel);
    applied.push({ file: rel, sha256: crypto.createHash('sha256').update(text).digest('hex').slice(0, 16), statements: r.statements,
      changedRows: r.changed, ...(r.rolledBack ? { rolledBack: r.rolledBack } : {}), ...(r.zeroRowUpdates.length ? { zeroRowStatements: r.zeroRowUpdates.length } : {}) });
  }
  const routes = extract(db, cityIds);
  return {
    schema: 'route-playthrough/1',
    note: '由 ci/route-playthrough/build-fixture.js 生成,勿手改;改种子 / 迁移后重新生成。正文已换成占位「·」。',
    base: SNAPSHOT,
    sources: applied,
    excluded: EXCLUDED,
    routes,
  };
}

function main() {
  const fixture = build();
  // 一条路线一行:diff 能看出改的是哪条路线,体积也小
  const head = Object.assign({}, fixture); delete head.routes;
  const text = '{\n' + Object.entries(head).map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n')
    + ',\n"routes": [\n' + fixture.routes.map((r) => JSON.stringify(r)).join(',\n') + '\n]}\n';
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== text) { console.error('routes.fixture.json 与 sql/ 重放结果不一致:运行 node ci/route-playthrough/build-fixture.js 重新生成并提交'); process.exit(1); }
    console.log('routes.fixture.json 与 SQL 一致(' + fixture.routes.length + ' 条路线)');
    return;
  }
  fs.writeFileSync(OUT, text);
  const appIdx = process.argv.indexOf('--app-out');
  if (appIdx > 0 && process.argv[appIdx + 1]) {
    const app = { schema: 'route-playthrough-app/1', note: '由 chengyin 仓 ci/route-playthrough/build-fixture.js --app-out 生成,勿手改',
      sourceFixtureSha256: crypto.createHash('sha256').update(text).digest('hex'),
      routes: fixture.routes.map((r) => ({ topicId: r.topicId, kind: r.kind, name: r.name, subtitle: r.subtitle,
        chapters: r.chapters.map((c) => ({ id: c.id, sortId: c.sortId, name: c.name, ending: c.ending, blocks: c.blocks })),
        nodes: r.nodes.map((n) => ({ id: n.id, chapterId: n.chapterId, sortId: n.sortId, name: n.name })) })) };
    const appText = '{\n"schema": ' + JSON.stringify(app.schema) + ',\n"note": ' + JSON.stringify(app.note) + ',\n"sourceFixtureSha256": ' + JSON.stringify(app.sourceFixtureSha256)
      + ',\n"routes": [\n' + app.routes.map((r) => JSON.stringify(r)).join(',\n') + '\n]}\n';
    fs.mkdirSync(path.dirname(path.resolve(process.argv[appIdx + 1])), { recursive: true });
    fs.writeFileSync(path.resolve(process.argv[appIdx + 1]), appText);
    console.log('写出 chein-app 精简夹具 ' + process.argv[appIdx + 1] + '(主夹具 sha256 ' + app.sourceFixtureSha256.slice(0, 12) + ')');
  }
  const rolled = fixture.sources.filter((s) => s.rolledBack);
  console.log('写出 ' + path.relative(ROOT, OUT) + ':' + fixture.routes.length + ' 条路线,' + fixture.sources.length + ' 份 SQL' + (rolled.length ? ',其中回滚 ' + rolled.length + ' 份' : ''));
  for (const s of rolled) console.log('  回滚 ' + s.file + ':' + s.rolledBack);
}

if (require.main === module) main();
module.exports = { build, sources, appliedReason, APPLIED_BY_EVIDENCE, EXCLUDED };
