"""Mist (迷雾) prototype build. Separate from City Monopoly: it takes only the map engine, street graph and
mini-program styles from the shared base file, then adds mist.css / mist.js. Output: mist.html (single file, no external requests)."""
import base64, json, os, re

W = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.expanduser("~/Library/Caches/chein-proto")
L = open(f"{BASE}/v12.html", encoding="utf8").read().split("\n")

def lines(a, b):  # 1-indexed, inclusive
    return "\n".join(L[a - 1:b])

# mini-program styles (ported wxss + design tokens); stop before the Monopoly styles
css_all = "\n".join(L)
css = css_all[css_all.index("<style>") + 7: css_all.index("/* ===== City Monopoly inner styles")]
css = re.sub(r'@import\s+"/style/[^"]+\.wxss";', "", css)

engine = lines(2283, 2313)            # MAP data, themes, camera, drawBase, buildings, nearestStreet
helpers = lines(2316, 2319)           # $, esc, clamp, dist, vib
graph_src = lines(2344, 2350)         # street graph + route()
assert "const MAP" in engine and "function drawBase" in engine and "function route" in graph_src

cred = json.load(open(f"{BASE}/photos/credits.json"))
PH, PHC = {}, []
for cat, items in cred.items():
    for it in items:
        p = f"{BASE}/photos_s/{it['file'].replace('/', '_')}"
        if not os.path.exists(p):
            continue
        PH.setdefault(cat, []).append("data:image/jpeg;base64," + base64.b64encode(open(p, "rb").read()).decode())
        PHC.append({k: it[k] for k in ("title", "artist", "license", "page")})

ERR = ('<script>window.addEventListener("error",function(e){try{var d=document.getElementById("errbox")||document.createElement("div");d.id="errbox";'
       'd.style.cssText="position:fixed;left:8px;right:8px;top:8px;z-index:99999;background:#B3261E;color:#fff;font:12px/1.4 -apple-system,monospace;white-space:pre-wrap;padding:8px 10px;border-radius:10px";'
       'd.textContent="页面出错了 · "+e.message+" (line "+e.lineno+")";(document.body||document.documentElement).appendChild(d)}catch(_){}});</script>\n')

html = open(f"{W}/mist.body.html", encoding="utf8").read()
js = open(f"{W}/mist.js", encoding="utf8").read()
out = ("<title>城瘾 迷雾 · 试玩</title>\n<style>\n" + css + "\n" + open(f"{W}/mist.css", encoding="utf8").read() + open(f"{W}/mist2.css", encoding="utf8").read() + "\n</style>\n" + ERR + html +
       "\n<script>\n(() => {\n\"use strict\";\n" + engine + "\n" + helpers + "\n" + graph_src + "\nconst PH = " + json.dumps(PH) + ", PHC = " + json.dumps(PHC, ensure_ascii=False) + ";\n" + js + "\n})();\n</script>\n")
assert "fonts.googleapis" not in out
open(f"{W}/mist.html", "w", encoding="utf8").write(out)
print(len(out), "photos", sum(map(len, PH.values())))
