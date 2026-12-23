# 复验脚本
借被审分支自己的真页面和假服务器跑，只读不写。先把要审的提交检出到一个临时目录，再：
```
ROOT=<检出目录> node review/scripts/1-mid-die.js          # 一份跑完
ROOT=<检出目录> review/scripts/all.sh 1-mid-die.js 4      # 分四份一起跑
ROOT=<检出目录> node review/scripts/1-mid-die.js 往回翻    # 只跑名字里有这几个字的
```
| 脚本 | 验什么 |
|---|---|
| 1-mid-die.js | 路上那颗没点往前走、补掷、退出、断网、连点 |
| 2-no-pack.js | 分包没下到，只按文字按钮走到通关（要带 #634） |
| 3-side.js | 支线的题认不出，退回故事走到结局 |
| 4-ending.js | 换掉结局：遗憾 / 圆满 × 写没写过话 × 长短 |
| 5-resume-tale-card.js | 走完重进、结局没拿到、纪念卡 |
| 6-plain-theme.js | 没开掷骰的主题和旧提交比（另给 `BASE=<旧提交检出>`） |
| 7-plain-quiz.js | 普通主题的七种题：新题面和退回旧面板（要带 #637） |

打印「坏」就是这条走法不对，退出码 1。
