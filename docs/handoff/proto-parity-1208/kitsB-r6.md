# kitsB 第六轮(FEEDBACK-games-r6)

分支 `proto/kitsB-r6-1208`,基于 master 04c52734。云端没有开发者工具,**没有像素复核**。

| # | 反馈 | 结论 / 改动 |
|---|---|---|
| 1 | qaShot 不是原型的整屏取景(#133 之后更差) | 原型 `qaShot(box, d, api) { KIT.photoCheck(box, d, api) }` —— 就是拍照审核那层 `.pvpop`。现在盖在故事上的拍照打卡直接用 `cy-playkit-photocheck` 那一屏(r2 已逐值对过原型:取景卡在顶栏下、左右 14px、高 min(56%, 470px)、圆角 34px、题目压左上、✕ 在右上、取景中胶囊、提示在卡下、页底 从相册选 \| 白圈快门、遮罩 rgba(6,8,18,.9) 透出故事)。`shoot → 上传 → 提交` 仍走问答自己的那条(页面按 kit.type 分流),判定没动 |
| 2 | photoCheck 同样处理 | 根因是呈现方式:r4 起它被当成正文里的内嵌块(取景卡跟着正文滚、快门落在卡里 / 被淡掉)。现在 `story-kit-card.js playKitState` 对拍照类(拍照审核 / 拍照打卡 / 拍物成卡)给「流里一张入口卡 + 读到这一站自己打开取景层」:✕ 收回成入口卡,点卡再开;同一局只自动开一次,已通过的站不自动开 |
| 3 | steps / dice 内嵌 | 无需改动。r6 自己的热力图(`paper-default-steps-start.heat.png`、`paper-default-dice-start.heat.png`)里小程序那一列就是正文里的内嵌卡(卡框、眉标「计步挑战」、600 步 ✓ 走够了、继续),与原型一致;`story-kit-card.js` 的整屏名单 = 原型 `KIT_FULL`,单测钉着 |

## 没改的 / 已知差异
- 「跳过拍照」:原型恒在;线上只有只记录站相机被拒后才有(服务端合同),其余状态右边留空。
- 取景卡里原型是演示照片;线上按快门才拉起相机,卡里是占位图标 —— 这块像素差消不掉,除非放一个实时相机预览(新增原生组件 + 权限弹窗,属于新功能,未做)。
- 拍照打卡判错时的那句话来自问答的 `feedback`;拍照审核专有的上传失败 / 审核中状态,问答的会话视图不产出,未绑定。
- `playkit-qa` 里原来的整屏拍照档与 #133 的内嵌取景构图现在只在作者预览等内嵌场景用到,没有删。

## 动到的别车道文件
- `pages/play/utils/story-kit-card.js`(read 车道):`cameraMeta` + `playKitState` 三行。
- `pages/playkit/components/playkit/index.wxml`(分发器):问答屏条件让出「拍照档 + 不内嵌」,后面加一条用拍照审核屏。
- `scripts/_shot_states.js`、`tests/unit/shot-states-harness.test.js`(拍照两种改挂整屏,附原因)。
