# chat：聊天和气泡（11 条）

先读 `common.md` 全文。你的支：`dice/w100-chat`，从 `dice/base-11` 的 4186999af 切。

**归你改的文件**（在 chengyinhub-xcx/pages/playrun/ 或写明的路径下）：components/run-pet-mode/{ai,chat,asks,lines}.js、index.* 里气泡和打字框那几段。别的文件要动，写进交付单的「要别人接的」，不自己动。

朗读那三问：页面把朗读状态给宠物模式（data.voice = play / pause / 空），由 `mode` 那一支接页面；你这边收 `voice` 并发 `voice` 事件（stop / resume / again），两边按这个名字对。

## L5-197 宠物说的话 · 宠物模式里的气泡
- 网页：白底黑字 16 像素，最宽 250，离它头顶 10 像素，最高不过屏幕 188 像素处；左右不出屏（各留 14），尖角跟着头走
- 什么时候：宠物模式；网页源码：proto/run/site/pet.js:174、proto/run/site/hands.css:101-103、proto/run/site/pet.css:36-37
- 小程序上一遍看到的：pages/playrun/components/run-ground/talk.js:10 宽 250、最高 188、左右留 14 对上了；颜色按四套深色材质，不是白底黑字（改动表没写，可能是业主后来定的）
- **定了**：业主改过：同上，只写结论。

## L5-198 宠物说的话 · 气泡弹出
- 网页：260 毫秒，从 0.9 倍、透明弹到原样；停 1.7 秒＋每字 90 毫秒后 0.25 秒淡出
- 什么时候：宠物模式里每一句；网页源码：proto/run/site/pet.js:104、proto/run/site/hands.css:101-102
- 小程序上一遍看到的：pages/playrun/components/run-ground/index.wxss:11 弹出 260 毫秒从 0.9 有、停 1.7 秒加每字 90 毫秒有；收的时候直接拿掉，没有 0.25 秒淡出

## L5-228 宠物说的话 · 聊天里的现成回答 · 让它重讲
- 网页：「好，让它再讲一遍。」
- 什么时候：让它重讲；网页源码：proto/run/site/pet.js:60
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/lines.js:39 句子在表里，但 data.voice 全仓没人给（dice-pet.js、run-stage 都不传），这个问法永远不出现

## L5-229 宠物说的话 · 聊天里的现成回答 · 让它停
- 网页：「好，先不讲。」
- 什么时候：让它停；网页源码：proto/run/site/pet.js:61
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/lines.js:40 句子在表里，但 data.voice 全仓没人给（dice-pet.js、run-stage 都不传），这个问法永远不出现

## L5-230 宠物说的话 · 聊天里的现成回答 · 让它继续
- 网页：「好，接着讲。」
- 什么时候：让它继续；网页源码：proto/run/site/pet.js:62
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/lines.js:41 句子在表里，但 data.voice 全仓没人给（dice-pet.js、run-stage 都不传），这个问法永远不出现

## L5-282 读屏 · 麦克风按钮
- 网页：念「打字」或「说话」
- 什么时候：开着旁白／读屏；网页源码：proto/run/site/pet.js:127
- 小程序上一遍看到的： 没有麦克风/打字切换按钮，聊天只从「说点别的」进打字框

## L5-777 五个宠物可换 · 写死的地方 · pet.js 第 56 行：豆芽
- 网页：写死了 豆芽，前后文：…跟我走的人会聊天。', '我记住了，回头讲给豆芽听。'];…
- 什么时候：换宠物时；网页源码：proto/run/site/pet.js:56
- 小程序上一遍看到的： 「跟我走的人会聊天。」「我记住了，回头讲给豆芽听。」全仓搜不到
- **定了**：两句都是没有模型时的现成回答，补进表里；第二句里的名字：自己是豆芽时换成阿蓬，其余写豆芽。

## L5-782 五个宠物可换 · 写死的地方 · pet.js 第 102 行：阿蓬
- 网页：写死了 阿蓬，前后文：…m-in', placeholder: '跟阿蓬说点什么…', maxlength: 80,…
- 什么时候：换宠物时；网页源码：proto/run/site/pet.js:102
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.wxml:33 网页输入框有占位字「跟阿蓬说点什么…」；小程序输入框没有 placeholder，只有读屏「跟{名字}说」

## L5-785 五个宠物可换 · 写死的地方 · pet.js 第 147 行：阿蓬
- 网页：写死了 阿蓬，前后文：…; inp.placeholder = '跟阿蓬说点什么…'; pm.classList.r…
- 什么时候：换宠物时；网页源码：proto/run/site/pet.js:147
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.wxml:33 网页输入框有占位字「跟阿蓬说点什么…」；小程序输入框没有 placeholder，只有读屏「跟{名字}说」

## L5-788 五个宠物可换 · 写死的地方 · pet.js 第 182 行：阿蓬
- 网页：写死了 阿蓬，前后文：…r: {...S.ex.char, n: '阿蓬', d: '城瘾居民', av: '蓬',…
- 什么时候：换宠物时；网页源码：proto/run/site/pet.js:182
- 小程序上一遍看到的： 小程序宠物聊天只走气泡，没有带名字、头像字的聊天角色卡
- **定了**：看 web-order：聊天在哪、角色卡长什么样，照它。名字和头像字跟着所选的宠物走。

## L5-789 五个宠物可换 · 写死的地方 · pet.js 第 182 行：蓬
- 网页：写死了 '蓬'，前后文：…'阿蓬', d: '城瘾居民', av: '蓬', open: SAY.open, fb:…
- 什么时候：换宠物时；网页源码：proto/run/site/pet.js:182
- 小程序上一遍看到的： 小程序宠物聊天只走气泡，没有带名字、头像字的聊天角色卡
