# routes16-1219 后端行为缺陷评审（cloud-2）

- 范围：`git diff origin/master...origin/fix/routes16-1219 -- 'chengyinhub-*/src/main/**'`（被评审分支头 `a2ec3e4e8`，39 个文件，+551/−40）
- 方法：逐个改动追调用者、查并发（重复提交、回调与关单竞态）、按 AGENTS.md 查归属与范围校验、对比 master 行为；每条结论都把代码读了两遍。查不实的已删掉。
- 只做静态评审：没跑构建/测试（AGENTS.md：Java 构建与测试只在测试 VPS 上跑），没碰生产。
- 文档说明：项目实际是 Spring Boot 4.1.1 / Spring 7 + Jackson 2（`application.yml` 里 `spring.http.converters.preferred-json-mapper: jackson2`，framework 模块依赖 `spring-boot-jackson2`），不是 Spring Boot 2.5；判断异常处理时按 Spring Framework `@ExceptionHandler` 的语义看。`pay.weixin.qq.com` 在这个云会话里解析不到，下面引用的微信支付 v3 文档是按已知页面写的，**没有现场取回核对**——要逐字核对，需要在会话网络设置里放开 `pay.weixin.qq.com`。

## 结论

**没有 P0。1 条 P1（有前提），4 条 P2。** 重点关注的几块（金额 / 关单 / 对账、邀请、隐藏俱乐部、商户口径、发帖幂等、新 SQL）没发现缺陷，逐项结果见文末「已核对、无问题」。

| # | 级别 | 置信度 | 位置 | 一句话 |
|---|---|---|---|---|
| F1 | P1（前提：没有小程序 openid 的 App / 手机号 / Apple 账号能玩到留言站） | 中高 | `AdvancedGameRuntimeServiceImpl.java:2820` | 留言站新加的 msgSecCheck 对没有小程序 openid 的账号一律 fail-close，这一站永远完不成 |
| F2 | P2 | 高 | `ApiPlayHelpController.java:187` | 帮助接口把 ServiceException 原文回给玩家，绕过 `UserSafeMessage`，还丢了冲突回执里的 data |
| F3 | P2 | 中 | `PlayHelpApplication.java:499` | 路线动作号由 requestId 派生：已跳过后换一个 requestId 重发，回的是 409「结果节点不是当前节点」，不是回放 |
| F4 | P2 | 中低（取决于作者写的内容） | `AdvancedActionJudgement.java:627` 等 | 估算 / 排序 / 连线 / 分类每次答错就下发 `fail.reply`，作者在里面写了答案就会提前泄露 |
| F5 | P2 | 中 | `ClubPostServiceImpl.java:603` | 俱乐部动态上限按 UTF-16 单元数算，`postMaxLength=300` 却按「字」下发，其它新上限都按码点算，含表情的帖子不到 300 字也会被拒 |

---

### F1（P1，有前提）：没有小程序 openid 的会员，留言站永远完不成

- **位置**：`chengyinhub-system/.../AdvancedGameRuntimeServiceImpl.java:2820`（routes16 N5 新加的 `wxContentSecurityService.checkText(content, member.getWxOpenId())`），配合 `WxContentSecurityServiceImpl.java:190`（`openid` 为空就固定返回 `MSG_UNAVAILABLE`）。完成判定在 `AdvancedActionJudgement.java:324-325`：开了 note 段且 `note.done` 不为 true 就不算完成。
- **场景**：会员是通过 `/login/phone`、`/login/apple` 或 `/login/wechat/app` 注册的（`ApiLoginController`），没有小程序 openid，进入开了 `note` 的站并提交一句话 → `checkText` 返回 `MSG_UNAVAILABLE` → 抛 `IllegalArgumentException("内容审核暂时不可用，请联系平台")` → `note.done` 一直是 false → 本站和后续推进卡死。重试也永远不会过（实现里的注释原话是「重试永远不会通」）。另外，`wx.sec-check.enabled=false` 时所有人都会被 fail-close。master 上留言站只校验长度和预设短句，没有外部依赖，这些账号能完成。
- **微信文档**：msgSecCheck v2（`/wxa/msg_sec_check`）要求 `openid` 必填，而且要求「用户需在近两小时访问过小程序」（开放文档：服务端 API › 内容安全 › msgSecCheck）。App 端的 openid 不是小程序 openid，不能拿来用。
- **证明**：`chengyinhub-admin/src/test/java/com/chengyinhub/business/service/impl/PlayKitNoteNoOpenidReviewTest.java`（只用 mock）。按设计，这个测试**在 fix/routes16-1219 上应该是红的**；本会话没有编译运行过（见上面的 VPS 规则），需要在 VPS 上跑一次确认。
- **最小修复建议（需产品拍板）**：(a) 没有小程序 openid 时只走自建敏感词库（`checkText` 本来就先查词库），并把这一句标成「仅本人可见 / 待复审」，不进 `previous` 投影；或者 (b) 内容审核结论是「审不了」（`isDetectionUnavailable`）时，本局照样把 `note.done` 记成 true（不落 play_note 行、不发 xp），玩家不被卡住，UGC 也不会公开。不建议直接去掉审核。

