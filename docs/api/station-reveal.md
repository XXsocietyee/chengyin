# 站点显形(扫码 OVERLAY + AR)合同

Status: 2026-12-19,owner 批准的 AR 后端小改(`feature/ar-reveal-fields`,叠在 PR #412 USDZ 之上)。
来源:chein-app `cursor/ar-creator` → `handoff/CURSOR-AR-CREATOR-REPORT.md`;
be-collectibles 报告 `docs/questify-2026/BE-COLLECTIBLES-REPORT.md`「Proposals that need the owner」第 2 条。

## 作者写入:`advanced.scan`(玩法配置,`AdvancedGameConfigValidator#validateScan`)

| 字段 | 规则 |
| --- | --- |
| `kind` | `OVERLAY` 才能开 AR |
| `overlayUrl` | OVERLAY 必填 |
| `arMode` | `NONE` / `PLANE` / `MARKER`;MARKER 必须配 `markerUrl` |
| `modelUrl` | 可选,只在 `arMode` 为 PLANE/MARKER 时允许;**路径**(不含查询串)以 `.usdz`、`.reality` 或 `.glb` 结尾,≤1024 字 |
| `markerWidthCm` | 可选数字,识别图实物宽度,**3–300** 厘米;`null` 当没填 |
| `modelSizeCm` | 可选数字,模型最长边真实尺寸,**1–800** 厘米;`null` 当没填 |

错误文案(`msg`):`3D 模型只支持 .usdz、.reality 或 .glb`、`识别图实际宽度须为 3 至 300 厘米`、`3D 模型尺寸须为 1 至 800 厘米`。
两项尺寸不与 `arMode` 绑定:切换 AR 方式的草稿仍能保存;客户端只在对应模式下使用。

## 玩家读取:play kit 的 `scan` 段(`AdvancedGameRuntimeServiceImpl`)

扫前(`scanned: false`)只下发 `kind / xp / scanned / evidence / rewardCeiling`,AR 相关字段一个都不下发。
扫中之后(`SUBMIT_SCAN` 成功),有 `overlayUrl` 时:

```json
{
  "kind": "OVERLAY", "scanned": true, "overlayUrl": "…", "overlayScale": 60,
  "arMode": "MARKER", "markerUrl": "…", "modelUrl": "…/kettle.usdz",
  "markerWidthCm": 21.5, "modelSizeCm": 40
}
```

- `markerWidthCm` / `modelSizeCm`:**没配就不出现这个键**(客户端按 `null` 处理);数字原样(整数或小数)。
  客户端回退:无 `markerWidthCm` → ARKit 估算比例;无 `modelSizeCm` → 默认适配。
- 存量配置(没有这两项)的回包形状不变;历史脏值越界时同样不下发。
- AR 只是展示:到店判定仍只认节点 `checkin_code`,模型 / 尺寸永远不参与完成判定。

## 模型上传(`POST /api/common/uploadOSS`,`AppUploadService`)

| 扩展名 | MIME | 文件头 |
| --- | --- | --- |
| `.glb` | `model/gltf-binary`、`application/octet-stream` | `glTF` + 版本 2 |
| `.usdz` | `model/vnd.usdz+zip`、`model/usd`、`application/zip`、`application/octet-stream` | 不压缩 zip,首条目 `.usdc/.usda/.usd`,无目录穿越 |
| `.reality` | `model/vnd.reality`、`application/zip`、`application/octet-stream` | 未加密 zip(stored 或 deflate),首条目名非空、无目录穿越 |

三种模型都登记为 `MODEL3D`、`HOLD`,进同一条人工媒体审核(`audit_task` `MEDIA_ASSET`),审核通过后按签名地址读取。
单文件上限仍是全局 `spring.servlet.multipart.max-file-size`(10 MB),本改动不动它(另行 owner 决定)。
