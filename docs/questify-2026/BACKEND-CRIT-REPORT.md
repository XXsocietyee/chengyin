# Questify 2026 后端关键项报告（backend-crit，2026-12-18）

本报告覆盖工作包 B07、B08、P05/W01 迁移、L03 传感器可信策略和 L05 到达信号。每项都标了证据等级：

| 等级 | 含义 |
| --- | --- |
| `SOURCE_EXISTS` | 代码或文档已写入并推送；本地没有跑 Java（按约束，Java 只在 CI 跑） |
| `LOCAL_GATE` | 本地 Node 或 Python 门禁通过（Node 单测、迁移布局/安全门、架构门、collation 门） |
| `CI_GREEN` | 该 PR 最新一次 GitHub Actions 运行全部通过，附运行链接 |
| `NOT_DEPLOYED` | 都没有部署。push 不等于部署，所有迁移也都没在任何库上执行过 |

## 总览

| 项 | PR | 证据 |
| --- | --- | --- |
| B07 小程序按 envVersion 选 API | [#410](https://github.com/XXsocietyee/chengyin/pull/410) | LOCAL_GATE（`node --test` 21115 通过 / 0 失败）+ CI_GREEN（[run 50381547633](https://github.com/XXsocietyee/chengyin/actions/runs/50381547633)）· NOT_DEPLOYED |
| B08 密钥扫描（只出报告） | 本 PR | 两个仓库全历史扫描完成，见 [SECRET-SCAN.md](SECRET-SCAN.md) |
| 迁移：coord_system + roam_poi 地点质量字段 | [#411](https://github.com/XXsocietyee/chengyin/pull/411) | LOCAL_GATE（迁移布局门 + 安全门）+ CI_GREEN（[run 50381862590](https://github.com/XXsocietyee/chengyin/actions/runs/50381862590)，含 Backend tests 和迁移门）· NOT_DEPLOYED |
| L03 传感器结果可信策略 | [#413](https://github.com/XXsocietyee/chengyin/pull/413) | LOCAL_GATE + CI_GREEN（[run 50382569705](https://github.com/XXsocietyee/chengyin/actions/runs/50382569705)） · NOT_DEPLOYED |
| L05 到达信号 | [#415](https://github.com/XXsocietyee/chengyin/pull/415) | LOCAL_GATE（迁移门、collation 门、架构门 PASS_WITH_REVIEW_ITEMS）+ CI_GREEN（[run 50388388860](https://github.com/XXsocietyee/chengyin/actions/runs/50388388860)） · NOT_DEPLOYED |
| Apple 登录 nonce / 撤销 | 不在范围，只写提案 | [AUTH-PROPOSAL.md](AUTH-PROPOSAL.md)；已问协调方，未得到答复（Orca 运行时超时），**等待 owner 决定** |

## B07：小程序按环境选 API（[#410](https://github.com/XXsocietyee/chengyin/pull/410)）

- `chengyinhub-xcx/utils/config.js`：`release` 连生产；`develop`、`trial` 和无法识别的环境默认连 TEST（`https://8120-agqyfqxs5vwolymtoibzq3fhde.instabox.tech`）。非 release 构建要连生产，只能在 `ext.json` 里显式写 `apiEnvironments.useProduction: true`（必须是布尔值 true）；`apiEnvironments.<env>` 写了合法的 https 地址则优先使用。
- 这推翻了 2026-08-25 “非 release 回退生产”的旧决定。
- `scripts/preflight-release.js`：如果 develop 或 trial 解析出来的地址就是生产地址，直接拦截。
- 测试：`tests/unit/runtime-environment-config.test.js` 重写，覆盖每种环境、`useProduction` 只认严格布尔、显式 URL 优先、http 地址回退 TEST、`wx.getAccountInfoSync` 抛异常。
- **Owner 待办：** 在小程序后台把 TEST 主机加进 request 合法域名，否则体验版和开发版的请求会被微信拦截。
- **规则冲突，请 owner 知悉：** AGENTS.md 写着“不得在代码里留 mock/test 域名”，但本工作包明确要求在 `config.js` 里写 TEST 主机。我按工作包做了，PR 里也写明了。
- 风险：`getAccountInfoSync` 失败时环境是 `unknown`，现在会落到 TEST。真实 release 包里这个 API 不会失败，所以生产用户不受影响；如果某天失败了，表现是“连到 TEST”，而不是悄悄连生产。

## B08：密钥扫描

详见 [SECRET-SCAN.md](SECRET-SCAN.md)。结论：**没有需要轮换的凭据。** 有四项需要 owner 处理：

1. **chein-app 当前 `main` 上有 99 处明文写着生产数据库主机 IPv4**（拒绝名单常量），仓库又是公开的，需优先处理。
2. 同一个地址仍在 chengyin 的历史和 5 个分支里（master 已清除）。
3. 需确认生产 admin 密码不是 RuoYi 默认值。
4. chein-app 的 E2E 日志里有一个 TEST 会话键。

## 迁移：坐标系与地点质量（[#411](https://github.com/XXsocietyee/chengyin/pull/411)）

- `migration_20261218_place_coord_system.sql`：给 `cms_topic_node` 和 `roam_poi` 加 `coord_system VARCHAR(8) NOT NULL DEFAULT 'GCJ02'`。小程序一直用 `wx.getLocation({type:'gcj02'})`，所以存量数据本来就是 GCJ-02，默认值不用回填。
- `migration_20261218_roam_poi_place_quality.sql`：给 `roam_poi` 加可空列 `verified_at`、`verified_by`、`photo_asset_ids`（JSON 数组）、`public_access`、`open_window`、`safety_notes`。
- 两个文件都可重复执行（每个 ALTER 前先查 information_schema），文件头写了回滚 SQL，末尾有 `-- runner: assert=scalar-true` 断言，并已登记到 `ci/migration-dependencies.json`。
- 后续（未做）：
  - P05：后台表单、Quartz 定期复核提醒、召回时排除未验证地点、与住宅的距离规则。
  - W01：公共模块里的 GCJ/WGS 转换器、bbox + `ST_Distance_Sphere` 查询、30 个站点的偏移测试。

## L03：传感器结果可信策略（[#413](https://github.com/XXsocietyee/chengyin/pull/413)）

- **工作包的前提已经过时。** 改动前，`SensorChallengeServiceImpl` 已经拒绝所有新的传感器完成（“传感器可信证明缺失，暂不能完成挑战”），只放行已完成节点的幂等重放。也就是说，线上不存在“客户端自报就发奖”的漏洞。
- 本 PR 加了 `sys_config` 开关 `play.sensor_result.trust.mode`：

  | 值 | 行为 |
  | --- | --- |
  | `off` | 维持原样：一律拒绝 |
  | `shadow`（默认） | 仍然拒绝，但记录“如果是 enforce 会不会放行”以及第二信号是什么 |
  | `enforce` | 有第二信号（本节点到站记录，或非 DESK 模式下的开局定位）才放行，否则提示“请先到站或扫码确认，再完成传感器挑战” |

  key 缺失、读取异常或 configService 不存在时，都按 `shadow` 处理。
- 成功的响应会带上 `evidenceTrust: CLIENT_REPORTED_UNVERIFIED`。奖励仍是 `XP_BADGE_ONLY`：不发积分、掉落、优惠券或藏品。
- 种子迁移 `migration_20261218_sensor_result_trust_switch_seed.sql`：只在 key 不存在时插入 `shadow`。
- 测试：`ApiPlaySensorResultTest` 新增 6 个用例，覆盖 shadow 仍拒绝、缺 key 按 shadow、off 不评估、enforce 无信号拒绝、enforce 遇 DESK 开局拒绝、enforce 有到站时返回 200、带 evidenceTrust 且只发 XP。
- 已知缺口：
  - 经典路线里，传感器节点本身不允许 checkin/arrive，拿不到节点级到站记录，所以 enforce 实际依赖“开局定位”。
  - `runStarted` 也可能被其它不带定位的路径置位。
  - 打开 enforce 前应先看 shadow 日志。
- 后续（未做）：在 TEST 上做集成测试，同一动作重放 100 次只发一次奖励。

## L05：到达信号（[#415](https://github.com/XXsocietyee/chengyin/pull/415)）

- `/api/play/arrive` 新增可选参数 `isSimulated`/`is_simulated` 和 `coordSystem`/`coord_system`。
  - `isSimulated` 接受 true/1/false/0。
  - `coordSystem` 接受 WGS84、GCJ02、BD09。
  - 无法识别的值按“未提供”处理。
- `accuracy` 和 `timestamp` 原本就在收，现在一起落库。
- 向后兼容：
  - 旧客户端不传新参数时，走原来的 15 参数方法，意图指纹不变，所以已有回执的幂等重放不受影响。
  - 只有真的传了新参数，指纹里才追加 `sim:` 和 `crs:`。
- 落库到新表 `play_arrive_reading`（`migration_20261218_play_arrive_reading.sql`）：
  - 字段是 member、activity、topic、node、accuracy_m、location_at、is_simulated、coord_system、created_at。
  - **不存玩家原始坐标**，与守卫日志一致。
  - 写入失败只记 warn，不影响到达。
  - 没带定位的到达不写。
- CI 修正（本轮）：
  - 新表补上表级 `COLLATE=utf8mb4_general_ci`。
  - 新 mapper 会被架构门判为“无 owner 的新边界”，而 `owners.json` 不能在同一个 PR 里改，所以把 `insertReading` 并入了已有的 `PlayArriveGuardLogMapper`，不新增 mapper。
- 测试：
  - 新增 `ArrivalClientSignalsTest`，覆盖解析、指纹，以及 recorder 的写入和吞异常。
  - `ApiPlayGpsGeofenceValidationTest` 新增 3 个用例：信号落库、旧调用记为无信号、无定位不落库。
- 只存不用：`coord_system` 目前不做坐标转换（W01 后续）；`is_simulated` 目前没有接入守卫判定。

## 鉴权（不在范围）

[AUTH-PROPOSAL.md](AUTH-PROPOSAL.md) 记录了现状：Apple 登录没有校验 nonce，`authorizationCode` 没有用上，注销时不调用 Apple `/auth/revoke`，JWKS 没有缓存。提案分 A–D 四步，默认 shadow 开关，大概率不需要新依赖。需要 owner 批准，并提供 `.p8` 密钥、Key ID 和 Team ID（放主机环境变量）。**没有写任何鉴权代码。**

## CI 最终状态

每个 PR 最新提交上的 GitHub CI 和 Funds MySQL IT 两个工作流都是 `success`：

| PR | 提交 | GitHub CI | Funds MySQL IT |
| --- | --- | --- | --- |
| [#410](https://github.com/XXsocietyee/chengyin/pull/410) | c2077700 | [50381547633](https://github.com/XXsocietyee/chengyin/actions/runs/50381547633)（第 2 次） | [50381547640](https://github.com/XXsocietyee/chengyin/actions/runs/50381547640) |
| [#411](https://github.com/XXsocietyee/chengyin/pull/411) | 7be5432a | [50381862590](https://github.com/XXsocietyee/chengyin/actions/runs/50381862590)（第 2 次） | [50381862750](https://github.com/XXsocietyee/chengyin/actions/runs/50381862750) |
| [#413](https://github.com/XXsocietyee/chengyin/pull/413) | 060f1865 | [50382569705](https://github.com/XXsocietyee/chengyin/actions/runs/50382569705) | [50382569588](https://github.com/XXsocietyee/chengyin/actions/runs/50382569588) |
| [#415](https://github.com/XXsocietyee/chengyin/pull/415) | d8ae29d7 | [50388388860](https://github.com/XXsocietyee/chengyin/actions/runs/50388388860)（第 2 次） | [50388388995](https://github.com/XXsocietyee/chengyin/actions/runs/50388388995) |

标“第 2 次”的运行，第一次失败都是 GitHub 拉取超时（`Connection timed out … could not fetch … from promisor remote`），不是测试失败，只重跑了失败的 job。#415 第一次运行还有两个真实问题：新表缺 COLLATE，以及新 mapper 没有 owner。都已修好，见上文 L05。

所以 #410、#411、#413、#415 的证据等级是 **CI_GREEN**（Backend tests、迁移门、架构门、小程序测试都通过），但仍是 **NOT_DEPLOYED**。
