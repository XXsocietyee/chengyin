# M4-k 网页对照表：故事角落里的宠物
连续图在 `shots/m4-k-*.jpg`，上网页、下小程序，同一串动作、同样的时刻。拍法见 `run-pet/test/corner-shot.js` 开头。网页出处在 `proto/run/site`，小程序在 `run-pet/`。
| 网页元素 | 出处 | 小程序 | 原来 | 现在 |
|---|---|---|---|---|
| 站着、呼吸、眨眼、左右看 | pet.js `actor` | actor.js | 8 秒 17 个时刻一致 | 没改（idle） |
| 脚下的影子 | pet.css:6 | index.js `SH` | 偏左 3、偏高 5 | 位置一致 |
| 收起的箭头 | hands.css:147 | index.wxss `.rp__fold` | 偏右 3 | 位置一致 |
| 气泡位置、白底黑字、四种主题一样 | pet.css:7、stage.css:20 | bubble.js、index.wxss | 圆角和影子大一成，左右各多出一两像素 | 一致（look） |
| 气泡出来 | pet.css:7 | index.wxss | 整个 280 毫秒 | 透明度 200、弹 280 毫秒，和网页一样（say）。任务书写的 260 是宠物模式那个气泡 `.pm__bub` 的 |
| 气泡收掉 | pet.css:7 | index.js `_fade` | 直接没了 | 淡 200 毫秒、往下沉（say） |
| 没收完就换一句 | pet.js `p.say` | index.js `_show` | 重弹一遍 | 只换字（wrap） |
| 长句换行 | stage.css:20 最宽 236 × .9 | bubble.js `fill` | 居中、两行一样长 | 靠左，写满再换，断的地方一样（wrap） |
| 头顶那张纸 | hands.css:159 | index.js `_pin` | 飘在头顶上方 38 像素 | 插在头后面露一截；另外四只按各自个头放低，不悬空（carry、pets） |
| 纸跟着动 | 网页画布跳时纸不动 | index.js `_pin` | 跟着跳 | 照任务书，跟着跳 |
| 收起来、叫回来、拨一下 | hands.css:148 | core.js、index.wxss `is-push` `is-pull` | 气泡留在原地 | 气泡跟着身子一起转（tuck） |
| 点它 | pet.js `mount` | core.js `tap` | 发 `pet.tap` | 一样：网页在角落里点哪儿都只是进宠物模式。头、肚子、脚三处不同、第几次不同、摸毛都在宠物模式里，M4-p 对过（m4-p-*.jpg） |
| 点它的震动 | pet.js `vibrate(12)` | index.js | 发的 `tap` 表里没有，等于没震 | 换成 `press` |
| 睡着、点醒 | pet.js `tick` | core.js | 一致 | 没改（sleep）。22 秒睡着由 run-pet.test.js 查，图里是直接让它睡 |
| 拖到别处松手 | 网页没有：横着拨过 26 像素就收起或叫回 | index.js `onUp` | 一样 | 没改 |
| 靠近屏幕边气泡翻边 | 网页没有，它只站右下角 | bubble.js | 哪边宽翻哪边 | 没改（edge）。320 宽又站正中间时，19 字的长句会省略成两行，是原来的约定 |
| 320 宽 | — | bubble.js | 不出屏 | 不出屏、不截字（small） |
| 大字号 | 网页没有 | index.js `fontScale` | 不理会 | 气泡的字跟着微信字号放大，最多 1.3 倍（small） |
| 减弱动态 | pet.css:48 | index.js | 气泡还会弹 | 不弹不淡。网页停在闭眼的第 4 帧，这边按已定的停第 12 帧 |

## 不在我名下的
- 换动作比网页晚约 67 毫秒开始（jump）。`actor.js` 的 `step()` 要等新图到了才换，图最多留两张；网页是全部先取好的。结束的时刻一样。
- `core.js` 的 `tap()` 和 `bubble()` 仍发 `tap`，在 `index.js` 换成了 `press`；`run-ground/scene.js` 的 `bubble()` 也发 `tap`，没人换。`HOOK.md` 里「feel 只有 tap」要改成 `press`。
- 另外四只的图取自 `dice/pet-art`，里面没有 `sleep`、`talk`、`walk`，这几个动作只看了阿蓬。
