# pack-8：把题和故事页并到最新那一包上（最急，出包等着）
从 origin/dice/pack-7 最新头（要含 9cdd294c1；b39fb504 纸本一开局就抛错，票夹 deck.wxs 微信编不过，新头修了）切 dice/pack-8。已经从 b39fb504 切了的，把新头并进来就行；开 PR 前再 fetch 一次 pack-7，`git merge-base --is-ancestor origin/dice/pack-7 HEAD` 不成立就再并。只往 dice/pack-8 推。只做合并，不加功能、不顺手整理。先并 dice/merge-c2 最新头，再并 dice/q-demo2（3f5bb2c8，里面已带 dice/q-demo，这支不会再动）。每并一支推一次。

## 冲突怎么留
- 已知撞约 26 份。宠物的气泡、`run-pet`（core、bubble、index）、`run-feel`：以 pack-7 里的为准，把 merge-c2 这边真有的行为修补（不是样子）补进去：答题屏宠物的位置和朝向、`petOff`、题里不挡手。补哪几处逐条写进 PR。
- `q-shell`、`story/*`、`play-quiz.js`、`play/index.js` 里跟题、交答案、「继续」、回故事有关的：以 merge-c2 为准；pack-7 新加的（骰子接着滚、真底图、换页不黑、末章小骰子没掷时不放点不动的「下一章」、章首图到位就揭完）一样都不能丢，两边都留。
- `story-veil`：两头淡出听 pack-7，别的听 merge-c2。
- `run-card` 已删、`core/die-mini.js` 已搬，照 pack-7。`src.gen.js` 不手解，重新生成。
- 旧任务书 merge-c.md「定好的」一节照旧有效。拿不准的不要猜：两种写法各写一句进 PR，选能让两边测试都绿的那种。

## 查
分几份同时跑：`tests/playrun` 整个目录、碰到的 `tests/unit`、`ci/xcx-check.sh`。红的和 dice/pack-7 同一头比，只修合并带来的，不放宽测试。
390×844 四套外观各走一遍：七种题打开、答对、「继续」回故事、下一站；截图拼条自己逐张看，老站卡、老面板、空屏一帧都不许出。写明 `pages/playrun` 压缩前后多大（编译上限 2048 KB）。
做完最后一个提交写 STATUS: DONE，开 PR 对 feat/dice-run（草稿）。不派整套 20 片。