### F2（P2）：帮助接口把业务异常原文回给玩家，绕过 UserSafeMessage

- **位置**：`chengyinhub-admin/.../ApiPlayHelpController.java:187-192`
- **场景**：`TopicRouteCompletionCoordinator.advanceOriginal` 会把**所有** `IllegalArgumentException` / `IllegalStateException` 包成 `ServiceException(e.getMessage())`（`TopicRouteCompletionCoordinator.java:55-56`）。跳过在旅程局里能走通以后，像「路线完成请求缺少 routeActionId 或 expectedRouteVersion」「服务端节点完成回执不存在或不可信」「结果节点不是当前节点」「routeActionId 无效」这类内部话术会原样回到玩家手里。`GlobalExceptionHandler.handleServiceException` 会先用 `UserSafeMessage.of` 过滤，这里没有。另外 `routeConflict(...)` 抛出的 ServiceException 带着当前路线世界（`e.getData()`），这里也被丢了，客户端拿不到冲突后的状态。`code>=400` 的 ServiceException（比如 500）会带着原 code 回出去。
- **修复**：`String msg = UserSafeMessage.of(business.getMessage(), "帮助规则暂不可用，请稍后重试");` `getData()` 不为空就放进返回的 data；code 限定在 4xx（`code == null || code < 400 || code >= 500 ? 409 : code`）。

### F3（P2）：已跳过后换 requestId 重发，回 409 而不是回放

- **位置**：`chengyinhub-admin/.../PlayHelpApplication.java:499`
- **场景**：第一次跳过（requestId=A）成功：路线动作 `help-skip:A`，回执按版本 v 绑定，路线版本变成 v+1。客户端本地存储被清掉或换了设备，用新的 requestId=B 重发。这时 `advancedGameRuntimeService.skip` 对任何 requestId 都回放（「同一请求号或换号重发都只回放」），`advanceProgress` 撞唯一键（rows=0），但 coordinator 里 `selectActionByAction("help-skip:B")` 查不到；`bindReceiptToVersion(receipt, v+1)` 和第一次绑的 v 不一样，也查不到；版本 v+1 能对上，于是再推进一次，最后在 `TopicRouteEngine.advance` 里抛「结果节点不是当前节点」→ 事务回滚，玩家看到 409 加这句话（配合 F2）。不会造成钱或状态错误，所以是 P2。小程序在 `play-help-panel.js:356` 会持久化 requestId，正常重试不会触发。
- **修复**：路线动作号不要用请求号派生，改用这一局的跳过事实：`"help-skip:" + resolved.session.getId() + ":" + resolved.nodeId`（每局每站最多跳一次，长度远小于 96），这样任何 requestId 都能按路线动作回放。

### F4（P2）：答错就下发 fail.reply，可能把答案提前泄露

- **位置**：`AdvancedActionJudgement.java:627`（估算 `putFailReply(config, node, finished)`），以及排序 / 连线 / 分类的 `putFailReply(config, node, correct)`；投影在 `AdvancedGameRuntimeServiceImpl` 里 `putText(value, "lastFeedback", st)`。
- **场景**：`outcomeRules.fail.reply` 原来只在整站判 FAIL 后通过 `authoredOutcomeFeedback` 出现，作者把它当「没过之后」的话来写，常见写法是「正确顺序是 A→B→C」「答案是 1937 年」。现在第一次答错、还能重试的时候就下发，玩家照着改一次就能拿到 PASS 和整段 xp。估算类违反了同一文件 P-09 的约定（「收摊之后才给真值与作者的揭示，之前一个字都不给」）。
- **修复**：还能重试时只下发一个单独的字段（比如 `outcomeRules.fail.retryHint`，或者 `kit.retryReply`），没配就不发；`fail.reply` 仍然只在收摊后通过 authoredOutcomeFeedback 出现。或者至少在保存 / 发布校验时提示作者 fail.reply 会在重试时被看到。

### F5（P2）：俱乐部动态上限的计数口径和下发口径不一致

