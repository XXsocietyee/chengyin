# xfer 2026-12-07 · 后端线(wave 2)—— 接口合同 + 设计说明

分支 `xfer/backend`。本文件给小程序 / App 两条客户端线用:§A 是已实现接口的精确合同,§B–§E 是「现有配置就能表达」的配方或「需要业主拍板」的设计说明。没有新表、没有新密钥、没有新外部供应商。

---

## §A 已实现的接口

所有接口沿用 `AjaxResult`:成功 `{"code":200,"msg":"操作成功","data":{…}}`;失败 `{"code":500,"msg":"<原因>"}`(个别带 `data`,见下)。参数是普通表单 / query 参数(与 `/api/verify/citynode/redeem` 同一约定),需登录(`Authorization` 照旧)。

### A1 拍照审核 AI 参考分 `photoCheck.aiScore`

不新增接口。高级玩法会话视图(`/api/play/advanced/action` 等返回的会话视图里的 `playKit.photoCheck`)多一个**可选**键:

```json
"photoCheck": {
  "...": "原有字段不变(passed / tries / lastReason / lastConfidence / photoVerified / verdict …)",
  "aiScore": { "score": 86, "comment": "窗框和街景都在画面里", "note": "最终以商家审核为准" }
}
```

- 只在视觉模型**这一次真给出「拍到了」**的结论时出现;`score` = 模型置信度(1–100),`comment` = 模型理由(与 `lastReason` 同源)。
- 以下情况**整个键不出现**:还没拍、审核降级(key 未注入 / 超时 / 限流)、兜底放行、模型说没拍到(否定结论的置信度不是分数)。
- 它不参与完成判定,只是参考 —— 客户端已按「缺失即不出分」实现(xfer/games `playkit-view.js buildPhotoCheck`)。
- 旧的 `/api/play/photo`(基础拍照打卡,提交即完成)没有视觉审核,`r.data.aiScore` 永远不会有。

### A2 圣诞寻树收尾卡领取码 `/api/xmas-card/*`

码由服务端从「这一局」的身份重算(HMAC,复用既有 `verify.dyncode-secret`,缺省回落 `token.secret`),所以**同一局永远同一个码**,重发幂等,不落新行。格式:base32(局号) + 8 位签名,4 位一组,字母表 `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`(与卡面一致,无 0/O/1/I),例如 `F3K-HM3X-9PZA`。核验时忽略大小写、空格和连字符。

#### POST `/api/xmas-card/claim-code` —— 玩家取码

| 参数 | 说明 |
|---|---|
| `routeSessionId` (Long, 必填) | 小程序 `page._routeState.sessionId` / App 路线局 id |

条件:本人的局、`topic_route_session.status = 1`(已通关,中途结束的 `2` 不给)、主题是圣诞寻树(`look_json.palette = "XMAS"`,或 31 个官方主题的种子标记)。

成功:
```json
{ "code": 200, "msg": "操作成功", "data": {
  "code": "F3K-HM3X-9PZA",
  "topicId": 9920001,
  "topicName": "圣诞寻树 · 上海 · 南京西路 · 大树一条线",
  "city": "上海",
  "route": "南京西路 · 大树一条线",
  "completedDate": "2026-12-24",
  "redeemed": false,
  "redeemedAt": null,
  "routeSessionId": 4242
} }
```
失败 `msg`:`请先登录` / `参数缺失` / `没有找到这一局` / `走完全程后才有领取码` / `这一局没有圣诞卡`。

客户端建议(xfer/xmas `xmas-play.js finaleModel`):有网时调本接口,用回包 `code` 替换本地随机码并按 `runKey` 存进 `cy_xmas_cards_v1`;离线或失败 → 保留现在的本地码(卡上可标「离线码」)。编号 `No.xxxxx` 仍由客户端生成,服务端不管。`redeemed=true` 时卡上可显示「已领取」。

#### POST `/api/xmas-card/verify` —— 店员核验(只读)

