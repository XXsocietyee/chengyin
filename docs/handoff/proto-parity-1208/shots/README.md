# Prototype reference shots (2026-12-08)

`proto/<theme>-<state>.jpg` — HTML prototype `web/mp.html` (= origin/design/prototype-web prototype/web/mp.html), phone screen cropped to 390×844.
Themes → looks: yimao 一猫三主 = 星尘 STARDUST · chidao 迟到情书 = 纸本 PAPER/YELLOW · qifeng 七封信 = 纸本 PAPER/BLUE · yeye 爷爷的画 = 末世 SURVIVAL/BLUE rain · jiuwu 旧物罢工 = 城市 CYBER.
States (each captured from a fresh `OVR={style:null,pal:null};startGame(GAMES[i])`):
intro (出发前) · fly-mid (showRoute() +3s) · fly-end (+10s) · gate (chapterGate(0)) · read (openChapter()) · tools (openTools()) · map (mapPopup()) · bag (openBag()) · finale (finale() +4s).

`mp-master/<theme>-<frame>.jpg` — WeChat DevTools on master+#112 via chengyinhub-xcx/scripts/_shot_parity.js (intro, gate0-2 = opening frames at 0.5/1.4/3s, read = after continueChapterGate, finale0-2). Known: the harness does not reach the chapter gate / reading page / finale yet (finale frames are blank), first 1.4 s of the opening is black.

Findings so far (lead, DevTools vs prototype):
- intro 一猫三主: 3.7% pixel diff — passes.
- Opening map, all looks: stop markers render as half circles (clipped at the bottom); prototype = full numbered discs with a thick glowing route line.
- Opening map, 纸本: map tint is the standard light style; prototype = paper/sepia map. 星尘: prototype map much darker in mid-flight.
- Opening end: prototype ends with the route card (city · 一条步行路线 / title / km·min·stops / chapter list / 进入第一章); mini-program shows only the map + n/n 关 counter.
- First 0–1.4 s of the opening is a black screen in the mini-program.
