"""r17-L16 每日城谜题库样例草稿的静态守门(不连库)。

SQL 演练在 MySQL 8 schema 副本上报过 Data too long:sys_config.config_value 只有 varchar(500),
旧样例 JSON 532 个字符。这里从 base schema 的 DDL 取真实列宽,逐列核对草稿里写入的字面量,
并按 DailyQuestionPool.Question.from 的规则核对每道题都不会被丢弃。
"""
import datetime
import json
import pathlib
import re
import unittest

from ci.sql_splitter import executable_statement, split_statements

REPO = pathlib.Path(__file__).resolve().parent.parent
BASELINE = REPO / "sql/base_schema_20260818.sql"
DRAFT = REPO / "sql/draft_20261222_daily_question_pool_sample.sql"
SWITCH = REPO / "sql/draft_20261222_author_clear_gate_switch.sql"
COLUMNS = ("config_name", "config_key", "config_value", "config_type", "create_by", "remark")


def sys_config_widths():
    ddl = BASELINE.read_text(encoding="utf-8")
    block = ddl.split("CREATE TABLE `sys_config`", 1)[1].split(") ENGINE", 1)[0]
    widths = {}
    for name, kind, size in re.findall(r"`(\w+)` (varchar|char)\((\d+)\)", block):
        widths[name] = int(size)
    return widths


def insert_literals(path=DRAFT):
    statements = [executable_statement(s).strip() for s in split_statements(path.read_text(encoding="utf-8"))]
    inserts = [s for s in statements if s.upper().startswith("INSERT INTO SYS_CONFIG")]
    assert len(inserts) == 1, inserts
    select = inserts[0].split("SELECT", 1)[1].split("FROM dual", 1)[0]
    literals = re.findall(r"'((?:[^']|'')*)'", select)
    assert len(literals) == len(COLUMNS), literals
    return dict(zip(COLUMNS, literals)), inserts[0]


class DailyQuestionPoolDraftTest(unittest.TestCase):
    def test_every_literal_fits_the_existing_column(self):
        widths = sys_config_widths()
        self.assertEqual(500, widths["config_value"], "列宽以 base schema 为准,不加宽生产列")
        for path in (DRAFT, SWITCH):
            values, _ = insert_literals(path)
            for column, value in values.items():
                self.assertLessEqual(len(value), widths[column],
                                     "%s %s 超长 %d > %d" % (path.name, column, len(value), widths[column]))

    def test_every_sample_question_survives_the_server_parser(self):
        values, _ = insert_literals()
        pool = json.loads(values["config_value"])
        self.assertEqual(3, len(pool))
        dates = []
        for item in pool:
            dates.append(datetime.date.fromisoformat(item["date"]))
            self.assertTrue(item["prompt"].strip())
            self.assertIn("【示例】", item["prompt"], "样例只放占位文字")
            ids = [o["id"] for o in item["options"]]
            self.assertGreaterEqual(len(ids), 2)
            self.assertEqual(len(ids), len(set(ids)))
            self.assertTrue(all(o["text"].strip() for o in item["options"]))
            self.assertIn(item["answerId"], ids)
        self.assertEqual(len(dates), len(set(dates)))

    def test_insert_is_guarded_by_key_so_replay_never_overwrites(self):
        values, insert = insert_literals()
        self.assertEqual("chengyin.daily.question.pool", values["config_key"])
        self.assertIn("WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'chengyin.daily.question.pool')",
                      insert)
        self.assertNotRegex(DRAFT.read_text(encoding="utf-8"), r"(?i)\b(update|delete|alter|drop|replace)\b\s")


    def test_author_clear_switch_draft_only_adds_the_key_without_overwrite(self):
        values, insert = insert_literals(SWITCH)
        self.assertEqual(("chengyin.author.clear.required", "true"), (values["config_key"], values["config_value"]))
        self.assertIn("WHERE NOT EXISTS (SELECT 1 FROM sys_config WHERE config_key = 'chengyin.author.clear.required')",
                      insert)


if __name__ == "__main__":
    unittest.main()
