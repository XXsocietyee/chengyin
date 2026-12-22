#!/usr/bin/env python3
"""r17-L01 · 生成 sql/draft_r17_content_align.sql(只生成草稿,不连任何库)。

对 20 条官方城市路线里每一道 qa PICK 站:
  hint1 / hint2 / answer_reveal  <- 由该站自己的 advanced_config_json 派生
      hint1 = hintLadder 第 1 个 TEXT 级(按 level,去掉「提示一：」前缀)
      hint2 = 第 2 个 TEXT 级;只有 1 个 TEXT 级时置 NULL(旧 hint2 一定是另一道题的)
      answer_reveal = 正确选项文案
  与 Java 侧 QaContentAlignment.derive 同一规则(发布时根治)。
每站再写一个服务端私有的 qa.optionOrder(不下发):同一主题里正确项的展示位置尽量均匀
(任一格不超过 60%;题少时纯随机洗牌很容易两道落在同一格)。没写它的配置由服务端种子洗牌。
另把 scripts/content/r17_leak_rewrites.json 里「直接说出正确选项」的答错回复 / 错选项反馈
替换成不含答案的方向提示。剧情 / 旁白 / 题干 / 选项文案一字不动(D5)。

每行守卫:advanced_config_json = CAST(<原值> AS JSON),按 JSON 语义比较。原值取自最后一次写入它的 applied SQL
字面量,并逐站核对与生产导出快照 docs/handoff/official-20-topics-snapshot.json 解析后完全一致,才输出该行。
线上若已被别处改过(任一键值不同),这一行什么都不做;改过的行配置已变,重复执行也不动。
不能用 MD5(advanced_config_json) = MD5(字面量):advanced_config_json 是 JSON 列,MySQL 存规范化的二进制 JSON,
读出的文本会重新序列化(键按长度排序、": " / ", " 带空格),与字面量逐字节不同 —— r17 第二轮演练里
57 行守卫全部落空、0 行改动且不报错,就是这个原因(ci/test_r17_content_sql_rehearsal_mysql_integration.py)。

用法: python3 scripts/content/r17_content_align.py [--check]
  --check 只校验(派生、泄露、守卫),不写文件;生成后的文件与仓库里的不同则退出码 1。
"""
import random
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SNAPSHOT = os.path.join(ROOT, 'docs/handoff/official-20-topics-snapshot.json')
REWRITES = os.path.join(ROOT, 'scripts/content/r17_leak_rewrites.json')
OUT = os.path.join(ROOT, 'sql/draft_r17_content_align.sql')
ORDER_OUT = os.path.join(ROOT, 'scripts/content/r17_option_order.json')
APPLIED = [
    'sql/applied_20261203_zoucha2_genre_matched_gameplay.sql',
    'sql/applied_20261203_zoucha2_bgm_and_9914621_landmark_photo.sql',
    'sql/applied_20261204_audio_quiz_example_9914245.sql',
    'sql/applied_20261204_local_shanghai_audio_quiz_9914245.sql',
    'sql/applied_20261204_overhaul_part1_podcast_mysteries_a.sql',
    'sql/applied_20261204_overhaul_part2_podcast_film_music.sql',
    'sql/applied_20261204_overhaul_part3_casual_stroll_couple.sql',
    'sql/applied_20261204_overhaul_part4_comedy_culture_tour.sql',
]
# r17-L02(路线图 #14)两份草稿整段重写的模板(sql/draft_20261222_r17_l02_stopgames_reviewed.sql、
# sql/draft_20261222_r17_l02_weak5_onsite.sql 里 SET advanced_config_json 的 WHERE id)。这些站的提示 / 揭晓 /
# 判错回复 / 选项归 L02,L01 不出 UPDATE、也不参与位置均衡,避免两份草稿改同一行、互相覆盖。
# L02 只同步三列提示、不动配置的 7 站(9913221 9914748 9915159)不在其中:
# 它们的配置 MD5 在 L02 之后不变,本草稿照常处理(三列与 L02 写的同源,只是去掉「提示一：」前缀)。
L02_TEMPLATE_IDS = frozenset('''
9913222 9913223 9913224 9913225 9913226 9913227 9913228 9913229 9913342 9913348 9913349 9913642 9913643
9913645 9914043 9914047 9914049 9914344 9914345 9914541 9914542 9914543 9914544 9914545 9914546 9914547
9914642 9914646 9914647 9914741 9914742 9914743 9914744 9914745 9914746 9914747 9914841 9914842 9914843
9914844 9914845 9914846 9914847 9915141 9915142 9915144 9915145 9915146 9915147 9915148 9915149 9915150
9915151 9915152 9915153 9915154 9915155 9915156 9915157 9915158
'''.split())
# 执行顺序闸门:本草稿只在 L02 已执行后才改任何行。两个标记行 = L02 两份草稿各自写入的新题面。
L02_MARKERS = (
    ('9915151', '在长椅旁静听遥测回放：保持安静 15 秒，别让风噪盖住读数。'),  # weak5_onsite
    ('9914642', '补出永嘉路 1943 年以前的老名字'),  # stopgames_reviewed(或其前身 12-07 稿)
)
HINT_PREFIX = re.compile(r'^\s*提示\s*[一二三四五1-5]\s*[：:]\s*')
PUNCT = re.compile(r'[\s，。、；：！？“”‘’「」『』《》（）()…—,.;:!?\-·]')


