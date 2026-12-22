#!/usr/bin/env python3
"""r17-L19 草稿自检测试:python3 -m unittest scripts/content/test_r17_l19_content.py

1. D5:草稿只改题目 / 提示 / 揭晓 / 判错回复 / kit 配置,不碰剧情、旁白、过关回复、简介、音乐。
2. 不要执行:文件头写明,且每行都带 12-04 站点故事守卫(12-19 线上内容已替换 → 0 行)。
   与 L02 的关系:L02 重写、L01 不碰的模板只写 answerSource,且只认 L02 写入后的行。
3. 生成物与生成器一致。
"""
import hashlib
import json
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
    def test_137_updates_all_on_templates(self):
        self.assertEqual(len(UPDATES), 137)
        self.assertEqual(SQL.count('\nUPDATE '), 137)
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
            # story_text 只允许出现在守卫里
            text = re.sub(r"(?m)^--.*$", '', body).replace("MD5(COALESCE(story_text, ''))", '')
            self.assertNotIn(word, text, word)


class L02OrderTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.l02 = gen.load_l02()
        cls.l01 = gen.load_l01()
        cls.rows = {tid: guard for _, tid, guard in UPDATES}

    def guard_pairs(self, guard):
        return dict(re.findall(r"MD5\(COALESCE\((\w+), ''\)\) = '([0-9a-f]{32})'", guard))

    def test_l02_owned_rows_only_get_a_source_label_after_l02(self):
        owned = {tid for tid in self.rows if tid in self.l02 and tid not in self.l01}
        self.assertEqual(len(owned), 42)
        for sets, tid, guard in UPDATES:
            if tid not in owned:
                continue
            self.assertEqual(top_level_cols(sets), ['advanced_config_json', 'update_time'], tid)
            self.assertEqual(re.findall(r"'(\$\.[^']*)'", sets), ['$.answerSource'], tid)
            pairs = self.guard_pairs(guard)
            pairs.pop('story_text')
            self.assertEqual(pairs, {c: md5(v) for c, v in self.l02[tid].items()}, tid)

    def test_every_row_requires_the_1204_story(self):
        snap = {}
        for t in json.load(open(gen.SNAPSHOT, encoding='utf-8')):
            for n in t['nodes']:
                snap[n['tplId']] = n
        for tid, guard in self.rows.items():
            self.assertIn("MD5(COALESCE(story_text, '')) = '%s'" % md5(snap[tid]['storyText']), guard, tid)

    def test_header_says_do_not_run_and_states_order(self):
        self.assertIn('DO NOT RUN', SQL.split('\n', 1)[0])
        self.assertIn('L02 sql/draft_20261222_r17_l02_weak5_onsite.sql\n--   → L01 sql/draft_r17_content_align.sql → 本草稿', SQL)


class DoNotRunFilesTest(unittest.TestCase):
    """按 12-04 内容写的七份草稿:文件头与 README 都写明不要执行。"""
    FILES = ('draft_20261222_r17_l02_stopgames_reviewed', 'draft_20261222_r17_l02_weak5_onsite', 'draft_r17_content_align',
             'draft_r17_l19_content', 'draft_20261222_r17_mystery_meta_finale', 'draft_r17_L18_hangman_pool',
             'draft_20261222_r17_l10_corridor_beats')

    def test_header_and_readme(self):
        sql_dir = os.path.dirname(gen.OUT)
        readme = open(os.path.join(sql_dir, 'r17', 'README.md'), encoding='utf-8').read()
        banned = readme[readme.index('## 4. 不要执行'):]
        for name in self.FILES:
            with open(os.path.join(sql_dir, name + '.sql'), encoding='utf-8') as handle:
                self.assertIn('DO NOT RUN', handle.readline(), name)
            self.assertIn(name, banned)
            self.assertNotIn(name, readme[:readme.index('## 4. 不要执行')], name)


class GeneratedFileTest(unittest.TestCase):
    def test_generated_file_matches(self):
        sql, *_ = gen.build()
        self.assertEqual(sql, SQL)


if __name__ == '__main__':
    unittest.main()
