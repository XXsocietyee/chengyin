# 故事页那组面板：网页对小程序

对的是网页原型和 `feat/dice-run` 起点 2370ded6a。只读了两边代码，没有截图，没有真机。

一致 20 · 有差别 17 · 没做 6 · 换了做法 1

| 编号 | 面板 | 元素 | 状态 | 差在哪 | 谁做 | 网页 | 小程序 |
|---|---|---|---|---|---|---|---|
| PN-001 | 背包 | 从顶栏背包按钮长出来的底部卡、关闭 | 一致 | — | 已有 | run/src/base.html:7014-7030,8514-8542 | pages/playkit/components/proto-bag |
| PN-002 | 背包 | 顶上三格读数（生命值、体力、幸运值），点开看「我的状态」 | 有差别 | 掷骰主题的三个数在 run.stat 里，现在读的是 themeBag.valueRows；不接就显示「—」 | story | run/src/base.html:8485-8490 | proto-bag statModel |
| PN-003 | 背包 | 收藏行：邮票／星图徽章／天气徽章／车票，四套各自的样子和数量 | 一致 | — | 已有 | run/src/base.html:8785-8792,8811-8813 | proto-bag stampModel |
| PN-004 | 背包 | 走完一站，收藏从中间落下、盖印、缩进背包按钮 | 一致 | — | 已有 | run/src/base.html:8793-8808 | proto-bag _fly* |
| PN-005 | 背包 | 物品／线索／任务三页签，选中块滑过去，高度跟着变 | 一致 | — | 已有 | run/src/base.html:8514-8520,8552-8554 | proto-bag |
| PN-006 | 背包 · 物品 | 6 格、已用几格、小点 | 一致 | — | 已有 | run/src/base.html:8521-8524 | proto-bag |
| PN-007 | 背包 · 物品 | 待领取一行，「装进背包」；满了提示「背包满了，先用掉或丢掉一件」 | 有差别 | 行里网页写效果（体力 +2），小程序写「×1 · 占 1 格」；满了是按钮变灰，没有那句提示 | story | run/src/base.html:8524 | proto-bag |
| PN-008 | 背包 · 物品 | 空的时候两行字 | 一致 | — | 已有 | run/src/base.html:8525 | proto-bag |
| PN-009 | 背包 · 物品 | 五件东西的立体图：桂花糕、凉茶、护身符、创可贴、旧车票 | 一致 | 线上图的地址没逐张打开，未验 | 已有 | run/src/base.html:8556-8630 | pages/play/utils/item-art.js |
| PN-010 | 背包 · 详情 | 图、名字、一句话、效果／占格／来自、丢弃、使用或收着、返回背包 | 一致 | — | 已有 | run/src/base.html:8532-8535 | proto-bag detail |
| PN-011 | 道具 | 一次答对的站送一件（桂花糕→护身符→旧车票→创可贴→凉茶轮着来） | 没做 | 接口合同里没有道具这一项；小程序只发作者在主题里配的物品。网页上每一站都送。总负责已定：后端做 | backend + story | run/src/run.js:30<br>run/src/base.html:8545 | 无 |
| PN-012 | 道具 | 吃了回体力 +2／+3、创可贴生命 +1、护身符幸运 +1；满了提示「已经是满的」 | 没做 | 掷骰局的生命体力幸运归 run 管，用道具改不到它。总负责已定：后端做 | backend + story | run/src/base.html:8469-8475,8497 | themeBag USE |
| PN-013 | 背包 · 线索 | 照片和线索两列卡片 | 有差别 | 网页把拍过的照片也放进来；小程序只列 themeBag.clues，空状态却写着「拍下的照片会收在这里」 | story | run/src/base.html:8527-8528 | theme-backpack.wxml slot=clues |
| PN-014 | 背包 · 任务 | 这一章每一站一行：✓ 已完成（带你的答案）／正在前往／还没到 | 有差别 | 小程序这一页是共同方案、任务、交换；没有这些就写「当前没有可用任务」，不列各站 | story | run/src/base.html:8530 | theme-backpack.wxml slot=tasks |
| PN-015 | 背包 · 任务 | 生命归零时一行「归零挑战 · 休息」 | 有差别 | 掷骰主题应该直接进恢复球；小程序现在是挑战／微信运动／等待那一套，要在掷骰局里换掉 | dice M6-a + story | run/src/base.html:8531 | theme-backpack.wxml zeroHpView |
| PN-016 | 本局线索 | 底部卡、标题、空状态一句 | 一致 | — | 已有 | run/src/base.html:7162 | list-sheet + evidence-cards.js |
| PN-017 | 本局线索 | 做完的站：大字是你的答案，小字是站名 | 有差别 | 小程序大字是作者写的过关文字 passText，没写就是「已完成」，看不到玩家自己的答案 | story | run/src/base.html:7162 | evidence-cards.js clueRows |
| PN-018 | 本局线索 | 拿到的线索：大字是线索内容，小字是谁给的 · 时间 | 有差别 | 小程序大字是线索名字，小字是内容；没有「谁给的」。掷骰赢来的线索在 run.clue，现在不会进这张表；宠物名字要用变量 | story | run/src/base.html:7162<br>run/src/run.js:46 | evidence-cards.js clueRows |
| PN-019 | 证据卡 | 拍过的照片，三列方格 | 有差别 | 小程序的证据卡是过关文字一行行列着，一张照片都没有 | story | run/src/base.html:7163 | evidence-cards.js evidenceRows |
| PN-020 | 证据卡 | 没拍过照也能打开，写「打卡站拍的照片会变成证据卡。」 | 有差别 | 小程序 0 张时菜单里不出现这一行，空状态永远看不到 | story | run/src/base.html:7163 | index.wxml:422 |
| PN-021 | 提示 | 工具里的「提示 · 站名」：已看过的几条／这一站还没用提示 | 一致 | — | 已有 | run/src/base.html:7161 | proto-sheets hintsView |
| PN-022 | 提示 | 答题时的提示弹窗：一条条解锁、已解锁变绿、价格 | 一致 | — | 已有 | run/src/base.html:8663-8676 | play-help.wxml |
| PN-023 | 提示 | 「用 1 点幸运值」换提示，和扣分并排两个按钮 | 有差别 | 小程序一条提示只有一个按钮；只有后端标 costUnit=LUCK 才改用幸运，不能让玩家选。合同里没有「幸运换提示」 | story + backend | run/src/base.html:8671,8678 | play-help-panel.js:68 |
| PN-024 | 提示 | 宠物换来的那条免费：「阿蓬换来的，免费」 | 没做 | 合同里有（deed 的 k=hint），界面还没有这种按钮；名字要用变量 | story | run/src/base.html:8670 | play-help.wxml |
| PN-025 | 提示 | 点六下给球充能，也能解锁 | 一致 | — | 已有 | run/src/base.html:8673 | play-help.wxml hl__orb |
| PN-026 | 提示 | 「这一站现在能拿 N 分」一直看得见 | 有差别 | 小程序收在「分数明细」里，要点开 | story | run/src/base.html:8676 | play-help.wxml hl__score |
| PN-027 | 各站奖励 | 每站一行：✓／序号、站名、已得／未到 | 一致 | 小程序多一种「已领」 | 已有 | run/src/base.html:7164 | proto-sheets rewardsView |
| PN-028 | 我的游玩记录 | 已玩几分钟、完成几站、一次答对几题 · 答错几次、拍照几张 | 有差别 | 一次答对和答错次数只记在页面里，退出再进来就变 0；应该读服务器 | story + backend | run/src/base.html:7165 | proto-sheets recordView |
| PN-029 | 获得道具 | 右侧滑进来的小卡，2.6 秒后滑走；背包满了换一句 | 一致 | — | 已有 | run/src/base.html:8495,2152-2153 | proto-sheets rwd |
| PN-030 | 获得道具 | 小卡左边是这件东西的立体图 | 有差别 | 小程序左边是名字的第一个字 | story | run/src/base.html:8496,8618 | proto-sheets rwd__g |
| PN-031 | 获得道具 | 一次来两件，一件件提示 | 有差别 | 小程序只提示第一件 | story | run/src/base.html:8494-8495 | theme-backpack.js gainCard |
| PN-032 | 这一趟结算 | 从纪念卡「看这一趟的记录」打开 | 一致 | — | 已有 | run/src/base.html:8814-8816 | chapter-flip onRecap |
| PN-033 | 这一趟结算 | 分数条，满格彩色 | 一致 | — | 已有 | run/src/base.html:8822 | chapter-flip sheet |
| PN-034 | 这一趟结算 | 四格：走过的站、公里、分钟、一次答对 | 没做 | 通关页那张没有。proto-sheets 里写好了一张全的（recapView），但全仓没有任何地方打开它 | story | run/src/base.html:8823 | chapter-flip sheet |
| PN-035 | 这一趟结算 | 三颗骰子，赢输幸运各有颜色 | 没做 | 新加的，两张结算单都没有 | story M7-d | run/src/run.js:80<br>run/src/run.css:23 | 无 |
| PN-036 | 这一趟结算 | 本局结局 | 没做 | 同上，只在没人打开的那张里有 | story | run/src/base.html:8824 | chapter-flip sheet |
| PN-037 | 这一趟结算 | 他们怎么看你：四档评语 | 一致 | — | 已有 | run/src/base.html:8819,8825 | chapter-flip sheet |
| PN-038 | 这一趟结算 | 成就小标签：全程一次答对、没用一条提示、彩蛋、生命全满、拍了几张 | 有差别 | 通关页只显示服务器成就；网页这几条是当场算的，只在没人打开的那张里有 | story | run/src/base.html:8826 | chapter-flip sheet |
| PN-039 | 这一趟结算 | 收藏标题带数量（星图徽章 5 / 8），下面一排 | 有差别 | 通关页有一排但没有标题和数量 | story | run/src/base.html:8827 | chapter-flip keepRows |
| PN-040 | 我的状态 | 雷达、三条、三格数字 | 一致 | 掷骰局同样要改读 run.stat | 已有 | run/src/base.html:8500-8510 | play-overlays.wxml ccp |
| PN-041 | 我的状态 | 最近四次变化（答错 -1、走到某站 -1、一次答对 +1） | 有差别 | 小程序显示的是角色特质，或者一句规则说明；没有变化记录。服务器状态里也没有这份记录 | story + backend | run/src/base.html:8482-8484,8509 | play-hud-overlays.js:88 |
| PN-042 | 设置 | 动态效果、大字号、声音 | 换了做法 | 网页的「角色语音」「背景音乐」两个，小程序合成一个「音频」（业主 12-13 定，总负责 12-23 确认） | 已有 | run/src/base.html:7166-7172 | proto-sheets settingsView |
| PN-043 | 人物表 | 角色一行一位 | 一致 | — | 已有 | run/src/base.html:7160 | cast-play.wxml |
| PN-044 | 游玩工具 | 各行入口、暂停、切换章节、旅程手记、权益 | 一致 | 行的先后不同，小程序另有组队的几行 | 已有 | run/src/base.html:7150-7157,8403-8420 | tools-sheet + index.wxml:374-543 |
