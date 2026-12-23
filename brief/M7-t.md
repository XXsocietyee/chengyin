# M7-t 骰子画面起不来时的文字按钮路 · 分支 `dice/m7-t`
总负责定：骰子画面起不来时，主包里留一条文字按钮的路：掷开局、分点、路上、结尾都能用按钮掷，点数照样由服务器给，走完整局；分包下不来时要有一句提示和「再试一次」，不能白屏。
现在的问题：分包取失败、总控挂不上时 `dice-run.js` 的 `_diceOff()` 说「照原来的玩」，可是服务器对没掷开局的局，每站到站都回 `DR_NEED_UPDATE`，路线走不完。

## 接口（backend 核过，够用，不加）
都是 POST `/api/play/check/run/`：`start`（带 pet）→ `points`（直接用 `state.suggest` 的三个数）→ 走故事 → `canRoll` 是 `mid` 或 `end` 时 `roll`（带 at）→ `phase=ASK` 时两个字按钮 `reroll`、`accept` → `side`、`hint`、`item` → `zero` 里有东西时 `heal`（what=hp 或 sta，seq=heals 里那个数），点一下就恢复。掷的结果读 `start`、`mid`、`end` 的 `n`、`total`、`ok`。每次用回来的整份状态重画，结尾掷完 `ending` 才有字。断了重新 GET `state` 就能接着走。参数怎么拼照 `core/contract.js` 的 `ACTIONS`、`BASE`、`verdict`（主包不能同步引用分包，所以把要用的那几条抄成主包里的小文件，并写一条测试逐条比对两边一致）。

## 做法
1. 分包没下来：故事正文先给（现有 `_diceSlow` 的做法），屏幕上一句提示「骰子没拿到」加按钮「再试一次」，点了重新取分包，取到就进正常的画面。样子用现有的提示条或弹框组件，不新画。
2. 再试还是不行、或总控拿到了但起不来（`page off` 以外的失败、挂不上）：走按钮路。急停 `off` 是服务器关的，照旧不出按钮。
3. 按钮路放在故事流里原来放骰子的那几个位置，一次只有一个当前要做的按钮，字用网页和 `components/run-stage/engine/view.js` 静态画面里已有的字，不新写文案。没有画布，不取分包里的任何东西。
4. 半路骰子画面好了（玩家点「再试一次」成功）可以换回去，从当前状态接着，不重来。
5. 走到结尾：`ending.lines`、支线、纪念卡的文字都能看到（纪念卡没有画面就给点数和编号两行）；现有通关面板照常打开。

## 能写
新文件 `pages/play/utils/dice-plain.js`、`pages/play/dice-plain.wxml`（用 `<include>` 接进页面）、`tests/playrun/m7-t/`；`utils/dice-run.js` 里 `_diceBoot` 的失败分支、`_diceOff`、`_diceStart` 失败处；`index.wxml` 一行、`index.wxss` 最少几条。

## 测试
在 `tests/playrun/story-page/kit.js` 的真页面上：分包一直失败，从开局按到通关，全赢、全输、归零、要不要重掷、断网、杀掉重进；再试一次成功后换回真画面；急停不出按钮；没开掷骰一处不变。`Object.hasOwn` 之类的老系统缺的东西用一条「删掉这些全局函数再跑一遍」的测试守住。
