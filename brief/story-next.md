# story-next：故事页六支并成一支
从最新 origin/dice/story-all 切 dice/story-next，依次并：
#829 dice/m7-look cceb0665f、#840 dice/m7-film2 a51df7fd6、#833 dice/m7-types-a 4dfa7756e、#842 dice/m7-types-b bcdb4a96d、#839 dice/m7-sky 998ff724f、#843 dice/m7-u2 9a12a7c15。
先列每两支都动过的文件，再动手。冲突照网页定（proto/dice-run、dice/web-kit 上的），不是照谁后合；每处冲突在 docs/dice-audit/story-next.md 写一行：文件、两边各是什么、网页是什么、留了哪边。
- #833 改了 q-shell、run-stage 里排序掉心的时刻，另有 dice/fix-b、fix-c（基于 dice/q-all）也改这两处。你只管把 story 这边并好，把你留下的写法写清楚，下一步合的人要用。
- 背包（#829）设计已过。tests/playrun/m7-bag/shots 那批是改前的旧图：用合好的代码重拍同名的换上；拍不出的就删，别留旧的。
- 各支的录像（mp4、webm）和超过 500 KB 的图不带进来：这份代码要进公开仓库，太大。说明里写怎么重录。每支的差别表要留。
- m5-0/src.gen.js 用 node tests/playrun/m5-0/gen.js 重新生成，不手并。
- 没开掷骰的主题，故事页必须和 story-all 一样，跑它们各自「没开掷骰的底」那几条。
测试：tests/playrun 整套（要浏览器的分开、最多三份并行）、tests/unit、ci/xcx-check.sh。红的逐条和 story-all 比，写清哪些原来就红。你带来的新红都修掉。
看图：四套外观，故事→进题→答错→答对→落回故事→背包→顶栏，左网页右小程序各一张，自己逐张打开看，放 docs/dice-audit/story-next/。
推上去，开草稿 PR 到 feat/dice-run，正文写明并了哪六支、头是什么。
然后，不派整套 20 片（看 规矩.md 最后一条）：gh workflow run ci.yml --ref dice/story-next -f validation_scope=selected -f selected_jobs=mini_unit,mini_static -f mini_shards='[1,2,…,20]'（写全 20 个数）。先确认 20 片真的都跑了，跑完把红的和 feat/dice-run 原来就红的比，写进 PR。gh 派不动就在 PR 里写「没派成」和报错。
