"""r17 L10/L11 内容 SQL(sql/draft_20261222_r17_l10_l11_*.sql)的静态守卫,不连库。

守卫绑定的是线上恢复后内容的 MD5,原文不进仓库,所以这里不演练生效路径(真库演练见 sql/r17/README.md 第 5 节),
只钉住文件形状:能进 runner 的事务模式、每条守卫都真的会报错、只动 A / B 的 8 行和 C 的 19 行、不碰版本与已发布列。
"""
import json
import pathlib
import re
import unittest

from ci.run_migration import required_transaction_declared, statement_assertion, validate_transaction_statements
from ci.sql_splitter import executable_statement, split_statements

SQL = pathlib.Path(__file__).resolve().parent.parent / "sql"
NAME = "draft_20261222_r17_l10_l11_%s.sql"
CHANGES = ("a_finales", "b_walking_lines", "c_photo_title")
TRANSACTIONAL = CHANGES + tuple(name + "_rollback" for name in CHANGES)
FINALES = {9913129: 9913101, 9913747: 9913701, 9913951: 9913901, 9914149: 9914101, 9915159: 9915101}
ROUTES = {9913001, 9913101, 9920001}
CAROLS = [9920001 + 100 * i for i in range(17)]
YUYUAN = {9921621: "愚园路 · 江苏路一带 · 自己找一棵树", 9921622: "中山公园一带 · 自己找一棵树"}
C_BACKUP = "bak_r17_c_photo_title"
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
        for name in ("0_backup", "c_backup", "c_preflight", "c_readback"):
            self.assertFalse(required_transaction_declared(text(name)))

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

    def test_only_the_approved_rows_change_and_every_update_is_guarded_by_content(self):
        for suffix in ("", "_rollback"):
            self.assertEqual(list(FINALES), [target(u) for u in updates("a_finales" + suffix)])
            self.assertEqual(ROUTES, {target(u) for u in updates("b_walking_lines" + suffix)})
        for name in TRANSACTIONAL:
            if name.startswith("c_"):
                continue
            for update in updates(name):
                table, column = (("cms_topic", "journey_story_json") if name.startswith("b_")
                                 else ("cms_member_template", "advanced_config_json"))
                self.assertTrue(update.startswith("UPDATE " + table + " "))
                assigned = set(re.findall(r"(?:SET|,)\s+(?:m\.)?(\w+) = ", update))
                self.assertEqual({column, "update_by", "update_time"}, assigned)
                where = update[update.rindex("WHERE"):] if name != "a_finales" else update[update.index("\nWHERE id"):]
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

    def test_c_changes_only_the_photo_title_of_the_planned_rows(self):
        change, rollback = updates("c_photo_title"), updates("c_photo_title_rollback")
        self.assertEqual((1, 1), (len(change), len(rollback)))
        title = "JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title'))"
        self.assertEqual("UPDATE cms_member_template m JOIN r17_c p ON p.template_id = m.id\n"
                         "SET m.advanced_config_json = JSON_SET(m.advanced_config_json, '$.photoCheck.title', p.new_title)\n"
                         "WHERE " + title + " = p.old_title", change[0])
        self.assertTrue(rollback[0].startswith(
            "UPDATE cms_member_template m JOIN " + C_BACKUP + " b ON b.id = m.id\n"
            "SET m.advanced_config_json = b.advanced_config_json\nWHERE " + title + " = CASE b.node_id "))

    def test_c_names_seventeen_routes_and_finds_the_last_stop_by_station_order(self):
        sql = text("c_photo_title")
        old = re.search(r"INSERT INTO r17_old \(topic_id, old_title\) VALUES(.+?);", sql, re.S)[1]
        self.assertEqual(CAROLS, [int(t) for t in re.findall(r"\((\d+), '终点 · [^']+'\)", old)])
        order = "(COALESCE(c2.sort_id, 0), COALESCE(n2.sort_id, 0), n2.id) > (COALESCE(c.sort_id, 0), COALESCE(n.sort_id, 0), n.id)"
        for name in ("c_photo_title", "c_preflight", "c_backup"):
            self.assertIn(order, text(name))
        self.assertIn("SELECT n.id, n.topic_id, n.template_id, o.old_title, '最后一棵树'", sql)
        for node, new_title in YUYUAN.items():
            self.assertRegex(sql, "'%s' FROM cms_topic_node WHERE id = %d AND topic_id = 9921601" % (new_title, node))
            self.assertIn("WHEN %d THEN '%s'" % (node, new_title), text("c_photo_title_rollback"))
            self.assertIn("WHEN %d THEN '%s'" % (node, new_title), text("c_readback"))
        # 最后一站的站点 / 模板 id 不写死
        self.assertFalse(re.findall(r"\b99(?:20|21)\d(?!01\b|21\b|22\b)\d\d\b", sql))

    def test_c_keeps_scalar_asserts_around_the_transaction(self):
        for name, count in (("c_preflight", 3), ("c_backup", 1), ("c_readback", 2)):
            with self.subTest(name):
                asserted = [s for s in split_statements(text(name)) if statement_assertion(s) == "scalar-true"]
                self.assertEqual(count, len(asserted))
        for name in ("c_preflight", "c_readback"):
            self.assertTrue(all(s.startswith("SELECT") for s in statements(name)))
            self.assertFalse(any(re.search(r"(?i)\b(INTO|FOR\s+UPDATE|LOCK\s+IN)\b", s) for s in statements(name)))
        for column in ("published_route_graph_json", "published_theme_runtime_config_json"):
            self.assertIn("t.%s LIKE '%%photoCheck%%'" % column, text("c_preflight"))
            self.assertIn("t.%s LIKE '%%photoCheck%%'" % column, text("c_photo_title"))

    def test_c_has_its_own_backup_that_never_overwrites(self):
        rows = statements("c_backup")
        self.assertTrue(rows[0].startswith("CREATE TABLE IF NOT EXISTS " + C_BACKUP + " ("))
        self.assertEqual(3, len(rows))
        self.assertIn("NOT EXISTS (SELECT 1 FROM " + C_BACKUP + " b WHERE b.id = m.id)", rows[1])
        for name in ("0_backup", "a_finales", "b_walking_lines", "readback"):
            self.assertNotIn(C_BACKUP, text(name))
            self.assertNotIn("9920043", text(name))
        for name in ("c_photo_title", "c_photo_title_rollback", "c_readback"):
            self.assertNotIn("bak_r17_l10l11", text(name))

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
