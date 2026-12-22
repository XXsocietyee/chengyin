"""r17 L10/L11 内容 SQL(sql/draft_20261222_r17_l10_l11_*.sql)的静态守卫,不连库。

守卫绑定的是线上恢复后内容的 MD5,原文不进仓库,所以这里不演练生效路径(真库演练见 sql/r17/README.md 第 5 节),
只钉住文件形状:能进 runner 的事务模式、每条守卫都真的会报错、只动那 9 行、不碰版本与已发布列。
"""
import json
import pathlib
import re
import unittest

from ci.run_migration import required_transaction_declared, validate_transaction_statements
from ci.sql_splitter import executable_statement, split_statements

SQL = pathlib.Path(__file__).resolve().parent.parent / "sql"
NAME = "draft_20261222_r17_l10_l11_%s.sql"
CHANGES = ("a_finales", "b_walking_lines", "c_photo_title")
TRANSACTIONAL = CHANGES + tuple(name + "_rollback" for name in CHANGES)
FINALES = {9913129: 9913101, 9913747: 9913701, 9913951: 9913901, 9914149: 9914101, 9915159: 9915101}
ROUTES = {9913001, 9913101, 9920001}
GUARD = re.compile(r"^INSERT INTO r17_guard \(fail\)\s+SELECT '([^']+)' FROM r17_one WHERE COALESCE\(\(.+\), 0\) = 0$", re.S)
NULL_ASSERT = "id = 9915101 AND published_theme_runtime_config_json IS NULL"


def text(name):
    return (SQL / (NAME % name)).read_text(encoding="utf-8")


def statements(name):
    out = (executable_statement(s).strip().rstrip(";") for s in split_statements(text(name)))
    return [s for s in out if s]


def updates(name):
    return [s for s in statements(name) if s.startswith("UPDATE")]


def target(update):
    return int(re.search(r"\bWHERE (?:m\.)?id = (\d+)", update)[1])


class R17L10L11ContentSqlTest(unittest.TestCase):
    def test_change_and_rollback_files_run_only_in_the_runner_transaction_mode(self):
        for name in TRANSACTIONAL:
            with self.subTest(name):
                self.assertTrue(required_transaction_declared(text(name)))
                validate_transaction_statements(split_statements(text(name)))
        self.assertFalse(required_transaction_declared(text("0_backup")))

    def test_every_guard_is_preloaded_so_a_false_condition_hits_the_primary_key(self):
        for name in TRANSACTIONAL:
            with self.subTest(name):
                rows = statements(name)
                preload = [s for s in rows if s.startswith("INSERT INTO r17_guard (fail) VALUES")]
                self.assertEqual(1, len(preload))
                guards = [GUARD.match(s)[1] for s in rows if s.startswith("INSERT INTO r17_guard (fail)\nSELECT")]
                self.assertTrue(guards)
                self.assertEqual(set(guards), set(re.findall(r"\('([^']+)'\)", preload[0])))
                self.assertTrue(all(len(g) <= 80 for g in guards))
                self.assertLess(rows.index(preload[0]), rows.index(updates(name)[0]))

    def test_only_the_nine_approved_rows_change_and_every_update_is_guarded_by_content(self):
        for suffix in ("", "_rollback"):
            self.assertEqual(list(FINALES), [target(u) for u in updates("a_finales" + suffix)])
            self.assertEqual(ROUTES, {target(u) for u in updates("b_walking_lines" + suffix)})
            self.assertEqual([9920043], [target(u) for u in updates("c_photo_title" + suffix)])
        for name in TRANSACTIONAL:
            for update in updates(name):
                table, column = (("cms_topic", "journey_story_json") if name.startswith("b_")
                                 else ("cms_member_template", "advanced_config_json"))
                self.assertTrue(update.startswith("UPDATE " + table + " "))
                assigned = set(re.findall(r"(?:SET|,)\s+(?:m\.)?(\w+) = ", update))
                self.assertEqual({column, "update_by", "update_time"}, assigned)
                where = update[update.rindex("WHERE"):] if name != "a_finales" else update[update.index("\nWHERE id"):]
                if not name.startswith("c_"):
                    self.assertRegex(where, r"= '[0-9a-f]{32}'")
                self.assertIn(" AND ", where)

    def test_9915101_published_config_is_asserted_null_before_and_after_its_change(self):
        rows = statements("a_finales")
        change = next(i for i, s in enumerate(rows) if s.startswith("UPDATE") and target(s) == 9915159)
        before = [i for i, s in enumerate(rows) if s.startswith("INSERT") and "'A 9915101 改前" in s and NULL_ASSERT in s and "SELECT" in s]
        after = [i for i, s in enumerate(rows) if s.startswith("INSERT") and "'A 9915101 改后:已发布" in s and NULL_ASSERT in s]
        self.assertEqual((1, 1), (len(before), len(after)))
        self.assertLess(before[0], change)
        self.assertLess(change, after[0])
        self.assertIn(NULL_ASSERT, rows[change])

    def test_finales_have_one_right_answer_per_choice_and_free_hints(self):
        for update in updates("a_finales"):
            with self.subTest(target(update)):
                literals = [json.loads(x.replace("''", "'").replace("\\\\", "\\"))
                            for x in re.findall(r"CAST\('((?:[^']|'')*)' AS JSON\)", update)]
                first = literals[0]
                for slot in first if isinstance(first, list) else [first]:
                    self.assertEqual(1, sum(o["correct"] for o in slot["options"]))
                    self.assertEqual(len(slot["options"]), len({o["id"] for o in slot["options"]}))
                self.assertTrue(literals[1:])
                self.assertTrue(all(h["cost"] == {"points": 0} for h in literals[1:]))

    def test_fifteen_walking_lines_and_carol_follows_the_live_station_order(self):
        beats = {}
        for update in updates("b_walking_lines"):
            raw = re.search(r"CAST\('((?:[^']|'')*)' AS JSON\)", update)[1]
            beats[target(update)] = json.loads(raw.replace("''", "'").replace("\\\\", "\\"))
        self.assertEqual({9913001: 6, 9913101: 6, 9920001: 3}, {k: len(v) for k, v in beats.items()})
        ids = [b["id"] for rows in beats.values() for b in rows]
        self.assertEqual(15, len(set(ids)))
        # 第 1 / 2 / 3 站之后;线上顺序是 21 → 24(选幽灵)→ 22 → 23,挂在 23 上的话要等走完全程,永远不会说。
        self.assertEqual([(9920021, 0.25), (9920024, 0.5), (9920022, 0.75)],
                         [(b["nodeId"], b["progressMin"]) for b in beats[9920001]])
        self.assertIn("'9920021,9920024,9920022,9920023'", text("b_walking_lines"))

    def test_backup_never_overwrites_and_readback_only_reads(self):
        backup = statements("0_backup")
        self.assertEqual(2, sum(s.startswith("CREATE TABLE IF NOT EXISTS bak_r17_l10l11_") for s in backup))
        inserts = [s for s in backup if s.startswith("INSERT")]
        self.assertEqual(2, len(inserts))
        self.assertTrue(all("NOT EXISTS (SELECT 1 FROM bak_r17_l10l11_" in s for s in inserts))
        self.assertFalse(any(s.startswith(("UPDATE", "DELETE", "DROP")) for s in backup))
        self.assertTrue(all(s.startswith("SELECT") for s in statements("readback")))


if __name__ == "__main__":
    unittest.main()
