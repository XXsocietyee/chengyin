"""r17 内容草稿真库演练:L02 stopgames → L02 weak5 → L01 → L19(MySQL 8,一次性 scratch 库)。

为什么要有它:第二轮 SQL 演练发现 L01 的 sql/draft_r17_content_align.sql 在 L02 之后执行时 57 行一行没改、
也不报错 —— 守卫 `MD5(advanced_config_json) = <applied 字面量的 MD5>` 永远不成立:advanced_config_json 是
JSON 列(migration_20260822_advanced_game_runtime.sql),MySQL 存的是规范化后的二进制 JSON,读出来的文本
是重新序列化的(键按长度排序、`": "`/`", "` 带空格),和写入时的字面量逐字节不同。L01 不改,L19 的
「L01 已执行」守卫(`$.qa.optionOrder IS NOT NULL` + L01 写入的 hint1)随之落空,也跳过大半。

本演练:
  base schema 基线 → advanced_config_json 迁移 → 按生产导出快照(docs/handoff/official-20-topics-snapshot.json)
  种下 20 条官方路线的 193 个模板 / 节点(advanced_config_json 用最后写入它的 applied SQL 字面量,和生产一样经
  JSON 列规范化)→ 依次执行 L02 两份、L01、L19,逐条记录改动行数。钉住:
  ① L02 之后 L01 的闸门 = 2,57 条 UPDATE 每条恰好改 1 行,结果等于生成器的目标值;
  ② 第二遍 L01 改 0 行(幂等);
  ③ 线上内容与快照不同(模拟别处改过)的行,L01 不动;L02 没执行时 L01 一行都不动;
  ④ L01 之后 L19 对这 57 个选项题模板的 UPDATE 不再因「L01 未执行」被跳过。

  ⑤ 七份「不要执行」草稿(sql/r17/README.md 第 4 节)在换过的内容上合计 0 行、内容不变;在 12-04 内容上 L10 / L11 能生效
     (证明 0 行来自守卫,不是语句写坏了)。12-19 线上整体替换了 193 个模板的故事、题面和过关回复,这里照此改写种子;
     恢复稿本身不进仓库,本地可用 R17_RESTORED_CONTENT=<json> 换成真实内容再跑一遍。

L02 / L19 草稿在各自分支上;仓库里没有时从 origin/feat/r17-L02、origin/feat/r17-L19 读(git show)。

本地跑法(只连回环地址的 scratch MySQL 8,绝不连生产):
  CHENGYIN_MYSQL_IT=1 CHENGYIN_MYSQL_IT_HOST=127.0.0.1 CHENGYIN_MYSQL_IT_PORT=3306 \
  CHENGYIN_MYSQL_IT_USER=root CHENGYIN_MYSQL_IT_PASSWORD=root \
  python3 -m unittest -v ci.test_r17_content_sql_rehearsal_mysql_integration
  加 R17_REHEARSAL_REPORT=<文件> 把每条语句的改动行数写成表。
"""
import json
import os
import pathlib
import re
import subprocess
import sys
import unittest
import uuid

import pymysql

from ci.run_migration import assert_mysql_server_provenance
from ci.sql_splitter import executable_statement, split_statements
from scripts.e2e.build_schema import BASELINE, run_file

REPO = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "scripts/content"))
import r17_content_align as gen  # noqa: E402

ADVANCED_MIGRATION = REPO / "chengyinhub-admin/sql/migration_20260822_advanced_game_runtime.sql"
SNAPSHOT = REPO / "docs/handoff/official-20-topics-snapshot.json"
L01 = "sql/draft_r17_content_align.sql"
L02_STOPGAMES = ("sql/draft_20261222_r17_l02_stopgames_reviewed.sql", "origin/feat/r17-L02")
L02_WEAK5 = ("sql/draft_20261222_r17_l02_weak5_onsite.sql", "origin/feat/r17-L02")
L19 = ("sql/draft_r17_l19_content.sql", "origin/feat/r17-L19")
DO_NOT_RUN = (L02_STOPGAMES[0], L02_WEAK5[0], L01, L19[0], "sql/draft_20261222_r17_mystery_meta_finale.sql",
              "sql/draft_r17_L18_hangman_pool.sql", "sql/draft_20261222_r17_l10_corridor_beats.sql")
SCHEMA_PREFIX = "cy_r17_content_it_"
UPDATE_ID = re.compile(r"^\s*UPDATE\s+cms_member_template\b.*?\bWHERE\s+(?:t\.)?id\s*=\s*(\d+)", re.S | re.I)


