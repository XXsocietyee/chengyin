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
    '-- 圣诞颂歌 · 幽灵提前(Lane B):由 scripts/xmas/carry-voice.js 从线上章节块只读导出 + 生成器输出合并,勿手改。配音与 media-asset 图片引用逐块沿用。', ''];
  const lostAll = [];
  let chapters = 0;
  for (const b of built.routes) {
    for (const ch of b.chapters.concat(b.endings)) {
      const row = byId.get(ch.id);
      if (!row) { lostAll.push(ch.id + ': chapter not in export'); continue; }
      const r = carryVoice(row.blocks, ch.blocks);
      r.lost.forEach((k) => lostAll.push(ch.id + ': voice on ' + k));
      if (JSON.stringify(r.blocks) === JSON.stringify(parseBlocks(row.blocks))) continue;
      chapters += 1;
      const count = b.nodes.filter((n) => n.ci === ch.sort - 1).length;   // 选择站换了章,两章的站数跟着变
      L.push('UPDATE cms_topic_chapter SET blocks = ' + sqlStr(JSON.stringify(r.blocks)) + ', location_count = ' + count + ', template_count = ' + count
        + (ch.secs ? ', total_time = ' + ch.secs : '') + ", update_by = 'lane_b_ghost_early_20261214', update_time = NOW() WHERE id = " + ch.id + " AND create_by = '" + G.SEED_TAG + "';");
    }
    const T = b.T, tag = " AND create_by = '" + G.SEED_TAG + "';";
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
