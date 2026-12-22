#!/usr/bin/env python3
"""r17-L19 草稿自检测试:python3 -m unittest scripts/content/test_r17_l19_content.py

1. D5:草稿只改题目 / 提示 / 揭晓 / 判错回复 / kit 配置,不碰剧情、旁白、过关回复、简介、音乐。
2. 与 L02 草稿的执行顺序(L01 → L02 → L19):L02 重写过的模板,本草稿整行不动;L02 没跑时照常修。
3. 生成物与生成器一致。
"""
import hashlib
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import r17_l19_content as gen  # noqa: E402

SQL = open(gen.OUT, encoding='utf-8').read()
UPDATES = re.findall(r"^UPDATE cms_member_template SET (.*?)\nWHERE id = (\d+)\n(.*?);$", SQL, re.S | re.M)

ALLOWED_COLS = {'hint1', 'hint2', 'answer_reveal', 'question_name', 'advanced_config_json', 'update_time'}
ALLOWED_PATHS = re.compile(
    r"^\$\.(answerSource"
    r"|hintLadder\[\d+\]\.payload"
    r"|outcomeRules\.fail\.reply"
    r"|qa\.(title|lead|options\[\d+\]\.(fb|label))"
    r"|compass\.(bearing|tolerance|hint)"
    r"|sort\.(prompt|items\[\d+\]\.label))$")


def md5(s):
    return hashlib.md5((s or '').encode('utf-8')).hexdigest()


def top_level_cols(sets):
    cols, depth, i, quote = [], 0, 0, False
    start = 0
    while i < len(sets):
        ch = sets[i]
        if quote:
            if ch == '\\':
                i += 1
            elif ch == "'":
                if sets[i + 1:i + 2] == "'":
                    i += 1
                else:
                    quote = False
        elif ch == "'":
            quote = True
        elif ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        elif ch == ',' and depth == 0:
            cols.append(sets[start:i])
            start = i + 1
        i += 1
    cols.append(sets[start:])
    return [re.match(r"\s*(\w+)\s*=", c).group(1) for c in cols]


class D5ScopeTest(unittest.TestCase):
    def test_152_updates_all_on_templates(self):
        self.assertEqual(len(UPDATES), 152)
        self.assertEqual(SQL.count('\nUPDATE '), 152)
        self.assertNotRegex(SQL, r"(?m)^UPDATE (?!cms_member_template )")
        self.assertNotRegex(SQL, r"(?im)^\s*(DELETE|INSERT|ALTER|DROP|TRUNCATE)\b")

    def test_only_puzzle_columns(self):
        for sets, tid, _ in UPDATES:
            self.assertLessEqual(set(top_level_cols(sets)), ALLOWED_COLS, tid)

    def test_only_puzzle_json_paths(self):
        for sets, tid, _ in UPDATES:
            m = re.search(r"JSON_SET\(advanced_config_json, (.*)\)", sets)
            if not m:
                continue
            for path in re.findall(r"'(\$\.[^']*)'", m.group(1)):
                self.assertRegex(path, ALLOWED_PATHS, (tid, path))

    def test_no_story_or_music_fields_anywhere(self):
        body = SQL[SQL.index('START TRANSACTION;'):]
        for word in ('story_text', 'storyText', 'pass.reply', 'description', 'question_audio', 'chapter', 'blocks'):
            self.assertNotIn(word, re.sub(r"(?m)^--.*$", '', body), word)


class L02OrderTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.l02 = gen.load_l02()
        cls.l01 = gen.load_l01()
        cls.rows = {tid: guard for _, tid, guard in UPDATES}

    def guard_pairs(self, guard):
        m = re.search(r"NOT \(((?:MD5\(COALESCE\(\w+, ''\)\) = '[0-9a-f]{32}'(?: AND )?)+)\)", guard)
        return m and dict(re.findall(r"MD5\(COALESCE\((\w+), ''\)\) = '([0-9a-f]{32})'", m.group(1)))

    def test_every_l02_template_has_not_applied_guard(self):
        overlap = set(self.rows) & set(self.l02)
        self.assertGreater(len(overlap), 50)
        for tid in overlap:
            pairs = self.guard_pairs(self.rows[tid])
            self.assertTrue(pairs, tid)
            want = {c: md5(v) for c, v in self.l02[tid].items()}
            self.assertEqual(pairs, want, tid)

    def test_guard_blocks_after_l02_and_passes_before(self):
        snap = {}
        import json
        for t in json.load(open(gen.SNAPSHOT, encoding='utf-8')):
            for n in t['nodes']:
                snap[n['tplId']] = n
        key = {'hint1': 'hint1', 'hint2': 'hint2', 'answer_reveal': 'answerReveal', 'question_name': 'questionName'}
        for tid in set(self.rows) & set(self.l02):
            pairs = self.guard_pairs(self.rows[tid])
            after_l02 = {c: md5(self.l02[tid][c]) for c in pairs}
            self.assertEqual(after_l02, pairs, tid)                       # L02 跑过 → NOT(...) 为假 → 不动
            n = snap[tid]
            pre_snap = {c: md5(n[key[c]]) for c in pairs}
            self.assertNotEqual(pre_snap, pairs, tid)                     # 快照态 → 照常修
            if tid in self.l01:
                pre_l01 = {c: md5(self.l01[tid].get(c, n[key[c]])) for c in pairs}
                self.assertNotEqual(pre_l01, pairs, tid)                  # L01 后 → 照常修

    def test_no_guard_on_rows_l02_does_not_touch(self):
        for tid, guard in self.rows.items():
            if tid not in self.l02:
                self.assertNotIn('AND NOT (', guard, tid)

    def test_header_states_order(self):
        self.assertIn('L01 sql/draft_r17_content_align.sql → L02', SQL)


class GeneratedFileTest(unittest.TestCase):
    def test_generated_file_matches(self):
        sql, *_ = gen.build()
        self.assertEqual(sql, SQL)


if __name__ == '__main__':
    unittest.main()
