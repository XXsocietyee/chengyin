# 指认接进新外壳

指认不另做新画面：每个人都有头像的走选图（`q-image`），取不到图的走选择（竹简或句号）。规则和判法不变，手感和别的题一样。
先读旧组件 `chengyinhub-xcx/pages/playkit/components/playkit-accusation/`、`pages/play/utils/playkit-questo.js` 的 `accusationKit`、`pages/play/utils/playkit-view.js` 里 `accusation:submit` 那几行，和它们的测试，把规则抄进你的测试。

1. `q-shell/contract.js`：`kindOf` 收 `type:'accusation'`。每个 `suspects[].avatar` 都是能用的网址（不是素材编号）→ `image`；否则 → 选择题。两到六个人。`slots` 不为空的（有追加陈述）先返回空，留旧画面。`sideKit` 不用管。
2. `question()` 带上：标题、开场那段 `intro`、每个人的 `id、name、identity、testimony、avatar`、线索板 `boardImg/boardAlt`、`clues`。
3. 交：照旧 `accusation:submit`，带 `optionId`，值是那个人的 id。
4. 结论只看服务器给的 `outcome`：`SOLVED`、`EARLY` 算过；`WRONG` 可以再选，回应用 `retryNote`；`FAILED` 是机会用完，走外壳的「没有机会了」；`pending` 时等着。不拿 `passed` 去猜。过了或失败都要显示服务器给的 `screen` 那段话。
5. 身份说明 40～57 字，是推理要用的，必须整段看得到：选图拿起一张时，图下面显示这个人的名字和身份说明；没拿起时每张图下面有名字。证词（`testimony`）接在身份说明后面。开场 55～65 字放题面里（`body`），320 宽也要全看得到。
6. 线索板的图和玩家已拿到的线索现在能点开看，别丢：题面右上放一个 44 px 的按钮，点开在题面上盖一张纸，左右翻，点空白收起。样子用这套主题已有的纸和字，不另起风格。
7. 误碰不能直接交：选图本来要拿起、推上去才交，照它；选择题照它自己的手势。不另加弹窗。
8. 一张图加载失败（`binderror` 或下载失败）时整题退回选择，做到一半也要退得回，不留空格子。

测试放 `chengyinhub-xcx/tests/playrun/accuse/`：每条规则一个；身份说明、开场在 320×568 和 390×844 都量过字框，不出界不相叠。文字自己编，不要用真题的剧情。
截图：四套主题各一张 390，纸本再加一张 320：打开、拿起一个人、错、对。亲眼看过再写结论。
只改 `q-shell/contract.js` 里自己那几行、`q-image/` 里显示名字和说明的部分，和你新加的文件。线索那一层新建 `q-kit/` 或 `q-clue/` 都行，外壳里只留接入的一两行。