def draft_text(rel, ref=None):
    path = REPO / rel
    if path.exists():
        return path.read_text(encoding="utf-8")
    if ref is None:
        raise FileNotFoundError(rel)
    try:
        return subprocess.check_output(["git", "-C", str(REPO), "show", f"{ref}:{rel}"],
                                       text=True, encoding="utf-8", stderr=subprocess.PIPE)
    except subprocess.CalledProcessError as error:
        raise FileNotFoundError(f"{rel}: 仓库里没有,{ref} 也读不到({error.stderr.strip()})") from error


def statements(text):
    for st in split_statements(text):
        sql = executable_statement(st).strip().rstrip(";")
        if sql:
            yield sql


class R17ContentSqlRehearsalMysqlIntegrationTest(unittest.TestCase):
    report = []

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
            version, comment = cursor.fetchone()
            assert_mysql_server_provenance(version, comment)
        cls.drafts = {
            "L02 stopgames": draft_text(*L02_STOPGAMES),
            "L02 weak5": draft_text(*L02_WEAK5),
            "L01": draft_text(L01),
            "L19": draft_text(*L19),
        }
        cls.rows, problems, _stats, _orders = gen.build()
        if problems:
            raise RuntimeError(f"generator problems: {problems}")
        cls.l01_ids = [int(r["tid"]) for r in cls.rows]

    @classmethod
    def tearDownClass(cls):
        if hasattr(cls, "admin"):
            if not cls.schema.startswith(SCHEMA_PREFIX):
                raise RuntimeError("refusing to drop an unvalidated scratch schema")
            with cls.admin.cursor() as cursor:
                cursor.execute(f"DROP DATABASE IF EXISTS `{cls.schema}`")
            cls.admin.close()
        out = os.environ.get("R17_REHEARSAL_REPORT")
        if out and cls.report:
            pathlib.Path(out).write_text("\n".join(cls.report) + "\n", encoding="utf-8")

    # ---------- fixture ----------
    def setUp(self):
        with self.admin.cursor() as cursor:
            cursor.execute(f"DROP DATABASE IF EXISTS `{self.schema}`")
            cursor.execute(f"CREATE DATABASE `{self.schema}` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci")
        connection = self.connect()
        try:
            results = []
            ok = run_file(connection.cursor(), BASELINE, BASELINE.name, results, False)
            self.assertTrue(ok, (BASELINE.name, results))
            # 列定义与 ADVANCED_MIGRATION 逐字相同(JSON NULL)。整份迁移挂在 preference_json 之后,
            # 那一列来自另一条迁移;这里只需要这一列的类型,所以只加它,并核对迁移里确实是 JSON。
            self.assertIn("ADD COLUMN advanced_config_json JSON NULL",
                          ADVANCED_MIGRATION.read_text(encoding="utf-8"))
            with connection.cursor() as cursor:
                cursor.execute("ALTER TABLE cms_member_template ADD COLUMN advanced_config_json JSON NULL")
        finally:
            connection.close()
        self.seed_official_topics()

    def connect(self):
        return pymysql.connect(host=self.host, port=self.port, user=self.user, password=self.password,
                               database=self.schema, autocommit=True, charset="utf8mb4")

    def seed_official_topics(self):
        """生产导出快照 → 模板 / 节点行。advanced_config_json 优先用 applied SQL 字面量(与生产写入同源)。"""
        literals = gen.applied_literals()
        snapshot = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
        connection = self.connect()
        try:
            with connection.cursor() as cursor:
                for topic in snapshot:
                    for node in topic["nodes"]:
                        tid, adv = node["tplId"], node.get("adv")
                        raw = literals.get(tid)
                        if adv is None:
                            raw = None
                        elif raw is None or json.loads(raw) != adv:
                            raw = gen.compact(adv)
                        cursor.execute(
                            "INSERT INTO cms_member_template (id, member_id, title, question_name, hint1, hint2, "
                            "answer_reveal, story_text, advanced_config_json, create_time) "
                            "VALUES (%s, 1, %s, %s, %s, %s, %s, %s, %s, NOW())",
                            (tid, node.get("tplTitle") or node["name"], node.get("questionName") or None,
                             node.get("hint1") or None, node.get("hint2") or None,
                             node.get("answerReveal") or None, node.get("storyText") or None, raw))
                        cursor.execute("INSERT INTO cms_topic_node (id, topic_id, chapter_id, name, template_id) "
                                       "VALUES (%s, %s, %s, %s, %s)",
                                       (node["id"], topic["id"], node.get("chapterId") or 0, node["name"], tid))
        finally:
            connection.close()

    # ---------- runner ----------
    def run_draft(self, label):
        """逐条执行(同一连接,会话变量保留);返回 [(模板 id, 改动行数)] 与闸门值。"""
        counts, gate = [], None
        connection = self.connect()
        try:
            with connection.cursor() as cursor:
                for sql in statements(self.drafts[label]):
                    cursor.execute(sql)
                    if re.match(r"\s*SELECT\s+@r17_l02_applied\b", sql, re.I):
                        gate = cursor.fetchone()[0]
                    m = UPDATE_ID.match(sql)
                    if m:
                        counts.append((int(m.group(1)), cursor.rowcount))
        finally:
            connection.close()
        return counts, gate

    def record(self, title, label, counts, gate=None):
        changed = sum(1 for _, n in counts if n > 0)
        self.report.append(f"## {title} · {label}: {len(counts)} 条 UPDATE,改动 {changed} 条 / "
                           f"{sum(n for _, n in counts)} 行" + ("" if gate is None else f",闸门 = {gate}"))
        self.report.extend(f"  {tid}\t{n}" for tid, n in counts)

    def row(self, tid):
        connection = self.connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT hint1, hint2, answer_reveal, advanced_config_json "
                               "FROM cms_member_template WHERE id = %s", (tid,))
                return cursor.fetchone()
        finally:
            connection.close()

    def expected(self, r):
        """生成器 rows[i] 的目标值:未出现在 SET 里的列保持种子值(None 表示不检查)。"""
        want = {}
        for s in r["sets"]:
            col, _, value = s.partition(" = ")
            if col == "advanced_config_json":
                want[col] = json.loads(gen.mysql_unescape(value[1:-1]))
            else:
                want[col] = None if value == "NULL" else gen.mysql_unescape(value[1:-1])
        return want

    def assert_l01_applied(self):
        for r in self.rows:
            hint1, hint2, reveal, adv = self.row(int(r["tid"]))
            got = {"hint1": hint1, "hint2": hint2, "answer_reveal": reveal, "advanced_config_json": json.loads(adv)}
            for col, value in self.expected(r).items():
                self.assertEqual(value, got[col], f"{r['tid']} {col}")

    # ---------- tests ----------
    def test_l02_then_l01_then_l19_changes_exactly_the_intended_rows_and_is_idempotent(self):
        for label in ("L02 stopgames", "L02 weak5"):
            counts, _ = self.run_draft(label)
            self.record("第一遍", label, counts)

        counts, gate = self.run_draft("L01")
        self.record("第一遍", "L01", counts, gate)
        self.assertEqual(2, gate)
        self.assertEqual(self.l01_ids, [tid for tid, _ in counts])
        self.assertEqual([1] * len(self.l01_ids), [n for _, n in counts],
                         [tid for tid, n in counts if n != 1])
        self.assert_l01_applied()

        l19_counts, _ = self.run_draft("L19")
        self.record("第一遍", "L19", l19_counts)
        skipped_l01_rows = [tid for tid, n in l19_counts if tid in self.l01_ids and n == 0]
        self.assertEqual([], skipped_l01_rows, "L19 仍把 L01 的选项题行当成「L01 未执行」跳过")
        self.assertEqual([], [tid for tid, n in l19_counts if n != 1])

        counts, gate = self.run_draft("L01")
        self.record("第二遍", "L01", counts, gate)
        self.assertEqual(2, gate)
        self.assertEqual([0] * len(self.l01_ids), [n for _, n in counts])
        l19_again, _ = self.run_draft("L19")
        self.record("第二遍", "L19", l19_again)
        self.assertEqual([], [tid for tid, n in l19_again if n])

    CONTENT_COLUMNS = ("question_name", "hint1", "hint2", "answer_reveal", "story_text", "advanced_config_json")

    def replace_content(self, restored=None):
        """12-19 那次替换:所有模板的故事、题面、过关回复都换过;给了真实恢复稿就用它。"""
        connection = self.connect()
        try:
            with connection.cursor() as cursor:
                if restored is None:
                    cursor.execute("UPDATE cms_member_template SET story_text = CONCAT('换过的', COALESCE(story_text, '')), "
                                   "question_name = CONCAT('换过的', COALESCE(question_name, ''))")
                    cursor.execute("UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, "
                                   "'$.outcomeRules.pass.reply', '换过的') WHERE "
                                   "JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply') IS NOT NULL")
                    return
                for row in json.loads(pathlib.Path(restored).read_text(encoding="utf-8"))["cms_member_template"]:
                    values = [json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v
                              for v in (row.get(c) for c in self.CONTENT_COLUMNS)]
                    cursor.execute("UPDATE cms_member_template SET " + ", ".join(c + " = %s" for c in self.CONTENT_COLUMNS)
                                   + " WHERE id = %s", (*values, row["id"]))
        finally:
            connection.close()

    def run_do_not_run_files(self):
        """每份草稿改动的行数,以及跑完后题目与路线内容是否一字未变。"""
        connection = self.connect()
        try:
            with connection.cursor() as cursor:
                def content():
                    cursor.execute("SELECT id, " + ", ".join(self.CONTENT_COLUMNS) + " FROM cms_member_template ORDER BY id")
                    templates = cursor.fetchall()
                    cursor.execute("SELECT id, journey_story_json FROM cms_topic ORDER BY id")
                    return templates, cursor.fetchall()
                before, changed = content(), {}
                for rel in DO_NOT_RUN:
                    changed[rel] = 0
                    for sql in statements(draft_text(rel)):
                        cursor.execute(sql)
                        if re.match(r"\s*UPDATE\b", sql, re.I):
                            changed[rel] += cursor.rowcount
                return changed, content() == before
        finally:
            connection.close()

    def prepare_l10_topics(self):
        connection = self.connect()
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() "
                               "AND table_name = 'cms_topic' AND column_name = 'journey_story_json'")
                if cursor.fetchone()[0] == 0:
                    cursor.execute("ALTER TABLE cms_topic ADD COLUMN journey_story_json TEXT NULL")
                cursor.execute("UPDATE cms_topic_node SET latitude = '31.2', longitude = '121.4'")
                for topic in (9913001, 9913101):   # 种子只有模板与站点,L10 改的是主题行
                    cursor.execute("INSERT IGNORE INTO cms_topic (id, name, member_id) VALUES (%s, 'it', 1)", (topic,))
        finally:
            connection.close()

    def test_do_not_run_files_change_nothing_once_the_content_was_replaced(self):
        self.prepare_l10_topics()
        restored = os.environ.get("R17_RESTORED_CONTENT")
        for source in [None] + ([restored] if restored else []):
            self.replace_content(source)
            changed, untouched = self.run_do_not_run_files()
            self.assertEqual({rel: 0 for rel in DO_NOT_RUN}, changed, source or "改写过的种子")
            self.assertTrue(untouched)

    def test_do_not_run_guards_do_match_the_1204_content(self):
        self.prepare_l10_topics()
        changed, untouched = self.run_do_not_run_files()
        self.assertFalse(untouched)
        self.assertEqual(5, changed["sql/draft_20261222_r17_mystery_meta_finale.sql"])
        self.assertEqual(2, changed["sql/draft_20261222_r17_l10_corridor_beats.sql"], "这里没种颂歌,只有两条城市路线")
        self.assertEqual({14, 53, 57, 137}, {changed[rel] for rel in DO_NOT_RUN[:4]})

    def test_l01_leaves_drifted_rows_alone_and_does_nothing_before_l02(self):
        counts, gate = self.run_draft("L01")
        self.record("L02 未执行", "L01", counts, gate)
        self.assertEqual(0, gate)
        self.assertEqual([], [tid for tid, n in counts if n])

        for label in ("L02 stopgames", "L02 weak5"):
            self.run_draft(label)
        drift_json, drift_hint = self.l01_ids[0], int(next(r["tid"] for r in self.rows
                                                         if not any(s.startswith("advanced_config_json")
                                                                    for s in r["sets"])))
        connection = self.connect()
        try:
            with connection.cursor() as cursor:
                # 线上被别处改过:配置里任意一个值不同(这里改 lead)→ 整行不动
                cursor.execute("UPDATE cms_member_template SET advanced_config_json = "
                               "JSON_SET(advanced_config_json, '$.qa.lead', '编辑器里改过') WHERE id = %s",
                               (drift_json,))
                cursor.execute("UPDATE cms_member_template SET advanced_config_json = "
                               "JSON_SET(advanced_config_json, '$.qa.lead', '编辑器里改过') WHERE id = %s",
                               (drift_hint,))
        finally:
            connection.close()
        counts, gate = self.run_draft("L01")
        self.record("两行被别处改过", "L01", counts, gate)
        self.assertEqual(2, gate)
        self.assertEqual({drift_json, drift_hint}, {tid for tid, n in counts if n == 0})
        self.assertEqual(len(self.l01_ids) - 2, sum(n for _, n in counts))


if __name__ == "__main__":
    unittest.main()
