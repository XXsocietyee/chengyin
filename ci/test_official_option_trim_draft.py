"""Replay sql/draft_20261210_official_option_trim.sql on the production snapshot, without a database.

Parses every guarded UPDATE in the draft, checks its guards against the snapshot text, applies its
JSON_SET / JSON_REMOVE to a copy of the snapshot quizzes, then asserts the owner's rules over all
20 official routes: at most 4 options, every label at most 22 characters, correct answer unchanged.
Run: python3 -m unittest ci/test_official_option_trim_draft.py
"""
import copy
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / "docs/handoff/official-20-topics-snapshot.json"
DRAFT = ROOT / "sql/draft_20261210_official_option_trim.sql"

MAX_OPTIONS = 4
MAX_LABEL = 22
LIT = r"'((?:[^']|'')*)'"


def unquote(s):
    return s.replace("''", "'").replace("\\\\", "\\")


def parse_path(path):
    assert path.startswith("$."), path
    steps = []
    for part in path[2:].split("."):
        m = re.fullmatch(r"([A-Za-z_]+)((?:\[\d+\])*)", part)
        assert m, path
        steps.append(m.group(1))
        steps.extend(int(i) for i in re.findall(r"\[(\d+)\]", m.group(2)))
    return steps


def get(doc, path):
    for step in parse_path(path):
        doc = doc[step]
    return doc


def put(doc, path, value):
    steps = parse_path(path)
    for step in steps[:-1]:
        doc = doc[step]
    doc[steps[-1]] = value


def remove(doc, path):
    steps = parse_path(path)
    for step in steps[:-1]:
        doc = doc[step]
    del doc[steps[-1]]


def parse_updates(sql):
    body = sql.split("START TRANSACTION;", 1)[1].split("COMMIT;", 1)[0]
    stmts = [s.strip() for s in re.split(r";\s*\n", body) if "UPDATE" in s]
    updates = []
    for stmt in stmts:
        stmt = "\n".join(l for l in stmt.splitlines() if not l.lstrip().startswith("--"))
        tid = re.search(r"WHERE t\.id = (\d+)", stmt).group(1)
        set_clause = stmt.split("WHERE t.id", 1)[0]
        guard_clause = stmt.split("WHERE t.id", 1)[1]
        sets = []
        m = re.search(r"JSON_SET\(t\.advanced_config_json,(.*?)\),\s*\n\s*t\.update_by", set_clause, re.S) \
            or re.search(r"JSON_SET\(t\.advanced_config_json,(.*?)\)\s*,\s*'\$\.qa\.options\[\d+\]'", set_clause, re.S) \
            or re.search(r"JSON_SET\(t\.advanced_config_json,(.*?)\)\)", set_clause, re.S)
        if m:
            lits = [unquote(x) for x in re.findall(LIT, m.group(1))]
            sets = list(zip(lits[0::2], lits[1::2]))
        removes = []
        rm = re.search(r"JSON_REMOVE\((?:.|\n)*?((?:, '\$[^']+')+)\),\s*\n\s*t\.update_by", set_clause)
        if rm:
            removes = re.findall(r"'(\$[^']+)'", rm.group(1))
        guards = [(p, unquote(v)) for p, v in re.findall(
            r"JSON_UNQUOTE\(JSON_EXTRACT\(t\.advanced_config_json, '(\$[^']+)'\)\) = " + LIT, guard_clause)]
        lengths = [(p, int(n)) for p, n in re.findall(
            r"JSON_LENGTH\(t\.advanced_config_json, '(\$[^']+)'\) = (\d+)", guard_clause)]
        updates.append({"tid": tid, "sets": sets, "removes": removes, "guards": guards,
                        "lengths": lengths, "has_exists": "AND EXISTS (SELECT 1" in guard_clause})
    return updates


