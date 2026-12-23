# 注销:本人发出的聊天消息

注销完成后,本人在群聊、单聊和客服会话里**发出**的消息清空为一句中性的「消息已删除」。别人发的消息不动。
实现:`AccountChatMessageEraser`;迁移:`migration_20261222_deregister_chat_messages.sql`。

## 开关

| 配置 | 默认 | 含义 |
|---|---|---|
| `chengyin.deregistration.erase-chat-messages.enabled` | `false` | 关着时与改动前完全一样:不读不写,注销流程只多一次空判断 |
| `chengyin.deregistration.erase-chat-messages.count-only` | `true` | 开着且只计数:每完成一个注销写一行日志(将清空多少条、其中多少条图片仍在审核),不写库 |

两项都在应用配置里(与 `chengyin.deregistration.erase-public-content.enabled` 相同)。打开写库(`enabled=true` 且 `count-only=false`)之前必须先落迁移;迁移没落时既不计数也不清空(计数要靠迁移加的索引)。

## 什么时候清

1. 注销事务内、完成之前:只在 `account_deregistration.chat_erasure` 记 `PENDING`,不碰消息,注销本身不因消息多而变慢或失败。
2. 注销事务提交之后:本人与并入本人的账号,按 id 每批 200 条、每批一个小事务清空;一次最多 50 批。
3. 每日作业(`AccountDeregistrationJob`,在苹果令牌撤销之后):接着清 `PENDING` 的账号(中途崩溃、批数用完、图片仍在审核),
   全部清完记 `DONE`;再释放已结案的留证消息。只处理申请上记着 `PENDING` 的账号,SQL 里再确认 `ums_member.del_flag = 2`。

每批先锁该已注销账号的会员行,再锁这批消息行:重复执行、两轮同时跑都只清一次(已清空的行不再命中)。

## 每种消息留什么

| 消息 | 留下 | 清掉 | 别人看到 |
|---|---|---|---|
| 文本(1) | 行、id、会话、发送者 id、时间、状态、审核结论 | 文字 | 「消息已删除」 |
| 图片(2) | 同上 | 图片地址;文件排进删除队列 | 「消息已删除」(行改成文本类型,旧客户端不再画空图) |
| 图片,审核中 | 原样,等审核有结论后由每日步骤再清 | — | 与今天一样(别人本来就看不到) |
| 卡片(3,位置等) | 同上 | 卡片内容与扩展 | 「消息已删除」 |
| 投票(4) | 投票行、每个人的票、选项个数与顺序 | 题目改成「消息已删除」,选项文字改成「选项 1」「选项 2」…;投票关闭 | 「消息已删除」 |
| 没发出去的投票 | 同上 | 同上 | 看不到 |
| 撤回的(status=1) | 原样(内容早已清空) | — | 与今天一样 |
| 违规屏蔽的(status=2) | 状态 | 文字 | 看不到,与今天一样 |

清空后:`msg_type = 1`、`content = '消息已删除'`、`extra_json = {"deletedMessage":true}`。

- 所有客户端,包括不再更新的旧版小程序,都把它当普通文字显示同一句;新版小程序据 `extra_json` 显示为一行灰字,不带名字和头像。
- 服务端对这些消息不回填发送者名字与头像(消息列表、增量、变更流、置顶)。
- 会话列表的最后一条取自消息本身,同样是「消息已删除」;后台客服会话列表读的 `im_conversation.last_msg_text` 在最新一条是被清空的消息时同步改写。
- 群内关键字搜索不再命中被清空的消息。置顶与投票都读消息行和投票行,显示同一句。
- 没有推送是用聊天文字拼的(站内系统通知反过来生成消息,`im_notification_intent` 只存系统消息),所以没有推送文字要改。
- 行、顺序与时间不变,可见性只看 `status` / `check_status` / `sender_id`,所以每个读者的列表、分页、增量游标、未读数、已读位与变更流位置都不变。

## 别处有没有抄一份

查过的地方:`extra_json` 的全部键(编辑/撤回标记、位置、路线、投票、组队短语、系统卡片),没有引用、回复或转发别人消息的字段;
`im_conversation.last_msg_text`(会话摘要,见上);`im_poll` / `im_poll_option`(见上);`audit_task` / `audit_record` 对 IM 消息只存
`{bizType,bizId,reason}`,不存原文;`cms_support_ticket` 不关联消息或会话;`wx_content_callback_inbox` 只存地址的哈希;
`im_notification_intent`、各类广播投递表只存系统消息。结论:除会话摘要与投票外,没有抄存别人消息的地方。
`im_message_revision`、`im_dm_request`、`im_message_pin`、`im_group_setting` 不在本项范围。

## 未了结事项:留证

清空时这条消息还有下列事项未了结的,成员看到的与清空的完全一样,原文只留在 `im_message_erasure_hold`(给处理事项的人),
消息里写着的文件也因此继续算「在用」,不会被删:

| 原因 | 条件 | 了结 |
|---|---|---|
| `REPORT` | 这条消息的举报审核单 `audit_task`(`biz_type='IM_MESSAGE'`)处于 0 待审 / 3 升级 | 1 通过 / 2 驳回 / 4 撤销 |
| `SUPPORT_TICKET` | 客服会话(type 3)里的消息,且本人有 0 待处理 / 1 处理中的 `cms_support_ticket`(工单不记会话,所以按人) | 工单 2 已完结 |
| `ORDER` | 单聊(type 1)对方是商家(`mms_merchant.member_id`)或活动发起人(`cms_activity.member_id`),两人之间(任一方向)有:进行中或售后中的 `oms_order`、未审或未打完款的 `refund_application`、待支付的 `cms_registration`、未关闭的 `coop_complaint` | 以上都了结 |

订单、活动、商家与会话之间没有直接关联,所以取安全的一边:与该商家或发起人的整段单聊都留。主仓目前没有聊天消息的法律保全标记。
了结后每日步骤删掉留证原文,文件这时才排进删除队列。

## 文件

清空的消息里的地址在同一个小事务里交给 `AccountMediaErasureService.collectChatFiles` 排队;没有队列表时这一批不清。
删之前照常检查:归本人(或并入本人的账号)、`file-address-columns.txt` 登记的每一列里都没人再用(别人转发的同一张图会让它保留)。

## 更早注销的账号

开关关着时完成的注销与本项上线之前的注销不清(申请上没有 `PENDING`)。只读计数:

```sql
SELECT COUNT(*) AS messages, COUNT(DISTINCT m.sender_id) AS accounts
FROM im_message m
JOIN ums_member u ON u.id = m.sender_id
WHERE u.del_flag = 2 AND u.deregister_status = 'COMPLETED'
  AND m.status <> 1
  AND (m.extra_json IS NULL OR m.extra_json <> '{"deletedMessage":true}');
```

## 回滚

见迁移文件头。已清空的消息不随回滚恢复。
