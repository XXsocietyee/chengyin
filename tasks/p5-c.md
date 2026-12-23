你的编号是 p5-c，做 App（chein-app，SwiftUI）里的「我的伙伴」：我的资产里的一张卡片，和点开以后选宠物的底部面板。

环境里有两个仓库：chein-app 和 chengyin。先在 chengyin 里 `git fetch origin proto/dice-run dice/pets5-brief dice/pet-integ`，读完 `git show origin/dice/pets5-brief:PETS5.md`（你的规格，重点第 1～5 节）、`git show origin/dice/pets5-brief:RULES.md`（重点第 4、6、7、8 节）、`git show origin/dice/pet-integ:chengyinhub-xcx/pages/playrun/components/run-pet/clips.js`（动作表，照抄数字），以及 chengyin 默认分支里 `chengyinhub-xcx/subpackageMember/components/cy/profile/index.wxml` 搜「我的资产」那一段，知道小程序长什么样。

再在 chein-app 里 `git fetch origin dice/app-integ`，读它的 AGENTS/README，从 `origin/dice/app-integ` 拉分支 `dice/p5-c`。代码只能写在 `CheinUI/Sources/L22StoryRun/PetPick/`，测试放同一套测试目标里属于 PetPick 的子目录。`Package.swift` 归 app-base 组，要改就写进汇报。

要交：
1. 纯 Swift 的规则：五个 id 和名字一张表、动作表、第几帧取哪一格、选择的保存规则（规格第 3 节四条先后顺序、断网补发、按账号分开、连点只算最后一次）。存储和网络用协议传进来。不引用 SwiftUI、UIKit，云端 Linux 上 `swift test` 能单独跑。
2. 界面：卡片 `PetPickCard` 和面板 `PetPickSheet`。用 App 现有的设计变量和现有的面板、卡片写法，先在代码里找到「我的资产」或钱包那一处现在怎么写的，照它的样子。五个横着排，中间大、会动，左右滑，点一下有反应，一个按钮「就它了」，正在用的名字旁一个勾。动态字号、读屏、减弱动态都要顾到。给每个状态写预览，并列一份截图清单。
3. 交接：现有页面里要插卡片的确切文件、行和要加的几行代码，写进 PR 正文，**不要自己改那些文件**。接口 `POST /api/user/pet` 和 `/api/user/info` 的 `pet` 字段该接在现有网络层的哪里，也写出来。

界面代码在 Linux 编译不了，PR 里写「界面未编译」。交之前逐个核对用到的类型、函数、变量名在现有代码里真的存在，把核对结果列出来。**不要启动任何 Mac 编译或 GitHub Actions 的 Mac 工作流**，不碰 `ui/batch-*` 分支。不加说明性小字，不新增独立页面，右上角不留空。仓库公开：不写密钥、地址、手机号。

算完成：推到 chein-app 的 `dice/p5-c`，开草稿 PR，目标 `dice/app-integ`。PR 正文第一行写 `STATUS: DONE`，或 `STATUS: PARTIAL 还差…`，或 `STATUS: BLOCKED 因为…`；贴出 `swift test` 的真实输出，没跑就说没跑。时间不够就先推能跑的部分。结束时用中文写三五句总结。

---
## 12-23 补充（和上文冲突时以这里为准）
- 小程序那一版已经写好，照它做，样子和规则都一样：`git fetch origin dice/pets5-integ`，看 `chengyinhub-xcx/utils/pet-choice.js`（保存规则，测试在 `chengyinhub-xcx/tests/unit/pet-choice.test.js`，十三条逐条搬成 Swift 测试）、`chengyinhub-xcx/subpackageMember/components/cy/pet-picker/`（位置和大小在 `pick.wxs` 的 `R`，播放在 `player.js`）、`chengyinhub-xcx/subpackageMember/components/cy/profile/` 里搜「我的伙伴」。
- 五个宠物的图都已经上线：前缀看 `pet-picker/pets.js` 的 `ART`，清单看 `chengyinhub-xcx/scripts/pets5-check/manifest.json`。网址只写在一处常量。不要把图提交进仓库。
- 静止图用 `still@stage.webp`、`still@small.webp`；待机从第 12 帧开始放，前几帧闭着眼。
- 卡片：两张时并排；三张都在时「我的伙伴」自己占第二行，不让标签和金额被截断。
