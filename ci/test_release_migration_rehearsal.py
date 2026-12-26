#!/usr/bin/env python3
"""发布迁移包的静态契约（不连库）：pack 与 HEAD 一致、预检只读且覆盖全部发布迁移（当前包 release-closeout-20261222）。"""
import copy
import hashlib
import json
import pathlib
import re
import sys
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "ci"))

from ci import release_migration_rehearsal as rehearsal  # noqa: E402
from ci.sql_splitter import split_statements, executable_statement  # noqa: E402

PACK = json.loads(rehearsal.PACK_JSON.read_text(encoding="utf-8"))
PRECHECK = rehearsal.PRECHECK_SQL.read_text(encoding="utf-8")
# 10-29 包：其迁移已随生产基线 fa8a9d00 落库；保留为历史记录，演练在基线阶段继续用它的预检与负控。
PREVIOUS = json.loads(rehearsal.PREVIOUS_PACK_JSON.read_text(encoding="utf-8"))
PRODUCTION_BASELINE = "fa8a9d00021969371333cc3142fc1b59eb93f6fb"
RELEASE_IDS = [m["migrationId"] for m in PACK["migrations"]]
# 12-01 包的 3 项原样并入本包（与 12-01 取代 10-29 的方式相同：同一生产基线，发布集 = fa8a9d00 之后的全部迁移）。
CARRIED_OVER = ["20261126_club_post_hide_lane", "20261127_prefab_life_worldclass", "20261201_whole_yuan_prices"]
SUPERSEDED = json.loads((rehearsal.SUPERSEDED_PACK_DIR / "release-migration-pack.json").read_text(encoding="utf-8"))
PRE_DEPLOY_REQUIRED = {"20261202_promo_code", "20261203_support_ticket", "20261213_newcomer_promo_code", "20261217_member_hero_bg",
                       "20261222_apple_pass", "20261222_apple_pass_notification_shape", "20261222_member_age_band",
                       "20261126_club_post_hide_lane", "content_i18n_preset_tables_20261222", "20261210_external_game",
                       "20261222_club_event_timezone", "20261226_registration_timezone",
                       "20261222_play_crew", "20261219_im_dm_gate_group_extras"}
WRITE_WORDS = re.compile(r"\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|CREATE|DROP|TRUNCATE|RENAME|GRANT|REVOKE|"
                         r"SET|PREPARE|EXECUTE|CALL|LOCK|HANDLER|LOAD|START|BEGIN|COMMIT|ROLLBACK|USE)\b",
                         re.IGNORECASE)
# b11 对照的脚本（12-26 刷新起已在本包，发布集第 270 位）及其建表语句首次出现的 master 提交。
IM_SCRIPT = "chengyinhub-admin/sql/migration_20261219_im_dm_gate_group_extras.sql"
IM_SCRIPT_COMMIT = "50b02d44c80ef56a52ed502236840a11b594599e"
QUOTED = re.compile(r"'(?:[^'\\]|\\.|'')*'")


