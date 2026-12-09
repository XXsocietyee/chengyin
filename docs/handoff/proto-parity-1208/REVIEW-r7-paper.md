# Visual review r7 — Paper (纸本), every game, checked by eye

Master 5db85ec3. Sheets: `shots/review-r7/paper-N.jpg` (each pair = prototype left | mini-program right). The owner said: "the photo style is wrong, and there are pop-ups and such … you have to compare them yourself." So this list comes from my own visual pass, not from diff percentages. Fix **every** item, then compare your own games in **all 4 looks** against the prototype yourself (render mp.html with `OVR={style,pal:'default'}; tryGame(key)` on a freshly loaded page) before you push. Don't wait for my next round.

Proto refs for match / sort / pricePair / note / dice were caught mid-fade; I'm retaking them, so don't chase those.

## Applies to every Paper card (kitsA and kitsB: each lane fixes its own games)
- **P1 Eyebrow and title type.** The prototype's Paper eyebrow is a letter-spaced serif (以 物 换 物, 抛 硬 币, 逐 字 猜 词) and its card title is a regular-weight serif/kaiti. The mini-program uses bold sans in barter, check, classify, coin, quiet, shout, steps, d20, sort, match, mixer, note and profile. Only qaPick, music, compass and hangman are close. Make every Paper card use the prototype's eyebrow and title treatment.
- **P2 Accent colour.** Paper buttons in the prototype are brick red. The mini-program uses gold or yellow in d20 (按住摇骰), diyname (提交作品) and silentorder (已表演), and lavender `#7f8bd9` in slowtask (就这么定了). Paper should use only the brick-red accent.

## kitsB
1. **Photo screens: qaShot, photoCheck, objectCard (camera).** This is the owner's "photo style is wrong".
   - The prototype's viewfinder shows the scene, filling the rounded frame. The mini-program shows a black box with a small camera icon.
   - Put WeChat's built-in `<camera>` component (device-position back, flash off) inside the rounded viewfinder so the live scene fills it, with the brackets, title, ✕ and 取景中 pill on top. The shutter takes the photo with `CameraContext.takePhoto`.
   - If camera permission is denied, or in DevTools, fall back to the current placeholder, and keep 从相册选.
   - This is not a new page. It's a component inside the existing overlay.
   - Also: the prototype's backdrop is deep navy (the look's night colour) and the mini-program's is black. Match it.
2. **coin.** The prototype coin faces the viewer flat at rest (a full round face showing 正). The mini-program shows it edge-on as a tilted ellipse. Show the face at rest and flip only when thrown.
3. **compass.** Rebuild it to the prototype:
   - red needle and a red target dot on the dial;
   - the hint line "朝向 200° · 按住左转 / 右转，或拖动表盘";
   - two buttons, ◀ 左转 and 右转 ▶;
   - an underlined text link 已经看到它了.

   The mini-program shows N/E/S/W letters, a 开始 button and other copy.
4. **shake.**
   - The ball is gold in the prototype and red in the mini-program.
   - The prototype has no 开始 button: the board is taller and the four arrow keys sit below it.
   - Remove the extra button, or make it the prototype's layout.
5. **shout.** The mini-program's round button has a vertical line through its middle; the prototype is one solid round 按住喊 button with a ring. The prototype's level meter uses red segments.

## kitsA
1. **hidden.** The photo is still letterboxed: a short photo in a tall beige frame. It must fill the frame (`mode="aspectFill"`), as the prototype does.
2. **branch (pop-up).** The prototype shows the choice as a centred card over a blurred story. The mini-program shows a sheet with the title twice (门楼下的选择 in the sheet header and again in the card). Match the prototype: blurred backdrop, one card, title once.
3. **profile.** The prototype's fields have placeholders (比如：夜行者 / 比如：一封信 / 快 / 慢). The mini-program's fields are empty.
4. **hangman.** The prototype has only the slot tiles and the letter keys. The mini-program adds 怎么猜, a 清空 outline button and a pale 提交 bar. Match the prototype: auto-check when all slots are filled; if a clear action is needed, make it a small text link.
5. **slowtask, silentorder, dailySign** (no prototype screen): bring them into the Paper look, with the cream card, brick-red accent and serif title, like the other Paper cards. The slowtask floating panel has no card at all. dailySign is a black panel on a Paper page.

## Stardust (星尘), sheets `shots/review-r7/stardust-N.jpg`

Stardust is mostly close. The same items as Paper show up here too: camera black box, hidden letterbox, coin edge-on, compass layout, shake 开始 button, shout split line, hangman extras, empty profile placeholders and lavender slowtask button. So fix those in **every look**, not only Paper. Stardust adds two items:
- **kitsB · quiet:** the prototype's ring has a solid dark inner disc behind the 8 秒 number. The mini-program's ring is see-through.
- **kitsB · d20:** the button is cream in the mini-program. Make it white, like Stardust's other primary buttons.

## Cyber (城市), sheets `shots/review-r7/cyber-N.jpg`

Cyber cards are close: navy card, yellow top rim, A/B/C badges and yellow primary. The open items are the same cross-look ones: camera black box, hidden letterbox, coin edge-on, compass layout, shake 开始, hangman extras, profile placeholders and the slowtask lavender button (in Cyber too). Some Cyber prototype refs (match, mixer, note, pricePair, profile, shout, quiet) caught the reading page instead of the card, so check those games against mp.html yourself.

## Survival (末世), sheets `shots/review-r7/survival-N.jpg`

Survival cards match well: storm sky, hazard stripes, orange accent. Same cross-look items as above. One Survival-specific item:
- **kitsA · album / hidden:** in Survival the prototype puts a warm orange glow (soft outer shadow) around the photo frame, and the primary 下一张 button glows too. The mini-program has no glow. Add it as a Survival look token so it shows only in Survival.