| 参数 | 说明 |
|---|---|
| `code` (String, 必填) | 玩家出示的领取码 |

门:当前登录者须有商家 `merchant:verify` 权限(`IMerchantAccessService.require(…, VERIFY)`,与据点核销同一道门);若配置了 `xmas-card.redeem-merchant-ids`(逗号分隔的 `mms_merchant.id`),只有名单内商家可用,否则返回 `本店不参与圣诞卡领取`。

成功:`data` 与上面相同的事实字段(`code / topicId / topicName / city / route / completedDate / redeemed / redeemedAt`),**不含玩家身份,不含 routeSessionId**。不写任何数据。
失败 `msg`:`领取码无效`(格式错、签名错、局不存在、未通关、不是圣诞主题 —— 不区分原因)。

#### POST `/api/xmas-card/redeem` —— 店员确认领取(一局一次)

参数同 verify,门同 verify。成功:
```json
{ "code": 200, "msg": "领取成功", "data": { "code": "F3K-HM3X-9PZA", "topicId": 9920001, "topicName": "…", "city": "上海",
  "route": "南京西路 · 大树一条线", "completedDate": "2026-12-24", "redeemed": true, "redeemedAt": "2026-12-24 18:05" } }
```
已领过:
```json
{ "code": 500, "msg": "这张卡已经领过了", "data": { "…同上…": "", "redeemed": true, "redeemedAt": "2026-12-24 18:05", "alreadyRedeemed": true } }
```
事实写在既有 `business_audit_event`(`domain_type=XMAS_CARD, domain_id=局号, action=XMAS_CARD_REDEEM, request_id=xmascard-redeem-<局号>`),唯一键兜住两个店员同时扫。奖品文案没有:业主定了奖品之后客户端卡面再加。

三个接口都有 `@RateLimiter(60 秒 30 次 / 人)`。

---

## §B 体力(stamina)—— 现有配置即可,无需改代码

原型 `stats.js`:体力 10 格,每走完一站 −1,吃的东西回体力,生命值归零「原地休息」+2 HP −1 体力。

配方(已由 `ThemeStaminaStampRecipeTest` 钉住,喂的就是下面这几行):

1. **定义体力**:主题 `journey_rules_json.attributes` 加一条作者数值
   `{"key":"counter.stamina","label":"体力","initial":10,"min":0,"max":10}`(`stateEnabled: true`)。会进 `themeRuntime.result.attributes` 与玩家视图,客户端 `theme-backpack.js` 按 label 显示。
2. **每站 −1**:每个站的玩法模板 `effects` 加 `{"var":"counter.stamina","op":"INC","value":-1}`(`TemplateEffects.apply`,自动夹在 0..10)。按章扣用 `theme_runtime_config.chapters[].statCosts:[{"statKey":"counter.stamina","amount":1}]`。
3. **吃的回体力**:`theme_runtime_config.items` 里 `{"id":"tea","name":"凉茶","kind":"ITEM","statKey":"counter.stamina","delta":3}`;到满格再用会被拒且不扣物品(引擎现成行为)。
4. **体力下降联动 HP**(可选,需已启用 HP):`journey_rules_json.statLinks`(与 `attributes` 同级),例:`[{"id":"tired","sourceKey":"counter.stamina","targetKey":"sys.hp","trigger":"FIRST_THRESHOLD","frequency":"RUN","threshold":0,"amount":1,"allowedReasons":["TEMPLATE_EFFECT","CHAPTER_COST"]}]`;触发语义(PER_POINT / PER_EVENT / FIRST_THRESHOLD)以 `JourneyStatLinks.normalize` 的校验为准。
5. 「原地休息」按钮:是客户端动作 + 一个 `ITEM`(如创可贴 `stat:"HP"`)即可;若要「休息 = +2 HP −1 体力」的服务端动作,需要新的玩家动作类型 —— 不在本次范围,列为开放问题。

客户端:体力条读 `attributes` 里 `key = counter.stamina`;没有这条属性的主题不显示体力(老主题不变)。