class ReleaseMigrationPackTest(unittest.TestCase):
    def test_pack_matches_head_release_set(self):
        _, computed = rehearsal.release_set(PACK)
        rehearsal.compare_pack(PACK, computed)
        self.assertEqual(len(PACK["migrations"]), len(computed))

    def test_release_set_is_diff_from_production_fa8a9d00(self):
        """生产 master fa8a9d00 是基线；发布集恰是其后新增的全部迁移（含 12-01 包的 3 项），没有修改/删除。"""
        self.assertEqual(PRODUCTION_BASELINE, PACK["baseline"]["commit"])
        self.assertNotIn("reconstruction", PACK["baseline"])
        self.assertEqual(rehearsal.PREVIOUS_PACK_JSON.relative_to(ROOT).as_posix(), PACK["previousPack"])
        diff, computed = rehearsal.release_set(PACK)
        self.assertEqual(PRODUCTION_BASELINE, diff["base"])
        self.assertEqual(RELEASE_IDS, [m["migrationId"] for m in computed])
        self.assertEqual({"ADDED"}, {m["change"] for m in computed})
        self.assertGreaterEqual(len(RELEASE_IDS), 42)
        self.assertTrue(set(CARRIED_OVER) <= set(RELEASE_IDS))
        self.assertEqual(CARRIED_OVER, PACK["supersedes"]["carriedOver"])
        self.assertEqual(SUPERSEDED["baseline"]["commit"], PACK["baseline"]["commit"])
        old = {m["migrationId"]: m for m in SUPERSEDED["migrations"]}
        for item in PACK["migrations"]:
            if item["migrationId"] in old:
                self.assertEqual(old[item["migrationId"]]["sha256"], item["sha256"])

    def test_baseline_plan_is_every_migration_at_production_baseline(self):
        """基线 = fa8a9d00 上全部迁移：10-29 参考基线段（合成行之前）+ 10-29 包 + 其后 22 项；拼不齐即 fail-closed。"""
        from ci.migration_ledger import build_manifest
        diff, computed = rehearsal.release_set(PACK)
        migrations = build_manifest(ROOT, target_commit=diff["head"],
                                    dependency_path=ROOT / "ci/migration-dependencies.json")["migrations"]
        release_ids = [m["migrationId"] for m in computed]
        plan = rehearsal.baseline_plan(PACK, PREVIOUS, migrations, release_ids)
        self.assertNotIn("content_i18n_20261209", [m["migrationId"] for m in plan["stageA"] + plan["stageB"]])
        late = PREVIOUS["baseline"]["reconstruction"]["addedAfterPackSource"]
        b_ids = [m["migrationId"] for m in plan["stageB"]]
        self.assertEqual(len(PREVIOUS["migrations"]) - len(rehearsal.REPLACED_UNAPPLIED) + len(late), len(b_ids))
        self.assertIn(rehearsal.HAZARD_MIGRATION, b_ids)
        self.assertFalse(set(release_ids) & (set(b_ids) | {m["migrationId"] for m in plan["stageA"]}))
        self.assertFalse(set(rehearsal.REPLACED_UNAPPLIED) & set(b_ids))
        self.assertEqual(sorted(rehearsal.REPLACED_UNAPPLIED), sorted(plan["replaced"]))
        ledger = [m["migrationId"] for m in migrations]
        for stage in (plan["stageA"], plan["stageB"]):
            positions = [ledger.index(m["migrationId"]) for m in stage]
            self.assertEqual(sorted(positions), positions)

        def broken(mutate):
            pack, previous = copy.deepcopy(PACK), copy.deepcopy(PREVIOUS)
            mutate(pack, previous)
            with self.assertRaises(SystemExit):
                rehearsal.baseline_plan(pack, previous, migrations, release_ids)
        broken(lambda p, q: p["baseline"].update(commit=q["baseline"]["reconstruction"]["anchorCommit"][:8]))
        broken(lambda p, q: p["baseline"].update(baselineMigrationCount=p["baseline"]["baselineMigrationCount"] + 1))
        broken(lambda p, q: q["baseline"]["reconstruction"]["addedAfterPackSource"].pop())
        broken(lambda p, q: q["migrations"].pop(0))
        broken(lambda p, q: p["baseline"]["phases"].update(addedAfterHistoricalPack=21))
        with self.assertRaises(SystemExit):
            rehearsal.baseline_plan(PACK, PREVIOUS, migrations, release_ids + [b_ids[0]])

    def test_previous_pack_is_frozen(self):
        rehearsal.verify_previous_pack(PACK)
        pinned = PACK["baseline"]["phases"]["historicalPackSha256"]
        self.assertEqual(6, len(pinned))
        for name in pinned:
            pack = copy.deepcopy(PACK)
            pack["baseline"]["phases"]["historicalPackSha256"][name] = "0" * 64
            with self.assertRaises(SystemExit):
                rehearsal.verify_previous_pack(pack)
        pack = copy.deepcopy(PACK)
        pack["baseline"]["phases"]["historicalPackSha256"].pop(
            "docs/delivery/release-closeout-20261201/release-migration-pack.json")
        with self.assertRaises(SystemExit):
            rehearsal.verify_previous_pack(pack)

    def test_xmas_seed_baseline_is_pinned_before_the_christmas_migrations(self):
        parts = rehearsal.baseline_seed_parts(PACK)
        self.assertEqual(len(PACK["baselineSeeds"]["xmas"]["partSha256"]), len(parts))
        joined = b"".join(data for _, data in parts)
        self.assertNotIn(b"9921601", joined)  # 第二上海区域由 20261218_xmas_sh_yuyuan 复制，种子里不能已有
        pack = copy.deepcopy(PACK)
        first = sorted(pack["baselineSeeds"]["xmas"]["partSha256"])[0]
        pack["baselineSeeds"]["xmas"]["partSha256"][first] = "0" * 64
        with self.assertRaises(SystemExit):
            rehearsal.baseline_seed_parts(pack)
        pack = copy.deepcopy(PACK)
        pack["baselineSeeds"]["xmas"]["commit"] = pack["baselineSeeds"]["xmas"]["commit"][:9]
        with self.assertRaises(SystemExit):
            rehearsal.baseline_seed_parts(pack)

    def test_baseline_phase_checks_are_documented_not_silently_dropped(self):
        checks = PACK["baselinePhaseChecks"]
        self.assertTrue(checks["why"])
        self.assertTrue(checks["moved"])
        for item in checks["moved"] + checks["retired"]:
            self.assertTrue(item["check"])
            self.assertTrue(item.get("now") or item.get("reason"), item)
        previous_ids = {m["migrationId"] for m in PREVIOUS["migrations"]}
        self.assertTrue({c[0] for c in rehearsal.NEGATIVE_CONTROLS} <= previous_ids)
        self.assertIn(rehearsal.HAZARD_MIGRATION, previous_ids)
        self.assertEqual(26, len(rehearsal.NEGATIVE_CONTROLS))
        self.assertTrue(rehearsal.PREVIOUS_PRECHECK_SQL.is_file())

    def test_release_negative_controls_cover_every_release_migration(self):
        statuses = {}
        for migration_id, mutation, expected in rehearsal.RELEASE_NEGATIVE_CONTROLS:
            self.assertIn(migration_id, RELEASE_IDS)
            self.assertNotEqual("APPLIED", expected)
            self.assertIn(expected, {"NEEDED", "PARTIAL", "CONFLICT", "BLOCKED_PREREQ", "DO_NOT_RUN"})
            statuses.setdefault(migration_id, set()).add(expected)
        self.assertEqual(set(RELEASE_IDS), set(statuses))
        self.assertEqual({"DO_NOT_RUN"}, statuses["content_i18n_20261209"])
        self.assertEqual({"CONFLICT", "NEEDED"}, statuses["20261126_club_post_hide_lane"])
        self.assertEqual({"PARTIAL", "NEEDED", "BLOCKED_PREREQ"}, statuses["20261127_prefab_life_worldclass"])

    def test_rerun_known_delta_is_declared_per_table_with_reason(self):
        item = next(m for m in PACK["migrations"] if m["migrationId"] == "20261127_prefab_life_worldclass")
        self.assertEqual({"cms_topic", "cms_topic_node", "cms_member_template", "cms_topic_chapter"},
                         {d["table"] for d in rehearsal.known_deltas(item)})
        for d in rehearsal.known_deltas(item):
            self.assertEqual(["update_time"], d["ignoredColumns"])
        single = {"migrationId": "x", "rerunKnownDelta": {"table": "t", "ignoredColumns": ["c"], "reason": "r"}}
        self.assertEqual(1, len(rehearsal.known_deltas(single)))
        for bad in ([], [{"table": "t", "ignoredColumns": ["c"]}], [{"table": "t", "ignoredColumns": [], "reason": "r"}],
                    [{"table": "t", "ignoredColumns": ["c"], "reason": "r"}] * 2):
            with self.assertRaises(ValueError):
                rehearsal.known_deltas({"migrationId": "x", "rerunKnownDelta": bad})

    def test_reconstructed_baseline_uses_existing_anchor_and_fails_closed(self):
        """10-29 包的参考基线清单由现存锚点 + 冻结差集重建；计数恒等式把差集钉死（演练用它切分基线两段）。"""
        r = PREVIOUS["baseline"]["reconstruction"]
        self.assertRegex(r["anchorCommit"], r"^[0-9a-f]{40}$")
        subprocess.run(["git", "cat-file", "-e", r["anchorCommit"] + "^{commit}"], cwd=ROOT, check=True)
        base = rehearsal.reconstructed_baseline(PREVIOUS)
        added = sum(m["change"] == "ADDED" for m in PREVIOUS["migrations"])
        self.assertEqual(r["packSourceMigrationCount"] - added, len(base))
        by_path = {m["path"]: m for m in base}
        for item in PREVIOUS["migrations"]:
            if item["change"] == "MODIFIED":
                self.assertEqual(item["baseSha256"], by_path[item["path"]]["sha256"], item["path"])
            else:
                self.assertNotIn(item["path"], by_path)
        for late in r["addedAfterPackSource"]:
            self.assertNotIn(late["path"], by_path)

        def broken(mutate):
            pack = copy.deepcopy(PREVIOUS)
            mutate(pack["baseline"]["reconstruction"], pack)
            with self.assertRaises(SystemExit):
                rehearsal.reconstructed_baseline(pack)
        # 负控：漏列 / 多列 / 篡改包源后新增项，改计数，锚点写短 SHA 或不存在，包内迁移不在锚点。
        broken(lambda r, p: r["addedAfterPackSource"].pop())
        broken(lambda r, p: r["addedAfterPackSource"].append(dict(r["addedAfterPackSource"][0])))
        broken(lambda r, p: r["addedAfterPackSource"][0].update(sha256="0" * 64))
        broken(lambda r, p: r["addedAfterPackSource"].append(
            {k: p["migrations"][0][k] for k in ("migrationId", "path", "sha256")}))
        broken(lambda r, p: r.update(packSourceMigrationCount=r["packSourceMigrationCount"] + 1))
        broken(lambda r, p: r.update(anchorMigrationCount=r["anchorMigrationCount"] - 1))
        broken(lambda r, p: r.update(anchorCommit=r["anchorCommit"][:8]))
        broken(lambda r, p: p["migrations"][0].update(path="chengyinhub-admin/sql/migration_not_in_anchor.sql"))

    def test_pack_sha256_matches_files(self):
        for item in PACK["migrations"]:
            digest = hashlib.sha256((ROOT / item["path"]).read_bytes()).hexdigest()
            self.assertEqual(item["sha256"], digest, item["path"])

    def test_every_item_documents_phase_guard_risk_and_select_only_verify(self):
        for item in PACK["migrations"]:
            self.assertIn(item["phase"], PACK["phases"], item["migrationId"])
            self.assertNotEqual(rehearsal.SCAFFOLD_PHASE, item["phase"], item["migrationId"])
            for field in ("changes", "idempotencyGuard", "lockRisk", "oldCode", "newCode", "undo"):
                self.assertTrue(item[field], (item["migrationId"], field))
                self.assertNotIn("TODO(review)", item[field], (item["migrationId"], field))
            if item["phase"] == "OWNER_GATED_DATA":
                self.assertTrue(item.get("personConfirms"), item["migrationId"])
                self.assertTrue(item.get("afterChristmas"), item["migrationId"])
            if item["phase"] == "PRE_DEPLOY_REQUIRED":
                self.assertIn("BEFORE the new code", item["newCode"], item["migrationId"])
            self.assertTrue(item["verifySelectOnly"], item["migrationId"])
            for query in item["verifySelectOnly"]:
                self.assertTrue(query.lstrip().upper().startswith("SELECT"), query)
                self.assertIsNone(WRITE_WORDS.search(QUOTED.sub("''", query.split("--")[0])), query)

    def test_precheck_is_select_only(self):
        """首句 START TRANSACTION READ ONLY、末句 ROLLBACK，中间全部是带执行时限的 SELECT。"""
        pairs = rehearsal.precheck_statements(PRECHECK)
        self.assertGreaterEqual(len(pairs), 12)
        self.assertEqual(rehearsal.READ_ONLY_OPEN, pairs[0][0].upper())
        self.assertEqual(rehearsal.READ_ONLY_CLOSE, pairs[-1][0].upper())
        for view, raw in pairs[1:-1]:
            self.assertTrue(view.upper().startswith(("SELECT", "WITH")), view[:80])
            masked = QUOTED.sub("''", view)
            self.assertIsNone(WRITE_WORDS.search(masked), view[:120])
        for view, raw in pairs[2:-1]:
            self.assertRegex(raw, r"^SELECT /\*\+ MAX_EXECUTION_TIME\(\d+\) \*/", raw[:80])
        for bad in ("UPDATE sys_config SET config_value = 'true';\n", "SET SESSION sql_mode = '';\n"):
            with self.assertRaises(SystemExit):
                rehearsal.precheck_statements(PRECHECK.replace("ROLLBACK;", bad + "ROLLBACK;"))
        with self.assertRaises(SystemExit):
            rehearsal.precheck_statements(PRECHECK.replace("ROLLBACK;", ""))

    def test_precheck_job_bean_lists_match_the_builds(self):
        beans = rehearsal.precheck_beans(PRECHECK)
        self.assertEqual(rehearsal.job_beans(PACK["generatedFor"]["masterCommit"]), beans["new"])
        self.assertEqual(rehearsal.job_beans(PRODUCTION_BASELINE), beans["old"])
        self.assertIn("accountMediaErasureTask", beans["new"])
        self.assertNotIn("accountMediaErasureTask", beans["old"])
        self.assertIn("communityPostMaintenanceTask", beans["old"])

    def test_special_rules_are_enforced_by_the_pack(self):
        by_id = {m["migrationId"]: m for m in PACK["migrations"]}
        from ci.migration_ledger import POST_DEPLOY_MIGRATIONS
        for item in PACK["migrations"]:
            if item["path"].endswith("_job_post_deploy.sql"):
                self.assertEqual("POST_DEPLOY", item["phase"], item["migrationId"])
                self.assertIn(item["migrationId"], POST_DEPLOY_MIGRATIONS)
        rounds = rehearsal.execution_rounds(PACK["migrations"])
        self.assertEqual(["20261222_account_media_erasure_job_post_deploy"], rounds["D_POST_DEPLOY"])
        flat = [i for name in rehearsal.EXECUTION_ROUNDS for i in rounds[name]]
        self.assertNotIn("content_i18n_20261209", flat)
        self.assertIn("content_i18n_preset_tables_20261222", flat)
        self.assertEqual("DO_NOT_RUN", by_id["content_i18n_20261209"]["phase"])
        self.assertEqual(flat.index("20261222_apple_pass") + 1, flat.index("20261222_apple_pass_notification_shape"))
        self.assertEqual(PRE_DEPLOY_REQUIRED, set(rounds["A_PRE_DEPLOY_REQUIRED"]))
        approval = [x.get("path") for x in PACK["separateApproval"]]
        self.assertIn("chengyinhub-admin/sql/_deploy_deregister_footprint_cleanup_20261222.sql", approval)
        self.assertTrue(any("dataRetentionCleanupTask" in x.get("switch", "") for x in PACK["separateApproval"]))
        for x in PACK["separateApproval"] + PACK["readOnlyLooks"]:
            if x.get("path"):
                self.assertEqual(hashlib.sha256((ROOT / x["path"]).read_bytes()).hexdigest(), x["sha256"], x["path"])
                self.assertNotIn(x["path"], {m["path"] for m in PACK["migrations"]})
        self.assertEqual(["20261222_read_path_indexes", "20261222_account_link"], PACK["readOnlyLooks"][0]["before"])
        switches = {x["switch"] for x in PACK["switchesStayOff"]}
        for needed in ("chengyin.account-link.enabled", "feature.flag.appDiagnostics", "feature.flag.clubMeetupCheckin",
                       "platform-pass.apple.open (PLATFORM_PASS_APPLE_OPEN)", "sys_job dataRetentionCleanupTask.run()"):
            self.assertIn(needed, switches)
        for x in PACK["switchesStayOff"]:
            self.assertTrue(x["beforeOn"], x["switch"])

    def test_precheck_b10_b11_shape(self):
        """b10 两条语句共用同一段站点查询；b11 的列清单与后续脚本建表语句、演练探针三处一致。"""
        blocks = re.findall(r"-- BEGIN b10 SENSOR STOPS OF PUBLIC PLAYS[^\n]*\n(.*?)-- END b10 SENSOR STOPS OF PUBLIC PLAYS",
                            PRECHECK, re.S)
        self.assertEqual(2, len(blocks))
        self.assertEqual(blocks[0], blocks[1])
        part_b = PRECHECK[PRECHECK.index("-- [b] questions"):PRECHECK.index("-- [c] size")]
        for marker in ("'b10_sensor_stops' AS sensor_check", "l.completes", "x.im_table"):
            self.assertIn(marker, part_b)
        self.assertNotIn("AS migration_id", part_b)
        for table, columns in rehearsal.IM_SCRIPT_COLUMNS.items():
            ddl_columns = re.findall(r"(?m)^  `(\w+)` [A-Z]", rehearsal.IM_NEW_TABLES[table])
            self.assertEqual(columns.split(","), ddl_columns, table)
            for pos, column in enumerate(ddl_columns, 1):
                first = "'%s' AS im_table, %d AS pos, '%s' AS column_name," % (table, pos, column)
                later = "SELECT '%s', %d, '%s', '%s'" % (table, pos, column, columns)
                self.assertTrue(first in PRECHECK or later in PRECHECK, (table, column))
            self.assertEqual(len(ddl_columns), PRECHECK.count("'%s'" % columns), table)

    def test_precheck_b12_event_types(self):
        """b12 与活动表单读的列表同口径（type 2、顶层、status 1），且空列表单独报出。"""
        part_b = PRECHECK[PRECHECK.index("-- [b] questions"):PRECHECK.index("-- [c] size")]
        statements = [view for view, _ in rehearsal.precheck_statements(PRECHECK) if "'b12_event_types'" in view]
        self.assertEqual(1, len(statements))
        self.assertIn("'b12_event_types' AS event_type_check", part_b)
        for marker in ("c.type = 2", "c.parent_id = 0 AND c.status = 1", "'NONE_CANNOT_PUBLISH'", "FROM sys_category c"):
            self.assertIn(marker, statements[0])
        steps = (rehearsal.PACK_DIR / "RELEASE-STEPS.md").read_text(encoding="utf-8")
        self.assertIn("`NONE_CANNOT_PUBLISH`", steps)

    @unittest.skipUnless(subprocess.run(["git", "cat-file", "-e", IM_SCRIPT_COMMIT + "^{commit}"], cwd=ROOT,
                                        capture_output=True).returncode == 0, "script commit not fetched")
    def test_precheck_b11_matches_the_later_script(self):
        script = subprocess.run(["git", "show", IM_SCRIPT_COMMIT + ":" + IM_SCRIPT], cwd=ROOT, check=True,
                                capture_output=True, text=True).stdout
        for table, ddl in rehearsal.IM_NEW_TABLES.items():
            start = script.index("CREATE TABLE IF NOT EXISTS `%s`" % table)
            self.assertEqual(ddl, script[start:script.index(";", start)], table)

    def test_precheck_classifies_every_release_migration_once(self):
        ids = re.findall(r"AS exec_order, '([a-z0-9_]+)' AS migration_id", PRECHECK)
        self.assertEqual([m["migrationId"] for m in PACK["migrations"]], ids)

    def test_precheck_has_no_host_or_credentials(self):
        self.assertNotRegex(PRECHECK, r"\b\d{1,3}(\.\d{1,3}){3}\b")
        # 只放过本包要核对的两个结构名（会员自设密码表与其哈希列），其余任何 password 字样都不许出现。
        text = PRECHECK.replace("member_login_password", "").replace("password_hash", "")
        self.assertNotRegex(text, r"(?i)(password|passwd|mysql\s+-h|jdbc:)")


    def test_source_provenance_is_exact_and_public(self):
        source = PACK["generatedFor"]
        self.assertRegex(source["masterCommit"], r"^[0-9a-f]{40}$")
        for field, suffix in (("sourceTree", "^{tree}"), ("migrationTree", ":chengyinhub-admin/sql")):
            actual = subprocess.run(["git", "rev-parse", source["masterCommit"] + suffix], cwd=ROOT,
                                    check=True, capture_output=True, text=True).stdout.strip()
            self.assertEqual(source[field], actual, field)
        dependency_bytes = subprocess.run(
            ["git", "show", source["masterCommit"] + ":ci/migration-dependencies.json"],
            cwd=ROOT, check=True, capture_output=True).stdout
        self.assertEqual(source["dependencySha256"], hashlib.sha256(dependency_bytes).hexdigest())
        self.assertTrue(PACK["baseline"]["productionAppliedState"].startswith("UNKNOWN"))
        self.assertEqual(PRODUCTION_BASELINE, PACK["baseline"]["commit"])

    def test_generated_document_matches_reviewed_pack(self):
        doc = (rehearsal.PACK_DIR / "release-migration-pack.md").read_text(encoding="utf-8")
        self.assertEqual(doc.count(rehearsal.GENERATED_BEGIN), 1)
        self.assertEqual(doc.count(rehearsal.GENERATED_END), 1)
        generated = doc.split(rehearsal.GENERATED_BEGIN)[1].split(rehearsal.GENERATED_END)[0]
        self.assertEqual(generated, "\n" + rehearsal.render_pack_inventory(PACK))

    def test_release_rerun_policy_is_declared_per_item(self):
        declared = {m["migrationId"] for m in PACK["migrations"] if m.get("rerunPolicy") == "PRECHECK_SKIP_APPLIED"}
        self.assertEqual(rehearsal.RELEASE_SINGLE_APPLY, declared)
        for item in PACK["migrations"]:
            self.assertNotIn(item["migrationId"], rehearsal.SINGLE_APPLY | set(rehearsal.REPLACED_UNAPPLIED))
            if item["migrationId"] in rehearsal.DO_NOT_RUN:
                for status in (None, "APPLIED", "NEEDED", "DO_NOT_RUN"):
                    self.assertEqual("SKIP_DO_NOT_RUN", rehearsal.rerun_action(item, status))
                with self.assertRaises(ValueError):
                    rehearsal.rerun_action({**item, "rerunPolicy": "EXECUTE"}, None)
            elif item["migrationId"] in rehearsal.RELEASE_SINGLE_APPLY:
                self.assertIn(item["directRerun"], ("REJECTED_NO_CHANGE", "CHANGES_LIVE_DATA"))
                self.assertEqual("PRECHECK_SKIP_APPLIED", rehearsal.rerun_action(item, "APPLIED"))
                for status in (None, "NEEDED", "PARTIAL", "CONFLICT", "BLOCKED_PREREQ"):
                    with self.assertRaises(ValueError):
                        rehearsal.rerun_action(item, status)
            else:
                self.assertNotIn("directRerun", item)
                self.assertEqual("EXECUTE", rehearsal.rerun_action(item, None))

    def test_single_apply_policy_refuses_unsafe_skips(self):
        declared = {m["migrationId"] for m in PREVIOUS["migrations"] if m.get("rerunPolicy") == "PRECHECK_SKIP_APPLIED"}
        self.assertEqual(rehearsal.SINGLE_APPLY, declared)
        for single in (m for m in PREVIOUS["migrations"] if m["migrationId"] in rehearsal.SINGLE_APPLY):
            self.assertEqual("PRECHECK_SKIP_APPLIED", rehearsal.rerun_action(single, "APPLIED"))
            for status in (None, "NEEDED", "PARTIAL", "CONFLICT", "BLOCKED_PREREQ", "DATA_PREVIEW"):
                with self.subTest(migration=single["migrationId"], status=status), self.assertRaises(ValueError):
                    rehearsal.rerun_action(single, status)
            with self.assertRaises(ValueError):
                rehearsal.rerun_action({**single, "rerunPolicy": "EXECUTE"}, "APPLIED")
        for item in PREVIOUS["migrations"]:
            if item["migrationId"] not in rehearsal.SINGLE_APPLY | set(rehearsal.REPLACED_UNAPPLIED):
                self.assertEqual("EXECUTE", rehearsal.rerun_action(item, None))
                with self.assertRaises(ValueError):
                    rehearsal.rerun_action({**item, "rerunPolicy": "PRECHECK_SKIP_APPLIED"}, "APPLIED")

    def test_replaced_migrations_are_never_executed(self):
        declared = {m["migrationId"] for m in PREVIOUS["migrations"] if m.get("rerunPolicy") == "REPLACED_UNAPPLIED"}
        self.assertEqual(set(rehearsal.REPLACED_UNAPPLIED), declared)
        ids = {m["migrationId"] for m in PREVIOUS["migrations"]}
        self.assertTrue(set(rehearsal.REPLACED_UNAPPLIED.values()) <= ids)
        self.assertFalse(set(rehearsal.REPLACED_UNAPPLIED) & rehearsal.SINGLE_APPLY)
        for item in PREVIOUS["migrations"] + PACK["migrations"]:
            if item["migrationId"] in rehearsal.REPLACED_UNAPPLIED:
                for status in (None, "APPLIED", "NEEDED", "REPLACED_UNAPPLIED", "CONFLICT"):
                    self.assertEqual("SKIP_REPLACED", rehearsal.rerun_action(item, status))
                with self.assertRaises(ValueError):
                    rehearsal.rerun_action({**item, "rerunPolicy": "EXECUTE"}, None)
            elif item["migrationId"] not in rehearsal.DO_NOT_RUN:
                self.assertIsNone(rehearsal.replaced_action(item))

    def test_direct_rerun_negative_control_requires_exact_failure_and_no_mutation(self):
        duplicate = [("probe", 2, "EXEC",
                      'OperationalError: (1060, "Duplicate column name \'welcome_note\'")', "ALTER TABLE club")]
        fingerprint = {"club": "unchanged"}
        self.assertTrue(rehearsal.direct_rerun_rejected_safely(False, duplicate, fingerprint, fingerprint))
        wrong_error = [("probe", 2, "EXEC", "OperationalError: (1146, table missing)", "ALTER TABLE club")]
        wrong_column = [("probe", 2, "EXEC", "1060 Duplicate column name 'other'", "ALTER TABLE club")]
        wrong_statement = [("probe", 2, "EXEC", duplicate[0][3], "SELECT 1")]
        for ok, problems, after in (
                (True, [], fingerprint), (False, [], fingerprint),
                (False, wrong_error, fingerprint), (False, wrong_column, fingerprint),
                (False, wrong_statement, fingerprint), (False, duplicate * 2, fingerprint),
                (False, duplicate, {"club": "changed"})):
            with self.subTest(ok=ok, problems=problems, after=after):
                self.assertFalse(rehearsal.direct_rerun_rejected_safely(ok, problems, fingerprint, after))

    def test_execution_rounds_put_required_first_and_keep_dependencies(self):
        for pack in (PACK, PREVIOUS):
            rounds = rehearsal.execution_rounds(pack["migrations"])
            flat = [i for name in rehearsal.EXECUTION_ROUNDS for i in rounds[name]]
            self.assertEqual(sorted(m["migrationId"] for m in pack["migrations"] if m["phase"] != "DO_NOT_RUN"), sorted(flat))
            phase = {m["migrationId"]: m["phase"] for m in pack["migrations"]}
            required = {i for i, p in phase.items() if p == "PRE_DEPLOY_REQUIRED"}
            self.assertTrue(required <= set(rounds["A_PRE_DEPLOY_REQUIRED"]))
            self.assertFalse(any(phase[i] == "PRE_DEPLOY_REQUIRED" for i in rounds["B_PRE_DEPLOY"]))
            self.assertTrue(all(phase[i] == "OWNER_GATED_DATA" for i in rounds["C_OWNER_GATED_DATA"]))
        broken = copy.deepcopy(PACK["migrations"])
        next(m for m in broken if m["migrationId"] == "20261222_apple_pass_notification_shape")["runImmediatelyAfter"] = \
            "20261202_promo_code"
        with self.assertRaises(ValueError):
            rehearsal.execution_rounds(broken)
        broken = copy.deepcopy(PACK["migrations"])
        next(m for m in broken if m["migrationId"] == "20261222_account_media_erasure")["dependsOn"].append(
            "20261222_account_media_erasure_job_post_deploy")
        next(m for m in broken if m["migrationId"] == "20261222_account_media_erasure")["phase"] = "PRE_DEPLOY_REQUIRED"
        with self.assertRaises(ValueError):
            rehearsal.execution_rounds(broken)
        broken = copy.deepcopy(PACK["migrations"])
        next(m for m in broken if m["migrationId"] == "content_i18n_preset_tables_20261222")["dependsOn"].append(
            "content_i18n_20261209")
        with self.assertRaises(ValueError):
            rehearsal.execution_rounds(broken)
        broken = copy.deepcopy(PREVIOUS["migrations"])
        target = next(m for m in broken if m["migrationId"] == "20261026_user_invoice_processing")
        target["phase"] = "OWNER_GATED_DATA"
        with self.assertRaises(ValueError):
            rehearsal.execution_rounds(broken)

    def test_refresh_rejects_unreviewed_or_removed_contracts(self):
        computed = [{k: m[k] for k in ("migrationId", "path", "sha256", "baseSha256", "change", "order", "dependsOn")}
                    for m in PACK["migrations"]]
        refreshed = rehearsal.refreshed_items(PACK, computed)
        self.assertEqual(PACK["migrations"], refreshed)
        with self.assertRaises(ValueError):
            rehearsal.refreshed_items(PACK, computed[:-1])
        with self.assertRaises(ValueError):
            rehearsal.refreshed_items(PACK, computed + [{**computed[0], "migrationId": "unreviewed"}])
        duplicate_pack = copy.deepcopy(PACK)
        duplicate_pack["migrations"].append(duplicate_pack["migrations"][0])
        with self.assertRaises(ValueError):
            rehearsal.refreshed_items(duplicate_pack, computed)
        # 新迁移（如批次 6 之后合入的脚本）：--scaffold-new 写 UNREVIEWED 占位，契约测试保持红直到有人填完。
        new = {**computed[0], "migrationId": "20261231_future_script", "path": "chengyinhub-admin/sql/migration_x.sql"}
        scaffolded = rehearsal.refreshed_items(PACK, computed + [new], scaffold=True)
        self.assertEqual(rehearsal.SCAFFOLD_PHASE, scaffolded[-1]["phase"])
        self.assertNotIn(rehearsal.SCAFFOLD_PHASE, PACK["phases"])
        self.assertIn("UNREVIEWED", rehearsal.scaffold_classifier(scaffolded[-1]))
        with self.assertRaises(ValueError):
            rehearsal.refreshed_items(PACK, computed[:-1], scaffold=True)


if __name__ == "__main__":
    unittest.main()
