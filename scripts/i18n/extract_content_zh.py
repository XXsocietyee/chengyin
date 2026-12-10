#!/usr/bin/env python3
"""Replay the official-content seed SQL (in application order) and dump the latest
Chinese display text per (table, id, column), so English can be written against
what players actually see.

Usage: python3 -I scripts/i18n/extract_content_zh.py > build/content_zh.json
Only reads files; never touches a database.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Application order: undated 12-03 drafts, applied 12-03, applied 12-04, then the 12-04 production
# export of the 20 official topics (authoritative for what it covers), then the 12-07+ drafts.
SNAPSHOT = "docs/handoff/official-20-topics-snapshot.json"
FILES = [
    "sql/draft_zoucha2_b4_topic_covers_and_names.sql",
    "sql/draft_zoucha2_20topics_stylized_covers.sql",
    "sql/draft_zoucha2_68chapters_real_images.sql",
    "sql/applied_20261203_zoucha2_88covers_and_20topic_intros.sql",
    "sql/applied_20261203_zoucha2_20topics_chapters_jubensha.sql",
    "sql/applied_20261203_zoucha2_genre_matched_gameplay.sql",
    "sql/applied_20261203_zoucha2_bgm_and_9914621_landmark_photo.sql",
    "sql/applied_20261204_audio_quiz_example_9914245.sql",
    "sql/applied_20261204_local_shanghai_audio_quiz_9914245.sql",
    "sql/applied_20261204_overhaul_part1_podcast_mysteries_a.sql",
    "sql/applied_20261204_overhaul_part2_podcast_film_music.sql",
    "sql/applied_20261204_overhaul_part3_casual_stroll_couple.sql",
    "sql/applied_20261204_overhaul_part4_comedy_culture_tour.sql",
    SNAPSHOT,
    "sql/draft_20261207_theme_fixes.sql",
    "sql/draft_20261207_stopgames_content.sql",
    "sql/draft_20261207_stop_copy_fixes.sql",
    "sql/draft_20261207_parity2_look_story.sql",
    "sql/draft_20261207_parity_proto_images.sql",
    "sql/draft_20261207_xmas_tree_hunt_31_topics.sql",
    "sql/draft_20261209_chidao_cover_bank.sql",
]
TABLES = {"cms_topic", "cms_topic_chapter", "cms_topic_node", "cms_member_template"}
# Columns that hold player-facing text (plain or JSON). Everything else is ignored.
TEXT_COLS = {
    "cms_topic": ["name", "subtitle", "description", "address_name", "finish_medal_name",
                  "look_json", "journey_story_json", "theme_runtime_config_json"],
    "cms_topic_chapter": ["name", "description", "blocks", "reward_text"],
    "cms_topic_node": ["name", "description", "address", "hook_text", "card_hook_long", "fragment_text"],
    "cms_member_template": ["title", "description", "players", "usage_location", "required_materials", "difficulty",
                            "rule_instructions", "question_name", "question_answer", "feedback_text", "medal_name",
                            "story_text", "story_json", "hint1", "hint2", "answer_reveal", "photo_require_desc",
                            "question_a", "question_b", "question_c", "question_d", "advanced_config_json"],
}
JSON_COLS = {"look_json", "journey_story_json", "theme_runtime_config_json", "blocks", "story_json", "advanced_config_json"}
CJK = re.compile(r"[㐀-鿿豈-﫿]")

TOKEN = re.compile(r"""\s+|--[^\n]*|/\*.*?\*/|'(?:[^'\\]|\\.|'')*'|`[^`]*`|[A-Za-z_][A-Za-z0-9_\.]*|-?\d+(?:\.\d+)?|<>|!=|<=|>=|.""", re.S)
ESC = {"n": "\n", "t": "\t", "r": "\r", "0": "\0", "\\": "\\", "'": "'", '"': '"', "Z": "\x1a", "b": "\b"}

def unquote(s):
    body = s[1:-1]
    out, i = [], 0
    while i < len(body):
        c = body[i]
        if c == "\\" and i + 1 < len(body):
            n = body[i + 1]
            out.append(ESC.get(n, n)); i += 2
        elif c == "'" and i + 1 < len(body) and body[i + 1] == "'":
            out.append("'"); i += 2
        else:
            out.append(c); i += 1
    return "".join(out)

class Lit:
    def __init__(self, v): self.v = v

def tokens(sql):
    for m in TOKEN.finditer(sql):
        t = m.group(0)
        if t.isspace() or t.startswith("--") or t.startswith("/*"): continue
        if t.startswith("'"): yield Lit(unquote(t))
        elif t.startswith("`"): yield t[1:-1]
        else: yield t

def statements(sql):
    cur = []
    for t in tokens(sql):
        if t == ";":
            if cur: yield cur
            cur = []
        else: cur.append(t)
    if cur: yield cur

def low(t): return t.lower() if isinstance(t, str) else None

def parse_expr(ts, i):
    """Return (value or None, next index). Literal string -> str; NULL -> None-marker; others skipped."""
    depth, start = 0, i
    while i < len(ts):
        t = ts[i]
        if t == "(": depth += 1
        elif t == ")":
            if depth == 0: break
            depth -= 1
        elif t == "," and depth == 0: break
        elif depth == 0 and low(t) in ("where", "from"): break
        i += 1
    seg = ts[start:i]
    if len(seg) == 1 and isinstance(seg[0], Lit): return ("str", seg[0].v), i
    if len(seg) == 1 and low(seg[0]) == "null": return ("null", None), i
    return ("expr", None), i

def where_id(ts, i):
    # WHERE id = N   (optionally AND ...)
    if i + 3 < len(ts) + 1 and low(ts[i]) == "where":
        if low(ts[i + 1]) == "id" and ts[i + 2] == "=" and re.fullmatch(r"\d+", str(ts[i + 3])):
            return int(ts[i + 3])
    return None

