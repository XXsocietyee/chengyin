# Visual review r7: page states and pop-ups, checked by eye

Master 5db85ec3, route 一猫三主 (STARDUST). Sheets: `shots/review-r7/st-yimao-1.jpg` and `-2.jpg` (top row prototype, bottom row mini-program). The other 4 routes follow when the capture finishes.

**OK:** intro (出发前) and gate (第一章 pyramid) match closely.

## pop (pop-ups / sheets)
1. **Tools sheet (游玩工具).** The prototype sheet starts about 20% down, under the top bar, and has a glowing gradient rim. Its rows, in order:
   1. 背景音乐 toggle
   2. 旁白 toggle
   3. 暂停这一局
   4. 切换章节 (第一章 · 共 3 章)
   5. 旅程手记 (0 条 · 照片、留言和路过的站)
   6. 我的权益 · 入场码
   7. 自动记录足迹 toggle
   8. 到点提醒 toggle
   9. 同路的人

   Every row has a sub-line. The mini-program sheet:
   - covers the top bar;
   - lacks 背景音乐, 暂停这一局, 切换章节, 我的权益 · 入场码 and 同路的人;
   - shows 开始这一局, 本局读数, 扫码到达, 设置 and 回到主题列表 as a second list with a big title;
   - has no sub-lines.

   Match the prototype's order, sub-lines and sheet height. Map existing actions onto the prototype rows. Don't create new pages, and keep any extra existing action as a row in the prototype style at the end.
2. **Map pop-up (导航 · 第 1 站).** The prototype is a sheet, not a page:
   - a red square icon, "209 米后到达" in large type, and the stop name;
   - a rounded embedded map with the walking route, the stop pin, the player dot and a 跟随 pill;
   - a ✕ at the top right.

   The mini-program shows a full-screen black starfield with "回到故事 / 全程" and a small card ("前往下一站", a blue icon, 导航去这里 / 好的). Rebuild it as the prototype's sheet using the existing map component inside it.
3. **Bag (背包).** It's close. Check the close ✕ size (the mini-program's is larger and bolder) and the stat tiles' bar under each value.

## gates (route fly-in)
4. **fly-mid / fly-end are completely black** in DevTools: no map, no route line, no route card. They were black in r3 as well.
   - The prototype shows a dark street map, the route line with numbered pins and 起点/终点 labels, and "0/7 关" at the top.
   - At the end it shows a glass card: 上海 · 一条步行路线, the title, three chapter rows with station counts, and 进入第一章.

   Find out whether the fly-in renders on a real phone. If the map image is missing, render the stylised street map the way the prototype does, so it never shows a black screen.

## read (reading page)
5. **Reading page top bar.** The prototype shows the compass with distance (210 米), 0/8, a bag icon, the cat avatar and ⋯. The mini-program lacks the distance under the compass, the bag icon and the larger avatar.
6. **Chapter header.** The prototype has the chapter-stops block under the opening lines (本章要走 2 站 · 约 7 分钟, with the numbered list 1 永嘉路红砖街角打卡 / 2 永嘉路的老名字), and the text starts higher (about y 180). The mini-program starts about 60 px lower and has no stops block. Add the block and match the spacing.

## All 5 routes (sheets st-chidao / st-jiuwu / st-qifeng / st-yeye -1 and -2)

The items above hold on every route: tools sheet, map pop-up, reading top bar and stops block, black fly-in. New items:

### gates
7. **Finale is blank on every route.** The mini-program shows an empty page. The prototype shows:
   - 通关 plus the title (收下这封终于送到的信 / 收下修好的怀表 / 收下爷爷那半幅画);
   - a tilted 3D keepsake card with the route photo, city · date, the route name, a serial number and stats (站 / 公里 / 分钟 / 一次答对);
   - the hint 左右拖动转一转 · 轻点翻面;
   - 生成分享卡 · 发朋友圈, 再走一条线 and 看这一趟的记录.

   Find out whether this is a harness state (`finale` needs data) or a real bug, and make it render the prototype card.
8. **旧物罢工 intro.** "先听老电表说两句" is drawn on top of the "Littlest Tokyo · Glen Fox · CC BY 4.0" credit line. Move the credit under the button, as in the prototype, which puts it at the very bottom with clear space.

### pop
9. **Map pop-up in the prototype.**
   - The sheet carries turn-by-turn guidance: a blue arrow icon with "62 米后左转 / 进入 西诸安浜路", or a red stop icon with "140 米后到达".
   - Under the map: "209 米 · 约 3 分钟 · <stop>".
   - Two buttons: 导航去这里 (white) and 好的 (dark).
   - The look's sheet skin: a cream paper sheet in Paper, a dark sheet with a yellow top rim in Cyber.
10. **Bag empty state copy:** the prototype says "背包还是空的 / 一次答对的站会送你一件东西：吃的能回体力，护身符涨幸运。"

### read
11. **The credit line** (Littlest Tokyo …) overlaps the 边走边听 pill on the 旧物罢工 reading page.
