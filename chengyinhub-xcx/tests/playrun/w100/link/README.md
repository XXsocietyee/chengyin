# w100 / link

## 做了什么
- L5-452：`play/utils/dice-mode.js`（新）滚到卡、350 毫秒开题、做完 1.6 秒回宠物模式。
- L5-215：章末补「这一章走完了」。
- L5-044、209、228～230：起点分支已是网页那样，见 result.json。
- L5-051：**没补完**。
- 压缩前代码约多 2.4 KB（其中 dice-mode.js 2041 字节，在 pages/play）。

## 跑过
- pet-alive/page、m7-k、run-pet-mode/test：62 项，当时唯一失败是新测试的钟，改后 pet-alive 7 项全过。
- m7-u2/story + run-stage/test：`# pass 13 # fail 0`；ds gate：`# pass 14 # fail 0`。
- play-package-split-guard、motion-gates-1210 过；motion-property-ratchet 有 1 项失败（keyframes 95 > 94），起点 4186999af 上一样失败。

## 没跑 / 没看
整套测试、Skyline、真机。小程序侧 452 连拍没拍。章末图只有无头浏览器，纸本地面没画出来（深底），浅地面上的字色要手机看。
图是临时在 run-pet-mode/test 的 web.js、shot.js 加两段跑的，没提交（免得和别人冲突）。

## 要别人接的（L5-051）
掷骰主题数字 = 现在的数 + `evidenceCount`（照片；零件服务器已进背包，已在 counts.items 里）：
- `pages/play/dice-top.wxml`：`.pbag-n` 两处表达式改成 `themeBag.counts.items + themeBag.counts.clues + evidenceCount`
- `pages/play/index.wxml:207`：两处加 `+ (dice.on ? evidenceCount : 0)`（圣诞不变）

## 要问的
- 「这一章走完了」：最新网页宠物模式里其实藏着这行，要不要照网页去掉？
- 背包满时待领取的零件要不要也算进背包数字？