## §C 每站一枚邮票 —— 现有配置即可,无需改代码

- 每站一个 `MEDAL` 物品 + 一条 `grants`:`{"id":"s101","source":"NODE","nodeId":101,"itemId":"stamp_101","quantity":1}`。走完该站时 `ThemeRuntimeEngine.signal("NODE")` 发放,进 `themeRuntime.acquired`(勋章不占背包格);同一站重放不重发。终局 `result.acquired / catalog` 带全。
- 「邮票长什么样随风格」(纸本 = 邮票 + 邮戳,星尘 = 星图奖章,末世 = 搪瓷徽章,城市 = 地铁票)是**纯客户端**映射:按 `look.style` 选皮肤,复用 subpackageP3 `enamel-pin.js`。服务端不存「哪种邮票」,避免同一份数据在两处各存一遍。
- 批量为已有主题生成这些 `items/grants` 是内容工作(草稿 SQL 或编辑器),不是代码;31 个圣诞主题已经用 `medal_name` 做了每站徽章。

## §D 幸运值付提示(hint ladder 用 幸运 付费)—— 设计说明,未实现

现状:提示阶梯 `hintLadder` 的代价只接**积分**(`PlayHelpCostApplication`,`ums_member.point` 是唯一真账本;每局每级幂等靠 `play_attempt_log.uk_play_attempt_idempotency` + `ums_member_points_detail.uk_member_reward_business`,整条在 `PlayHelpApplication.use` 的外层事务里,`MANDATORY` 传播)。幸运值 `sys.luck` 在另一个权威里:`topic_route_session.state_json`,由路线服务按 `version` CAS 写。

为什么这次不做:要在同一事务里同时 ①抢每局每级事实 ②CAS 扣路线局的 `sys.luck`,并保证「扣失败不解锁、解锁失败不扣」—— 这是在资金级合同(BE-16/G4/G5)上加第二种货币,按 AGENTS.md 属于「跨模块大改」需先问。

建议实现(业主同意后):
1. `LevelSpec` 加 `costLuck`(默认 0;`costPoints` 与 `costLuck` 互斥),由 `PlayHelpUsagePolicy` 从冻结 `hintLadder[].costLuck` 读;下发面 `LevelView` 加 `costLuck`,客户端显示「花 1 点幸运」。
2. `PlayHelpCostApplication` 新增 `chargeLuck(...)`(同样 `MANDATORY`):在已持有的路线局行锁下(`selectAccessibleByIdForUpdate`)用 `ThemeRuntimeEngine.reduceStatCost(config,state,"sys.luck",cost)` 扣,并在 `updateStateCas` 同一事务提交;幸运不够 → 抛业务异常整体回滚,不解锁。每局每级幂等仍用原 `help1:` 事实键,不新建表。
3. 只对有 `topic_route_session` 的路线局开放;纯高级玩法局(`game:<id>`)没有幸运值,`costLuck>0` 的层在那里标 `reason=LUCK_UNAVAILABLE`。
4. 测试:扣幸运 + 解锁同提交;幸运不足零副作用;同 requestId 重发不二扣;并发两请求只扣一次。

## §E 到达提醒(微信订阅消息)—— 设计说明,未实现

原型 `platform.js mpSubscribe`:「到达时提醒我」→ 锁屏走过去 → 服务通知「你已到达 XX,点开继续故事」。

缺的不是发送能力(`WxSubscribeMsgServiceImpl` 现成,模板 id 走 `wx.subscribe.*` 配置,空 = 静默不发),而是三样需要业主操作 / 拍板的东西:
1. **订阅模板**:公众平台新建「到达提醒」模板,填进 `wx.subscribe.tplArrival`。不能借用其它业务模板(仓库已有此规矩,见 `tplRoamRecall` 注释)。
2. **后台定位**:小程序锁屏时要知道「到了」,只能 `wx.startLocationUpdateBackground`,须在 `app.json` 声明 `requiredBackgroundModes:["location"]` + `scope.userLocationBackground` 隐私说明 —— 改主包配置,需业主同意(并过审核)。
3. 一次授权只能发一条:要记「这个人对这一站布了一次提醒」。

