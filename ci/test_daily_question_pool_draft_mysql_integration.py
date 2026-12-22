"""r17-L16 每日城谜题库样例草稿的真库演练(一次性 scratch 库,只连 localhost)。

base schema 基线 → 草稿执行两遍(严格 sql_mode,与 MySQL 8 默认一致)。钉住:
  ① 第一遍写入一行,config_value 与草稿字面量逐字相同(没有被截断);
  ② 第二遍零变更;
  ③ 已有同名键(内容组改过)时不覆盖。
"""
import os
import pathlib
import unittest
import uuid

import pymysql

from ci.run_migration import assert_mysql_server_provenance
from ci.test_daily_question_pool_draft import DRAFT, insert_literals
from scripts.e2e.build_schema import BASELINE, run_file

SCHEMA_PREFIX = "cy_daily_pool_it_"
KEY = "chengyin.daily.question.pool"
STRICT = "ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION"


class DailyQuestionPoolDraftMysqlIntegrationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.environ.get("CHENGYIN_MYSQL_IT") != "1":
            raise RuntimeError("MySQL IT fail closed: CHENGYIN_MYSQL_IT=1 is required")
        cls.host = os.environ["CHENGYIN_MYSQL_IT_HOST"]
        cls.port = int(os.environ["CHENGYIN_MYSQL_IT_PORT"])
        cls.user = os.environ.get("CHENGYIN_MYSQL_IT_USER", "root")
        cls.password = os.environ.get("CHENGYIN_MYSQL_IT_PASSWORD", "")
        if cls.host not in {"127.0.0.1", "localhost", "::1"}:
            raise RuntimeError("MySQL IT only accepts an explicit localhost scratch server")
        cls.schema = SCHEMA_PREFIX + uuid.uuid4().hex[:12]
        cls.admin = pymysql.connect(host=cls.host, port=cls.port, user=cls.user,
                                    password=cls.password, autocommit=True)
        with cls.admin.cursor() as cursor:
            cursor.execute("SELECT VERSION(), @@version_comment")
            assert_mysql_server_provenance(*cursor.fetchone())

    @classmethod
    def tearDownClass(cls):
        if hasattr(cls, "admin"):
            if not cls.schema.startswith(SCHEMA_PREFIX):
                raise RuntimeError("refusing to drop an unvalidated scratch schema")
            with cls.admin.cursor() as cursor:
                cursor.execute(f"DROP DATABASE IF EXISTS `{cls.schema}`")
                cursor.execute("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name=%s",
                               (cls.schema,))
                if cursor.fetchone()[0] != 0:
                    raise RuntimeError("scratch schema cleanup readback failed")
            cls.admin.close()

    def setUp(self):
        with self.admin.cursor() as cursor:
            cursor.execute(f"DROP DATABASE IF EXISTS `{self.schema}`")
            cursor.execute(f"CREATE DATABASE `{self.schema}` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci")
        self.assertEqual((True, []), self.run_sql_file(BASELINE))

    def connect(self):
        connection = pymysql.connect(host=self.host, port=self.port, user=self.user, password=self.password,
                                     database=self.schema, autocommit=True, charset="utf8mb4")
        with connection.cursor() as cursor:
            cursor.execute("SET SESSION sql_mode=%s", (STRICT,))
        return connection

    def run_sql_file(self, path):
        connection = self.connect()
        try:
            results = []
            ok = run_file(connection.cursor(), path, path.name, results, False)
            return ok, results
        finally:
            connection.close()

    def query(self, sql, args=()):
        connection = self.connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute(sql, args)
                return cursor.fetchall()
        finally:
            connection.close()

    def snapshot(self):
        return self.query("SELECT config_id, config_name, config_key, config_value, config_type, create_by, "
                          "create_time, remark FROM sys_config ORDER BY config_id")

    def test_inserts_untruncated_once_and_replays_without_change(self):
        expected, _ = insert_literals()
        self.assertEqual((True, []), self.run_sql_file(DRAFT))
        rows = self.query("SELECT config_value, config_type, remark FROM sys_config WHERE config_key=%s", (KEY,))
        self.assertEqual(((expected["config_value"], "N", expected["remark"]),), rows)
        first = self.snapshot()
        self.assertEqual((True, []), self.run_sql_file(DRAFT))
        self.assertEqual(first, self.snapshot(), "第二遍必须零变更")

    def test_existing_key_is_never_overwritten(self):
        connection = self.connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute("INSERT INTO sys_config(config_name,config_key,config_value,config_type,create_by,"
                               "create_time) VALUES('每日城谜题库',%s,'[]','N','admin',NOW())", (KEY,))
        finally:
            connection.close()
        before = self.snapshot()
        self.assertEqual((True, []), self.run_sql_file(DRAFT))
        self.assertEqual(before, self.snapshot())


if __name__ == "__main__":
    unittest.main()
