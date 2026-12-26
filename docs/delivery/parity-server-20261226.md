# 小程序 / iOS app / 服务端 接口对齐核查（2026-12-26）

状态：进行中，结果按领域陆续补入。

## 范围与方法

- 服务端：chengyin `master` @ `da162c5ea005`（只读）。
- 小程序：`chengyinhub-xcx/app.json` 登记的页面，沿页面 js、`usingComponents` 与 `require` 链找到真实调用；未被任何页面引用的文件不计。
- app：chein-app 分支 `ui/batch-1222-b34` @ `c2c59fb381ec`，只看 `Core/` 与 `App/`；仅把从底部标签栏有点击路径的页面算作可达。
- 不计入：骰子、AI 功能、平台通行证、小程序自有 web-view 游戏、仅微信可用的功能、app 有意关闭的功能。

结果待补。
