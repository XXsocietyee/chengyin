#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Existing-theme data fixes found by the 2026-12-07 prototype gap report (gap_themes.md §1), as one draft SQL:
 *   sql/draft_20261207_theme_fixes.sql
 *
 * Source of truth: docs/handoff/official-20-topics-snapshot.json (prod export after the 12-04 overhaul).
 *   A. chapter blocks whose `when` is an ARRAY — ChapterBlockReadSupport.projectForPlayer only filters the object
 *      form, so these blocks are shown to every player. Rewritten to the object form (every hit in the snapshot:
 *      一猫三主 e3-gentle-echo + 乐队重聚's five tagged lines).
 *   B. the five prototype themes' last branch: each option gets an ADD_TAG effect (ending tag), 一猫三主 opt_3 also
 *      sets tag.gentle (the e3-gentle-echo text: "你刚才在步高里牌楼下选了最轻的那种收尾" = the third, no-party option).
 *   C. journey_story_json.ending for those five themes (ending i ← tag of option i; the third ending is the fallback),
 *      written only where prod has no ending configured yet.
 *   D. look_json per the prototype's choice (tools/build_games.py THEMES), written only where prod has none.
 * Every statement is guarded so a replay, or prod data that already differs from the snapshot, changes nothing.
 *
 * usage: node scripts/themes/build-theme-fixes-20261207.js [--check]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SNAP = path.join(ROOT, 'docs', 'handoff', 'official-20-topics-snapshot.json');
const OUT = path.join(ROOT, 'sql', 'draft_20261207_theme_fixes.sql');
const BY = 'fix_theme_data_20261207';

/* prototype looks (web tools/build_games.py THEMES) in the ThemeLook.java canonical shape */
const LOOKS = {
  9914601: { style: 'STARDUST', params: { tone: 'WARM' }, transition: 'AUTO', storyFont: 'HAND', palette: 'DEFAULT' },
  9913301: { style: 'PAPER', params: { paper: 'KRAFT' }, transition: 'AUTO', storyFont: 'SONG', palette: 'YELLOW' },
  9913601: { style: 'PAPER', params: { paper: 'XUAN' }, transition: 'AUTO', storyFont: 'HAND', palette: 'BLUE' },
  9914001: { style: 'SURVIVAL', params: { climate: 'RAIN' }, transition: 'AUTO', storyFont: 'KAI', palette: 'BLUE', times: ['NOON', 'DUSK', 'NIGHT'] },
  9914301: { style: 'CYBER', params: { neon: 'YELLOW_CYAN' }, transition: 'AUTO', storyFont: 'HEI', palette: 'DEFAULT' },
};
const EXTRA_TAGS = { 9914601: { opt_3: ['tag.gentle'] } };

const sq = (v) => "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";
const adv = (n) => (typeof n.adv === 'string' ? JSON.parse(n.adv || '{}') : n.adv || {});

function build() {
  const topics = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
  const byId = new Map(topics.map((t) => [Number(t.id), t]));
  const L = [];
  L.push('-- ============================================================================');
  L.push('-- 2026-12-07 已有主题数据修复（草稿，未执行）。生成：node scripts/themes/build-theme-fixes-20261207.js');
  L.push('-- 依据：docs/handoff/official-20-topics-snapshot.json（12-04 生产导出）+ 原型差异报告 gap_themes.md §1。');
  L.push('--');
  L.push('-- A. 章节块 when 写成数组的，改成对象形 {"op":"HAS_TAG","value":…}：服务端 ChapterBlockReadSupport.projectForPlayer');
  L.push('--    只认对象形，数组形 = 所有人都看得到（一猫三主 e3-gentle-echo；乐队重聚 5 句带标签台词）。');
  L.push('-- B. 五套原型主题的最后一个分支：每个选项挂 ADD_TAG 结局标签；一猫三主 opt_3（不办聚会、三句祝福）再挂 tag.gentle，');
  L.push('--    对应 e3-gentle-echo「你刚才在步高里牌楼下选了最轻的那种收尾」。');
  L.push('-- C. 五套主题的 journey_story_json.ending：结局 1/2 按标签，结局 3 兜底；只在生产还没配结局时写入。');
  L.push('-- D. 五套主题的 look_json（原型选择）：只在生产为空时写入。');
  L.push('--');
  L.push('-- ⚠️ 未能确认的生产现状（只读核对后再执行）：look_json 现值、journey_story_json 是否已有 ending、路线图是否已有 ADD_TAG 边、');
  L.push('--    模板是否在 12-04 之后又改过。每条语句都带守卫：现状与快照不符就什么都不改（0 rows affected）。');
  L.push('--');
  L.push('-- 执行前只读核对：');
  L.push('--   SELECT id, look_json, JSON_EXTRACT(journey_story_json, \'$.ending\') IS NOT NULL AS has_ending FROM cms_topic');
  L.push('--    WHERE id IN (9914601,9913301,9913601,9914001,9914301);');
  L.push('-- 执行后回读：');
  L.push('--   SELECT id, JSON_EXTRACT(blocks, \'$[1].when\') FROM cms_topic_chapter WHERE id=9914616;          -- 期望对象 {"op": "HAS_TAG", …}');
  L.push('--   SELECT id, JSON_EXTRACT(advanced_config_json, \'$.branch.steps[0].options[*].effects\') FROM cms_member_template');
  L.push('--    WHERE id IN (9914648,9913351,9913648,9914051,9914348);                                            -- 期望每个选项一组 ADD_TAG');
  L.push('--   SELECT id, JSON_LENGTH(journey_story_json, \'$.ending.endings\') FROM cms_topic WHERE id IN (9914601,9913301,9913601,9914001,9914301); -- 期望 3');
  L.push('-- 纯 DML，幂等。');
  L.push('-- ============================================================================');
  L.push('');
  L.push('START TRANSACTION;');
  L.push('');
  L.push('-- ---------- A. 数组形 when → 对象形 ----------');
  for (const t of topics) {
    for (const c of t.chapters) {
      (c.blocks || []).forEach((b) => {
        if (!Array.isArray(b.when)) return;
        if (b.when.length !== 1 || b.when[0].op !== 'HAS_TAG') throw new Error('unexpected when ' + JSON.stringify(b.when));
        const obj = JSON.stringify({ op: 'HAS_TAG', value: b.when[0].value });
        const p = "JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', " + sq(b.key) + ", NULL, '$[*].key'))";
        const wp = 'REPLACE(' + p + ", '.key', '.when')";
        L.push('-- ' + t.name + '（' + t.id + '）章 ' + c.id + ' 块 ' + b.key);
        L.push('UPDATE cms_topic_chapter');
        L.push('   SET blocks = JSON_SET(blocks, ' + wp + ', CAST(' + sq(obj) + ' AS JSON)), update_by=' + sq(BY) + ', update_time=NOW()');
        L.push(' WHERE id=' + c.id + ' AND topic_id=' + t.id + ' AND JSON_VALID(blocks) AND ' + p + ' IS NOT NULL');
        L.push("   AND JSON_TYPE(JSON_EXTRACT(blocks, " + wp + ")) = 'ARRAY';");
      });
    }
  }
  L.push('');
  const fixes = [];
  for (const tid of Object.keys(LOOKS).map(Number)) {
    const t = byId.get(tid);
    const endCh = t.chapters.filter((c) => /^结局/.test(c.name));
    const finals = t.nodes.filter((n) => adv(n).branch && adv(n).branch.enabled && adv(n).branch.steps.some((s) => s.terminal && endCh.some((c) => c.name === s.title)));
    if (finals.length !== 1) throw new Error(tid + ': final branch not unique');
    const node = finals[0], br = adv(node).branch, start = br.steps.find((s) => s.id === br.startStepId);
    const opts = start.options.map((o, i) => {
      const step = br.steps.find((s) => s.id === o.nextStepId);
      const ch = endCh.find((c) => c.name === step.title);
      if (!ch) throw new Error(tid + ': no ending chapter for ' + step.title);
      const tag = 'tag.ending_' + String(step.outcomeCode).toLowerCase();
      return { i, o, step, ch, tag, tags: [tag].concat((EXTRA_TAGS[tid] || {})[o.id] || []) };
    });
    fixes.push({ t, node, start, opts });
  }
  L.push('-- ---------- B. 最后一个分支的选项挂 ADD_TAG ----------');
  for (const { t, node, start, opts } of fixes) {
    for (const x of opts) {
      const base = '$.branch.steps[' + adv(node).branch.steps.indexOf(start) + '].options[' + x.i + ']';
      const eff = 'JSON_ARRAY(' + x.tags.map((g) => "JSON_OBJECT('op', 'ADD_TAG', 'value', " + sq(g) + ')').join(', ') + ')';
      L.push('-- ' + t.name + ' 模板 ' + node.tplId + ' ' + x.o.id + ' → ' + x.step.title + '（' + x.tags.join(', ') + '）');
      L.push('UPDATE cms_member_template');
      L.push('   SET advanced_config_json = JSON_SET(advanced_config_json, ' + sq(base + '.effects') + ', ' + eff + '), update_by=' + sq(BY) + ', update_time=NOW()');
      L.push(' WHERE id=' + node.tplId + " AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, " + sq(base + '.id') + ')) = ' + sq(x.o.id));
      L.push('   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, ' + sq(base + '.nextStepId') + ')) = ' + sq(x.o.nextStepId));
      L.push('   AND JSON_EXTRACT(advanced_config_json, ' + sq(base + '.effects') + ') IS NULL;');
    }
  }
  L.push('');
  L.push('-- ---------- C. 结局配置（只在还没有 ending 时写） ----------');
  for (const { t, opts } of fixes) {
    const endings = opts.map((x, i) => {
      const e = { code: String(x.step.outcomeCode).slice(0, 32), title: x.ch.name, summary: x.ch.description || '', chapterId: Number(x.ch.id) };
      if (i === opts.length - 1) e.fallback = true; else e.when = [{ op: 'HAS_TAG', value: x.tag }];
      return e;
    });
    L.push('-- ' + t.name + '（' + t.id + '）：' + endings.map((e) => e.title + (e.fallback ? '（兜底）' : '')).join(' / '));
    L.push('UPDATE cms_topic');
    L.push("   SET journey_story_json = JSON_SET(COALESCE(journey_story_json, JSON_OBJECT('schemaVersion', 1)), '$.ending', CAST(" + sq(JSON.stringify({ endings })) + ' AS JSON)),');
    L.push('       update_by=' + sq(BY) + ', update_time=NOW()');
    L.push(' WHERE id=' + t.id + " AND (journey_story_json IS NULL OR JSON_EXTRACT(journey_story_json, '$.ending') IS NULL);");
  }
  L.push('');
  L.push('-- ---------- D. 画面风格（只在为空时写） ----------');
  for (const { t } of fixes) {
    L.push('UPDATE cms_topic SET look_json=' + sq(JSON.stringify(LOOKS[t.id])) + ', update_by=' + sq(BY) + ', update_time=NOW()');
    L.push(' WHERE id=' + t.id + " AND (look_json IS NULL OR look_json = '');   -- " + t.name);
  }
  L.push('');
  L.push('COMMIT;');
  L.push('');
  return L.join('\n');
}

if (require.main === module) {
  const body = build();
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null;
  if (process.argv.includes('--check')) { if (cur !== body) { console.error('stale ' + path.relative(ROOT, OUT)); process.exit(1); } } else if (cur !== body) { fs.writeFileSync(OUT, body); console.log('wrote ' + path.relative(ROOT, OUT)); }
}
module.exports = { build, LOOKS, OUT };
