import base64, json, os, glob, subprocess, re, sys
W = os.path.dirname(os.path.abspath(__file__))
s = open(f"{W}/v12.html").read()
def b64(p, mime): return f"data:{mime};base64," + base64.b64encode(open(p, "rb").read()).decode()
I3 = {}
for p in sorted(glob.glob(f"{W}/i3/*.png")):
    st = os.path.basename(p)[:-4]; st = re.sub(r"_3d(_default)?$", "", st); I3[st] = b64(p, "image/png")
os.makedirs(f"{W}/photos_s", exist_ok=True)
cred = json.load(open(f"{W}/photos/credits.json")); PH, PHC = {}, []
for cat, items in cred.items():
    for it in items:
        src = f"{W}/photos/{it['file']}"
        if not os.path.exists(src): continue
        dst = f"{W}/photos_s/{it['file'].replace('/', '_')}"
        if not os.path.exists(dst): subprocess.run(["sips", "-Z", "420", "-s", "formatOptions", "60", src, "--out", dst], capture_output=True)
        PH.setdefault(cat, []).append(b64(dst, "image/jpeg")); PHC.append({k: it[k] for k in ("title", "artist", "license", "page")})
# 1. 3D-aware gi + icon classes (injected where gi is defined so it is ready before any call)
old_gi = re.search(r'const gi = \(n, px = 20, col = "currentColor"\) => `<svg[^\n]*\n', s).group(0)
I3MAP = {"coin": "coin", "flag": "triangular_flag", "crown": "crown", "shield": "shield", "dice": "game_die", "feet": "footprints", "chat": "speech_balloon", "cam": "camera", "lock": "locked", "hour": "hourglass_not_done", "star": "star", "up": "chart_increasing", "mail": "envelope", "pen": "memo", "home": "house", "house": "house", "gift": "wrapped_gift", "trophy": "trophy", "walk": "person_walking", "route": "compass", "party": "party_popper", "pin": "round_pushpin", "bag": "money_bag", "shop": "convenience_store", "pic": "framed_picture"}
new_gi = ("const I3 = " + json.dumps(I3) + ", I3MAP = " + json.dumps(I3MAP) + ";\n"
  "{ const st = document.createElement(\"style\"); st.textContent = Object.entries(I3).map(([k, v]) => `.i3.i3-${k}{background-image:url(${v})!important;background-color:transparent!important;border-radius:0!important;box-shadow:none!important;padding:0!important;display:inline-block!important;background-size:contain!important;background-position:center!important;background-repeat:no-repeat!important}`).join(\"\") + `#phone{--coinimg:url(${I3.coin})}`; document.head.appendChild(st); }\n"
  "const gi = (n, px = 20, col = \"currentColor\") => { const k = I3MAP[n] && I3[I3MAP[n]] ? I3MAP[n] : I3[n] ? n : null; return k ? `<span class=\"i3 i3-${k}\" style=\"width:${px}px;height:${px}px\" aria-hidden=\"true\"></span>` : `<svg width=\"${px}\" height=\"${px}\" viewBox=\"0 0 24 24\" style=\"color:${col};flex:none\" aria-hidden=\"true\">${GI[n] || \"\"}</svg>`; };\n")