def mysql_unescape(s):
    table = {'n': '\n', 't': '\t', 'r': '\r', '0': '\0', 'b': '\b', 'Z': '\x1a', '\\': '\\', "'": "'", '"': '"'}
    out, i = [], 0
    while i < len(s):
        c = s[i]
        if c == '\\' and i + 1 < len(s):
            nxt = s[i + 1]
            out.append(('\\' + nxt) if nxt in '%_' else table.get(nxt, nxt))
            i += 2
        elif c == "'" and i + 1 < len(s) and s[i + 1] == "'":
            out.append("'")
            i += 2
        else:
            out.append(c)
            i += 1
    return ''.join(out)


def applied_literals():
    lit = r"'((?:[^'\\]|\\.|'')*)'"
    result = {}
    for rel in APPLIED:
        text = open(os.path.join(ROOT, rel), encoding='utf-8').read()
        for stmt in re.finditer(r"UPDATE\s+cms_member_template\s+SET(.*?)WHERE\s+id\s*=\s*(\d+)", text, re.S):
            m = re.search(r"advanced_config_json\s*=\s*" + lit, stmt.group(1), re.S)
            if m:
                result[stmt.group(2)] = mysql_unescape(m.group(1))
    return result


def sql_str(value):
    if value is None:
        return 'NULL'
    return "'" + value.replace('\\', '\\\\').replace("'", "''").replace('\n', '\\n').replace('\r', '\\r') + "'"


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


def derive(adv):
    qa = adv.get('qa') or {}
    if not qa.get('enabled') or qa.get('mode') != 'PICK' or qa.get('judge', True) is False:
        return None
    correct = [o['label'].strip() for o in qa.get('options', []) if o.get('correct') and o.get('label', '').strip()]
    reveal = '；'.join(correct) if correct else None
    texts = [l for l in adv.get('hintLadder') or []
             if l.get('type') == 'TEXT' and HINT_PREFIX.sub('', l.get('payload') or '').strip()]
    texts.sort(key=lambda l: l.get('level', 1 << 30))
    hint1 = HINT_PREFIX.sub('', texts[0]['payload']).strip() if texts else None
    hint2 = (HINT_PREFIX.sub('', texts[1]['payload']).strip() if len(texts) > 1 else '') if texts else None
    return hint1, hint2, reveal


def grams(text, k=3):
    s = PUNCT.sub('', text or '')
    return {s[i:i + k] for i in range(len(s) - k + 1)}


def answer_grams(qa):
    """只属于正确项的 3 字片段(去掉题干和错项里也出现的)。"""
    correct = ''.join(o['label'] for o in qa['options'] if o.get('correct'))
    shared = grams(qa.get('title', ''))
    for o in qa['options']:
        if not o.get('correct'):
            shared |= grams(o['label'])
    return grams(correct) - shared


