# Visual review r7: ALL prototype states (harness #150), checked by eye

Sheets: `shots/review-all/yimao-N.jpg` (Stardust) and `chidao-N.jpg` (Paper). Each pair is prototype left | mini-program right. Prototype refs come from mp.html `startGame(GAMES[g]); openChapter(); <fn>()`, and the mini-program shots from `_shot_states.js STATES=proto`. Where the prototype frame shows only the reading page (arrive, challenge, hintLink, nextCard, openStop, endCard, introCard, rewardCard, toast), the prototype state is transient or needs a station, so compare against mp.html yourself by driving it there.

## Rule for EVERY sheet and pop-up (the biggest gap)
- In the prototype, every sheet takes the look's sheet skin:
  - Paper: torn-edge cream paper, a serif title with a letter-spaced eyebrow, and a brick-red full-width 好的;
  - Stardust: dark glass with an iridescent rim;
  - Cyber: dark with a yellow top rim;
  - Survival: storm glass.
- The mini-program sheets are plain dark or black panels in every look, including Paper.
- Use the same shell as the tools and bag sheets (proto-pop sheet + look skin).

## SHEETS-A (new lane)
1. **cast (人物表)**
   - Prototype: a bottom sheet over the story with the eyebrow 人物表, the title 这条线上的人, rows of round initial avatar + name + one-line description, and 好的.
   - Mini-program: a full black page "登场人物" with hairline rows and 收起.
   - Make it the prototype sheet.
2. **charCard (我的状态)**
   - Prototype: a centred card over a blurred story with:
     - the eyebrow 我的状态 and the title 行路人;
     - a 5-axis radar chart (生命 / 体力 / 幸运 / 眼力 / 脚程);
     - three stat bars (生命值 5/5 red, 体力 10/10 yellow, 幸运值 3/5 green);
     - a stats row (行动次数 / 走过的站 / 一次答对) and a note line;
     - the buttons 打开背包 and 好的.
   - Mini-program: a full page with a silhouette figure, 属性 and 进度 panels.
   - Rebuild it as the prototype card.
3. **cluesList (本局线索)**: the prototype sheet has the eyebrow 本局线索, the title 你已经知道的, the empty line 完成站点后，答案和选择会记在这里。, and 好的. The mini-program shows 线索册 in a different panel style and copy.
4. **evidence (证据卡)**: the prototype is a bottom sheet with 证据卡, 0 张, 打卡站拍的照片会变成证据卡。 and 好的. The mini-program shows a top card.
5. **Station sheet (arrive / challenge / hintLink, '1 · 东方华尔街的第一排石柱 进行中 / 继续故事')**: in the mini-program it is an almost empty full-height black sheet. Drive the prototype to its arrive / challenge state at a station and match it.

## SHEETS-B (new lane)
6. **record (我的游玩记录)**: the prototype is a bottom sheet with the eyebrow 我的游玩记录, the route title, four icon rows (时 已玩 N 分钟 / 站 完成 x/y 站 / 答 一次答对 a 题 · 答错 b 次 / 照 拍照 n 张) and 好的. The mini-program shows a black card with ✕ at the top left and '还没有游玩记录'.
7. **rewards (各站奖励)**: the prototype sheet has 每站完成，得一枚城印 and a numbered list of every station with 未到 / 已到. The mini-program shows a centred card '这个主题没有站点奖励'. Build the list from the route's stations.
8. **settings (游玩设置)**: the prototype has a separate settings sheet with toggles 动态效果 / 大字号 / 角色语音 / 背景音乐, each with a sub-line, and 好的. The mini-program opens the tools sheet. Map these to existing settings (no new page).
9. **recapSheet (这一趟)**:
   - The prototype sheet has: the score 0 分 / 800; a stats grid (走过的站 / 公里 / 分钟 / 一次答对); 本局结局 with the ending title; 他们怎么看你 with a quote card; 成就 chips; 星图徽章 x / y; and 好的.
   - The mini-program renders nothing.
10. **shareCard**: the prototype is a white sheet with the route card image, the title, '我点亮了 N 处 · 城市', a QR code, the line '不剧透的分享卡：朋友扫码直接从第一站开始' and a green 保存图片 button. The mini-program renders nothing.
11. **hintsList (MISSING in the mini-program)**: the prototype sheet has the eyebrow 提示 · <stop>, '这一站还没用提示', the line 到站答题时，可以在题目下面要提示，一次一条。 and 好的. Add it as a sheet in the existing page.

## Also noted
- openWalk (边走边听):
  - the prototype has 看全文 at the top left and the sound and music buttons at the top right;
  - its bottom row is 重听 / ⏸ / 下一段;
  - the mini-program shows 导航 / 我已到达 instead and lacks the playback row → lane READ.
- leaveChapter (章节结束地图) is black in the mini-program, the same cause as the fly-in → lane GATES.
- rewardCard: in the mini-program a colour-wheel stamp overlaps the story text; check against the prototype → lane SHEETS-B.
