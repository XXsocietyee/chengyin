# 找队友(pick-up teams)接口合同

原型:`proto/pages/zz-bets-clubs/pickup.js`(页面 `pickup-teams`,状态 normal / unverified / joined / leader / all-full / ended / no-ticket)。

## 规则

- 同一场游戏(`cms_activity`)上的公开队伍,2–4 人(默认取主题 `team_max_members`,夹在 2–4;任何情况下不超过 5)。
- 一人一场一队:本人在这一场已有任何有效队伍(邀请制 / 公开申请制 / 找队友,队伍状态 0/1/2、本人已入队)时,不能再发起或加入找队友队伍。
- 只对持本场票的玩家开放:发起要求本人已付报名;加入沿用组队入队闸(已付报名或已领取席位 / 礼品 / 码授权)。
- 陌生人即时加入需要「已验证」身份(cn 显示「已实名」,us 显示「已验证」,文案在客户端)。朋友用原有加入码入队(`POST /api/team/join`)不需要验证。
- 招募在开场时关闭(`play_team.expire_time` = 场次开始时间);队伍与群聊在场次结束(`cms_activity.end_date`)后由 `PlayTeamExpireTask` 置为已结束(status=3)并关闭群聊。场次没有 `end_date` 时退回普通队伍口径:开场即结束。
- 安全提示(公共场所见面、不转账、举报、结束自动解散)是客户端文案。举报沿用 `POST /api/team/report`(找队友队伍对非成员也可举报;审核中不出现在列表;举报成立后改为仅邀请并退出列表)。

## 功能开关

`feature.flag.pickupTeams`(`sys_config`),缺省 / 非严格 `true` / 读取失败 = 关闭。关闭时下列三个新端点一律返回 `code: 404`。
`POST /api/config/features` 下发 `pickupTeams` 键供客户端隐藏入口。

## 端点

全部需要登录(App JWT);未登录按全局鉴权处理。业务拒绝返回 `code: 500` + `msg` + 机器可读 `errorCode`(客户端按 `errorCode` 分支,不解析文案)。
时间字段为 epoch 毫秒(绝对时刻),`timezone: "UTC"`。

### POST /api/team/pickup/list

页面:`pickup-teams` 全部状态的首屏读取。

请求:

```json
{ "activityId": 10 }
```

响应:

```json
{
  "code": 200,
  "data": {
    "activity": {
      "activityId": 10, "name": "外滩夜行档案",
      "startAt": 1766230200000, "endAt": 1766241000000, "dissolveAt": 1766241000000,
      "timezone": "UTC", "recruitOpen": true
    },
    "viewer": { "hasTicket": true, "verified": false, "myTeamId": null, "myTeamIsPickup": false, "canCreate": true },
    "teams": [
      {
        "teamId": 31, "title": "慢慢走拍照队", "maxMembers": 4, "joinedCount": 2, "seatsLeft": 2,
        "full": false, "mine": false,
        "leader": { "nickname": "小鹿", "avatar": "https://…", "verified": true, "leader": true },
        "members": [
          { "nickname": "小鹿", "avatar": "https://…", "verified": true, "leader": true },
          { "nickname": "阿哲", "avatar": "https://…", "verified": false, "leader": false }
        ],
        "canJoin": false, "joinBlockers": ["VERIFICATION_REQUIRED"]
      }
    ],
    "maxMembersLimit": 4
  }
}
```

- `hasTicket=false` 时 `teams` 恒为空(不向无票者展示同场陌生人)→ 原型 `no-ticket`。
- `verified=false` → `unverified` 横幅;`joinBlockers` 可能含 `RECRUIT_CLOSED` / `TEAM_FULL` / `ALREADY_IN_GAME_TEAM` / `VERIFICATION_REQUIRED`。
- `myTeamId` 非空 → `joined` / `leader`(详情、加入码、群聊沿用 `/api/team/info`、`/api/team/invite-qrcode`)。
- 全部 `full=true` → `all-full`;`recruitOpen=false` 且队伍已结束 → `ended`。
- 不下发成员 id、邀请码;审核中的队伍、与观看者互相拉黑的队长的队伍不出现。最多 50 支。

错误:`场次参数有误`、`场次不存在`。

### POST /api/team/pickup/create

页面:`pk-create` 弹层「发起」→ `leader`。

请求:

```json
{ "activityId": 10, "maxMembers": 4, "title": "慢慢走拍照队" }
```

`maxMembers` 可省略(默认主题上限,最多 4);`title` 可省略,≤60 字,走内容安全审核。

响应:

```json
{ "code": 200, "msg": "队伍已发起", "data": { "teamId": 31, "maxMembers": 4, "joinedCount": 1, "inviteCode": "7K3Q9M" } }
```