def balanced_orders(topic):
    """同一主题的单选题:按站序贪心挑「目前最少用到的格」放正确项,其余错项按模板 id 种子洗牌。"""
    counts, orders = {}, {}
    for node in topic['nodes']:
        if node['tplId'] in L02_TEMPLATE_IDS:
            continue
        qa = (node.get('adv') or {}).get('qa') or {}
        if not qa.get('enabled') or qa.get('mode') != 'PICK' or qa.get('multi') or qa.get('judge', True) is False:
            continue
        opts = qa.get('options') or []
        if qa.get('table') is not None or qa.get('shuffle') is False:
            fixed = [i for i, o in enumerate(opts) if o.get('correct')]
            if fixed:
                counts[fixed[0]] = counts.get(fixed[0], 0) + 1
            continue
        rng = random.Random(int(node['tplId']))
        slots = list(range(len(opts)))
        rng.shuffle(slots)
        slot = min(slots, key=lambda i: counts.get(i, 0))
        counts[slot] = counts.get(slot, 0) + 1
        wrong = [o['id'] for o in opts if not o.get('correct')]
        rng.shuffle(wrong)
        correct = [o['id'] for o in opts if o.get('correct')][0]
        orders[node['tplId']] = wrong[:slot] + [correct] + wrong[slot:]
    return orders


def build():
    snapshot = json.load(open(SNAPSHOT, encoding='utf-8'))
    rewrites = {k: v for k, v in json.load(open(REWRITES, encoding='utf-8')).items() if not k.startswith('_')}
    literals = applied_literals()
    rows, problems, used = [], [], set()
    stats = {'pick': 0, 'hint1': 0, 'hint2': 0, 'reveal': 0, 'fail': 0, 'fb': 0, 'order': 0, 'unchanged': 0, 'l02': 0}
    all_orders = {}
    for topic in snapshot:
        orders = balanced_orders(topic)
        all_orders.update(orders)
        for node in topic['nodes']:
            adv = node.get('adv') or {}
            derived = derive(adv)
            if derived is None:
                continue
            if node['tplId'] in L02_TEMPLATE_IDS:
                stats['l02'] += 1
                continue
            stats['pick'] += 1
            tid = node['tplId']
            raw = literals.get(tid)
            if raw is None or json.loads(raw) != adv:
                problems.append(f'{tid}: 找不到与生产快照一致的 advanced_config_json 字面量')
                continue
            hint1, hint2, reveal = derived
            sets, notes = [], []
            for col, key, new in (('hint1', 'hint1', hint1), ('hint2', 'hint2', hint2), ('answer_reveal', 'answerReveal', reveal)):
                if new is not None and (node.get(key) or '') != new:
                    # 空串 = 「这一级不存在」:写 NULL,客户端不会渲染一条空提示
                    sets.append(f'{col} = {sql_str(new) if new else "NULL"}')
                    stats[key if key != 'answerReveal' else 'reveal'] += 1
            new_adv = json.loads(raw)
            if tid in orders:
                new_adv['qa']['optionOrder'] = orders[tid]
                stats['order'] += 1
            rw = rewrites.get(tid)
            if rw:
                used.add(tid)
                if 'fail' in rw:
                    fail = new_adv.setdefault('outcomeRules', {}).setdefault('fail', {})
                    if fail.get('reply') == rw['fail']:
                        problems.append(f'{tid}: fail 改写与原文相同')
                    fail['reply'] = rw['fail']
                    stats['fail'] += 1
                    notes.append('答错回复')
                for oid, fb in (rw.get('fb') or {}).items():
                    opts = [o for o in new_adv['qa']['options'] if o['id'] == oid]
                    if not opts or opts[0].get('correct'):
                        problems.append(f'{tid}: {oid} 不存在或是正确项')
                        continue
                    opts[0]['fb'] = fb
                    stats['fb'] += 1
                    notes.append(f'{oid} 反馈')
                ag = answer_grams(new_adv['qa'])
                texts = [rw.get('fail', '')] + list((rw.get('fb') or {}).values())
                for t in texts:
                    hit = sorted(g for g in ag if g in t)
                    if hit:
                        problems.append(f'{tid}: 改写后仍含正确项片段 {hit}: {t}')
                    if len(t) > 120:
                        problems.append(f'{tid}: 改写超过 120 字')
            if new_adv != adv:
                new_raw = compact(new_adv)
                sets.append(f'advanced_config_json = {sql_str(new_raw)}')
            if not sets:
                stats['unchanged'] += 1
                continue
            rows.append({'topic': topic, 'node': node, 'tid': tid, 'old_raw': raw,
                         'sets': sets, 'notes': notes})
    for tid in rewrites:
        if tid in L02_TEMPLATE_IDS:
            continue
        if tid not in used:
            problems.append(f'{tid}: 改写清单里的模板不是 qa PICK 站')
    return rows, problems, stats, all_orders