class OfficialOptionTrimDraft(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.topics = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
        cls.sql = DRAFT.read_text(encoding="utf-8")
        cls.updates = parse_updates(cls.sql)
        cls.before = {}
        for t in cls.topics:
            for n in t["nodes"]:
                qa = (n.get("adv") or {}).get("qa")
                if qa:
                    cls.before[n["tplId"]] = {"qa": qa}
        cls.after = copy.deepcopy(cls.before)
        for u in cls.updates:
            doc = cls.after[u["tid"]]
            for path, value in u["sets"]:
                put(doc, path, value)
            for path in u["removes"]:  # JSON_REMOVE applies its paths left to right
                remove(doc, path)

    def test_single_transaction_and_every_update_is_guarded(self):
        self.assertEqual(self.sql.count("START TRANSACTION;"), 1)
        self.assertEqual(self.sql.count("\nCOMMIT;"), 1)
        self.assertNotRegex(self.sql, r"(?i)\b(DELETE FROM|DROP|ALTER|TRUNCATE|INSERT)\b")
        self.assertEqual(len(self.updates), self.sql.count("UPDATE cms_member_template"))
        self.assertGreater(len(self.updates), 0)
        for u in self.updates:
            self.assertTrue(u["has_exists"], u["tid"])
            self.assertTrue(any(p.endswith(".label") or p == "$.qa.title" for p, _ in u["guards"]), u["tid"])
            self.assertTrue(u["sets"] or u["removes"], u["tid"])

    def test_guards_match_snapshot_text(self):
        for u in self.updates:
            doc = self.before[u["tid"]]
            for path, old in u["guards"]:
                self.assertEqual(get(doc, path), old, f"{u['tid']} {path}")
            for path, n in u["lengths"]:
                self.assertEqual(len(get(doc, path)), n, f"{u['tid']} {path}")

    def test_only_quiz_text_is_touched(self):
        for u in self.updates:
            for path, _ in u["sets"]:
                self.assertRegex(path, r"^\$\.qa\.(title|options\[\d+\]\.(label|fb))$")
            for path in u["removes"]:
                self.assertRegex(path, r"^\$\.qa\.options\[\d+\]$")
            guarded = {p for p, _ in u["guards"]}
            for path, _ in u["sets"]:
                if path.endswith(".label") or path == "$.qa.title":
                    self.assertIn(path, guarded, f"{u['tid']} sets {path} without an exact old-text guard")

    def test_rules_hold_on_all_20_routes(self):
        self.assertEqual(len(self.topics), 20)
        for tid, doc in self.after.items():
            opts = doc["qa"].get("options") or []
            if doc["qa"].get("mode") != "PICK":
                continue
            self.assertLessEqual(len(opts), MAX_OPTIONS, tid)
            for o in opts:
                self.assertLessEqual(len(o["label"]), MAX_LABEL, f"{tid} {o['label']}")
                self.assertTrue(o["label"].strip(), tid)

    def test_correct_answer_unchanged(self):
        for tid, doc in self.after.items():
            old = self.before[tid]["qa"].get("options") or []
            new = doc["qa"].get("options") or []
            old_by_id = {o["id"]: o for o in old}
            self.assertEqual([o["id"] for o in old if o.get("correct")],
                             [o["id"] for o in new if o.get("correct")], tid)
            for o in new:
                self.assertIn(o["id"], old_by_id, tid)
                self.assertEqual(o.get("correct"), old_by_id[o["id"]].get("correct"), tid)
                self.assertEqual(o.get("rule"), old_by_id[o["id"]].get("rule"), tid)
            self.assertEqual([o["id"] for o in new], [o["id"] for o in old if o["id"] in {x["id"] for x in new}], tid)

    def test_question_does_not_reveal_a_changed_answer(self):
        changed = {u["tid"] for u in self.updates}
        for tid in changed:
            qa = self.after[tid]["qa"]
            for o in qa.get("options") or []:
                if o.get("correct"):
                    self.assertNotIn(o["label"], qa["title"], tid)

    def test_mixin_station_8_keeps_correct_plus_three_single_rule_distractors(self):
        opts = self.after["9913128"]["qa"]["options"]
        self.assertEqual([o["id"] for o in opts], ["r02", "r05", "r07", "r09"])
        old = {o["id"]: o for o in self.before["9913128"]["qa"]["options"]}
        for o in opts:
            self.assertEqual(o, old[o["id"]])
        self.assertEqual(len(self.after["9913128"]["qa"]["table"]["rows"]), 6)

    def test_qianggao_stop_2_title_shortened_with_clue(self):
        title = self.after["9914142"]["qa"]["title"]
        self.assertLessEqual(len(title), 45)
        self.assertIn("《对于左翼作家联盟的意见》", title)
        self.assertIn("窦乐安路", title)

    def test_verify_block_follows_commit(self):
        tail = self.sql.split("\nCOMMIT;", 1)[1]
        self.assertIn("SELECT", tail)
        self.assertNotIn("UPDATE", tail)
        ids = re.search(r"WHERE t\.id IN \(([\d,]+)\)", tail).group(1).split(",")
        self.assertEqual(sorted(ids), sorted(u["tid"] for u in self.updates))


if __name__ == "__main__":
    unittest.main()