SNAP_TOPIC = {"name": "name", "subtitle": "subtitle", "description": "description", "addressName": "address_name"}
SNAP_CHAPTER = {"name": "name", "description": "description", "blocks": "blocks"}
SNAP_NODE = {"name": "name", "address": "address", "description": "description"}
SNAP_TPL = {"tplTitle": "title", "tplDesc": "description", "photoRequireDesc": "photo_require_desc",
            "questionName": "question_name", "questionAnswer": "question_answer", "hint1": "hint1", "hint2": "hint2",
            "answerReveal": "answer_reveal", "storyText": "story_text", "adv": "advanced_config_json"}

def put(state, table, rid, col, v, rel):
    if isinstance(v, (dict, list)): v = json.dumps(v, ensure_ascii=False)
    state.setdefault((table, int(rid)), {})[col] = {"v": v, "src": rel}

def apply_snapshot(state, topics, rel):
    for t in topics:
        for k, c in SNAP_TOPIC.items():
            if k in t: put(state, "cms_topic", t["id"], c, t[k], rel)
        for ch in t.get("chapters", []):
            for k, c in SNAP_CHAPTER.items():
                if k in ch: put(state, "cms_topic_chapter", ch["id"], c, ch[k], rel)
        for n in t.get("nodes", []):
            for k, c in SNAP_NODE.items():
                if k in n: put(state, "cms_topic_node", n["id"], c, n[k], rel)
            if n.get("tplId"):
                for k, c in SNAP_TPL.items():
                    if k in n: put(state, "cms_member_template", n["tplId"], c, n[k], rel)

ENDING_CAST = re.compile(r"SET journey_story_json = JSON_SET\(.*?'\$\.ending', CAST\('((?:[^'\\]|\\.|'')*)' AS JSON\)\).*?WHERE id=(\d+)", re.S)

def apply_ending_casts(state, text, rel):
    """theme_fixes writes journey_story_json.$.ending with JSON_SET; fold it into the replayed value."""
    for m in ENDING_CAST.finditer(text):
        ending = json.loads(unquote("'" + m.group(1) + "'"))
        key = ("cms_topic", int(m.group(2)))
        cur = state.get(key, {}).get("journey_story_json", {}).get("v")
        base = json.loads(cur) if cur else {"schemaVersion": 1}
        if "ending" not in base: base["ending"] = ending
        put(state, "cms_topic", key[1], "journey_story_json", base, rel)

def main():
    state, unmatched = {}, []
    for rel in FILES:
        path = os.path.join(ROOT, rel)
        if not os.path.exists(path): continue
        if rel == SNAPSHOT:
            apply_snapshot(state, json.load(open(path, encoding="utf-8")), rel); continue
        text = open(path, encoding="utf-8").read()
        if rel.endswith("theme_fixes.sql"):
            apply_ending_casts(state, text, rel)
        for st in statements(text):
            head = [low(x) for x in st[:3]]
            if head[0] == "update" and st[1] in TABLES and low(st[2]) == "set":
                table, i, sets = st[1], 3, {}
                while i < len(st) and low(st[i]) != "where":
                    col = st[i]; assert st[i + 1] == "=", (rel, st[:8])
                    val, i = parse_expr(st, i + 2)
                    sets[col] = val
                    if i < len(st) and st[i] == ",": i += 1
                rid = where_id(st, i)
                if rid is None:
                    if any(v[0] == "str" and CJK.search(v[1] or "") for v in sets.values()):
                        unmatched.append({"file": rel, "table": table, "where": " ".join(str(x if not isinstance(x, Lit) else repr(x.v)) for x in st[i:i + 12])})
                    continue
                for c, v in sets.items():
                    # expressions (JSON_SET, CONCAT, ...) are folded in by special cases or left as-is
                    if c in TEXT_COLS[table] and v[0] != "expr":
                        state.setdefault((table, rid), {})[c] = {"v": v[1] if v[0] == "str" else None, "src": rel}
            elif head[0] == "insert" and low(st[1]) == "into" and st[2] in TABLES and st[3] == "(":
                table = st[2]; j = 4; cols = []
                while st[j] != ")":
                    if st[j] != ",": cols.append(st[j])
                    j += 1
                j += 1
                if low(st[j]) == "values": j += 2
                elif low(st[j]) == "select": j += 1
                else: continue
                vals = []
                while len(vals) < len(cols):
                    v, j = parse_expr(st, j); vals.append(v)
                    if j < len(st) and st[j] == ",": j += 1
                row = dict(zip(cols, vals))
                if row.get("id", ("", None))[0] != "expr":
                    pass
                idtok = None
                # id literal: find raw token
                try:
                    k = cols.index("id")
                except ValueError:
                    continue
                # re-scan to get numeric id: parse_expr returns expr for numbers, so grab from tokens
                rid = None
                jj = 4 + 2 * len(cols)  # unreliable; fall back to searching
                m = [t for t in st if isinstance(t, str) and re.fullmatch(r"\d{5,}", t)]
                rid = int(m[0]) if m else None
                if rid is None: continue
                for c, v in row.items():
                    if c in TEXT_COLS[table] and v[0] != "expr":
                        state.setdefault((table, rid), {})[c] = {"v": v[1] if v[0] == "str" else None, "src": rel}
    out = []
    for (table, rid), cols in sorted(state.items()):
        for c, info in cols.items():
            v = info["v"]
            if v is None or not CJK.search(v): continue
            out.append({"table": table, "id": rid, "col": c, "json": c in JSON_COLS, "zh": v, "src": info["src"]})
    json.dump({"rows": out, "unmatched": unmatched}, sys.stdout, ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main()