def render(rows, stats):
    ids = [r['tid'] for r in rows]
    out = []
    w = out.append
    w('-- ⛔ 不要执行(DO NOT RUN):本文件按 12-04 的路线内容写,业主已在 12-19 整体替换了线上内容,两边对不上。')
    w('--   守卫保证它在恢复后的内容上 0 行生效;不要为了让它生效去掉或放宽守卫,要用就按线上现行内容重写一份。')
    w('-- r17-L01 · 选项问答内容对齐(roadmap #1,c3-P0-1 / c2-P0-3)')
    w('-- 由 scripts/content/r17_content_align.py 生成,勿手改;改写文案在 scripts/content/r17_leak_rewrites.json。')
    w('-- 未执行。上线走 chengyin-db-migrate 只读预检 + 业主确认;不连生产、不在本仓执行。')
    w('--')
    w(f'-- 范围:20 条官方城市路线的 qa PICK 站,共 {stats["pick"]} 道;另 {stats["l02"]} 道由 r17-L02 草稿整段重写,本草稿不碰。')
    w(f'--   hint1 改 {stats["hint1"]} 行、hint2 改 {stats["hint2"]} 行、answer_reveal 改 {stats["reveal"]} 行(由本站 hintLadder 与正确选项派生);')
    w(f'--   泄露答案的答错回复 {stats["fail"]} 条、错选项反馈 {stats["fb"]} 条改成不含答案的方向提示;')
    w(f'--   {stats["order"]} 站写入服务端私有的 qa.optionOrder(同一主题正确项位置均衡,任一格 ≤60%;不下发);')
    w(f'--   已一致、无需改动 {stats["unchanged"]} 站。共 {len(rows)} 条 UPDATE。')
    w('-- 不改:剧情 / 旁白 / 章节 / 题干 / 选项文案 / 音乐(D4、D5)。史实疑点只列在 docs/delivery/r17/L01.md 给业主。')
    w('--')
    w('-- 守卫:每行 WHERE id = ? AND advanced_config_json = CAST(@r17_l01_old_<id> AS JSON)(按 JSON 语义比较,键序 / 空白无关)。')
    w('--   原值 = 最后写入该列的 applied SQL 字面量,已逐站核对与生产导出快照解析后完全一致。线上被别处改过')
    w('--   (任一键值不同,例如 draft_20261207_stopgames_content 已执行)的行不动;改过的行配置已变,重复执行同样不动。')
    w('--   不用 MD5(advanced_config_json):它是 JSON 列,读出的文本是 MySQL 重新序列化的,和字面量的 MD5 永远不等')
    w('--   (r17 第二轮演练 57 行 0 改动的原因;真库回归见 ci/test_r17_content_sql_rehearsal_mysql_integration.py)。')
    w('-- 执行顺序(硬性):先执行 L02 的 draft_20261222_r17_l02_stopgames_reviewed.sql 与 draft_20261222_r17_l02_weak5_onsite.sql,')
    w('--   再执行本文件。每条 UPDATE 都带 @r17_l02_applied = 2 闸门:L02 两份草稿的标记行没到位时,本文件一行都不改。')
    w('-- 注意:hint2 = NULL 的站,是 hintLadder 只有一个 TEXT 级的站(旧 hint2 属于另一道题,宁缺勿错)。')
    w('--')
    w('-- 备份(执行前,建议):')
    w(f'--   CREATE TABLE bak_r17_content_align AS SELECT id, hint1, hint2, answer_reveal, advanced_config_json FROM cms_member_template WHERE id IN ({", ".join(ids)});')
    w('-- 回滚:')
    w('--   UPDATE cms_member_template t JOIN bak_r17_content_align b ON b.id = t.id')
    w('--     SET t.hint1 = b.hint1, t.hint2 = b.hint2, t.answer_reveal = b.answer_reveal, t.advanced_config_json = b.advanced_config_json, t.update_time = NOW();')
    w('')
    w('-- 闸门(只读):L02 两份草稿是否都已执行。必须是 2;不是 2 就先停下去执行 L02,本文件的 UPDATE 不会生效。')
    conds = ' OR '.join(f"(id = {i} AND question_name = {sql_str(q)})" for i, q in L02_MARKERS)
    w(f'SET @r17_l02_applied := (SELECT COUNT(*) FROM cms_member_template WHERE {conds});')
    w('SELECT @r17_l02_applied AS r17_l02_applied_must_be_2;')
    w('')
    w('-- 守卫原值(只设会话变量,不改数据):每行 advanced_config_json 生成时的原值。')
    for r in rows:
        w(f"SET @r17_l01_old_{r['tid']} := {sql_str(r['old_raw'])};")
    w('')
    w('-- 预检(只读):每行守卫是否命中。guard_ok = 0 的行执行时不会改,需要先查清线上为何不同。')
    w('SELECT t.id, t.title, t.advanced_config_json = CAST(g.old AS JSON) AS guard_ok')
    w('FROM cms_member_template t JOIN (')
    for i, r in enumerate(rows):
        w(f"  {'SELECT' if i == 0 else 'UNION ALL SELECT'} {r['tid']} AS id, @r17_l01_old_{r['tid']} AS old")
    w(') g ON g.id = t.id ORDER BY t.id;')
    w('')
    w('START TRANSACTION;')
    topic_id = None
    for r in rows:
        if r['topic']['id'] != topic_id:
            topic_id = r['topic']['id']
            w('')
            w(f"-- ===== {topic_id} {r['topic']['name']} =====")
        extra = (';另改 ' + '、'.join(r['notes'])) if r['notes'] else ''
        w(f"-- {r['tid']} {r['node']['name']}{extra}")
        w('UPDATE cms_member_template SET ' + ', '.join(r['sets']) + ', update_time = NOW()')
        w(f"WHERE id = {r['tid']} AND advanced_config_json = CAST(@r17_l01_old_{r['tid']} AS JSON) AND @r17_l02_applied = 2;")
    w('')
    w('COMMIT;')
    w('')
    w('-- 复核(只读):改过的行应全部 updated = 1')
    w(f'SELECT id, title, update_time FROM cms_member_template WHERE id IN ({", ".join(ids)}) ORDER BY id;')
    return '\n'.join(out) + '\n'


def main():
    rows, problems, stats, orders = build()
    order_text = json.dumps(orders, ensure_ascii=False, indent=1, sort_keys=True) + '\n'
    for p in problems:
        print('PROBLEM', p, file=sys.stderr)
    text = render(rows, stats)
    print(json.dumps(stats, ensure_ascii=False), 'rows', len(rows))
    if problems:
        sys.exit(2)
    if '--check' in sys.argv:
        current = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
        current_order = open(ORDER_OUT, encoding='utf-8').read() if os.path.exists(ORDER_OUT) else ''
        if current != text or current_order != order_text:
            print('draft_r17_content_align.sql 与生成结果不一致,请重新生成', file=sys.stderr)
            sys.exit(1)
        print('OK')
        return
    open(OUT, 'w', encoding='utf-8').write(text)
    open(ORDER_OUT, 'w', encoding='utf-8').write(order_text)
    print('wrote', os.path.relpath(OUT, ROOT))


if __name__ == '__main__':
    main()
