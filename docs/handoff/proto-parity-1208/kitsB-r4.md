# kitsB 第四轮(FEEDBACK-games-r5)

分支 `proto/kitsB-r4-1208`,基于 master 3f773c73。云端没有开发者工具,**没有像素复核**。

| # | 反馈 | 结论 / 改动 |
|---|---|---|
| 1 | qaShot:原型是取景构图(题目、取景卡、快门、从相册选 / 跳过拍照),小程序是卡里一块「拍照打卡」 | `playkit-qa` 内嵌拍照档改成与拍照审核内嵌同一幅构图:取景卡高 904rpx(原型 470px)、题目压在卡左上、下面一条「从相册选 \| 快门」的栏(不再是「拍一张」通栏按钮);`play-stage` 对 qa 拍照档不再套 `.gk--inline` 卡框。判定、上传、提交动作都没动 |
| 2 | steps / dice 应内嵌 | 无需改动,r5 截图里两者已是内嵌卡(paper steps / dice 热力图:卡框、眉标、题目俱在)。三处口径一致:`story-kit-card.js` 整屏名单 = 原型 `KIT_FULL`、弹窗 = `KIT_POP`;服务端 `AdvancedGameConfigValidator.resolvePresent` 所有玩法默认 inline;截图用例按同一名单挂载(#131 的单测钉着)。steps 那张剩下的差异来自原型上方多一张上一局留下的相册入口卡 |

## 没改的
- 「跳过拍照」:原型恒在;线上问答拍照档没有跳过这个动作(服务端合同),右侧留空,同拍照审核。
- 取景卡里原型是演示照片,开发者工具没有相机,这块差异消不掉。

## 动到的别车道文件
- `pages/playkit/components/playkit-qa/*`(kitsA 的组件,qaShot 归本车道):只动拍照档内嵌那几行。
- `pages/playkit/components/play-stage/index.js`:卡框判定一行。
