# routes16-1219 · cloud-4 · 小程序非玩法改动行为审查

- 车道：r16-cloud-4（定时审查，2026-12-20）
- 范围：`git diff origin/master...origin/fix/routes16-1219 -- chengyinhub-xcx ':!chengyinhub-xcx/pages/play' ':!chengyinhub-xcx/pages/playkit'`（分支头 `a2ec3e4e8`，merge-base `8026a0c96`）
- `origin/r16-fix-app`：远端**不存在**（只有 `r16-perf-skyline`），按指令跳过。
- 只读审查：没改 app 源码，没碰生产，没合并。

## 先说明范围

这条分支里非玩法的小程序改动只有 12 个文件（app.js 构建号、modal-host 层级、首页 splash／`goTickets`、试玩预览两项、提现分析页规则卡、`withdraw-cs.js`、`play-start.js`、`play-boot.js` 的用时、体积基线）。工单列出的其余区域（社区发帖／草稿、俱乐部入会／发帖、邀请、商户驳回、投诉、个人介绍、畸形链接）在客户端**没有改动**，改的是后端合同（B3/B20–B32、`751a852ce`）。所以本审查按「新后端合同 × 现有客户端调用方」逐条对照，查有没有因此坏掉或仍然坏着的行为。

## 微信官方文档

工单要求先查 developers.weixin.qq.com，但本次云端会话的网络策略不放行这个域名（`getaddrinfo ENOTFOUND`），没能读取原文。下面唯一的 P1（F1）完全由本仓库客户端代码和服务端合同决定，不依赖微信运行时行为。F2/F3 涉及的组件属性只给出文档地址作参考，等放行后再核对：
- textarea `maxlength`：https://developers.weixin.qq.com/miniprogram/dev/component/textarea.html
- 本地存储：https://developers.weixin.qq.com/miniprogram/dev/api/storage/wx.setStorageSync.html

## 结论

| # | 严重度 | 置信度 | 标题 |
|---|---|---|---|
| F1 | **P1** | 高（单测证实） | 发帖回执丢失后的恢复：草稿超过 50 条就永远卡住；卡住期间广场新建和编辑都发不出 |
| F2 | P2 | 高 | 俱乐部发帖框仍按 8000 字放行，服务端 300 字上限要提交后才报（新下发的 `postMaxLength` 没被用上） |
| F3 | P2 | 中 | 个人介绍超过 140 字的老账号，改头像以外的任何资料都保存失败 |

没有发现 P0（没有重复发帖、静默丢帖或隐私泄露）。

---

### F1（P1）草稿恢复不翻页：超过 50 条草稿时意图永久卡住

**位置**：`chengyinhub-xcx/utils/community-submit-progress.js:188-189`（服务端对照：`CommunityPostServiceImpl.drafts` 与 `boundedLimit`，`CommunityPostServiceImpl.java:2316`）

```js
const page = await call('/drafts', 'GET', { limit: 100 }, task);
if (!page || !Array.isArray(page.items) || page.hasMore !== false) throw { code: 409, msg: '原草稿尚未唯一确认，请先到我的帖文确认' };
```

**场景**：
1. 作者的草稿箱（DRAFT/CHECKING/LIMITED/HIDDEN 都算）超过 50 条。
2. 广场发帖时 `POST /posts` 已经发出，但回包丢了（断网或切后台）。本机意图记为 `status:'unknown', createWasSent:true`，还没有 `draftId`。
3. 再点发布时，客户端请求 `limit=100`，服务端最多给 50 条，并回 `hasMore:true, nextCursor:<id>`。客户端只要看到 `hasMore !== false` 就抛 409，从来不跟 `nextCursor` 往下翻。

**错误结果**：
- 原帖找不回来，也走不到后面那一步（`POST /posts` 带同一个 `clientRequestId` 时服务端本来会按回执幂等重放）。catch 分支又把意图写回 `unknown`，所以每次重试都在同一处 409。
- 意图键是 `square:wire:square:compose`，`post-compose/index.js:713` 的新建和编辑共用这一个键。只要它没清掉：
  - 新建帖子先弹「先确认上次提交」，然后又卡在同一个 409；
  - 编辑任何已有帖子会在 `:76-78` 直接报「原提交来源不一致，请先确认」。
- 客户端没有任何入口能丢弃这条意图。提示让用户去「我的帖文」确认，但确认了也解不开。只能等 14 天 TTL：下一次 `saveStage→read` 清掉过期记录，那次提交报 507 之后才恢复。也就是说，最长 14 天里既不能发广场帖，也不能改广场帖。

**和 master 比**：不是这条分支引入的回归。master 的 `/drafts` 根本不回 `hasMore`，同一行判断对**所有人**都必然 409。`751a852ce` 补上 `hasMore` 后，草稿不超过 50 条的人能正常恢复（已用同一套测试把草稿数改成 45 条验证，变绿）；超过 50 条的仍然卡死。这正是工单点名的「drafts paging with hasMore/nextCursor」和「intents that block posting forever」。

**证明**：`chengyinhub-xcx/tests/unit/routes16-cloud-4-drafts-recovery.test.js`（在 `a2ec3e4e8` 上两条都是红的）
- 测试 1：60 条草稿，丢回包的帖在第 2 页 → 实得 `{"code":409,"msg":"原草稿尚未唯一确认，请先到我的帖文确认"}`；期望找回并发布。
- 测试 2：卡住的新建意图挡住编辑另一篇帖子 → 实得 `{"code":409,"msg":"原提交来源不一致，请先确认"}`。

