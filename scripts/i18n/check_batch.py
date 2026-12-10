#!/usr/bin/env python3
"""Validate a translated batch: python3 -I scripts/i18n/check_batch.py NN"""
import json, os, re, sys
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tm")
n = "%02d" % int(sys.argv[1])
zh = json.load(open(os.path.join(d, "batch-%s.zh.json" % n), encoding="utf-8"))
en = json.load(open(os.path.join(d, "batch-%s.en.json" % n), encoding="utf-8"))
CJK = re.compile(r"[㐀-鿿]")
missing = [x["k"] for x in zh if str(x["k"]) not in en]
extra = [k for k in en if not k.isdigit() or int(k) >= len(zh)]
empty = [k for k, v in en.items() if not isinstance(v, str) or not v.strip()]
# Chinese left in output is allowed only inside parentheses (place-name hints) or quotes
# {玩家} / {身份} are runtime tokens (cast-play.js / CastRunRules.java replace them verbatim): must stay Chinese
leftover = [k for k, v in en.items() if isinstance(v, str) and CJK.search(re.sub(r"[（(][^()（）]*[)）]|「[^」]*」|“[^”]*”|\{玩家\}|\{身份\}", "", v))]
nums = []
for x in zh:
    v = en.get(str(x["k"]))
    if not isinstance(v, str): continue
    a = sorted(re.findall(r"\d+(?:\.\d+)?", x["zh"])); b = re.findall(r"\d+(?:\.\d+)?", v)
    if any(t not in b for t in a): nums.append(x["k"])
problems = {"missing": missing, "extra": extra, "empty": empty, "chineseLeft": leftover}
if any(problems.values()):
    print("FAIL", {k: v[:20] for k, v in problems.items() if v}); sys.exit(1)
print("OK", len(en), "items;", "numbers to eyeball:", nums[:30])