s = s.replace(old_gi, new_gi, 1)
# 2. move init into mono4
init = re.search(r'\n/\* init \*/\nG = seed2\(\);[^\n]*\nmapFit\(mapEl\); render\(\); zoomTo2\(17, 1400\);[^\n]*\n', s); assert init, "init"
s = s[:init.start()] + "\n" + s[init.end():]
old_sh = 'g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 8; g.shadowOffsetY = 3; rr(g, X, Y, W, H, 7 * k);'
assert s.count(old_sh) == 1, s.count(old_sh)
s = s.replace(old_sh, 'g.drawImage(shSprite(), X - 10 * k, Y - 7 * k, W + 20 * k, H + 23 * k); rr(g, X, Y, W, H, 7 * k);', 1)
s = s.replace("const IMGC = {}; const imgOf = url =>", "const IMGC = {}; let imgOf = url =>", 1); assert "let imgOf" in s
s = s.replace("const w2s = (x, y) =>", "let w2s = (x, y) =>", 1).replace("const s2w = (sx, sy) =>", "let s2w = (sx, sy) =>", 1); assert "let w2s" in s and "let s2w" in s
m4 = (open(f"{W}/mono4.js").read() + "\n" + open(f"{W}/mono5.js").read() + "\n" + open(f"{W}/mono6.js").read() + "\n" + open(f"{W}/mono7.js").read() + "\n" + open(f"{W}/mono8.js").read() + "\n" + open(f"{W}/mono11.js").read() + "\n" + open(f"{W}/mono12.js").read() + "\n" + open(f"{W}/mono13.js").read() + "\n" + open(f"{W}/mono14.js").read() + "\n" + open(f"{W}/mono15.js").read() + "\n" + open(f"{W}/mono16.js").read() + "\n" + open(f"{W}/mono17.js").read()).replace("__PH__", json.dumps(PH)).replace("__PHC__", json.dumps(PHC, ensure_ascii=False))
end = s.rindex("})();\n</script>"); s = s[:end] + m4 + "\n" + s[end:]
# 3. css
i = s.index("</style>"); s = s[:i] + open(f"{W}/mono4.css").read() + open(f"{W}/mono5.css").read() + open(f"{W}/mono6.css").read() + open(f"{W}/mono7.css").read() + open(f"{W}/mono8.css").read() + open(f"{W}/mono9.css").read() + open(f"{W}/mono10.css").read() + open(f"{W}/mono11.css").read() + open(f"{W}/mono12.css").read() + open(f"{W}/mono13.css").read() + open(f"{W}/mono14.css").read() + open(f"{W}/mono15.css").read() + open(f"{W}/mono16.css").read() + open(f"{W}/mono17.css").read() + s[i:]
# 4. body
s = s.replace('<div id="ov"></div>\n  </div>', '<div id="ov"></div>\n  </div>\n  <div id="ovl"></div>', 1); assert 'id="ovl"' in s
me = re.search(r'(<h3>ME</h3><div class="btns">.*?</div>)', s); s = s.replace(me.group(1), me.group(1) + '\n    <h3>POP-UPS (v13)</h3><div class="btns"><button data-p="modal">Confirm pop-up</button><button data-p="page">Next place ›</button><button data-p="celebrate">Celebration</button></div>\n    <h3>CAMERA &amp; CARD (v14)</h3><div class="btns"><button data-p="cam-dive">Opening dive</button><button data-p="cam-focus">Fly to a shop (tilt)</button><button data-p="cam-follow">Follow walk</button><button data-p="cam-flat">Camera: flat only</button><button data-p="fps">Show FPS on phone</button></div>\n    <h3>LOOK (v16)</h3><div class="btns"><button data-p="theme-dark" class="on">Dark</button><button data-p="theme-light">Light</button></div>\n    <h3>GAMEPLAY (v20)</h3><div class="btns"><button data-p="intro">First-run intro</button><button data-p="goals">Season goals</button><button data-p="set-done">Complete a colour set</button><button data-p="next-day">Next day (visit again)</button></div>\n    <h3>TRIALS (v21)</h3><div class="btns"><button data-p="hud-more">Today pop-up</button><button data-p="settings">Settings</button><button data-p="friends">Friends</button><button data-p="invite-send">Invite friends</button><button data-p="invite-in">Incoming invite</button></div>\n    <h3>DYNAMIC ISLAND (v26)</h3><div class="btns"><button data-p="isl-nav">Navigation in the island</button><button data-p="isl-walk">Navigation while walking</button><button data-p="isl-hint">Hint in the island</button><button data-p="isl-alert">Alert in the island</button><button data-p="hide-status">Hide my status on/off</button><button data-p="coach">Guided first check-in</button><button data-p="deeds">Deed collection</button><button data-p="today">Today&#39;s route</button><button data-p="raise">Dice: raise ×2</button><button data-p="mine-release">Shop fades (day 15)</button></div><div id="perf"></div><p style="font-size:11px;color:#8A8F98;margin:4px 0 0">Card: tilt follows your finger · press &amp; hold the card for its menu · ‹ › or drag to the next place</p>', 1)
s = s.replace("</aside>", '  <div class="card"><h3>PHOTOS &amp; ICONS</h3><ul id="credits"></ul></div>\n</aside>', 1)
s = s.replace("<title>城市大富翁 · 试玩</title>", "<title>城市大富翁 · 试玩</title>", 1)
ERR = '<script>window.addEventListener("error",function(e){try{var d=document.getElementById("errbox")||document.createElement("div");d.id="errbox";d.style.cssText="position:fixed;left:8px;right:8px;top:8px;z-index:99999;background:#B3261E;color:#fff;font:12px/1.4 -apple-system,monospace;white-space:pre-wrap;padding:8px 10px;border-radius:10px";d.textContent="页面出错了 · "+e.message+" (line "+e.lineno+")";(document.body||document.documentElement).appendChild(d)}catch(_){}});</script>\n'
i = s.index("<script>"); s = s[:i] + ERR + s[i:]
import re as _re
s = _re.sub(r'@import\s+"/style/[^"]+\.wxss";', '', s)
for a_, b_ in [
  ('if (far) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fillStyle = s.chance ? MK.gold : s.owner === "me" ? OWNC(s) : MK.red; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.stroke(); continue; }', 'if (far) { drawFar(g, s, x, y, t); continue; }'),
  ('s.owner === "me" ? "#2EC4B6" : PEOPLE[s.owner].c', 's.owner === "me" ? "#FFFFFF" : "#636366"'),
  ('color:${id === "house" ? "#5F6368" : "#fff"}', 'color:${id === "house" ? "#5F6368" : id === "me" ? "#000" : "#fff"}'),
  ('g.strokeStyle = "#fff"; g.stroke(); g.fillStyle = "#fff"; g.font = "800 9px -apple-system, PingFang SC"', 'g.strokeStyle = "#fff"; g.stroke(); g.fillStyle = s.owner === "me" ? "#000" : "#fff"; g.font = "800 9px -apple-system, PingFang SC"'),
  ('<div class="gd-band" style="background:${DIST[s.d][1]}"><span>${gi("flag", 14, "#0A0A0A")} ${DIST[s.d][0]}</span><span>${s.cat}</span></div>', '<div class="gd-band" style="--cc:${catC(s)}"><span><i class="pc-dot"></i>${s.chance ? "机会格" : s.cat}</span><span>${DIST[s.d][0]}</span></div>'),
  ('if (im.complete) c.drawImage(im, -40 + Math.sin(t / 900) * 6, 40, 680, 491);', 'if (im.complete && im.naturalWidth) { const k = Math.max(640 / im.naturalWidth, 740 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; c.drawImage(im, (600 - w) / 2 + Math.sin(t / 900) * 6, (700 - h) / 2 + Math.cos(t / 1300) * 4, w, h); }'),
  ('const setMult = s => { if (s.owner === "house") return 1; const all = G.shops.filter(x => x.d === s.d), n = all.filter(x => x.owner === s.owner).length; return n === all.length && n > 1 ? 1.5 : n * 2 >= all.length && n > 1 ? 1.2 : 1; };', 'const setMult = s => setMult20(s);'),
  ('G.t - G.lastAttack > 80 && Math.random() < .6) { G.lastAttack = G.t;', 'G.t - G.lastAttack > 1800 && !(s._attT && G.t - s._attT < 3600) && Math.random() < .6) { G.lastAttack = G.t; s._attT = G.t;'),
  ('s.owner = "house"; s.level = 0; s.inkT0 = performance.now(); banner(gi("hour", 20, "#111"), `${s.name} 不再是你的了`, `${RELEASE_D} 天没回去 · 现在谁都能圈下`, "", "#9AA0A6");', 'lapse20(s);'),
  ('until: G.t + 45 }; r.wait = 45;', 'until: G.t + 600 }; r.wait = 600;'),
  ('"45 秒内赶到店门口可以掷骰防守"', '"TA 还在路上 · 10 分钟内到店门口就能防守"'),
  ('el.innerHTML = `${gi("dice", 18, "#fff")} ${PEOPLE[G.attack.who].n} 在抢 ${esc(s.name)} · 去防守`;', 'el.innerHTML = `<i class="ga-ring"></i>${PEOPLE[G.attack.who].n} 正在去 ${esc(s.name)} 的路上 · 去防守`;'),
  ('case "challenge-go": G.coins -= feeOf(s); G.tries++;', 'case "challenge-go": G.coins -= feeOf(s) * (G.raise ? 2 : 1); G.raiseOn = !!G.raise; G.raise = false; G.tries++;'),
  ('<button class="gbtn white ${G.coins < feeOf(s) || G.tries >= 3 ? "off" : ""}" data-a="challenge-go" data-id="${s.id}">开始挑战 · ✦${feeOf(s)}</button>', '<button class="gtoggle ${G.raise ? "on" : ""}" data-a="raise" data-id="${s.id}"><span class="rb-ic" style="width:34px;height:34px">${gi("coin", 20)}</span><span><b>加注 ×2</b><small>输了多付一倍挑战费 · 赢了多升一级</small></span><i></i></button><button class="gbtn white ${G.coins < feeOf(s) * (G.raise ? 2 : 1) || G.tries >= 3 ? "off" : ""}" data-a="challenge-go" data-id="${s.id}">开始挑战 · ✦${feeOf(s) * (G.raise ? 2 : 1)}</button>'),
  ('<p>Map in the mini-program style. Nothing sits at the bottom except the camera.', '<p>App only (not in the mini-program). Nothing sits at the bottom except the camera.'),
  ('.then(() => { const kA = a >= b; $("#d3a").classList.add(', '.then(() => { if (!$("#d3a")) return; const kA = a >= b; $("#d3a").classList.add('),
  ('setTimeout(() => { die.classList.remove("tumble");', 'setTimeout(() => { if (!die.isConnected) return; die.classList.remove("tumble");'),
]:
    assert a_ in s, a_[:60]; s = s.replace(a_, b_)
s = s.replace('g.strokeStyle = "rgba(255,255,255,.95)"; g.strokeText(s, x, y - 6); g.fillStyle = "#202124";', 'g.strokeStyle = TH.halo; g.strokeText(s, x, y - 6); g.fillStyle = TH.name || "#202124";'); assert 'TH.name ||' in s
open(f"{W}/city-monopoly.html", "w").write(s); print(len(s), "icons", len(I3), "photos", sum(map(len, PH.values())))