- **位置**：`ClubPostServiceImpl.java:603`（`normalizedContent.length() > CONTENT_MAX_CHARS`）与 `PublicClubVO.postMaxLength`
- **场景**：290 个汉字加 10 个表情，客户端按「字」数是 300、可以发，服务端按 UTF-16 数是 310，回 400「动态正文不能超过300字」。同一批改动里的个人介绍（140）、投诉（500）、主题名（30）、留言都按 `codePointCount` 算，只有这一处没改。
- **修复**：改成 `normalizedContent.codePointCount(0, normalizedContent.length()) > CONTENT_MAX_CHARS`（列宽是 utf8mb4 字符数，不会溢出）。

---

## 已核对、无问题（附依据）

- **微信查单 currency（B8）**：`queriedCurrencyAcceptable`：SUCCESS/REFUND 仍然强制 CNY，其它状态允许 currency 缺省，给了就必须是 CNY；金额仍按 `total` 和冻结意图逐分核对。微信支付 v3「JSAPI/小程序下单 › 查询订单」的应答里 `amount.currency`、`payer_currency` 都是选填，未支付的单不保证有 currency。这样改后，过期待支付单能被 OrderCloseTask 关掉，关单后的回查也能确认 CLOSED。合单子单和服务商（电商收付通）原单两处用的是同一个判据。
- **取消时遇到 USERPAYING 先关单**：文档里 `USERPAYING` 只有付款码支付才会返回，JSAPI 实际碰不到。关单后必须回查到 CLOSED 才在本地关，`settleClosedPayingOne` 会锁住原单并核对当前尝试，回调和关单不会把已付的单关掉。
- **零元单退款文案（B9）**：只改不可退时的展示文案和转人工日志，不改可退判定；多行单（有 parentOrderNo）被排除；`wechat_payment_amount` 默认是 NULL，会回落到 payable。
- **结算页退款规则（B7）**：`quoteDelivery` 恒返回非空，不会 NPE；三档文案和 `sessionRefundRatioAt` 的口径一致。
- **邀请窗口（B3）**：`create_time` 在 `insertUmsMember` 里由 JVM 写入，JDBC 用 `serverTimezone=GMT+8`，两边同一个时钟；SQL 用的是 `#{}`。
- **隐藏俱乐部（B20）**：`/club/join` 是唯一的入会写路径（`joinMember` 没有调用者），闸放在 `requestJoin` 之前，只认主理人和 status=1 的成员。
- **商户口径（B22/B24）**：`CAP_MERCHANT` 只在审核通过、激活时授予，所以 `isMerchant || holdsMerchantIdentity` 对驳回的账号是 false；驳回后再重新入驻走的是改原行；驳回行之后被审核通过时，`activateMerchantOwner` 会要求先移交全部俱乐部，互斥不会被绕过。员工邀请和认领仍按「有任何行就拒」，偏保守，不算回归。
- **发帖 requestId（B27）**：俱乐部行先 FOR UPDATE，再查回执，同一事务里写帖和写回执；指纹里的图片引用经 `AppMediaReferenceGuard` 是确定性的（`media-asset:<id>`），重试的指纹不会变。
- **跳过推进路线（P1 修复）**：期望版本取 `topic_route_session.version`，同一事务里 `advancedGameRuntimeService.skip` 只改 game_runtime_session，不会把路线版本撞掉；同一个 requestId 重发能按路线动作回放。
- **拍照站 RETRY / 兜底 / 作者允许跳过**：跳过和兜底放行都进 `untrustedCompletionEvidence`（`photoCheck:FALLBACK` / `skip:ASSISTED`），奖励封顶为探索值加徽章，不铸卡。
- **留言覆盖（同一人同一站）**：`replaceOwnNote` 的 WHERE 是 `member_id + node_id`，两个值都来自服务端会话；覆盖不发 xp；同一局同一句重发幂等。
- **草稿分页**：多取一条判断 hasMore，nextCursor 只在 hasMore 时给；REMOVED 仍出现在「我的帖文」里（`CommunityPostMapper.xml:186`）。
- **「链接无效」映射（B31）**：转换器是 Jackson 2，`com.fasterxml...JsonMappingException` 的判断能生效；同一个 advice 里没有重复的 `HttpMessageNotReadableException` 处理器（重复会导致启动失败）；`context-path=/`，`/api/` 前缀判断成立。
- **新 SQL**：`MmsMerchantMapper.xml`、`MemberInvitationMapper.xml`、`PlayNoteMapper.xml`、`CommunityPostMapper.xml` 全部用 `#{}` 绑定，没有 `${}`；参数都来自服务端身份。
- **长度上限**：个人介绍 140、投诉 500、主题名 30（老主题原名回传时放行）都按码点算；俱乐部动态见 F5。

## 证明测试

- `chengyinhub-admin/src/test/java/com/chengyinhub/business/service/impl/PlayKitNoteNoOpenidReviewTest.java`：证明 F1，预期在被评审分支上为红；未在本会话编译运行。
