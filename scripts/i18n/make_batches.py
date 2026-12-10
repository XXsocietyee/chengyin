#!/usr/bin/env python3
"""Split the unique Chinese display strings from extract_content_zh.py output into
per-topic translation batches: build/i18n/batch-NN.zh.json -> translators write batch-NN.en.json
({"<k>": "<english>"}). Usage: python3 -I scripts/i18n/make_batches.py <content_zh.json> <out_dir>"""
import json, os, re, sys, collections
CJK = re.compile(r"[㐀-鿿豈-﫿]")
# JSON keys whose strings the server judges against or uses as identifiers: never overlaid.
JUDGED_KEYS = {"answer", "answers", "answerText", "acceptedAnswers", "pool", "format", "correct", "correctAnswer",
               "id", "code", "key", "op", "value", "when", "effects", "nextStepId", "type", "mode", "url", "voice",
               "avatar", "image", "corkboardImage", "relationKey", "tag", "tags"}
JUDGED_COLS = {"question_answer", "correct_answer"}

def topic_of(table, rid):
    return rid if table == "cms_topic" else rid // 100 * 100 + 1

def leaves(o, path=()):
    if isinstance(o, dict):
        for k, v in o.items(): yield from leaves(v, path + (k,))
    elif isinstance(o, list):
        for i, v in enumerate(o): yield from leaves(v, path + (i,))
    elif isinstance(o, str):
        yield path, o

def judged(path):
    return any(isinstance(p, str) and p in JUDGED_KEYS for p in path)

def main(src, out):
    rows = json.load(open(src, encoding="utf-8"))["rows"]
    names = {}
    by_topic = collections.OrderedDict()
    for r in rows:
        t = topic_of(r["table"], r["id"])
        if r["table"] == "cms_topic" and r["col"] == "name": names[t] = r["zh"]
        items = by_topic.setdefault(t, collections.OrderedDict())
        ctx = "%s.%s" % (r["table"].replace("cms_", ""), r["col"])
        if r["json"]:
            for path, s in leaves(json.loads(r["zh"])):
                if CJK.search(s):
                    flag = "REVIEW_ONLY(server-judged)" if judged(path) else None
                    items.setdefault(s, {"ctx": ctx + "." + ".".join(str(p) for p in path if isinstance(p, str)), "flag": flag})
        else:
            items.setdefault(r["zh"], {"ctx": ctx, "flag": "REVIEW_ONLY(server-judged)" if r["col"] in JUDGED_COLS else None})
    os.makedirs(out, exist_ok=True)
    seen, batches = set(), []
    xmas = [t for t in by_topic if t >= 9920000]
    official = [t for t in by_topic if t < 9920000]
    # official topics: ~3 per batch; xmas: shared story first, then per-route text
    groups = [official[i:i + 3] for i in range(0, len(official), 3)] + [xmas]
    for g in groups:
        batch = []
        for t in g:
            for s, meta in by_topic[t].items():
                if s in seen: continue
                seen.add(s)
                batch.append({"k": len(batch), "topic": t, "topicName": names.get(t, ""), "ctx": meta["ctx"],
                              "flag": meta["flag"], "zh": s})
        batches.append((g, batch))
    # split the xmas batch: story (chapters / journey / runtime endings) vs. route text (nodes, templates, topic)
    g, xb = batches.pop()
    story = [x for x in xb if x["ctx"].startswith(("topic_chapter.", "topic.journey", "topic.theme_runtime"))]
    route = [x for x in xb if x not in story]
    half = len(story) // 2
    for part in (story[:half], story[half:], route):
        for i, x in enumerate(part): x["k"] = i
        batches.append((g, part))
    index = []
    for n, (g, batch) in enumerate(batches, 1):
        name = "batch-%02d" % n
        json.dump(batch, open(os.path.join(out, name + ".zh.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        chars = sum(len(CJK.findall(x["zh"])) for x in batch)
        index.append({"batch": name, "topics": g if len(g) < 5 else "xmas", "strings": len(batch), "cjkChars": chars,
                      "topicNames": sorted({x["topicName"] for x in batch})})
    json.dump(index, open(os.path.join(out, "index.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for i in index: print(i["batch"], i["strings"], i["cjkChars"], i["topicNames"][:4])

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