`inviteCode` 只回给发起人(原型 `pk-share`)。

| errorCode | 含义 |
|---|---|
| (无,msg「找队友队伍人数须为 2–4 人」) | `maxMembers` 不在 2–4 |
| `RECRUIT_CLOSED` | 已开场 |
| `TICKET_REQUIRED` | 本人没有这一场的已付报名 |
| `ALREADY_IN_GAME_TEAM` | 本人在这一场已有队伍 |
| (无,msg「该主题未开放组队」) | 主题 `team_mode=0` |

幂等:重复提交第二次返回 `ALREADY_IN_GAME_TEAM`,客户端刷新 list 取 `myTeamId`。限流 10 次/分钟/人。

### POST /api/team/pickup/join

页面:队伍卡片「加入 · 差 N 人」→ `joined`。

请求:

```json
{ "teamId": 31, "requestId": "b5f0c1d2e3a4b5c6d7e8f90123456789" }
```

`requestId` 可选(≤64 位字母数字 `_-`),原样回显便于客户端对账。

响应:

```json
{ "code": 200, "msg": "已加入队伍", "data": { "teamId": 31, "joinedCount": 3, "maxMembers": 4, "alreadyJoined": false, "requestId": "b5f0…" } }
```

幂等:已在这支队伍里时返回成功、`alreadyJoined: true`,不重复扣位。席位只由 `reserveSlot` 条件更新决定;同一人的入队按 `ums_member` 行锁串行,保证一人一场一队。

| errorCode | 含义 |
|---|---|
| (无,msg「队伍不存在」) | 队伍不存在或不是找队友队伍(不借此探测仅邀请队伍) |
| `ALREADY_IN_GAME_TEAM` | 本人在这一场已有别的队伍 |
| `TEAM_CLOSED` | 队伍已结束 / 已解散 |
| `RECRUIT_CLOSED` | 已开场 |
| `TICKET_REQUIRED` | 无本场票 → `no-ticket` |
| `VERIFICATION_REQUIRED` | 未验证身份 → `unverified` 弹窗;朋友改用加入码 |
| `TEAM_UNDER_REVIEW` | 队伍被举报审核中 |
| `TEAM_FULL` | 已满 → `all-full` |

限流 20 次/分钟/人。

### 沿用的既有端点(不受开关控制,行为不变)

| 动作 | 端点 | 说明 |
|---|---|---|
| 朋友凭加入码入队 | `POST /api/team/join {inviteCode}` | 找队友队伍:不需要验证;开场后返回 `INVITE_EXPIRED`;仍守一人一场一队(`ALREADY_IN_GAME_TEAM`) |
| 退队 | `POST /api/team/quit {teamId}` | 释放席位;队长退队移交给最早入队成员;最后一人退队即解散。退队不退票 |
| 解散(队长) | `POST /api/team/disband {teamId}` | 关闭群聊,通知队员 |
| 队伍详情 / 加入码 | `POST /api/team/info`、`POST /api/team/invite-qrcode` | `invite.mode` 对找队友队伍为 `PICKUP` |
| 举报 | `POST /api/team/report {teamId, reason}` | |
| 带 requestId 的回执命令 | `POST /api/team/command` | `quit` / `disband` 可走既有回执 |

`POST /api/team/join-mode` 对找队友队伍返回 `PICKUP_MODE_FIXED`(不能切成普通队伍)。

## 数据

### play_team(复用,不改结构)

`join_mode` 新增取值 `3` = 找队友。其它取值行为不变:地图附近(`selectNearbyPublicTeams`)与定向队伍大厅只读 `join_mode=2`,不会出现找队友队伍;小程序队伍详情把 3 显示为「仅邀请」(不影响入队)。
到期:`selectExpiredTeamIds` / `endExpiredTeam` 对 `join_mode=3` 改为 `activity.end_date <= now`(无 `end_date` 时开场即结束);其它组队方式条件逐字不变。

### member_identity_verification(新表)

| 列 | 说明 |
|---|---|
| member_id | 会员 |
| region | `cn` / `us` / … |
| provider | 服务商代码(待定) |
| provider_ref | 服务商流水号(不含证件信息) |
| status | 0 处理中 1 已验证 2 未通过 3 已撤销 |
| verified_at / revoked_at / expires_at | UTC |

唯一键 `(member_id, region, provider)`。「已验证」= 任一行 `status=1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP())`。
本仓库不提供写入方:服务商(cn 实名 / us ID check)由业主选定后再接。在此之前表为空,所有人都是未验证:陌生人即时加入一律 `VERIFICATION_REQUIRED`(fail-closed),加入码入队不受影响。

迁移:`chengyinhub-admin/sql/migration_20261219_club_loop_pickup.sql`(幂等,文件头含回滚)。