```
cd chengyinhub-xcx && node --test tests/unit/routes16-cloud-4-drafts-recovery.test.js
```

**最小修法（二选一）**：
- (a) 改成 `limit: 50`，按 `nextCursor` 循环翻到 `hasMore === false`（设一个页数上限，比如 20 页；超过上限再报 409），任何一页命中 `clientRequestId` 就停。
- (b) 草稿箱里查不到时，不再拿 `hasMore` 卡人，直接走「原样重试」`POST /posts`：`createDraft` 按 `(member, clientRequestId)` 回执幂等，命中就重放原帖，不会出第二条。草稿扫描只作为加速。

另外建议：新建和编辑分开用意图 scope（编辑用 `'edit:' + id`，也就是 `community-submit-progress.js:8` 的默认值），一条卡住的意图就不会连带挡住所有编辑。

---

### F2（P2）俱乐部发帖框不按 300 字限长

**位置**：`chengyinhub-xcx/pages/square/components/cy/post-compose/index.js:19`（`MAX_LEN = 8000`，俱乐部模式也用它）、`index.wxml:40`（`maxlength="8000"`）、`publishClubPost`（`index.js:777`）。服务端：`IClubPostService.CONTENT_MAX_CHARS = 300`，`PublicClubVO.postMaxLength`（B21 新下发）。

**场景**：在俱乐部里写一条 301–8000 字的动态，点发布 → 服务端回 400「动态正文不能超过300字」。

**结果**：正文保留，意图记为 `rejected`，所以没有丢内容，也不会重复发帖。但用户写完长文才知道超了，计数也和上限不一致。B21 的 `postMaxLength` 客户端全仓没有任何地方读（`grep postMaxLength` 为 0）。俱乐部内的编辑框（`club/detail/index.wxml:898`）已经是 `maxlength="300"`，只有发帖框不一致。

**修法**：俱乐部模式下 maxlength 和计数改用 `club.postMaxLength || 300`。

---

### F3（P2）个人介绍超长的老账号无法保存资料

**位置**：`chengyinhub-xcx/pages/gerenziliao/gerenziliao.js:718`（`saveInfo` 每次都带上 `introduction: userInfo.introduction`）；服务端 `ApiUmsMemberController`（B25，超过 140 个码点回 400）。

**场景**：账号的介绍是 B25 之前存进去的、超过 140 字（提交说明里写了「绕过输入框能存 339 字」）。用户只改了标签、网站或昵称，点保存。

**结果**：400「个人介绍最多 140 字」，其它改动都存不进去。头像自动保存只带 `avatar`，不受影响。用户得自己去改短介绍才能保存，这一点从提示里看不出来。影响面取决于线上有多少这样的老数据（本车道不能查生产库），所以置信度记为中。

**修法（选一）**：介绍没改时 `saveInfo` 不带 `introduction`（照昵称 `name` 的做法，和 `_loaded` 值比较）；或者服务端只在介绍有变化时才校验长度。

---

## 核对过、没有问题的项

- **俱乐部发帖 requestId（B27）**：`publishClubPost` 带 `requestId: intent.key`；同样内容重试会复用同一个键（`publish-intent.begin`），改了内容就换新键；服务端指纹对正文和图片做 trim，和客户端口径一致。回包丢失后重试会回原帖，不会多出一条。
- **非公开俱乐部（B20）**：详情回「只对成员开放」后，`loadDetail` 里 `club=null`，`clubGoneText` 显示原因，`canSeeRoster=false` 时成员列表清空，并作废未回来的成员请求（`_memberRequestSeq`）。没有成员名单泄露。入会写路径在服务端同一道闸。
- **邀请只挂新号（B3）**：`retryPendingInviter` 每次只发一次，失败不循环重试；老账号回 0 行，客户端不写 `has_inviter`，没有副作用。
- **畸形链接（B31）**：App 接口回 400「链接无效」，俱乐部详情直接显示成失效态；`requestId` 是字符串字段，不会被误判成「链接无效」。
- **投诉 500 字（B29）**：服务端按码点数，比输入框更宽或一样，正常输入不会被误拒。
- **提现规则**：`WITHDRAW_RULES` 里的 14 天和 48 小时与 `FundsHoldPolicy.WITHDRAWABLE_AFTER_END_DAYS=14`、`PlayerWithdrawalCooldownServiceImpl` 的 48h 一致；分析页 `wx:else` 挂在 `wx:if="{{mode==='income'}}"` 的同级节点后，结构正确。
- **`play-start.js` 的 `page._locAsk()`**：唯一调用方是 `pages/play`，它定义了 `_locAsk`（`pages/play/index.js:5915`），不会因缺方法报 TypeError。
- **首页 `goTickets`**：`cyLoading`／`cyToast` 已引入；`navigateTo` 不管成功失败都会回调，单飞锁一定会释放。首页是 tab 根页，不会触发页面栈满。
- **modal-host 层级**：给宿主加 `z-index:900` 只影响带主题外观的弹层叠放顺序，属于外观问题，按工单不算行为缺陷。

## 附带说明（不是缺陷）

- B24 下发的商户驳回原因 `rejectReason`，客户端目前没有读（`access-gate.js` 只显示「商家入驻申请未通过」），属于功能缺口。
