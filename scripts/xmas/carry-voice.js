#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * 圣诞颂歌 · 线上章节块 → 新生成块的合并(Lane B 2026-12-14,幽灵提前要改已上线的 cms_topic_chapter.blocks)。
 *
 * 线上块比仓库多两样东西:旁白配音 `voice`(media-asset 引用,只在生产库里)和图片 `url` 的 media-asset:<id> 引用。
 * 生成器重排块(选择挪到第二节末尾、插幽灵句)之后,不能整列覆盖,否则配音全丢。这里按块把它们搬过去:
 *   - voice:先按「同类型 + 同正文」配对(Lane A 插新句会让 t### 重新编号,正文不变),配不上再按「同 key + 同类型」;
 *     线上有配音、新块里配不上的,列进 lost,CLI 直接失败,不出 SQL;
 *   - 图片 url:同 key 同类型的线上块是 media-asset:… 就沿用。
 *
 * usage(只读导出线上行之后,在本地生成草稿,不连库):
 *   node scripts/xmas/carry-voice.js --prod <chapters.json> [--out sql/draft_….sql]
 *   chapters.json = [{ "id": 9920011, "blocks": [...] }, …]   (SELECT id, blocks FROM cms_topic_chapter WHERE id BETWEEN 9920001 AND 9923100)
 * 输出:每个块有变化的章一句 UPDATE(带 create_by 守卫),以及每个站的 chapter_id / sort_id / unlock_after_node_id 与选择站的文字。
 *
 * 集成 2026-12-14(Lane A 章内时刻 + Lane B 幽灵提前,一次数据步骤):
 *   - 先写时刻的模板 / 节点行(与 sql/draft_20261214_xmas_moments.sql 同一份 momentRowsSql,NOT EXISTS 可重放);
 *   - 四节故事章用「插入时刻之后」的块(b.moments.chapters[].blocks:Lane B 的块 + 时刻组),配音照样逐块搬;
 *     template_count = 本章站数 + 本章时刻数,location_count = 本章站数;cms_topic.template_count = 站 + 时刻;
 *   - 事务内回读:时刻行数与每章 key 序列,不对就主键冲突中止。
 *   线上执行这一份就够了,不要再单独执行 draft_20261214_xmas_moments.sql(那份只给按种子新建的库用)。
 */
'use strict';

const fs = require('fs');
const path = require('path');

function parseBlocks(v) {
  if (Array.isArray(v)) return v;
  try { const a = JSON.parse(String(v || '[]')); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}

/** prodBlocks 线上块,nextBlocks 新生成块 → { blocks, carried, lost }。不改入参。 */
function carryVoice(prodBlocks, nextBlocks) {
  const prod = parseBlocks(prodBlocks), next = parseBlocks(nextBlocks).map((b) => Object.assign({}, b));
  const used = new Set();
  const lost = [];
  let carried = 0;
  prod.forEach((p) => {
    if (!p || typeof p.voice !== 'string' || !p.voice.trim()) return;
    let q = next.findIndex((b, i) => !used.has(i) && b && b.type === p.type && b.content != null && b.content === p.content);
    if (q < 0) q = next.findIndex((b, i) => !used.has(i) && b && b.type === p.type && b.key && b.key === p.key);
    if (q < 0) { lost.push(p.key || String(p.content || '').slice(0, 20)); return; }
    used.add(q);
    next[q].voice = p.voice;
    carried += 1;
  });
  next.forEach((b) => {
    if (!b || !b.url || !b.key) return;
    const p = prod.find((x) => x && x.key === b.key && x.type === b.type && /^media-asset:/.test(String(x.url || '')));
    if (p) b.url = p.url;
  });
  return { blocks: next, carried, lost };
}

const sqlStr = (v) => (v === null || v === undefined ? 'NULL' : "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "''") + "'");

function buildUpdate(prodRows, built) {
  const G = require('./build-xmas-topics.js');
  const data = G.loadData();
  const byId = new Map(prodRows.map((r) => [Number(r.id), r]));
  const L = ['-- runner: requires=transaction',
    '-- 圣诞颂歌 · 幽灵提前(Lane B)+ 章内时刻(Lane A),一次数据步骤:由 scripts/xmas/carry-voice.js 从线上章节块只读导出 + 生成器输出合并,勿手改。配音与 media-asset 图片引用逐块沿用。', '',
    'DROP TEMPORARY TABLE IF EXISTS xm_carry_guard, xm_carry_one;',
    'CREATE TEMPORARY TABLE xm_carry_guard (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;',
    'INSERT INTO xm_carry_guard (id) VALUES (1);',
    'CREATE TEMPORARY TABLE xm_carry_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;',
    'INSERT INTO xm_carry_one (id) VALUES (1);', ''];
  const G9 = (cond) => 'INSERT INTO xm_carry_guard (id) SELECT 1 FROM xm_carry_one WHERE ' + cond + ';';
  const readback = [];
  const lostAll = [];
  let chapters = 0;
  for (const b of built.routes) {
    const mo = b.moments || { list: [], chapters: [] };
    // 号段守卫:T+60..T+99 里只能有时刻迁移自己写的行
    L.push(G9('EXISTS (SELECT 1 FROM cms_topic_node WHERE id BETWEEN ' + (b.T + G.MOMENT_NODE) + ' AND ' + (b.T + G.MOMENT_NODE + 19) + " AND NOT (create_by <=> '" + G.MOMENT_TAG + "'))"));
    L.push(G9('EXISTS (SELECT 1 FROM cms_member_template WHERE id BETWEEN ' + (b.T + G.MOMENT_TPL) + ' AND ' + (b.T + G.MOMENT_TPL + 19) + " AND NOT (create_by <=> '" + G.MOMENT_TAG + "'))"));
    if (mo.list.length) L.push(...G.momentRowsSql(b, 'xm_carry_one'));
    for (const ch of b.chapters.concat(b.endings)) {
      const row = byId.get(ch.id);
      if (!row) { lostAll.push(ch.id + ': chapter not in export'); continue; }
      const withMoments = mo.chapters.find((c) => c.id === ch.id);
      const blocks = withMoments ? withMoments.blocks : ch.blocks;
      const r = carryVoice(row.blocks, blocks);
      r.lost.forEach((k) => lostAll.push(ch.id + ': voice on ' + k));
      readback.push(G9('NOT EXISTS (SELECT 1 FROM cms_topic_chapter WHERE id = ' + ch.id + " AND JSON_EXTRACT(blocks, '$[*].key') = CAST(" + sqlStr(JSON.stringify(r.blocks.map((x) => x.key))) + ' AS JSON))'));
      if (JSON.stringify(r.blocks) === JSON.stringify(parseBlocks(row.blocks))) continue;
      chapters += 1;
      const count = b.nodes.filter((n) => n.ci === ch.sort - 1).length;   // 选择站换了章,两章的站数跟着变
      const moments = mo.list.filter((m) => m.ci === ch.sort - 1).length;
      L.push('UPDATE cms_topic_chapter SET blocks = ' + sqlStr(JSON.stringify(r.blocks)) + ', location_count = ' + count + ', template_count = ' + (count + moments)
        + (ch.secs ? ', total_time = ' + ch.secs : '') + ", update_by = 'xmas_integrate_20261214', update_time = NOW() WHERE id = " + ch.id + " AND create_by = '" + G.SEED_TAG + "';");
    }
    const T = b.T, tag = " AND create_by = '" + G.SEED_TAG + "';";
    if (mo.list.length) {
      L.push('UPDATE cms_topic SET template_count = ' + (b.nodes.length + mo.list.length) + ' WHERE id = ' + T + tag);
      readback.push(G9('(SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = ' + T + " AND create_by = '" + G.MOMENT_TAG + "' AND longitude IS NULL AND latitude IS NULL) <> " + mo.list.length));
      readback.push(G9('(SELECT COUNT(*) FROM cms_member_template WHERE id BETWEEN ' + (T + G.MOMENT_TPL) + ' AND ' + (T + G.MOMENT_TPL + 19) + " AND create_by = '" + G.MOMENT_TAG + "') <> " + mo.list.length));
    }
    // 主题介绍只换那一句(线上介绍可能被售卖批改过,不整列覆盖)
    if (b.topicLine) L.push('UPDATE cms_topic SET description = REPLACE(description, ' + sqlStr(G.OLD_CHOICE_LINE) + ', ' + sqlStr(b.topicLine) + ') WHERE id = ' + T + tag);
    for (const n of b.walk) {
      if (n.choice) {
        const c = G.choiceTexts(data, b, n);
        L.push('UPDATE cms_topic_node SET description = ' + sqlStr(c.description) + ', address = ' + sqlStr(c.address) + ', longitude = ' + sqlStr(G.fix6(c.lng))
          + ', latitude = ' + sqlStr(G.fix6(c.lat)) + ', hook_text = ' + sqlStr(c.hook) + ', card_hook_long = ' + sqlStr(c.cardLong) + ' WHERE id = ' + n.id + ' AND topic_id = ' + T + tag);
        L.push('UPDATE cms_member_template SET description = ' + sqlStr(c.description) + ', usage_location = ' + sqlStr(c.address) + ', rule_instructions = ' + sqlStr(c.rule)
          + ', story_text = ' + sqlStr(c.description) + ', advanced_config_json = ' + sqlStr(JSON.stringify(c.config)) + ' WHERE id = ' + n.tplId + tag);
      }
      L.push('UPDATE cms_topic_node SET chapter_id = ' + (b.T + 10 + n.ci) + ', sort_id = ' + n.sort + ', unlock_after_node_id = ' + (n.after0 || 'NULL')
        + " WHERE id = " + n.id + ' AND topic_id = ' + b.T + " AND create_by = '" + G.SEED_TAG + "';");
    }
  }
  L.push('', '-- 事务内回读:每章 key 序列 = 合并后的样子,时刻行数对得上;不对就主键冲突,整段回滚');
  L.push(...readback, 'DROP TEMPORARY TABLE IF EXISTS xm_carry_guard, xm_carry_one;');
  return { sql: L.join('\n') + '\n', lost: lostAll, chapters };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
  const prodPath = arg('--prod');
  if (!prodPath) { console.error('usage: carry-voice.js --prod <chapters.json> [--out file.sql]'); process.exit(2); }
  const rows = JSON.parse(fs.readFileSync(path.resolve(prodPath), 'utf8'));
  const out = buildUpdate(rows, require('./build-xmas-topics.js').build());
  if (out.lost.length) { console.error('refusing: ' + out.lost.length + ' voice / chapter not carried\n  ' + out.lost.join('\n  ')); process.exit(1); }
  const dest = arg('--out');
  if (dest) { fs.writeFileSync(path.resolve(dest), out.sql); console.log('wrote ' + dest + ' (' + out.chapters + ' chapters)'); } else process.stdout.write(out.sql);
}

module.exports = { carryVoice, buildUpdate, parseBlocks };
