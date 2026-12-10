#!/usr/bin/env python3
"""Build the English i18n UPDATE files from the translation memory.

  python3 -I scripts/i18n/build_content_en_sql.py            # writes sql/draft_20261209_content_en_*.sql

Inputs: scripts/i18n/tm/content_zh.json (extract_content_zh.py) and tm/batch-NN.{zh,en}.json.
Each row becomes  UPDATE <table> SET i18n = JSON_MERGE_PATCH(COALESCE(i18n, JSON_OBJECT()), CAST('{"en":{..},"zhHash":{..}}' AS JSON)) WHERE id = N;
Plain columns carry a zhHash (sha1(utf8)[:8], same as ContentI18nResolver.hash8) so stale English falls back to Chinese.
JSON columns carry a text-only overlay; array elements keep their id/key/code/level so the server aligns them.
"""
import glob, hashlib, json, os, re, sys, collections

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
TM = os.path.join(HERE, "tm")
CJK = re.compile(r"[㐀-鿿豈-﫿]")
sys.path.insert(0, HERE)
from make_batches import JUDGED_KEYS, JUDGED_COLS, topic_of  # noqa: E402

MATCH_KEYS = ("id", "key", "code", "level")
GROUPS = [  # output file suffix -> batch numbers whose topics it holds
    ("official_1", [1, 2]), ("official_2", [3, 4]), ("official_3", [5, 6]), ("official_4", [7]), ("xmas", [8, 9, 10]),
]

def hash8(s):
    return hashlib.sha1(s.encode("utf-8")).hexdigest()[:8]

def load_tm():
    tm, topic_group = {}, {}
    for zpath in sorted(glob.glob(os.path.join(TM, "batch-*.zh.json"))):
        n = int(re.search(r"batch-(\d+)", zpath).group(1))
        epath = zpath.replace(".zh.json", ".en.json")
        zh = json.load(open(zpath, encoding="utf-8"))
        en = json.load(open(epath, encoding="utf-8")) if os.path.exists(epath) else {}
        for x in zh:
            topic_group.setdefault(x["topic"], n)
            v = en.get(str(x["k"]))
            if v: tm[x["zh"]] = v
    return tm, topic_group

class Missing(Exception):
    pass

def overlay(node, tm, path=()):
    """Return the text-only overlay for a JSON value, or None when nothing to translate."""
    if isinstance(node, dict):
        out = {}
        for k, v in node.items():
            if k in JUDGED_KEYS: continue
            o = overlay(v, tm, path + (k,))
            if o is not None: out[k] = o
        if not out: return None
        return out
    if isinstance(node, list):
        items, any_ = [], False
        for v in node:
            o = overlay(v, tm, path)
            if o is not None:
                any_ = True
                if isinstance(v, dict):
                    for mk in MATCH_KEYS:
                        if mk in v and not isinstance(v[mk], (dict, list)):
                            o = dict(o); o[mk] = v[mk]; break
            items.append(o)
        return items if any_ else None
    if isinstance(node, str) and CJK.search(node):
        if node not in tm: raise Missing(node)
        return tm[node]
    return None

def sql_str(s):
    return "'" + s.replace("\\", "\\\\").replace("'", "''") + "'"

def main():
    rows = json.load(open(os.path.join(TM, "content_zh.json"), encoding="utf-8"))["rows"]
    tm, topic_group = load_tm()
    by_row = collections.OrderedDict()
    missing, stats = [], collections.Counter()
    for r in rows:
        if r["col"] in JUDGED_COLS: continue
        key = (r["table"], r["id"])
        ent = by_row.setdefault(key, {"en": {}, "zhHash": {}})
        try:
            if r["json"]:
                o = overlay(json.loads(r["zh"]), tm)
                if o is not None: ent["en"][r["col"]] = o
            else:
                if r["zh"] not in tm: raise Missing(r["zh"])
                ent["en"][r["col"]] = tm[r["zh"]]
                ent["zhHash"][r["col"]] = hash8(r["zh"])
            stats[r["table"]] += 1
        except Missing as m:
            missing.append((r["table"], r["id"], r["col"], str(m)[:40]))
    if missing and "--allow-missing" not in sys.argv:
        print("MISSING translations:", len(missing)); [print(" ", *m) for m in missing[:20]]; sys.exit(1)
    group_of_batch = {b: g for g, bs in GROUPS for b in bs}
    out = collections.defaultdict(list)
    names = {}
    for (table, rid), ent in by_row.items():
        if not ent["en"]: continue
        t = topic_of(table, rid)
        g = group_of_batch[topic_group[t]]
        if not ent["zhHash"]: del ent["zhHash"]
        payload = json.dumps({"en": ent["en"], **({"zhHash": ent["zhHash"]} if "zhHash" in ent else {})},
                             ensure_ascii=False, separators=(",", ":"))
        out[g].append((t, table, rid, payload))
        if table == "cms_topic": names[t] = ent["en"].get("name", "")
    order = {"cms_topic": 0, "cms_topic_chapter": 1, "cms_topic_node": 2, "cms_member_template": 3}
    for g, items in out.items():
        items.sort(key=lambda x: (x[0], order[x[1]], x[2]))
        topics = sorted({x[0] for x in items})
        path = os.path.join(ROOT, "sql", "draft_20261209_content_en_%s.sql" % g)
        with open(path, "w", encoding="utf-8") as f:
            f.write("-- runner: requires=transaction\n")
            f.write("-- ============================================================================\n")
            f.write("-- content-en(cloud-1209):官方内容英文译文 · %s(草稿,未执行)\n" % g)
            f.write("-- 生成:python3 -I scripts/i18n/build_content_en_sql.py(勿手改;改译文请改 scripts/i18n/tm/batch-NN.en.json 后重新生成)\n")
            f.write("-- 依赖:chengyinhub-admin/sql/migration_content_i18n_20261209.sql(i18n 列)。\n")
            f.write("-- 只写 i18n 列(JSON_MERGE_PATCH 合并,重放幂等,不碰中文与其它语言);行不存在 = 0 rows affected。\n")
            f.write("-- 主题:%s\n" % ", ".join("%d %s" % (t, names.get(t, "")) for t in topics))
            f.write("-- 校验(执行后只读):SELECT COUNT(*) FROM cms_topic WHERE id IN (%s) AND JSON_EXTRACT(i18n, '$.en.name') IS NOT NULL;\n"
                    % ",".join(str(t) for t in topics))
            f.write("-- ============================================================================\n")
            f.write("START TRANSACTION;\n")
            cur = None
            for t, table, rid, payload in items:
                if t != cur:
                    f.write("\n-- ===== topic %d %s =====\n" % (t, names.get(t, ""))); cur = t
                # 块对齐键形如 "key":"p1124-sh03-tangmai",gitleaks 的 generic-api-key 会误报;逐行豁免(只含展示文字与块 id)
                allow = " -- gitleaks:allow" if '"key":"' in payload else ""
                f.write("UPDATE %s SET i18n = JSON_MERGE_PATCH(COALESCE(i18n, JSON_OBJECT()), CAST(%s AS JSON)) WHERE id = %d;%s\n"
                        % (table, sql_str(payload), rid, allow))
            f.write("\nCOMMIT;\n")
        print("wrote", os.path.relpath(path, ROOT), len(items), "rows,", len(topics), "topics")
    print("fields translated:", dict(stats), "missing:", len(missing))

if __name__ == "__main__":
    main()
