你的编号是 p5-a，做小程序个人页「我的资产」里的「我的伙伴」卡片，和点开以后选宠物的底部面板。

先做：`git fetch origin proto/dice-run dice/pets5-brief dice/pets5-integ dice/pet-integ`，然后读完 `git show origin/dice/pets5-brief:PETS5.md`（你的规格，重点第 3、4、5 节）、`git show origin/dice/pets5-brief:RULES.md`、`git show origin/dice/pet-integ:chengyinhub-xcx/pages/playrun/components/run-pet/clips.js`、`chengyinhub-xcx/AGENTS.md`，再看现有的 `subpackageMember/components/cy/profile/`（搜「我的资产」）和 `components/cy/sheet/`。

从 `origin/dice/pets5-integ` 拉分支 `dice/p5-a`。

要交：
1. 组件 `chengyinhub-xcx/subpackageMember/components/cy/pet-picker/`。属性 `show`、`pet`、`reduced`；事件 `choose {pet}`、`close`。动作表、名字、图床前缀各放一处常量。中间那个用一小块二维画布播放，两边用不动的图；关上就停、就放掉。同目录放 `demo.js`，给出每个状态的假数据：五个各在中间一次、正在用、不是正在用、图没到、减弱动态。
2. 个人页接线：在 `profile/index.{js,json,wxml,wxss}` 里只加第三张卡片和面板。选中以后调 `chengyinhub-xcx/utils/pet-choice.js` 的 `choose`；拿到自己的资料后调 `sync(res.data.pet)`；卡片显示 `current()`。这个文件由 p5-b 同时在写，接口照规格第 3 节，你先按接口用，在自己的检查里放一个假的，不要把假的提交到那个路径。
3. 截图：把同一份画面放进无头浏览器（环境里装 playwright 的 chromium 就行），宽 320、375、430，浅色深色各一套：卡片（余额卡在和不在两种）、面板打开、滑动途中、正在用和不是正在用。三张卡片放不下时给两种摆法。截图放进分支的 `chengyinhub-xcx/subpackageMember/components/cy/pet-picker/` 以外的地方会进包，所以**不要提交进小程序目录**：放到仓库根目录的 `docs/delivery/pets5-shots/`（这一处允许你写），每张压到 200 KB 以内。

视觉照现有页面：颜色、圆角、字号、间距只用现有变量，不重画别的东西，不加说明性小字，不新增页面。`ci/xcx-check.sh` 里本地能跑的检查都跑，不为通过去放宽基线；基线或台账要重新登记的，写进汇报，不要自己改。

只能写规格第 6 节 p5-a 那一行列的文件和 `docs/delivery/pets5-shots/`。不连线上，不上传。仓库公开：不写密钥、地址、手机号。

算完成：推到 `dice/p5-a`，开草稿 PR，目标 `dice/pets5-integ`。PR 正文第一行写 `STATUS: DONE`，或 `STATUS: PARTIAL 还差…`，或 `STATUS: BLOCKED 因为…`；写明跑过的命令和真实结果，没在微信里看过就写「微信里未验」。时间不够就先推能跑的部分。结束时用中文写三五句总结。