建议实现(以上齐了之后):
- `POST /api/play/arrival-reminder/arm {topicId, nodeId, routeSessionId}`:客户端 `wx.requestSubscribeMessage` 成功后调;服务端核局归属 + 站在本局路线内,Redis 记 `arrival:arm:<member>:<node>`(TTL 6 小时,一次性)。
- `POST /api/play/arrival-reminder/ping {nodeId, longitude, latitude, accuracy}`:后台定位回调里节流调用(≥30 秒一次);服务端复用到站判定的距离口径(`arrive` 的半径 + accuracy 校验),命中且有 arm → `GETDEL` 原子消费 → 发 `tplArrival`(站名 ≤20 字、`page=pages/play/index?…`)。**不写游戏状态**:真正的到站仍由玩家点开后的 `/api/play/arrive` 完成。
- App 端不走微信:用系统地理围栏 + 本地通知,不需要后端。

## §F AI 主题陪伴聊天 —— 现有 AI 服务存在,但这次不开接口(设计说明)

已有:`AiGatewayService`(分池频控:创作 / `npcDailyLimit` 100 / 拍照,含内容安全 `msg_sec_check`)、`NpcChatService`(requestId 幂等、租约、落库 `npc_chat_request`、回读、导出/删除)、三条入口 `/api/ai/npc/chat | shop-chat | merchant-chat`。

为什么不直接加 `/api/ai/npc/theme-chat`:
- 仓库里的**合规闸**:`/api/ai/npc/chat` 写死关闭(`NpcFeatureFlags.chatOn()` 恒 false),注释要求「若未来另立 Chat 合规项目,必须新建 Gate,不能由配置误开」;门店分身也要先过「自己的合规评估」才开。主题陪伴是同一类自由对话,开它是业主 / 合规的决定,不是一个代码 PR 能替他们做的。
- 不加新供应商、不加密钥:这条本来也不需要 —— 复用 DeepSeek 现有配置。

建议实现(合规签字后,约 1 个 PR):
1. 新闸 `feature.flag.themeNpcChat`(默认 false),`NpcFeatureFlags.themeChatOn()`。
2. `POST /api/ai/npc/theme-chat {requestId(UUID), topicId, routeSessionId, message}`;`@RateLimiter(60s/30)`;归属:本人运行中的路线局(`selectAccessibleById` + `status=0`),否则 403。
3. `NpcChatService.chatWithTheme(...)`:复用 `chatWithMerchantTarget` 的幂等 / 租约 / 内容安全 / 计费骨架;会话键放在独立负数区间(如 `-(2·MAX_CHAT_ENTITY_ID/… + routeSessionId)`,与 shop / merchant 区间不相交),回读 scope 加 `theme`;计 `npc` 池。
4. 人设:`npc_profile` 新 scope(主题级)或主题 `theme_runtime_config.companion {name, persona}`;记忆只拼**已读到的**故事文字 + 站名,**绝不**拼节点答案 / 别名 / hintLadder 正文。
5. 防泄答:输出过一道「答案泄漏」检查 —— 本局所有未完成节点的标准答案与别名做子串 / 拼音匹配,命中 → `SAFE_OUTPUT_BLOCKED`,不落正文;单测覆盖。
6. 客户端:从按钮打开(业主规则:按钮,不要滑动),失败回落现有 `/api/play/companionLine` 的静态一句。

---

## 业主待办 / 开放问题
1. 圣诞卡奖品与合作门店:定了以后若只给特定门店领,配 `xmas-card.redeem-merchant-ids`;不配 = 任何有核销权限的商家都能领。
2. §D 幸运付提示是否做(资金级合同上加第二货币)。
3. §E 到达提醒:建模板 + 同意后台定位声明。
4. §F 主题陪伴聊天:合规签字后再开。
5. §B「原地休息」要不要服务端动作。
