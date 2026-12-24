# story-fin：故事页合进 feat 的那一支
从最新 origin/feat/dice-run（3419eec1e 或更新）切 dice/story-fin。把 origin/dice/story-next 的内容并进来，最后只留一笔普通提交，父提交是 feat 的头，不是合并提交。原因：story-next 带了约 155 MB 图，不想进历史。story-next 和六支旧分支都不动。

不带的：docs/dice-audit/story-* 各文件夹里的逐帧 png 和 -frames.json（各份差别.md 留着，开头加一句「图在 dice/story-next 6074639d」）。docs/dice-audit/story-next/ 36 张、tests/playrun/m7-*/ 的图照带。写上最后带了多少 MB。

## 已知 7 处冲突，这样定
1. q-kit/entry.js：断行用 story 的（放不下的句读带着前一个字下去），字宽照 feat 加上 ls，字距默认值照 feat。kit.test.js 两边的断言都留，第一条按 story 的结果写。
2. q-shell/index.js 的 read：feat 的 t0 和 story 的 said 都留。
3. q-shell/index.js 起飞：用 story 的 cut() 和「落点量好就当场起飞」，setData 里加上 feat 的 'img.lag': 0。
4. q-shell/index.js 的 onAnswer、onStep、onSettle、onFeel：用 feat 的。story 那边的 early、late、_owe、_swept、_pay、_crack 全去掉，run-stage 的 onFeel 也回到只看 name；为它们写的测试改成「排序只报一次 wrong」。docs/dice-audit/story-next.md 里「下一步合的人要用」讲了来由。
5. q-shell/index.wxml：成品图带 feat 的 transition-delay，回复那块带 feat 的 enhanced、bounces、type。「剩几点」那一行 top 用 headTop 还是 rowTop，看哪一个和返回钮在同一条线上，量完再定。
6. run-pet/index.js：用 feat 的；story 那边若有自己的改动（看 git log -p），补上。
7. story/quiz.js：fontFamily、letterSpacing 都要，字体照 feat，字距照 story。
src.gen.js 用 gen.js 生成。没报冲突的地方也要看一遍合起来对不对：两边都动过的还有 play/index.js、layout.js、q-shell/index.wxss、run-stage/index.js、tokens.wxss。

## 漏的一笔
#840 后来补的 b952fe5cd 没进 story-next：压暗那层 0.4 秒慢慢上来、「继续」开着掷骰晚 0.87 秒铺、读题时故事页不重新量、收题时红印按故事摆。只取 pages/ 下五个文件的改动。两处冲突：
- q-shell/index.js：开没开掷骰只在 _sync 开头认一次。那一排挪位置，记住「量的时候按哪种量的」（_measure 里记，挪过也记），不要和 data.dice 比：题没开的时候 data 还没更新，每来一次就会多挪一次。配一条测试：没开题时连着来五次开着掷骰的数据，rowTop 只挪一次。
- story/host.js：红印那个判断和 story 的 walked 都留。

## 测
tests/playrun 整套、相关 tests/unit、ci/xcx-check.sh，红的逐条和 feat 头比，自己带来的全修。不加白名单，不调数。
skyline-webview-equiv 这一条：先看新样式能不能删、能不能并进已有的；真要留的，逐条写「为什么不分 Skyline」，放 docs/dice-audit/story-skyline-理由.md（选择器、在哪个文件、碰没碰老类名、理由），不接进检查，等组长定。碰到老类名的单独列在最前面。
拍：四套 × 进题、答错、答对、飞回故事、落地，左网页右小程序，重点看排序答错只掉一次心、暗下去不是一下子。放 docs/dice-audit/story-fin/，逐张打开看。
开草稿 PR 到 feat/dice-run，不派整套 20 片（看 规矩.md 最后一条），确认 20 片真跑了，结果和 feat 比，写进正文。做完就停。
