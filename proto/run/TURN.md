# 会翻的护照（业主 12-24 00:12 看过网页以后）

业主的话："It's supposed to be a dynamic summary with page-turning functionality."

现在的纸、图、贴纸、章都留着，不重画。缺的是手能碰。分支 `finale/book-turn`，从 `finale/pass-stardust` 起。

## 先看这一节：业主第三条（00:26），和下面不一样的以它为准

业主的话："The effect for the passport is correct. However, for the game-over sequence, we need an animation: the passport opens, gets stamped, pages are turned, and then it closes. Inside, it should display the items earned during the game. The content you've already created is fine, and the current visual style works well too—let's combine them. Specifically, the background for the passport is great, but it needs some motion—especially when the passport first appears and when it closes."

- **画风、内容都过了，不许重画。** 先做好**两个跨页**，第三页徽章和结局先不做，等业主看过再加。
- **一条接完：** 护照出现 → 翻开 → 盖章 → 翻页 → 收到的东西一样样落上去 → 合上 → 回票夹。中间不断、不闪、不跳回。合上要让人看见：封面盖下来，压出一口气，停半拍再走。
- **背景要活，四套各动各的，用现在这张背景，不换：**
  - 星尘：石纹等高线像水波一样慢慢淌，护照落下时从落点荡开一圈；合上时细尘被压得往外飘再落。
  - 纸本：红绒布跟着护照落下陷一下、起几道褶再平，光慢慢扫过；合上时绒毛往外倒一圈。
  - 末世：铁皮上的雨水往低处流，护照落下震起水珠和锈粉，枯叶被掀一下；合上时灰往外扑。
  - 城市：砖缝里的霓虹倒影一直在流，护照落下时倒影晃开；合上时灯暗一下再亮，像整条街眨了下眼。
- **两处最重：护照刚出现、护照合上。** 平时动得很轻，不抢字；减弱动态就静着。
- 中端安卓整屏每帧 16 毫秒以内；背景动画用一次着色器算，不加新的大图。写怎么量的。
- **先交星尘整条，能点；再铺另外三套。**

顺序：先接成一条、背景动起来，再做用手翻、点开、会数的数字。放在这一条里：自动走到东西都落好以后停住，等玩家自己翻、自己点；按「回到票夹」才合上。
第一次推送交 `整条.mp4`（从护照出现到回票夹）、`背景-出现.jpg`、`背景-合上.jpg`（这两处每秒 20 格逐格排开），再加下面写的那些。

### 两个人做，一份时刻表
- 手（用手翻、点开、会数的数字）：`finale/book-turn`，写在 `src/fin/book-hand.js`。
- 整条和背景（出现、翻开、盖章、翻页、东西落上去、合上、回票夹，背景动）：`finale/book-scene`，写在 `src/fin/book-bg.js`，加 `book.js` 里这几段。
- **时刻只有一份：`src/fin/book-time.js` 里的 `BOOK_T`。** 两边用 `git checkout origin/proto/finale -- proto/run/src/fin/book-time.js` 取，`build.py` 的 `FJ` 里把 `'book-time'` 加在 `'book'` 前面。`core.js` 的 `plan()`、`book.js` 里现在的 `HOME`、`HIT`、`GONE` 都改成从它读。数字只有 book-scene 能改，改完推到自己分支；book-turn 每次推送前取它最新的一份。
- 现在翻开那 2300 毫秒的曲线照旧，整段往后挪到 `pass.open`。
- **谁管哪一刻：** 从 `pass` 到 `tally` 走完，归 book-scene。`tally` 走完停住、等「回到票夹」的时候，归 book-turn：手势只推一个数 `v`（0 第一页，1 第二页）。按了「回到票夹」：`v` 不到 1 就先用 `hand.settle` 翻回 1，再把画面交还 `home`，从 0 开始。背景从头到尾归 book-scene，手翻的时候背景只照平时那样流，不加重。
- 背景只认 `pass.land`、`home.shut`、`home.breath` 三处，加一个一直走的钟；不另记时间。

## 要做成的
1. **用手翻。** 盖完章自己翻到第二页，照旧；之后手指从下往上拖是往后翻，从上往下拖是往前翻。纸跟着手指弯，松手过半自己落下，不过半弹回；快甩也能翻；点一下页面下半或上半也能翻。
2. **两个跨页（第三个先不做）。** 一：走过的路、照片、章。二：每站的邮票、道具、骰子。空的页也要好看，不写「暂无」。
3. **每样都能点开。** 两页上有的都算（照片、邮票、道具、骰子、贴纸）：从纸上揭起来，纸上留浅印，放大到屏宽七成，手指拖着转，松手慢慢停，再点放回去。
4. **数字是活的。** 清点时站数、公里、道具是数上去的，骰子滚一下停在自己的点数。
5. 四套都要。第一套星尘，**能点了先交，不等四套齐**。

## 手感
- 拖的时候纸角跟着手指走，手指停纸就停，往回拖就往回翻。松手用弹簧收，带着手指的速度。翻页中途再按住能接住。
- 第一页往前、最后一页往后：纸掀起一点就弹回来，不是没反应。
- 点东西和翻页不打架：移动不到 8 个像素算点，超过算拖。东西揭起来的时候拖是转它，不翻页。放大时底下的书暗一点，不糊。
- 翻页、揭起来、放回去各有一声轻响，用现成的声音。
- 320×568 每样东西也点得中，手指碰得到的地方至少 44 见方。减弱动态：翻页改成淡入，揭起来直接到位。
- 键盘和读屏能用：每样东西是有名字的按钮，返回先放下手里的东西，再离开护照。

## 现成的
- `src/fin/badge.js` 里的 `BADGE`、`LIFT.open({from, make, name, facts, under, back})` 就是「从纸上揭起来放大转」，接上去，别另写一套。照片、邮票、道具、骰子各写自己的 `make`。
- `src/fin/book.js` 里已经有翻过去那一张的几何（`leaf: {t 角度, k 弯多少}`），手势去推这两个数。翻页是同一块画布，不新开画布。
- 骰子用真实的点数和刻法，照 `src/die.js`。
- 样例只用《最后一件失物》。真实路线的剧情不许出现。
- 日期用样例里定死的一天，`core.js` 里那个常数统一成 `2026.12.23`。

## 另一头
- `finale/join-stardust` 把护照接进了整页，`book.js`、`core.js`、`wallet.js` 有几处修正（书只挂一次、返回后按钮还在、收回票夹不闪故事页、减弱动态不漏底）。改之前先看 `git diff origin/finale/pass-stardust origin/finale/join-stardust -- proto/run/src/fin`，别把这些修正弄没了。
- 盖章、自己翻到第二页、清点、收回票夹，这几段动作都已经过了，时间和样子不动；只有「出现」和「合上」按最上面那节加重。玩家没翻够可以一直翻，按「回到票夹」才合上；从哪一页都能合。

## 交
- **第一次：星尘能点就推，30 分钟内。** 用真的手势（按下、移动、松开）走一遍：往后翻、往前翻各两次、不过半弹回、快甩、每样点开一次、放回、回到票夹，零报错。
- `proto/run/shots-fin/book-turn/`：`翻.mp4`、`点开.mp4`、两个跨页各一张、点得开的每样放大各一张、`宽320.jpg`、`说明.md`（怎么打开、没验什么）。`mrz-check.mjs` 照跑。
- 再做纸本、末世、城市，一套一推。只推分支，不开 PR。
