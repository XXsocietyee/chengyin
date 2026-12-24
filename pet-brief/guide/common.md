# 掷骰的引导、输赢、分点：四个代理共用
业主在真机上玩完提的，排在所有事前面。标准：世界级、能拿奖。只动下面写到的几处，别的不动。

## 开工
```bash
git fetch --depth 1 origin dice/pet-brief dice/fix-phone1 dice/web-order
git show origin/dice/pet-brief:pet-brief/00-common.md   # 「大家都要守的」那一段照旧有效；分支、目标以本页为准
git worktree add /tmp/web origin/dice/web-order          # 网页现在的样子
```
- 小程序（1、2、3 号）从 `dice/fix-phone1` 切；网页（4 号）从 `dice/web-order` 切。你的分支名就是任务书里写的那个。已经有就接着做。
- 先读完源码再改。`run-open`、`run-duel`、`run-points`、`run-win` 各自的 `HOOK.md` 写明了怎么接。

## 谁动哪些文件（在 chengyinhub-xcx/pages/playrun/components/）
| 编号 | 归它 | 公用文件里只许动 |
|---|---|---|
| 1 分点 | `run-points/**` | — |
| 2 引导和摇 | `run-open/**`（除 say.js、`after()` 以后的那几段）、`run-duel/engine/` 里新建的 `shake.js`、`guide.js` | `run-duel/index.js/.wxml/.wxss` 里引导和监听那几行；`flow.js` 的 `hand / grab / release / cast` |
| 3 输赢和话 | `run-win/**`、`run-open/engine/say.js`、`run-open/engine/flow.js` 的 `after()` 及以后、新建 `core/pet-words.js` | `run-duel/index.wxml/.wxss` 最末尾加一块；`flow.js` 的 `ready / verdict / won / finish`；`beat.js` |
| 4 网页 | `proto/run/src/**`，`build.py` 重新生成 `site` | — |
测试各写各的新文件，不改别人的。`run-stage`、`pages/play`、`skins/`、`app.json` 谁都不碰，要它们配合就写进自己的 `HOOK.md` 和 PR。

## 五个时刻，两边同一份话
只抄这张表，不自己改字。`{n}` 是真的门槛。句子放 `core/pet-words.js`（3 号写，先推；1 号要用就 `require` 它，没到之前先写同名同形的一份，合的时候留 3 号的）。
```json
{
  "startPrize": { "peng": "掷到 {n} 就算你赢，赢了有大奖励！", "douya": "掷到 {n} 就算你赢，大奖励我三只眼睛都盯着！", "gudu": "掷到 {n} 就算你赢，大奖励我给你照着！", "mashu": "掷到 {n} 就算你赢，赢了有大奖励，我不偷吃！", "mian": "掷到 {n} 就算你赢，大奖励我捂得热乎乎的！" },
  "startPlain": "掷到 {n} 就算你赢！",
  "midAgain":  { "peng": "再赢我一次，多给你一段路！", "douya": "再赢我一次，我指一段新路给你！", "gudu": "再赢我一次，我亮着灯多带你走一段！", "mashu": "再赢我一次，多分你一段路！", "mian": "再赢我一次，多陪你走一段路！" },
  "midFirst":  { "peng": "这次赢了我，多给你一段路！", "douya": "这次赢了我，我指一段新路给你！", "gudu": "这次赢了我，我亮着灯多带你走一段！", "mashu": "这次赢了我，多分你一段路！", "mian": "这次赢了我，多陪你走一段路！" },
  "startLost": { "peng": "没关系，点数照样给你。", "douya": "没关系，点数照样给你，我数过了。", "gudu": "没关系，点数照样给你，拿好。", "mashu": "没关系，点数照样给你，我没偷吃。", "mian": "没关系，点数照样给你，抱一个！" },
  "midLost":   { "peng": "这段路先归我了。", "douya": "这段路先归我了，我替你看着。", "gudu": "这段路先归我了，我去照一照。", "mashu": "这段路先归我了，我揣好了。", "mian": "这段路先归我了，我去滚一圈。" },
  "deal":      { "peng": "挑你的开局点数吧！", "douya": "挑你的开局点数吧，我帮你看着！", "gudu": "挑你的开局点数吧，我给你打灯！", "mashu": "挑你的开局点数吧，随你分！", "mian": "挑你的开局点数吧，慢慢挑！" }
}
```
- `startPrize` 只在赢了真会拿到一样东西时用；没有就用 `startPlain`。`midAgain` 只在开局赢过时用，开局没赢用 `midFirst`；路上赢了不开支线，就不说这一句。
- 作者写过的一律用作者的。服务器自己补的默认句不算作者写的：先看合同里默认句长什么样，和它一字不差才换成这里的。分不出来就写进 PR，不猜。
- 结尾的话一个字不改。
- 引导两句：`摇一摇手机`、`往上划，掷出去`。输赢：`你赢了！`、`你输了`，下面一行 `12 比 11`（你的在前）。

## 都要守
- 气泡、大字、纸条、按钮、骰子上的数字，任何一刻两两不重叠；320×568、390×844、390×867 三个尺寸都量过，写成测试。
- 不加说明小字，不加新声音，不闪。减弱动态直接给最后的样子，步骤一步不少。
- **Skyline**：不许 `position: fixed`；普通 view 默认就是定位基准，高 0 会把里面裁光；能点的东西不许放在 `pointer-events:none` 的父层里；用到的组件开 `virtualHost: true`。不用 clip-path、混合模式。
- 点数、输赢只看服务器给的那份，手势和力气不影响。
- 四套外观靠材质分，不是换颜色。小程序三支先把结构和星尘做好；纸本、末世、城市先用能分清的朴素样子，等网页定了再铺。
- 4 号先推 `docs/delivery/dice-run/guide-numbers.md`：字号、位置、每一步毫秒、曲线。1、2、3 号动工一段时间后 `git fetch origin dice/dg-web` 看一次，有就照它的数；没有先按自己的，把数集中放在一处，好改。
- 代码写紧凑，包体已经超了。

## 交付
- 先推能跑的，再补细节，每 10 分钟推一次。每条命令 1 分钟左右，慢的拆开同时跑，最多两个浏览器。
- 出图 390×867、2 倍。图放 `docs/shots/guide/<编号>/`，每一张自己打开看过。
- 草稿 PR：小程序三支目标 `dice/fix-phone1`，网页目标 `dice/web-order`。第一行 `STATUS: DONE` 或 `STATUS: PARTIAL 还差…`，写做了什么、检查的原始输出、没验的。测试没跑就写没跑，真机没看就写没看。
- 不建定时任务，不合并，不碰别人的分支，不上传小程序。仓库是公开的，不写密钥、服务器地址、真实路线内容。
