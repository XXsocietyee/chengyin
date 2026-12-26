#!/usr/bin/env python3
"""发布迁移包演练：在一次性 MySQL 8.0 上证明「本次发布的迁移」按序可落、重跑只改 pack 声明的内容。

只连回环地址、只操作 cy_e2e_* scratch schema（沿用 scripts/e2e/build_schema.py 的守卫），
不读任何生产配置，不连任何真实主机。

当前包 release-closeout-20261222（生产基线 fa8a9d00，发布集 = fa8a9d00 之后新增/修改的全部迁移）；
它取代 release-closeout-20261201（该包的 3 个迁移原样并入本包；12-01 包四个文件字节钉住、保留为历史）。

流程（任何一步失败即停，退出码 1）：
  0. 用 ci/release_manifest.migration_diff(--base, HEAD) 算出相对生产基线（fa8a9d00）新增/修改的迁移，
     与 docs/.../release-migration-pack.json 逐项比对（id / path / sha256 / 执行序 / 依赖）。
  1. 生产基线 fa8a9d00 的库：sql/base_schema_20260818.sql + base seed，按台账拓扑序叠加
     a) 10-29 包参考基线（19408d49 重建清单）的快照后迁移 → 写入 10-29 合成行（与 10-29 演练相同）；
     b) 10-29 包 166 项（严格；REPLACED_UNAPPLIED 不执行）+ 其后到 fa8a9d00 为止的 22 项（schema 回放口径）。
     基线阶段回读：10-29 预检逐项落在其 expectedAfterApply、商家/积分/相册/下架回读、welcome_note 直接重跑 1060。
     然后写入发布集的合成行：12-01 包的合成行、圣诞种子（pack.baselineSeeds 钉住的 12-14 版 35→33 份分片，
     生产 12-10 前后手工执行，不是迁移）、以及本包新增的合成行（含 (b) 段只读问题的输入行）。
  2. 跑只读预检脚本：(a) 每一项都必须等于 pack 的 expectedAtBaseline；(b) 段问题的输出必须等于合成输入、且不含任何合成文字。
  3. 第一遍：按执行轮次 A 必须先于新代码 → B 先于新代码 → C 数据（需人确认）→（新代码上线）→ D 新代码上线后，
     逐个执行（严格模式，断言为假即停）；DO_NOT_RUN 项永不执行。记录每个迁移改动了哪些表。
  4. 再跑预检：每一项都必须落在 expectedAfterApply；发布集数据回读；任务 bean 检查对新构建为 0 缺失。
  5. 第二遍：EXECUTE 项实际重跑，只允许 rerunKnownDelta 列变化；PRECHECK_SKIP_APPLIED 项只在新鲜预检为 APPLIED 时跳过。
  6. 负控：发布集与（基线阶段的）10-29 负控，预检必须判出对应状态。
  7. 直接重跑探针：每个 PRECHECK_SKIP_APPLIED 项原样再跑一次，结果必须符合 pack 的 directRerun 声明
     （REJECTED_NO_CHANGE：在自身断言处拒绝且全库指纹不变；CHANGES_LIVE_DATA：会把旧文字写回，所以必须跳过）。
  8. 探针库：另建一个只到基线的库，复现 20261209 在第 6 条 ALTER 报 1146（前 5 列已加）、preset_tables 补齐 8 列；
     复现旧形 platform_pass_apple_notification 被 notification_shape 改名保留；复现 20261013 在断言处中途停止（10-29）。
  8b. 同一探针库上 (b) 段 b10（没人能完成的传感器站点）/ b11（后续脚本两张 IM 表的结构）逐场景回答，
     每次整份预检前后全库指纹不变。

用法:
  CHENGYIN_REHEARSAL_MYSQL_PASSWORD=... python3 ci/release_migration_rehearsal.py \\
      --schema cy_e2e_release_rehearsal --port 3316 --report /tmp/report.json
  python3 ci/release_migration_rehearsal.py --inventory      # 只打印发布集清单，不连库
  python3 ci/release_migration_rehearsal.py --refresh-pack   # 从已提交 HEAD 刷新生成字段（见 RELEASE-STEPS.md「刷新」）
  python3 ci/release_migration_rehearsal.py --refresh-pack --scaffold-new   # 新迁移先写占位项（UNREVIEWED，测试必红）
"""
import argparse
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import time

REPO = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))
sys.path.insert(0, str(REPO / "ci"))

from ci.migration_ledger import build_manifest  # noqa: E402
from ci.release_manifest import (migration_diff, migration_diff_from_inventory, migrations_at,  # noqa: E402
                                 resolve_commit)
from ci.sql_splitter import split_statements, executable_statement  # noqa: E402

# 当前发布包（生产基线 fa8a9d00）；release-closeout-20261022 / 20261028 / 20261029 / 20261201 保留为历史记录，不再随 HEAD 刷新。
PACK_DIR = REPO / "docs/delivery/release-closeout-20261222"
# 被本包取代的 12-01 包：它的 3 个迁移原样在本包发布集里；四个文件的字节钉在本包 historicalPackSha256 里。
SUPERSEDED_PACK_DIR = REPO / "docs/delivery/release-closeout-20261201"
SUPERSEDED_PACK_FILES = ("migration-ledger.md", "release-migration-pack.json", "release-migration-pack.md",
                         "release-migration-precheck.sql")
PACK_JSON = PACK_DIR / "release-migration-pack.json"
PRECHECK_SQL = PACK_DIR / "release-migration-precheck.sql"
# 上一个包：其迁移已随 fa8a9d00 在生产落库，演练把它作为基线阶段的一部分执行，并保留它的预检与负控。
PREVIOUS_PACK_DIR = REPO / "docs/delivery/release-closeout-20261029"
PREVIOUS_PACK_JSON = PREVIOUS_PACK_DIR / "release-migration-pack.json"
PREVIOUS_PRECHECK_SQL = PREVIOUS_PACK_DIR / "release-migration-precheck.sql"
PASSWORD_ENV = "CHENGYIN_REHEARSAL_MYSQL_PASSWORD"

# 基线阶段（10-29 包之前）的合成行，只写进 scratch 库：一个已有后台账号（让 D-PAYEE 不走全新初始化分支）、
# 俱乐部城市 / 主题 / 活动（O-14 回填）、地标与到访点（poi_key 回填）、分享快照、属性定义、定向会话。
SYNTHETIC_ROWS = [
    "INSERT INTO mms_merchant(id, member_id, name, category_id, wechat) VALUES "
    "(9801, 9801, 'rehearsal-merchant-url', 7, 'https://example.invalid/rehearsal-qr'), "
    "(9802, 9802, 'rehearsal-merchant-id', 0, 'rehearsal_wechat_id')",
    "INSERT INTO ums_creative_square_like(id, member_id, data_id, like_type) VALUES "
    "(9801, 9801, 9801, 1), (9802, 9802, 9801, 2)",
    "INSERT INTO sys_user(user_id, user_name, nick_name) VALUES (9900, 'rehearsal_op', 'rehearsal')",
    "INSERT INTO club(id, member_id, name, city) VALUES (9001, 1, 'rehearsal-club-sh', '上海市'), "
    "(9002, 2, 'rehearsal-club-ambiguous', '南京西路')",
    "INSERT INTO cms_topic(id, club_id) VALUES (9101, 9001), (9102, 9002), (9103, NULL)",
    "INSERT INTO cms_activity(id, topic_id, club_id) VALUES (9201, 9101, NULL), (9202, 9103, 9001), (9203, 9102, 9002)",
    "INSERT INTO roam_poi(id, name, lat, lng, type, status) VALUES (9301, 'rehearsal-landmark', 31.230000, 121.470000, 1, 1)",
    "INSERT INTO member_visited_poi(id, member_id, geo_key, poi_name, lat, lng) VALUES "
    "(9401, 1, '31.230,121.470', 'A', 31.230010, 121.470010), "
    "(9402, 1, '31.231,121.470', 'A', 31.230015, 121.470012), "
    "(9403, 1, '31.300,121.500', 'far', 31.300000, 121.500000)",
    "INSERT INTO roam_share_snapshot(share_token, member_id, client_ts, snapshot_json, create_time, update_time) "
    "VALUES ('rehearsalrehearsalrehearsal00001', 1, 1, '{}', NOW(), NOW())",
    "INSERT INTO theme_state_key(topic_id, state_key, key_type, scope, create_time, update_time) "
    "VALUES (9101, 'hp', 'number', 'run', NOW(3), NOW(3))",
    "INSERT INTO topic_route_session(topic_id, member_id, config_version, config_snapshot_json, state_json, seed, "
    "create_time, update_time) VALUES (9101, 1, 1, '{}', '{}', 1, NOW(3), NOW(3))",
    # 品牌形象图并入门店相册（20261027）：一张已在相册、一张待追加、一个分号分隔。
    "UPDATE mms_merchant SET derivatives = 'https://example.invalid/b1.jpg;https://example.invalid/b2.jpg', "
    "gallery = '[\"https://example.invalid/b1.jpg\"]' WHERE id = 9801",
    # 下架测试主题（20261029）：1、8 应被软删；6 有已支付报名被守卫跳过；7 的 member_id 不吻合不得改动。
    "INSERT INTO cms_topic(id, name, member_id, del_flag) VALUES (1, '上海滨江 10KM 骑行', 100086, 0), "
    "(6, '成都宽窄巷子辣味食材寻味', 100000, 0), (7, '上海沉浸式戏剧', 100001, 0), (8, '西安大唐不夜城灯光秀', 100000, 0)",
    "INSERT INTO cms_registration(id, registration_no, member_id, owner_type, owner_id, topic_id, registration_status, "
    "payment_status, purchase_kind, original_amount, total_amount, payable_amount, pay_expire_time, create_time) "
    "VALUES (9501, 'rehearsal-reg-6', 9801, 1, 6, 6, 2, 2, 2, 0, 0, 0, NOW(), NOW())",
    # 10-29 之后的数据迁移（形状取自 f-rehearsal seed_rows.sql，即 pack 中 expectedAtBaseline=NEEDED 的实测输入）。
    # 积分规则 id 1（注册赠送 20）、id 6（被邀请人报名送分 10）：20261105_welcome_points_fifty、20261104_invitee_signup_points_off。
    "INSERT INTO cms_points_setting(id, title, value, status) VALUES (1, '注册赠送', 20, 1), (6, '被邀请人报名送分', 10, 1)",
    # sys_category type=1 通用种子（20261101_theme_categories 文件头：1–4、21–23、25 是生产现有行，迁移回读断言依赖它们）。
    "INSERT INTO sys_category(id, type, parent_id, category_name, level, sort_id, status, del_flag, create_time) VALUES "
    "(1,1,0,'运动健身',0,1,1,0,NOW()), (2,1,0,'科技数码',0,2,1,0,NOW()), (3,1,0,'美食烹饪',0,3,1,0,NOW()), "
    "(4,1,0,'娱乐达人',0,4,1,0,NOW()), (21,1,0,'衣物洗护',0,21,1,0,NOW()), (22,1,0,'家政维修',0,22,1,0,NOW()), "
    "(23,1,0,'出行服务',0,23,1,0,NOW()), (25,1,0,'生活美学',0,25,1,0,NOW())",
    # settlement_rule 通用行（20261103_settlement_rule_three_percent 文件头：生产为 activity / topic 0.10/0.90/0）。
    "INSERT INTO settlement_rule(merchant_id, biz_type, platform_commission_rate, merchant_rate, creator_rate, status, "
    "del_flag) VALUES (0,'activity',0.1000,0.9000,0.0000,1,0), (0,'topic',0.1000,0.9000,0.0000,1,0)",
    # 35 款平台商家玩法封面旧地址（20261030_merchant_game_covers_to_oss）。
    "INSERT INTO cms_template_library(id, member_id, title, img_url) VALUES " + ", ".join(
        "(%d, 100000, 'rehearsal-cover-%d', 'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/%s.jpg')"
        % (98000 + i, i, name) for i, name in enumerate((
            "branch-story-relay city-sidequest-observation clothing-care-bingo coffee-flavor-personality "
            "color-co-creation detail-observation-blitz duo-memory-relay family-safety-check-relay festival-story-puzzle "
            "fitness-reaction-60 gift-match-guess gym-charity-sprint hidden-menu-clue-chain home-safety-mines "
            "keepsake-treasure-clues menu-co-creation movement-bingo original-role-mystery partner-training-relay "
            "performance-bingo repair-tool-guess rhythm-blind-guess route-badge-story seasonal-storage-challenge "
            "self-care-bingo signature-dish-blitz song-mood-relay space-styling-challenge stain-detective "
            "style-personality-lab table-flavor-relay table-mission-bingo team-energy-relay travel-partner-decisions "
            "travel-safety-bingo").split())),
    "INSERT INTO cms_member_template(id, member_id, title, img_url) VALUES (98100, 100000, 'rehearsal-member-cover', "
    "'https://www.chengyinhub.com/prod-api/profile/merchant-game-covers/branch-story-relay.jpg')",
    # 主题总时长按分钟误存（20261104_topic_total_time_seconds）：节点 30+60 分钟，total_time=90。
    "INSERT INTO cms_topic(id, name, member_id, del_flag, total_time) VALUES (98400, 'rehearsal-minutes', 100000, 0, 90)",
    "INSERT INTO cms_topic_node(id, topic_id, node_time) VALUES (98401, 98400, 30), (98402, 98400, 60)",
    # 俱乐部场次缺集合点、票上有坐标（20261102_club_session_gather_point 及其 20261104 回读）。
    "INSERT INTO cms_activity(id, club_id, del_flag, end_date) VALUES (98500, 9001, 0, DATE_ADD(NOW(), INTERVAL 7 DAY))",
    "INSERT INTO oms_ticket(id, member_id, owner_type, owner_id, gather_lat, gather_lng, del_flag) "
    "VALUES (98501, 9801, 2, 98500, 31.230000, 121.470000, 0)",
    # 官方模板 990059 旧文案与无状态键（20261101_prefab_life_template_copy / _state_keys）。
    "INSERT INTO cms_topic(id, name, member_id, del_flag, create_by, description) VALUES (990059, '预制人生', 100000, 0, "
    "'seed_prefab_life_20260918', '本主题是内部试玩版,不进公开列表;持 0 元自玩通行证即可开走。')",
    "INSERT INTO cms_member_template(id, member_id, title) VALUES (133, 100000, 'PL01-出生登记:写下你叫什么')",
    "INSERT INTO cms_member_template(id, member_id, title, advanced_config_json) "
    "VALUES (135, 100000, 'PL03-会议出口:hello world', '{\"target\":\"hello world\"}')",
    "INSERT INTO cms_topic_chapter(id, topic_id, blocks) VALUES (212, 990059, '[{\"type\":\"node\",\"nodeId\":194}]'), "
    "(213, 990059, '[{\"type\":\"text\",\"content\":\"小周点了一根烟。\"}]')",
    # 官方模板种子规则原文（20261111_rule_seed_split_steps）。
    "INSERT INTO cms_template_library(id, member_id, title, rule_instructions) VALUES (98200, 100000, 'rehearsal-rule-seed', "
    "'1. 到达指定门店。2. 向店员说出今日暗号。3. 输入暗号或扫码完成任务,领取隐藏奖励。(运营提示:暗号每天可换一次;商家必须提前知道暗号和奖励,否则现场体验会断)')",
    "INSERT INTO cms_member_template(id, member_id, title, rule_instructions) VALUES (98201, 100000, 'rehearsal-rule-seed', "
    "'1. 到达指定门店。2. 向店员说出今日暗号。3. 输入暗号或扫码完成任务,领取隐藏奖励。(运营提示:暗号每天可换一次;商家必须提前知道暗号和奖励,否则现场体验会断)')",
] + [
    # 定时任务按生产编号（20261101_stagger_sys_job_seconds 按 11-01 生产只读预检写死 job_id 102–140）。
    # 合成库的任务编号按迁移顺序自增，与生产对不上；这里把基线任务行改成生产形态的编号：
    # 102 出发前提醒、105 分润结算、121 D12 采样是迁移文件头点名的；其余按「同一原 cron 频率组」落到该组的生产编号，
    # 组内对应关系是合成的（迁移只按 job_id + 原表达式改秒位，不改频率）。迁移文件头之外的任务落到空闲编号。
    "UPDATE sys_job SET job_id = job_id + 100000",
    "UPDATE sys_job SET job_id = CASE invoke_target " + " ".join(
        "WHEN '%s' THEN %d" % pair for pair in (
            ("beforeStartNotifyTask.run()", 102), ("settlementTask.run()", 105), ("metricsProbeTask.run()", 121),
            # 0 * * * * ?：125、126、127、130、135、140
            ("merchantCrmDeliveryRecoveryTask.run()", 125), ("communityPostMaintenanceTask.run()", 126),
            ("clubEventOpsTask.run()", 127), ("roamPresenceRevokeAuditTask.run()", 130),
            ("storeVerifyGrowthTask.run()", 135), ("clubPostMediaReviewTask.run()", 140),
            # 0 0/5：109、110、139（121 留在 0 秒）；0 0/10：119、106、133、124、132、107
            ("merchantCommerceReconcileTask.reconcile()", 109), ("playTeamExpireTask.run()", 106),
            ("roamRewardDeliveryTask.run()", 107), ("merchantAftercareTimeoutTask.run()", 119),
            ("orderCloseTask.reconcileExpiredPaying()", 124),
            # 0 0/15：118；0 0/30：113、129；0 0 3：131；0 0 4：117
            ("refundReconcileTask.reconcile()", 118), ("roamHangoutExpireTask.run()", 113),
            ("auditBacklogMonitorTask.run()", 129), ("predictVoidExpiredTask.run()", 131),
            ("withdrawReconciliationTask.run()", 117),
            # 迁移文件头之外的任务
            ("imNotificationDeliveryTask.deliverPending()", 103), ("aiQuotaRecoveryTask.run()", 104),
            ("dataRetentionCleanupTask.run()", 108), ("analyticsAggregationTask.aggregateRecentWindow()", 111),
            ("registrationAutoVerifyTask.run()", 112), ("settlementReconciliationTask.run()", 114),
            ("clubSessionReconciliationTask.run()", 115), ("coopSettlementPayoutTask.run()", 120))) +
    " ELSE job_id END",
    "ALTER TABLE sys_job AUTO_INCREMENT = 1",
]

# 合成的已有页面形态（不代表生产状态）：四个后台角色都已配置过页面，且收款审核/打款授权按
# 20261016 要纠正的方向漂移过（cy_operator 持 verify、cy_finance 持 payout），让 D-PAYEE 的撤销路径真正执行。
PRODUCTION_LIKE_ROWS = [
    "INSERT INTO sys_role_menu(role_id, menu_id) SELECT r.role_id, (SELECT MIN(menu_id) FROM sys_menu "
    "WHERE menu_type = 'C' AND perms LIKE 'business:%') FROM sys_role r "
    "WHERE r.del_flag = '0' AND r.role_key IN ('cy_operator', 'cy_auditor', 'cy_support', 'cy_finance')",
    "INSERT INTO sys_role_menu(role_id, menu_id) SELECT r.role_id, m.menu_id FROM sys_role r JOIN sys_menu m "
    "WHERE (r.role_key = 'cy_operator' AND m.perms = 'business:clubpayee:verify') "
    "OR (r.role_key = 'cy_finance' AND m.perms = 'business:clubpayee:payout')",
]
HAZARD_MIGRATION = "20261013_admin_role_page_grants"

# 本次发布集的合成行（基线建完后写入，形状取自生产 fa8a9d00 上这些迁移的目标行）：
#  - 20261127：990059 已在基线（10-29 合成行）；补齐生产形态的 5 个节点（sort 1–5，各绑一个模板）与 4 个章节。
#  - 20261201：范围内在售主题 9913001（29.90，SEAT2 在售 / SEAT4 owner 停售，旧「.90」价），
#    范围内已删主题 9913002 与范围外主题 98700（都必须保持 29.90 / 原价）。
RELEASE_SYNTHETIC_ROWS = [
    "UPDATE cms_topic_chapter SET sort_id = 1 WHERE id = 212",
    "UPDATE cms_topic_chapter SET sort_id = 2 WHERE id = 213",
    "INSERT INTO cms_topic_chapter(id, topic_id, sort_id, blocks) VALUES (98621, 990059, 3, '[]'), (98622, 990059, 4, '[]')",
    "INSERT INTO cms_member_template(id, member_id, title) VALUES (98612, 100000, 'PL02-换乘通道:三题与六百步'), "
    "(98614, 100000, 'PL04-被切开的天:拍一张留一句'), (98615, 100000, 'PL05-边界:终章三选一')",
    "INSERT INTO cms_topic_node(id, topic_id, chapter_id, name, sort_id, template_id, business_time, status) VALUES "
    "(98601, 990059, 212, 'rehearsal-node-1', 1, 133, '09:00-22:00', 1), "
    "(98602, 990059, 213, 'rehearsal-node-2', 2, 98612, '09:00-22:00', 1), "
    "(98603, 990059, 213, 'rehearsal-node-3', 3, 135, '09:00-22:00', 1), "
    "(98604, 990059, 98621, 'rehearsal-node-4', 4, 98614, '09:00-22:00', 1), "
    "(98605, 990059, 98622, 'rehearsal-node-5', 5, 98615, '09:00-22:00', 1)",
    "INSERT INTO cms_topic(id, name, member_id, del_flag, self_play, self_play_price, published_config_version) VALUES "
    "(9913001, 'rehearsal-whole-yuan', 100000, 0, 1, 29.90, 1), "
    "(9913002, 'rehearsal-whole-yuan-deleted', 100000, 2, 1, 29.90, 1), "
    "(98700, 'rehearsal-out-of-scope', 100000, 0, 1, 29.90, 1)",
    "INSERT INTO marketing_product(id, product_code, product_name, product_kind, purchase_kind, explore_capacity, "
    "fulfillment_route, cash_price, validity_kind, seat_count, status, terms_version, revision, create_time, update_time) "
    "VALUES (98701, 'SEAT2-T9913001', 'rehearsal·双人票', 1, 2, 0, 1, 49.90, 0, 2, 1, 'SEAT_SELF_PLAY_20261124', 1, NOW(), NOW()), "
    "(98702, 'SEAT4-T9913001', 'rehearsal·四人小队票', 1, 2, 0, 1, 89.90, 0, 4, 2, 'SEAT_SELF_PLAY_20261124', 3, NOW(), NOW()), "
    "(98703, 'SEAT2-T98700', 'rehearsal-out·双人票', 1, 2, 0, 1, 49.90, 0, 2, 1, 'SEAT_SELF_PLAY_20261124', 1, NOW(), NOW())",
    "INSERT INTO marketing_product_item(product_id, topic_id, topic_title, content_revision, sort_no, create_time) VALUES "
    "(98701, 9913001, 'rehearsal-whole-yuan', 1, 0, NOW()), (98702, 9913001, 'rehearsal-whole-yuan', 1, 0, NOW()), "
    "(98703, 98700, 'rehearsal-out-of-scope', 1, 0, NOW())",
]

# 本包（12-22）新增合成行：圣诞种子之后写入。只写 scratch 库，号码与文字都是明显的合成值。
#  - 一张 JSAPI 通行证订单（price_fen > 0），让 20261222_apple_pass 改写 CHECK 时真的校验存量行；
#  - 两个共用同一个合成手机号的会员，让手机号重号只读统计与普通（非唯一）索引有输入；
#  - (b) 段问题的输入：社区维护任务日志、待处理队列、已过期仍 ACTIVE 的处罚、超龄 AI 对话 / AI 日志、生效协议、
#    登录 / 操作地点（只有计数与日期可以出现在预检输出里；RELEASE_SECRET_MARKERS 一个都不许出现）。
RELEASE_SECRET_MARKERS = ("rehearsal-place-", "rehearsal-secret-", "rehearsal-title", "10000000000")
NEW_RELEASE_SYNTHETIC_ROWS = [
    "INSERT INTO platform_pass_order(order_no, member_id, request_id, request_fingerprint, plan_id, plan_code, price_fen, "
    "valid_days, channel) VALUES ('RHPP0001', 9801, 'rehearsal-pp-1', REPEAT('a', 64), 1, 'MONTH', 1990, 30, 'JSAPI')",
    "INSERT INTO ums_member(id, phone, del_flag) VALUES (98801, '10000000000', 0), (98802, '10000000000', 0)",
    "INSERT INTO sys_job_log(job_name, job_group, invoke_target, status, create_time) VALUES "
    "('rehearsal', 'DEFAULT', 'communityPostMaintenanceTask.run()', '0', NOW() - INTERVAL 1 HOUR), "
    "('rehearsal', 'DEFAULT', 'communityPostMaintenanceTask.run()', '1', NOW() - INTERVAL 2 HOUR)",
    "INSERT INTO community_post_outbox(event_id, aggregate_type, aggregate_id, event_type, payload_json, state, next_attempt_at, "
    "create_time, update_time) VALUES (UUID(), 'COMMUNITY_POST', 1, 'rehearsal', '{}', 'PENDING', NOW(), NOW() - INTERVAL 3 DAY, NOW()), "
    "(UUID(), 'COMMUNITY_POST', 2, 'rehearsal', '{}', 'PENDING', NOW(), NOW() - INTERVAL 1 DAY, NOW()), "
    "(UUID(), 'COMMUNITY_POST', 3, 'rehearsal', '{}', 'DONE', NOW(), NOW(), NOW())",
    "INSERT INTO community_erasure_job(subject_member_id, trigger_type, request_id, checklist_json, state, next_attempt_at, "
    "create_time, update_time) VALUES (9801, 'ACCOUNT_DEREGISTER', 'rehearsal-erasure-1', '{}', 'PENDING', NOW(), NOW() - INTERVAL 2 DAY, NOW())",
    "INSERT INTO community_post_enforcement(post_id, enforcement_type, rule_code, guideline_version_id, reason_code, "
    "evidence_snapshot_json, operator_user_id, starts_at, ends_at, status, request_id, create_time, update_time) VALUES "
    "(1, 'COMMENT_TIMEOUT', 'r', 1, 'r', '{}', 1, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 1 DAY, 'ACTIVE', 'rehearsal-enf-1', NOW(), NOW()), "
    "(2, 'COMMENT_TIMEOUT', 'r', 1, 'r', '{}', 1, NOW() - INTERVAL 1 DAY, NOW() + INTERVAL 5 DAY, 'ACTIVE', 'rehearsal-enf-2', NOW(), NOW())",
    "INSERT INTO npc_chat_log(user_id, profile_id, activity_id, user_msg, create_time) VALUES "
    "(9801, 1, 1, 'rehearsal-secret-chat-old', NOW() - INTERVAL 100 DAY), (9801, 1, 1, 'rehearsal-secret-chat-new', NOW())",
    "INSERT INTO ai_generation_log(member_id, biz_type, input_brief, create_time) VALUES "
    "(9801, 'rehearsal', 'rehearsal-secret-ai-old', NOW() - INTERVAL 200 DAY), (9801, 'rehearsal', 'rehearsal-secret-ai-new', NOW())",
    "INSERT INTO agreement_doc(doc_type, version, title, content, status, publish_time) VALUES "
    "('rehearsal_privacy', 'v-rehearsal-1', 'rehearsal-title', 'rehearsal-secret-agreement', 1, NOW()), "
    "('rehearsal_privacy', 'v-rehearsal-0', 'rehearsal-title', 'rehearsal-secret-agreement', 0, NOW())",
    "INSERT INTO sys_logininfor(user_name, login_location, login_time) VALUES ('rehearsal', '', NOW()), ('rehearsal', 'XX XX', NOW()), "
    "('rehearsal', '内网IP', NOW()), ('rehearsal', 'rehearsal-place-A', NOW() - INTERVAL 1 DAY), ('rehearsal', 'rehearsal-place-A', NOW())",
    "INSERT INTO sys_oper_log(title, oper_location, oper_time) VALUES ('rehearsal', 'rehearsal-place-B', NOW()), ('rehearsal', '内网IP', NOW())",
]

# (b) 段 b10 / b11 的探针输入（只写探针库，跑完即删库）。
# b10：传感器挑战（validation_method 7）站点。模板 98901–98903 依次是 still / steps / audio_clip，98904 是拍照滤镜
# （validation_method 2 + filter_shot，不得计入），98905 是普通文字题；98906 是库模板。
#   98911 公开、无发布快照 → 读实时模板（still）；98912 公开、发布快照 runtimeSnapshotVersion=1 → 读快照
#   （站点 98922 快照判 7 而实时模板是文字题：以快照为准；98923 模板呈现键判 2、旧答案区写 7：以呈现键为准、不计；
#   98924 旧快照形状只有答案区 validationMethod=7、audio_clip）；98913 只有拍照滤镜；98914 探店（product_type 2）；
#   98915 草稿（不公开）；98916 未回填 product_type、首张有 mode 的票 mode=2 → 探店。
#   进行中的个人局 / 团队局各一条快照含 7，已结束的各一条不得计入。
SENSOR_PROBE_ROWS = [
    "INSERT INTO cms_member_template(id, member_id, title, validation_method, sensor_type) VALUES "
    "(98901, 100000, 'rehearsal-title-s1', 7, 'still'), (98902, 100000, 'rehearsal-title-s2', 7, 'steps'), "
    "(98903, 100000, 'rehearsal-title-s3', 7, 'audio_clip'), (98904, 100000, 'rehearsal-title-f', 2, 'filter_shot'), "
    "(98905, 100000, 'rehearsal-title-q', 1, NULL)",
    "INSERT INTO cms_template_library(id, member_id, title, validation_method, sensor_type) VALUES "
    "(98906, 100000, 'rehearsal-title-lib', 7, 'steps')",
    "INSERT INTO cms_topic(id, name, member_id, status, user_status, del_flag, is_template, is_draft, product_type, "
    "published_config_version, published_route_graph_json) VALUES "
    "(98911, 'rehearsal-title-live', 100000, 1, 1, 0, 0, 0, 1, 1, NULL), "
    "(98912, 'rehearsal-title-frozen', 100000, 1, 1, 0, 0, 0, 1, 1, JSON_OBJECT('runtimeSnapshotVersion', 1, 'nodeAnswers', "
    "JSON_OBJECT('98922', JSON_OBJECT('contentSnapshotVersion', 1, 'validationMethod', 7, 'sensorType', 'steps', "
    "'templatePresentation', JSON_OBJECT('validationMethod', 7, 'title', 'rehearsal-title-frozen-stop')), "
    "'98923', JSON_OBJECT('contentSnapshotVersion', 1, 'validationMethod', 7, 'sensorType', 'still', "
    "'templatePresentation', JSON_OBJECT('validationMethod', 2)), "
    "'98924', JSON_OBJECT('validationMethod', 7, 'sensorType', 'audio_clip')))), "
    "(98913, 'rehearsal-title-filter', 100000, 1, 1, 0, 0, 0, 1, 1, NULL), "
    "(98914, 'rehearsal-title-store', 100000, 1, 1, 0, 0, 0, 2, 1, NULL), "
    "(98915, 'rehearsal-title-draft', 100000, 1, 1, 0, 0, 1, 1, 1, NULL), "
    "(98916, 'rehearsal-title-store-ticket', 100000, 1, 1, 0, 0, 0, NULL, 1, NULL)",
    "INSERT INTO oms_ticket(id, owner_type, owner_id, name, mode) VALUES (98916, 1, 98916, 'rehearsal-title-ticket-a', NULL), "
    "(98917, 1, 98916, 'rehearsal-title-ticket-b', 2), (98918, 1, 98916, 'rehearsal-title-ticket-c', 1)",
    "INSERT INTO cms_topic_node(id, topic_id, name, sort_id, template_id, status) VALUES "
    "(98921, 98911, 'rehearsal-title-n1', 1, 98901, 1), (98931, 98911, 'rehearsal-title-n1-off', 2, 98902, 0), "
    "(98922, 98912, 'rehearsal-title-n2', 1, 98905, 1), (98923, 98912, 'rehearsal-title-n3', 2, 98905, 1), "
    "(98924, 98912, 'rehearsal-title-n4', 3, 98905, 1), (98925, 98913, 'rehearsal-title-n5', 1, 98904, 1), "
    "(98926, 98914, 'rehearsal-title-n6', 1, 98901, 1), (98927, 98915, 'rehearsal-title-n7', 1, 98902, 1), "
    "(98928, 98916, 'rehearsal-title-n8', 1, 98903, 1)",
    "INSERT INTO topic_route_session(id, activity_id, topic_id, member_id, config_version, config_snapshot_json, state_json, "
    "status, seed, create_time, update_time) VALUES "
    "(98941, 0, 98911, 98801, 1, JSON_OBJECT('nodeAnswers', JSON_OBJECT('98921', JSON_OBJECT('validationMethod', 7, "
    "'sensorType', 'still'))), '{}', 0, 1, NOW(3), NOW(3)), "
    "(98942, 0, 98911, 98802, 1, JSON_OBJECT('nodeAnswers', JSON_OBJECT('98921', JSON_OBJECT('validationMethod', 7))), '{}', 1, 1, "
    "NOW(3), NOW(3)), "
    "(98943, 0, 98913, 98801, 1, JSON_OBJECT('nodeAnswers', JSON_OBJECT('98925', JSON_OBJECT('validationMethod', 2, "
    "'sensorType', 'filter_shot'))), '{}', 0, 1, NOW(3), NOW(3))",
    "INSERT INTO game_session(id, activity_id, topic_id, club_id, module_config_snapshot_json, status, prepared_by, create_time, "
    "update_time) VALUES "
    "(98951, 98951, 98912, 1, JSON_OBJECT('nodeAnswers', JSON_OBJECT('98922', JSON_OBJECT('contentSnapshotVersion', 1, "
    "'templatePresentation', JSON_OBJECT('validationMethod', 7)))), 'RUNNING', 1, NOW(), NOW()), "
    "(98952, 98952, 98912, 1, JSON_OBJECT('nodeAnswers', JSON_OBJECT('98922', JSON_OBJECT('validationMethod', 7))), 'FINISHED', 1, "
    "NOW(), NOW())",
]
# #852 口径（AnswerableStopRule + PureContentExploreService）：
#   纯内容自由探索 98961（product_type 2、无 complete_rule_json、唯一章节不招募 / TRAFFIC 档（列缺省 PERK 即非纯内容）/ 无报价、必选章有玩法站、
#   无商家站）上的传感器站 98981 判 NEVER，且其进行中个人局 98944 计入 running_personal_runs；
#   再给同一玩法加一个已过审的商家站 98982 → 不再是纯内容，98981 改判 IN_STORE_TICKET、98944 不再计入。
SENSOR_PROBE_PURE = [
    "INSERT INTO cms_topic(id, name, member_id, status, user_status, del_flag, is_template, is_draft, product_type, "
    "published_config_version, complete_rule_json) VALUES (98961, 'rehearsal-title-pure', 100000, 1, 1, 0, 0, 0, 2, 1, NULL)",
    "INSERT INTO cms_topic_chapter(id, topic_id, sort_id, recruit_enabled, terms_mode, required, blocks) "
    "VALUES (98971, 98961, 1, 0, 'TRAFFIC', 1, '[]')",
    "INSERT INTO cms_topic_node(id, topic_id, chapter_id, name, sort_id, template_id, status) VALUES "
    "(98981, 98961, 98971, 'rehearsal-title-n9', 1, 98901, 1)",
    "INSERT INTO topic_route_session(id, activity_id, topic_id, member_id, config_version, config_snapshot_json, state_json, "
    "status, seed, create_time, update_time) VALUES (98944, 0, 98961, 98801, 1, JSON_OBJECT('nodeAnswers', JSON_OBJECT('98981', "
    "JSON_OBJECT('validationMethod', 7, 'sensorType', 'still'))), '{}', 0, 1, NOW(3), NOW(3))",
]
SENSOR_PROBE_SHOP = [
    "INSERT INTO cms_topic_node(id, topic_id, chapter_id, name, sort_id, template_id, status, merchant_member_id, node_audit_status) "
    "VALUES (98982, 98961, 98971, 'rehearsal-title-n10', 2, 98905, 1, 98801, 1)",
]
#   组队任务玩法 98962（发布快照，themeConfig.gameplayRuntime.runtimeScope = TEAM，任务指向 98983）：98983 判 TEAM_TASK，
#   没有任务指向的 98984 判 NEVER；进行中团队局 98953 只含 98983（不计），98954 含 98984（计入）。
TEAM_RUNTIME = ("JSON_OBJECT('gameplayRuntime', JSON_OBJECT('runtimeScope', 'TEAM', 'quests', "
                "JSON_ARRAY(JSON_OBJECT('nodeId', 98983, 'actKey', 'a1'))))")
SENSOR_PROBE_TEAM = [
    "INSERT INTO cms_topic(id, name, member_id, status, user_status, del_flag, is_template, is_draft, product_type, "
    "published_config_version, published_route_graph_json) VALUES (98962, 'rehearsal-title-team', 100000, 1, 1, 0, 0, 0, 1, 1, "
    "JSON_OBJECT('runtimeSnapshotVersion', 1, 'themeConfig', " + TEAM_RUNTIME + ", 'nodeAnswers', JSON_OBJECT("
    "'98983', JSON_OBJECT('validationMethod', 7, 'sensorType', 'still'), "
    "'98984', JSON_OBJECT('validationMethod', 7, 'sensorType', 'steps'))))",
    "INSERT INTO cms_topic_node(id, topic_id, name, sort_id, template_id, status) VALUES "
    "(98983, 98962, 'rehearsal-title-n11', 1, 98905, 1), (98984, 98962, 'rehearsal-title-n12', 2, 98905, 1)",
    "INSERT INTO game_session(id, activity_id, topic_id, club_id, module_config_snapshot_json, status, prepared_by, create_time, "
    "update_time) VALUES "
    "(98953, 98953, 98962, 1, JSON_OBJECT('themeConfig', " + TEAM_RUNTIME + ", 'nodeAnswers', JSON_OBJECT('98983', "
    "JSON_OBJECT('validationMethod', 7))), 'RUNNING', 1, NOW(), NOW()), "
    "(98954, 98954, 98962, 1, JSON_OBJECT('themeConfig', " + TEAM_RUNTIME + ", 'nodeAnswers', JSON_OBJECT('98984', "
    "JSON_OBJECT('validationMethod', 7))), 'RUNNING', 1, NOW(), NOW())",
]
# 再加 202 个实时模板站点（同一公开玩法 98919），证明列表每类最多 200 行、第 201 行写出还剩几行。
SENSOR_PROBE_MANY = [
    "INSERT INTO cms_topic(id, name, member_id, status, user_status, del_flag, is_template, is_draft, product_type, "
    "published_config_version) VALUES (98919, 'rehearsal-title-many', 100000, 1, 1, 0, 0, 0, 1, 1)",
    "INSERT INTO cms_topic_node(id, topic_id, name, sort_id, template_id, status) VALUES " + ", ".join(
        "(%d, 98919, 'rehearsal-title-m', %d, 98902, 1)" % (99000 + i, i) for i in range(202)),
]
# b11：后续脚本 migration_20261219_im_dm_gate_group_extras.sql 的两张表（master 50b02d44 上的建表语句原样）与测试库上见过的旧形。
IM_NEW_TABLES = {
    "im_message_revision": """CREATE TABLE IF NOT EXISTS `im_message_revision` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `message_id` BIGINT NOT NULL,
  `conversation_id` BIGINT NOT NULL,
  `actor_member_id` BIGINT NOT NULL,
  `action` VARCHAR(16) NOT NULL COMMENT 'EDIT / RECALL',
  `actor_role` VARCHAR(16) NOT NULL COMMENT 'SENDER / ADMIN',
  `previous_content` VARCHAR(2000) NULL,
  `previous_extra_json` VARCHAR(1000) NULL,
  `new_content` VARCHAR(2000) NULL,
  `create_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_im_message_revision_message` (`message_id`, `id`),
  KEY `idx_im_message_revision_conversation` (`conversation_id`, `id`),
  CONSTRAINT `chk_im_message_revision_action` CHECK (`action` IN ('EDIT', 'RECALL')),
  CONSTRAINT `chk_im_message_revision_role` CHECK (`actor_role` IN ('SENDER', 'ADMIN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='IM 消息编辑/撤回审计'""",
    "im_message_pin": """CREATE TABLE IF NOT EXISTS `im_message_pin` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `conversation_id` BIGINT NOT NULL,
  `message_id` BIGINT NOT NULL,
  `pinned_by` BIGINT NOT NULL,
  `create_time` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_im_message_pin` (`conversation_id`, `message_id`),
  KEY `idx_im_message_pin_conversation` (`conversation_id`, `create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='IM 群置顶消息'""",
}
IM_OLD_TABLES = {
    "im_message_revision": "CREATE TABLE im_message_revision (id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, "
                           "message_id BIGINT NOT NULL, revision_no INT NOT NULL, content VARCHAR(2000) NULL, "
                           "check_status TINYINT NOT NULL DEFAULT 0, editor_id BIGINT NOT NULL, create_time DATETIME NOT NULL)",
    # 旧 im_message_pin 有新表的全部列，另多一列没有默认值的 NOT NULL sort_no：新脚本写不进新行。
    "im_message_pin": "CREATE TABLE im_message_pin (id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, conversation_id BIGINT NOT NULL, "
                      "message_id BIGINT NOT NULL, sort_no INT NOT NULL, pinned_by BIGINT NOT NULL, create_time DATETIME NOT NULL)",
}
IM_SCRIPT_COLUMNS = {
    "im_message_revision": "id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,"
                           "previous_extra_json,new_content,create_time",
    "im_message_pin": "id,conversation_id,message_id,pinned_by,create_time",
}

# 合成库上 (b) 段问题的期望答案（按问题首列名定位）；只核对计数与状态，日期只核对非空。
EXPECTED_QUESTIONS = {
    "communityPostMaintenanceTask": {"ok_runs_7d": 1, "failed_runs_7d": 1},
    "active_but_ended": {"active_but_ended": 1},
    "dataRetentionCleanupTask": {"npc_chat_older_than_90d": 1, "ai_log_older_than_180d": 1},
}

RELEASE_TEMPLATE_OF = ("(SELECT MIN(t2.id) AS id FROM cms_member_template t2 JOIN cms_topic_node n ON n.template_id = t2.id "
                       "WHERE n.topic_id = %d AND JSON_EXTRACT(t2.advanced_config_json, '$.photoCheck') IS NOT NULL)")

# 发布集负控（第二遍之后按序累积执行；每条都必须让本包预检判出对应状态）。
RELEASE_NEGATIVE_CONTROLS = [
    ("20261126_club_post_hide_lane", "ALTER TABLE club_post MODIFY hide_lane VARCHAR(8) NULL", "CONFLICT"),
    ("20261126_club_post_hide_lane", "ALTER TABLE club_post DROP COLUMN hide_lane", "NEEDED"),
    ("20261201_whole_yuan_prices", "UPDATE marketing_product SET cash_price = 49.90 WHERE id = 98701", "PARTIAL"),
    ("20261201_whole_yuan_prices", "UPDATE cms_topic SET self_play_price = 29.90 WHERE id = 9913001", "NEEDED"),
    ("20261127_prefab_life_worldclass", "UPDATE cms_member_template SET hint2 = NULL WHERE id = 98615", "PARTIAL"),
    ("20261127_prefab_life_worldclass", "UPDATE cms_topic SET name = '预制人生' WHERE id = 990059", "NEEDED"),
    ("20261127_prefab_life_worldclass", "UPDATE cms_topic_node SET sort_id = 6 WHERE id = 98605", "BLOCKED_PREREQ"),
    # 12-22 新增：每个会执行的发布迁移至少一条。圣诞链按「后一步先测」排列，避免前一条负控把后一项提前判红。
    ("20261202_promo_code", "DELETE FROM sys_menu WHERE perms = 'business:promoCode:query'", "CONFLICT"),
    ("20261203_support_ticket", "ALTER TABLE cms_support_ticket DROP COLUMN source_ip", "CONFLICT"),
    ("20261213_newcomer_promo_code", "ALTER TABLE cms_promo_code DROP INDEX uk_cms_promo_code_assigned", "PARTIAL"),
    ("20261217_member_hero_bg", "ALTER TABLE ums_member MODIFY hero_bg VARCHAR(255) NULL", "CONFLICT"),
    ("20261218_xmas_sh_area", "UPDATE cms_topic_node SET update_by = 'xmas_sh_route_20261216' WHERE id = 9920023", "CONFLICT"),
    ("20261216_xmas_shanghai_route", "UPDATE cms_topic_node SET update_by = 'admin' WHERE id = 9920024", "CONFLICT"),
    ("20261217_xmas_sh_ch1_nocoord", "UPDATE cms_topic_node SET update_by = 'xmas_sh_route_20261216', longitude = '121.400000', "
     "latitude = '31.200000' WHERE id = 9920021", "BLOCKED_PREREQ"),
    ("20261218_xmas_carol_replay", "UPDATE cms_topic SET theme_runtime_config_json = JSON_REMOVE(theme_runtime_config_json, "
     "'$.replayEnabled') WHERE id = 9920101", "PARTIAL"),
    ("20261218_xmas_next_tree_text", "UPDATE cms_member_template m JOIN (SELECT MIN(id) AS id FROM cms_member_template "
     "WHERE feedback_text = '收好啦。下一棵树在前面，故事也在前面。') x ON x.id = m.id "
     "SET m.feedback_text = '收好啦。下一站在前面，故事也在前面。'", "PARTIAL"),
    ("20261218_xmas_final_stop_feedback", "UPDATE cms_member_template SET feedback_text = '拍好了？真好看。我们接着走，故事接着讲。' "
     "WHERE id = 9920143", "PARTIAL"),
    ("20261218_xmas_areas", "UPDATE cms_topic_node SET update_by = NULL WHERE id = 9920121", "CONFLICT"),
    ("20261218_xmas_photo_fallback_pass", "UPDATE cms_member_template t JOIN " + RELEASE_TEMPLATE_OF % 9920201 +
     " x ON x.id = t.id SET t.advanced_config_json = JSON_SET(t.advanced_config_json, '$.photoCheck.fallback', 'retake')", "PARTIAL"),
    ("20261218_xmas_photo_plain_ai", "UPDATE cms_member_template t JOIN " + RELEASE_TEMPLATE_OF % 9920301 +
     " x ON x.id = t.id SET t.advanced_config_json = JSON_SET(t.advanced_config_json, '$.photoCheck.mode', 'CARD')", "PARTIAL"),
    ("20261218_xmas_photo_requirement_short", "UPDATE cms_member_template t JOIN " + RELEASE_TEMPLATE_OF % 9920401 +
     " x ON x.id = t.id SET t.advanced_config_json = JSON_SET(t.advanced_config_json, '$.photoCheck.requirement', "
     "'照片里必须拍到一棵圣诞树(真树或商场、街边装饰的圣诞树都算),须是现场实拍;只有彩灯、橱窗而没有圣诞树,或屏幕翻拍、截图、网图,都不算')",
     "PARTIAL"),
    ("20261218_xmas_station_photo_ai", "UPDATE cms_member_template t JOIN " + RELEASE_TEMPLATE_OF % 9920501 +
     " x ON x.id = t.id SET t.advanced_config_json = JSON_SET(t.advanced_config_json, '$.photoCheck.mode', 'RECORD')", "PARTIAL"),
    ("20261218_xmas_station_photo_text", "UPDATE cms_member_template t JOIN " + RELEASE_TEMPLATE_OF % 9920601 +
     " x ON x.id = t.id SET t.photo_require_desc = '画面里有圣诞树，或者圣诞的氛围：灯、装饰、橱窗都算'", "PARTIAL"),
    ("20261218_xmas_sh_yuyuan", "DELETE FROM cms_topic_node WHERE topic_id = 9921601 ORDER BY id LIMIT 1", "CONFLICT"),
    ("20261218_xmas_draw_xhs", "UPDATE cms_topic SET subtitle = '北京 · 三里屯一带 · 自己找 3 棵树' WHERE id = 9920801", "PARTIAL"),
    ("20261218_xmas_city_ticket", "UPDATE cms_topic SET description = 'rehearsal' WHERE id = 9920201", "PARTIAL"),
    ("20261218_xmas_short_subtitle", "UPDATE cms_topic SET subtitle = '上海 · 静安寺 / 愚园路 · 开局选一带' WHERE id = 9920001", "NEEDED"),
    ("20261219_apple_token", "DELETE FROM sys_config WHERE config_key = 'apple.login.nonce.mode'", "PARTIAL"),
    ("20261219_club_loop_calendar", "ALTER TABLE club_calendar_feed DROP INDEX uk_club_calendar_feed_scope", "CONFLICT"),
    ("20261219_club_loop_rsvp", "DROP TABLE club_event_photo", "PARTIAL"),
    ("20261219_platform_diagnostics", "DELETE FROM sys_config WHERE config_key = 'feature.flag.appDiagnostics'", "PARTIAL"),
    ("20261219_support_tickets", "INSERT INTO sys_config(config_name, config_key, config_value, config_type) "
     "VALUES ('dup', 'feature.flag.supportTickets', 'false', 'N')", "CONFLICT"),
    ("20261222_account_media_erasure_job_post_deploy",
     "INSERT INTO sys_job(job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status) "
     "VALUES ('dup', 'DEFAULT', 'accountMediaErasureTask.run()', '0 0 * * * ?', '3', '1', '1')", "CONFLICT"),
    ("20261222_account_media_erasure", "DELETE FROM sys_config WHERE config_key = 'account.media.erasure.enabled'", "PARTIAL"),
    ("20261222_apple_pass", "ALTER TABLE platform_pass_order DROP CHECK ck_platform_pass_order_price, "
     "ADD CONSTRAINT ck_platform_pass_order_price CHECK (price_fen > 0)", "PARTIAL"),
    ("20261222_apple_pass_notification_shape", "ALTER TABLE platform_pass_apple_notification DROP COLUMN outcome", "NEEDED"),
    ("20261222_apple_pass_notification_shape", "CREATE TABLE platform_pass_apple_notification_r6a (notification_uuid CHAR(36))", "CONFLICT"),
    ("20261222_member_age_band", "ALTER TABLE ums_member DROP COLUMN adult_from", "PARTIAL"),
    ("20261222_member_login_password", "ALTER TABLE member_login_password MODIFY password_hash VARBINARY(32) NOT NULL", "CONFLICT"),
    ("20261222_read_path_indexes", "ALTER TABLE oms_order DROP INDEX idx_oms_order_sn", "PARTIAL"),
    ("20261222_read_path_indexes", "ALTER TABLE oms_order ADD INDEX idx_oms_order_sn (id)", "CONFLICT"),
    ("content_i18n_20261209", "CREATE TABLE cms_preset_route (id BIGINT PRIMARY KEY)", "DO_NOT_RUN"),
    ("content_i18n_preset_tables_20261222", "ALTER TABLE preset_theme_style DROP COLUMN i18n", "PARTIAL"),
    ("20261222_k1_club_directory_roster_indexes", "ALTER TABLE club DROP INDEX idx_club_directory", "CONFLICT"),
    ("20261219_club_loop_checkin", "DELETE FROM growth_badge WHERE badge_code = 'CLUB_LEADER_GOLD'", "PARTIAL"),
    ("20261210_external_game", "INSERT INTO sys_menu(menu_name, parent_id, order_num, menu_type, visible, status, perms) "
     "VALUES ('dup', 0, 99, 'F', '0', '0', 'business:externalGame:review')", "CONFLICT"),
    ("20261222_account_link", "ALTER TABLE ums_member DROP INDEX idx_ums_member_phone", "PARTIAL"),
    ("xmas_tree_line_20261214", "ALTER TABLE xmas_tree_line DROP INDEX uk_xmas_tree_line_run_stop", "CONFLICT"),
    # 12-22 第一次刷新（合入 #440 / #469）
    ("20261222_analytics_opt_out", "ALTER TABLE member_analytics_preference DROP COLUMN changed_at", "CONFLICT"),
    ("20261222_analytics_opt_out", "DROP TABLE member_analytics_preference", "NEEDED"),
    ("20261219_usage_records", "INSERT INTO sys_config(config_name, config_key, config_value, config_type) "
     "VALUES ('dup', 'feature.flag.usageRecords', 'false', 'N')", "CONFLICT"),
    ("20261219_usage_records", "DELETE FROM sys_config WHERE config_key = 'feature.flag.usageRecords'", "NEEDED"),
    # 12-26 第二次刷新（合入一起玩、俱乐部 / 订单时区、徽章回执、IM 私信闸与群扩展）
    ("20261222_club_event_timezone", "ALTER TABLE cms_activity MODIFY timezone VARCHAR(32) NULL", "CONFLICT"),
    ("20261226_registration_timezone", "ALTER TABLE cms_registration DROP COLUMN timezone", "NEEDED"),
    ("20261222_play_open_team", "ALTER TABLE play_crew_open DROP INDEX idx_play_crew_open_list", "CONFLICT"),
    ("20261222_play_invite", "ALTER TABLE play_invite DROP INDEX idx_play_invite_receiver", "CONFLICT"),
    ("20261222_play_crew", "DELETE FROM sys_config WHERE config_key = 'feature.flag.playTogether'", "PARTIAL"),
    ("20261222_play_presence_choice", "DROP TABLE play_presence_choice", "NEEDED"),
    ("20261222_play_crew", "ALTER TABLE play_crew DROP INDEX uk_play_crew_join", "CONFLICT"),
    ("20261226_club_badge_request_receipt", "ALTER TABLE club_badge_request_receipt DROP INDEX uk_club_badge_request, "
     "ADD UNIQUE KEY uk_club_badge_request (request_id)", "CONFLICT"),
    ("20261219_im_dm_gate_group_extras", "ALTER TABLE im_message DROP INDEX idx_im_message_conv_sender", "PARTIAL"),
    ("20261219_im_dm_gate_group_extras", "ALTER TABLE im_message_pin ADD COLUMN sort_no INT NOT NULL", "CONFLICT"),
]

# 基线阶段负控（10-29 包；对应迁移已随 fa8a9d00 落在基线里）：用 10-29 预检判。
# 每条在 scratch 库上制造一个「同名但定义不同 / 前置不唯一」的状态，预检必须判出对应状态。
NEGATIVE_CONTROLS = [
    ("20261023_points_value_config_seed",
     "INSERT INTO sys_config(config_name, config_key, config_value, config_type) "
     "VALUES ('duplicate-points', 'points.deduct.rate_yuan_per_point', '0.03', 'N')", "CONFLICT"),
    ("audit_problem_20261022", "ALTER TABLE audit_problem ADD COLUMN rehearsal_bogus INT NULL", "CONFLICT"),
    ("member_profile_version_20261022",
     "ALTER TABLE ums_member_profile_version MODIFY changed_fields VARCHAR(64) NOT NULL DEFAULT ''", "CONFLICT"),
    ("20261022_merchant_desk_switch_seed",
     "INSERT INTO sys_config(config_name, config_key, config_value, config_type) "
     "VALUES ('dup', 'merchant.desk.f4.enabled', 'false', 'N')", "CONFLICT"),
    ("orient_session_lifecycle_20261022",
     "ALTER TABLE topic_route_session MODIFY COLUMN status INT NOT NULL DEFAULT 0", "CONFLICT"),
    ("club_welcome_note_20261022",
     "ALTER TABLE club MODIFY welcome_note VARCHAR(64) NULL", "CONFLICT"),
    ("club_welcome_note_20261022",
     "ALTER TABLE club DROP COLUMN welcome_note", "NEEDED"),
    ("merchant_category_ids_20261022",
     "ALTER TABLE mms_merchant MODIFY category_ids VARCHAR(64) NULL", "CONFLICT"),
    ("merchant_wechat_qrcode_20261022",
     "ALTER TABLE mms_merchant MODIFY wechat_qrcode VARCHAR(64) NULL", "CONFLICT"),
    ("20261023_creative_square_like_unique",
     "ALTER TABLE ums_creative_square_like DROP INDEX uk_square_like_member_data", "NEEDED"),
    ("20261023_creative_square_like_unique",
     "INSERT INTO ums_creative_square_like(member_id,data_id,like_type) VALUES (9801,9801,2)", "CONFLICT"),
    ("20261013_admin_role_page_grants",
     "DELETE rm FROM sys_role_menu rm JOIN sys_role r ON r.role_id = rm.role_id JOIN sys_menu m ON m.menu_id = rm.menu_id "
     "WHERE r.role_key = 'cy_auditor' AND m.menu_type = 'C'", "NEEDED"),
    ("20261016_admin_role_payee_separation_forward",
     "INSERT INTO sys_role_menu(role_id, menu_id) SELECT r.role_id, m.menu_id FROM sys_role r JOIN sys_menu m "
     "WHERE r.role_key = 'cy_finance' AND m.perms = 'business:clubpayee:payout'", "NEEDED"),
    ("20261016_admin_role_payee_separation_forward",
     "INSERT INTO sys_menu(menu_name, parent_id, order_num, menu_type, visible, status, perms) "
     "SELECT 'dup', parent_id, 99, 'F', '0', '0', perms FROM sys_menu WHERE perms = 'business:clubpayee:verify'",
     "BLOCKED_PREREQ"),
    ("20261023_wx_pay_order_intent", "ALTER TABLE wx_pay_order_intent ADD COLUMN rehearsal_bogus INT NULL", "CONFLICT"),
    ("20261024_cash_withdraw_transfer_intent",
     "ALTER TABLE member_cash_withdraw_transfer_intent DROP INDEX uk_cash_transfer_batch", "CONFLICT"),
    ("20261028_official_broadcast_protocol_union", "DROP TABLE official_broadcast_creation", "PARTIAL"),
    ("20261024_wx_success_fact_business_index",
     "ALTER TABLE wx_verified_payment_fact DROP INDEX ix_wx_fact_business", "NEEDED"),
    ("20261023_cash_withdraw_fund_fact", "DROP TRIGGER cash_fund_fact_no_delete", "PARTIAL"),
    ("20261023_advanced_command_fingerprint",
     "ALTER TABLE play_attempt_log MODIFY request_fingerprint CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL",
     "CONFLICT"),
    ("20261023_g_wp08_delivery_jobs_paused",
     "INSERT INTO sys_job(job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status) "
     "VALUES ('dup', 'DEFAULT', 'roamRewardDeliveryTask.run()', '0 0/10 * * * ?', '3', '1', '1')", "CONFLICT"),
    ("20261024_official_roam_challenges", "ALTER TABLE roam_poi MODIFY badge_code VARCHAR(40) NULL", "CONFLICT"),
    ("20261024_community_open_flags",
     "INSERT INTO sys_config(config_name, config_key, config_value, config_type) "
     "VALUES ('dup', 'feature.flag.communityPostWrite', 'false', 'N')", "CONFLICT"),
    ("20261026_user_invoice_menu", "UPDATE sys_menu SET menu_type = 'C' WHERE perms = 'business:userInvoice:reconcile'",
     "CONFLICT"),
    ("20261027_orient_scoring_menu_grants",
     "INSERT INTO sys_role_menu(role_id, menu_id) SELECT r.role_id, m.menu_id FROM sys_role r JOIN sys_menu m "
     "WHERE r.role_key = 'cy_finance' AND r.del_flag = '0' AND m.perms = 'business:orientScoring:review'", "CONFLICT"),
    ("w8_refund_fulfillment_recovery_20261026",
     "ALTER TABLE refund_application DROP INDEX idx_refund_fulfillment_recovery", "PARTIAL"),
]


def reconstructed_baseline(pack):
    """生产参考基线（Merge #452）的迁移清单：由现存锚点提交 + 冻结差集重建，不需要已丢失的旧历史。

    迁仓后 19408d49（基线）与 98bb65b1（包源提交）都不在本仓历史里。锚点 fa8a9d00 是旧仓公开快照的导入提交，
    其迁移 = 基线迁移 ∪ 包内 ADDED ∪ 包源提交之后新增的迁移（只增规则下不删不改）。
    计数恒等式（锚点数 − 包源数 = 包源后新增数；基线数 = 包源数 − 包内 ADDED 数）把差集钉死：
    漏列或多列任何一项都会 fail-closed。MODIFIED 项按包内 baseSha256 还原基线内容。
    """
    baseline = pack["baseline"]
    r = baseline["reconstruction"]
    anchor = resolve_commit(REPO, r["anchorCommit"])
    if anchor != r["anchorCommit"]:
        raise SystemExit("重建锚点必须写完整提交 SHA：%s" % r["anchorCommit"])
    at_anchor = {m["path"]: m for m in migrations_at(REPO, anchor)}
    if len(at_anchor) != r["anchorMigrationCount"]:
        raise SystemExit("锚点迁移数 %d ≠ 声明 %d" % (len(at_anchor), r["anchorMigrationCount"]))
    pack_paths = {m["path"] for m in pack["migrations"]}
    added = {m["path"] for m in pack["migrations"] if m["change"] == "ADDED"}
    modified = {m["path"]: m["baseSha256"] for m in pack["migrations"] if m["change"] == "MODIFIED"}
    if set(m["change"] for m in pack["migrations"]) - {"ADDED", "MODIFIED"}:
        raise SystemExit("发布包只允许 ADDED / MODIFIED 项")
    late = {}
    for item in r["addedAfterPackSource"]:
        current = at_anchor.get(item["path"])
        if (item["path"] in late or item["path"] in pack_paths or current is None
                or current["sha256"] != item["sha256"] or current["migrationId"] != item["migrationId"]):
            raise SystemExit("包源后新增项与锚点不符或与发布包重叠：%s" % item["path"])
        late[item["path"]] = item
    if len(late) != r["anchorMigrationCount"] - r["packSourceMigrationCount"]:
        raise SystemExit("包源后新增 %d 项 ≠ 锚点数 − 包源数 = %d（只增规则下必须逐项列全）"
                         % (len(late), r["anchorMigrationCount"] - r["packSourceMigrationCount"]))
    missing = sorted((added | set(modified)) - set(at_anchor))
    if missing:
        raise SystemExit("发布包迁移不在锚点中：%s" % missing)
    base = []
    for path, item in at_anchor.items():
        if path in added or path in late:
            continue
        base.append({**item, "sha256": modified.get(path, item["sha256"])})
    if len(base) != r["packSourceMigrationCount"] - len(added):
        raise SystemExit("重建基线 %d 项 ≠ 包源数 − 包内 ADDED 数 = %d"
                         % (len(base), r["packSourceMigrationCount"] - len(added)))
    return base


def baseline_plan(pack, previous, migrations, release_ids):
    """生产基线（pack.baseline.commit）上的全部迁移，分成合成行之前 / 之后两段，都按台账序。

    stage_a：10-29 包参考基线（重建清单）的快照后迁移；之后写 10-29 合成行，与 10-29 演练相同。
    stage_b：10-29 包全部迁移（含 base 快照已覆盖的 MODIFIED 项，与 10-29 演练一样显式执行）+ 其后 22 项。
    三段（重建清单、10-29 包、其后 22 项）必须恰好拼成基线提交上的全部迁移，否则 fail-closed。
    """
    from scripts.e2e import build_schema as bs
    r = previous["baseline"]["reconstruction"]
    if r["anchorCommit"] != pack["baseline"]["commit"]:
        raise SystemExit("10-29 包的重建锚点 %s 不是本包生产基线 %s" % (r["anchorCommit"], pack["baseline"]["commit"]))
    at_base = {m["path"] for m in migrations_at(REPO, pack["baseline"]["commit"])}
    if len(at_base) != pack["baseline"]["baselineMigrationCount"]:
        raise SystemExit("基线迁移数 %d ≠ 声明 %d" % (len(at_base), pack["baseline"]["baselineMigrationCount"]))
    phases = pack["baseline"]["phases"]
    if len(previous["migrations"]) != phases["historicalPackMigrationCount"] or \
            len(r["addedAfterPackSource"]) != phases["addedAfterHistoricalPack"]:
        raise SystemExit("10-29 包项数 / 其后新增项数与本包声明不符")
    recon = {m["path"] for m in reconstructed_baseline(previous)}
    prev_ids = {m["migrationId"] for m in previous["migrations"]}
    prev_paths = {m["path"] for m in previous["migrations"]}
    late = {m["path"] for m in r["addedAfterPackSource"]}
    if recon | prev_paths | late != at_base or late & (recon | prev_paths):
        raise SystemExit("重建基线 ∪ 10-29 包 ∪ 其后新增 ≠ 基线提交上的迁移")
    release = set(release_ids)
    if any(m["path"] in at_base for m in migrations if m["migrationId"] in release):
        raise SystemExit("发布集迁移已在生产基线里")
    replaced = [m for m in previous["migrations"] if m["migrationId"] in REPLACED_UNAPPLIED]
    if {m["migrationId"] for m in replaced} != set(REPLACED_UNAPPLIED) or \
            any(replaced_action(m) != "SKIP_REPLACED" for m in replaced):
        raise SystemExit("10-29 包的 REPLACED_UNAPPLIED 声明与脚本不一致")
    stage_b = [m for m in migrations
               if (m["migrationId"] in prev_ids or m["path"] in late) and m["migrationId"] not in REPLACED_UNAPPLIED]
    b_ids = {m["migrationId"] for m in stage_b}
    stage_a = [m for m in bs.migrations_after_baseline(migrations)
               if m["migrationId"] not in b_ids | release | set(REPLACED_UNAPPLIED)]
    stray = [m["path"] for m in stage_a if m["path"] not in recon]
    if stray:
        raise SystemExit("合成行之前的基线段含不在 10-29 参考基线里的迁移：%s" % stray)
    backward = [(m["migrationId"], d) for m in stage_a for d in m["dependsOn"] if d in b_ids]
    if backward:
        raise SystemExit("合成行之前的迁移依赖之后段：%s" % backward)
    if len(stage_b) + len(replaced) != len(prev_ids) + len(late):
        raise SystemExit("基线后段 %d 项 + 已替代 %d 项 ≠ 10-29 包 %d 项 + 其后 %d 项"
                         % (len(stage_b), len(replaced), len(prev_ids), len(late)))
    return {"stageA": stage_a, "stageB": stage_b, "strict": prev_ids - set(REPLACED_UNAPPLIED),
            "replaced": [m["migrationId"] for m in replaced]}


def pinned_history_paths():
    """必须钉住的历史文件：10-29 包（基线阶段仍用它的预检）与被本包取代的 12-01 包的四个文件。"""
    return [PREVIOUS_PACK_JSON, PREVIOUS_PRECHECK_SQL] + [SUPERSEDED_PACK_DIR / name for name in SUPERSEDED_PACK_FILES]


def verify_previous_pack(pack):
    """10-29 与 12-01 包是冻结的历史记录：文件字节都钉在本包里，被改动即 fail-closed。"""
    pinned = pack["baseline"]["phases"]["historicalPackSha256"]
    required = {path.relative_to(REPO).as_posix() for path in pinned_history_paths()}
    if set(pinned) != required:
        raise SystemExit("历史包钉住清单不完整或多余：缺 %s 多 %s" % (sorted(required - set(pinned)), sorted(set(pinned) - required)))
    for path in pinned_history_paths():
        name = path.relative_to(REPO).as_posix()
        if hashlib.sha256(path.read_bytes()).hexdigest() != pinned.get(name):
            raise SystemExit("历史包文件被改动或未钉住：%s" % name)


def baseline_seed_parts(pack):
    """生产形态的圣诞种子分片：按 pack.baselineSeeds 钉住的提交逐份取出，并核对份数与每份 SHA-256。

    这些分片不是迁移（台账 AUXILIARY_NOT_EXECUTED），生产在 12-10 前后手工执行过；HEAD 上的分片已按之后的
    圣诞迁移重新生成，不能代表执行这些迁移之前的状态，所以钉在 12-16 迁移之前的最后一个版本。
    """
    seed = pack["baselineSeeds"]["xmas"]
    commit = resolve_commit(REPO, seed["commit"])
    if commit != seed["commit"]:
        raise SystemExit("圣诞种子提交必须写完整 SHA：%s" % seed["commit"])
    names = subprocess.run(["git", "ls-tree", "--name-only", commit, seed["path"] + "/"], cwd=REPO,
                           capture_output=True, text=True, check=True).stdout.split()
    names = sorted(n for n in names if n.endswith(".sql"))
    if [pathlib.PurePosixPath(n).name for n in names] != sorted(seed["partSha256"]):
        raise SystemExit("圣诞种子分片与钉住清单不符")
    parts = []
    for name in names:
        data = subprocess.run(["git", "show", "%s:%s" % (commit, name)], cwd=REPO, capture_output=True, check=True).stdout
        if hashlib.sha256(data).hexdigest() != seed["partSha256"][pathlib.PurePosixPath(name).name]:
            raise SystemExit("圣诞种子分片内容与钉住 SHA-256 不符：%s" % name)
        parts.append((pathlib.PurePosixPath(name).name, data))
    return parts


JOB_BEAN_ANNOTATION = re.compile(
    r'@(?:Component|Service)\s*(?:\(\s*(?:value\s*=\s*)?"([^"]+)"\s*\))?\s*(?:@[\w.]+(?:\([^)]*\))?\s*)*'
    r'(?:public\s+)?(?:final\s+)?class\s+(\w+)')


def job_beans(commit):
    """构建里可作 sys_job invoke_target 的任务 bean 名（以 Task 结尾的 @Component/@Service），按名排序。"""
    files = subprocess.run(["git", "ls-tree", "-r", "--name-only", commit], cwd=REPO, capture_output=True,
                           text=True, check=True).stdout.split()
    files = [f for f in files if f.endswith(".java") and "/src/main/java/" in f]
    blob = subprocess.run(["git", "cat-file", "--batch"], cwd=REPO, capture_output=True, check=True,
                          input="".join("%s:%s\n" % (commit, f) for f in files).encode()).stdout
    names, offset = set(), 0
    while offset < len(blob):
        newline = blob.index(b"\n", offset)
        size = int(blob[offset:newline].split()[2])
        body = blob[newline + 1:newline + 1 + size].decode("utf-8", "replace")
        offset = newline + 1 + size + 1
        for match in JOB_BEAN_ANNOTATION.finditer(body):
            name = match.group(1) or match.group(2)[0].lower() + match.group(2)[1:]
            if name.endswith("Task"):
                names.add(name)
    return sorted(names)


BEAN_BLOCKS = {"new": ("-- BEGIN GENERATED NEW BUILD JOB BEANS", "-- END GENERATED NEW BUILD JOB BEANS"),
               "old": ("-- BEGIN GENERATED OLD BUILD JOB BEANS", "-- END GENERATED OLD BUILD JOB BEANS")}


def render_bean_block(names):
    return "\nUNION ALL ".join("SELECT '%s' AS bean" % n if i == 0 else "SELECT '%s'" % n for i, n in enumerate(names))


def precheck_beans(text):
    """从预检文本读回两段生成的 bean 清单。"""
    out = {}
    for key, (begin, end) in BEAN_BLOCKS.items():
        if text.count(begin) != 1 or text.count(end) != 1:
            raise ValueError("missing/duplicate job bean markers: %s" % key)
        out[key] = re.findall(r"SELECT '([A-Za-z0-9_]+)'", text.split(begin)[1].split(end)[0])
    return out


def with_bean_blocks(text, new_names, old_names):
    for key, names in (("new", new_names), ("old", old_names)):
        begin, end = BEAN_BLOCKS[key]
        before, rest = text.split(begin)
        _, after = rest.split(end)
        text = before + begin + "\n" + render_bean_block(names) + "\n" + end + after
    return text


def release_set(pack, source="HEAD"):
    head = subprocess.run(["git", "rev-parse", "--verify", source + "^{commit}"], cwd=REPO, capture_output=True,
                          text=True, check=True).stdout.strip()
    baseline = pack["baseline"]
    if "reconstruction" in baseline:
        diff = migration_diff_from_inventory(REPO, baseline["commit"], reconstructed_baseline(pack), head)
    else:
        diff = migration_diff(REPO, baseline["commit"], head)
    deleted = [c["path"] for c in diff["changes"] if c["change"] == "DELETED"]
    if deleted:
        raise SystemExit("基线之后有迁移被删除，违反只增规则：%s" % deleted)
    items = sorted(diff["changes"], key=lambda c: c["order"])
    return diff, [{k: c[k] for k in ("migrationId", "path", "sha256", "baseSha256", "change", "order", "dependsOn")}
                  for c in items]


EXECUTION_ROUNDS = ("A_PRE_DEPLOY_REQUIRED", "B_PRE_DEPLOY", "C_OWNER_GATED_DATA", "D_POST_DEPLOY")
# 新代码上线发生在 C 与 D 之间；D 只放 POST_DEPLOY 项（sys_job 行：旧 jar 没有这个 bean 时全部定时任务停摆）。
DEPLOY_BETWEEN = ("C_OWNER_GATED_DATA", "D_POST_DEPLOY")


def execution_rounds(items):
    """Owner order: PRE_DEPLOY_REQUIRED (plus in-set prerequisites) first, other pre-deploy next, data, then
    (after the new code is up) POST_DEPLOY. DO_NOT_RUN items are never scheduled.

    Each round keeps step order; the result must respect every declared in-set dependency, never depend on a
    DO_NOT_RUN item, and keep every runImmediatelyAfter pair adjacent.
    """
    by_id = {m["migrationId"]: m for m in items}
    never = {m["migrationId"] for m in items if m["phase"] == "DO_NOT_RUN"}
    first = set()
    pending = [m["migrationId"] for m in items if m["phase"] == "PRE_DEPLOY_REQUIRED"]
    while pending:
        migration_id = pending.pop()
        if migration_id not in first:
            first.add(migration_id)
            pending.extend(d for d in by_id[migration_id]["dependsOn"] if d in by_id)
    rounds = {name: [] for name in EXECUTION_ROUNDS}
    for m in sorted(items, key=lambda m: m["step"]):
        if m["migrationId"] in never:
            continue
        if m["phase"] == "POST_DEPLOY":
            if m["migrationId"] in first:
                raise ValueError("post-deploy migration is a prerequisite of a pre-deploy one: %s" % m["migrationId"])
            rounds["D_POST_DEPLOY"].append(m["migrationId"])
        elif m["migrationId"] in first:
            rounds["A_PRE_DEPLOY_REQUIRED"].append(m["migrationId"])
        elif m["phase"] == "OWNER_GATED_DATA":
            rounds["C_OWNER_GATED_DATA"].append(m["migrationId"])
        else:
            rounds["B_PRE_DEPLOY"].append(m["migrationId"])
    flat = [i for name in EXECUTION_ROUNDS for i in rounds[name]]
    seen = set()
    for migration_id in flat:
        if any(d in never for d in by_id[migration_id]["dependsOn"]):
            raise ValueError("executed migration depends on a DO_NOT_RUN one: %s" % migration_id)
        missing = [d for d in by_id[migration_id]["dependsOn"] if d in by_id and d not in seen]
        if missing:
            raise ValueError("execution rounds break dependency: %s needs %s" % (migration_id, missing))
        seen.add(migration_id)
    for m in items:
        anchor = m.get("runImmediatelyAfter")
        if anchor and (anchor not in flat or m["migrationId"] not in flat
                       or flat.index(m["migrationId"]) != flat.index(anchor) + 1):
            raise ValueError("%s must run directly after %s" % (m["migrationId"], anchor))
    return rounds


def compare_pack(pack, computed):
    declared = [{k: m[k] for k in ("migrationId", "path", "sha256", "order", "dependsOn")}
                for m in pack["migrations"]]
    actual = [{k: m[k] for k in ("migrationId", "path", "sha256", "order", "dependsOn")} for m in computed]
    if declared != actual:
        lines = []
        for d, a in zip(declared, actual):
            if d != a:
                lines.append("pack=%s\nhead=%s" % (d, a))
        if len(declared) != len(actual):
            lines.append("pack 有 %d 项，head 算出 %d 项" % (len(declared), len(actual)))
        raise SystemExit("release-migration-pack.json 与 HEAD 不一致（pack 过期）：\n" + "\n".join(lines))



# 已审阅的单次执行迁移（普通 ADD COLUMN / CREATE TABLE，直接重跑必报 1060/1050）：只在新鲜预检为 APPLIED 时跳过。
SINGLE_APPLY = frozenset({
    "club_welcome_note_20261022",
    "20261023_wx_pay_order_intent",
    "20261024_cash_withdraw_transfer_intent",
    # 20261029 包新增（#660 的候选迁移；普通 CREATE/ADD 或前置断言要求对象不存在）。
    "20261023_cash_withdraw_fund_fact",
    "20261023_d_official_broadcast_delivery",
    "20261023_g_cash_evidence_expand",
    "20261024_clm_commerce_payment_proof",
    "20261024_coop_negative_margin_manual",
    "20261024_coop_original_refund_components",
    "20261024_d_chapter_application_round",
    "20261024_d_committed_official_notice_wx",
    "20261024_d_npc_asr_intent",
    "20261024_d_npc_asr_shared_quota",
    "20261024_g_before_start_notice_metadata_v2",
    "20261024_registration_payment_fact",
    "20261024_registration_verified_seats",
    "20261024_wx_success_fact_business_index",
    "20261024_wx_verified_payment_fact",
    "20261025_cash_withdraw_fund_request_compat",
    "20261025_coop_order_station_fulfillment",
    "20261028_official_broadcast_protocol_union",
    "ai_theme_draft_request_intent_20261024",
    "npc_voice_confirmed_attempt_20261024",
    "npc_voice_enrollment_intent_20261024",
    "photo_check_intent_20261023",
    # 10-29 之后进入发布集（f-release「APPLIED 时必须跳过」46 项中的新增 21 项，f-rehearsal 原样重跑已证实拒绝且不改库）。
    "20261029_activity_cancellation_receipt",
    "20261029_topic_cancellation_receipt",
    "20261107_template_adoption_inherited_config_hash",
    "20261108_topic_content_revision",
    "20261109_play_help_audit_permission",
    "20261110_ecommerce_payout_wiring",
    "club_host_reservation_20261109",
    "marketing_attribution_20261108",
    "marketing_extra_seat_20261108",
    "marketing_product_20261108",
    "marketing_revenue_allocation_20261108",
    "marketing_z_channel_voucher_20261108",
    "preset_draft_source_20261108",
    "public_content_catalog_node_topic_index_20261108",
    "video_bounty_group_verification_20261108",
    "video_bounty_host_tip_20261108",
    "x12_topic_look_20261029",
    "z_channel_voucher_snapshot_20261109",
    "z_marketing_revenue_channel_reverse_kind_index_shape_20261109",
    "z_workshop_paid_review_20261109",
    "zz_questo_collation_align_20261109",
    # 11-12 新增：普通 ALTER/MODIFY，直接重跑会被拒绝或重复改列，APPLIED 时必须跳过。
    "20261112_template_usage_count",
    "20261112_dec_c_payout",
})

# 已被替代、永不执行的迁移 -> 替代者（与 scripts/e2e/build_schema.py 的 REPLACED_UNAPPLIED 选择一致）。
REPLACED_UNAPPLIED = {
    "20261024_c_before_start_notice_typed": "20261024_g_before_start_notice_metadata_v2",
    "20261026_official_broadcast_delivery": "20261028_official_broadcast_protocol_union",
    # 10-29 之后：原文件断言把两列唯一索引数成 1 行，由 *_index_shape_20261109 逐字替代（f-release 不执行项）。
    "public_content_catalog_20261108": "public_content_catalog_index_shape_20261109",
    "z_marketing_revenue_channel_reverse_kind_20261108": "z_marketing_revenue_channel_reverse_kind_index_shape_20261109",
}


# 本包（12-22）：已审阅、只能按序跑一次的迁移。直接重跑要么在自身断言处拒绝，要么把已上线的旧文字写回
# （圣诞文字链的绝对值覆写）；第二遍只在新鲜预检为 APPLIED 时跳过，直接重跑的后果由探针按 pack.directRerun 回读。
RELEASE_SINGLE_APPLY = frozenset({
    "20261216_xmas_shanghai_route",
    "20261217_xmas_sh_ch1_nocoord",
    "20261218_xmas_sh_area",
    "20261218_xmas_areas",
    "20261218_xmas_sh_yuyuan",
    "20261218_xmas_city_ticket",
    "20261218_xmas_short_subtitle",
    "20261218_xmas_draw_xhs",
    "20261222_k1_club_directory_roster_indexes",
})

# 本包（12-22）：永不执行的迁移 -> 取代者。仓库没有通用的「已替代」机制；旧文件不改不删（AGENTS.md），
# 发布包在这里把它排除出执行轮次与两遍执行，预检恒判 DO_NOT_RUN（见 #482）。
DO_NOT_RUN = {"content_i18n_20261209": "content_i18n_preset_tables_20261222"}


def replaced_action(item):
    """Replaced migrations are never executed in either pass; the pack must say so explicitly."""
    if item["migrationId"] in DO_NOT_RUN:
        if item.get("rerunPolicy") != "DO_NOT_RUN" or item.get("phase") != "DO_NOT_RUN":
            raise ValueError("do-not-run migration without DO_NOT_RUN policy and phase: %s" % item["migrationId"])
        return "SKIP_DO_NOT_RUN"
    if item["migrationId"] not in REPLACED_UNAPPLIED:
        return None
    if item.get("rerunPolicy") != "REPLACED_UNAPPLIED":
        raise ValueError("replaced migration without REPLACED_UNAPPLIED policy: %s" % item["migrationId"])
    return "SKIP_REPLACED"


def rerun_action(item, status):
    """Only reviewed single-apply migrations may skip, after a fresh APPLIED readback."""
    policy = item.get("rerunPolicy", "EXECUTE")
    replaced = replaced_action(item)
    if replaced:
        return replaced
    if item["migrationId"] in SINGLE_APPLY | RELEASE_SINGLE_APPLY:
        if policy != "PRECHECK_SKIP_APPLIED" or status != "APPLIED":
            raise ValueError("single-apply rerun refused: %s policy=%s, status=%s"
                             % (item["migrationId"], policy, status))
        return "PRECHECK_SKIP_APPLIED"
    if policy != "EXECUTE":
        raise ValueError("unreviewed rerun policy: %s" % item["migrationId"])
    return "EXECUTE"


def direct_rerun_rejected_safely(ok, problems, before, after):
    """Accept precisely the known duplicate-column rejection, with no persistent mutation."""
    return (not ok and len(problems) == 1 and before == after
            and "1060" in problems[0][3]
            and "Duplicate column name 'welcome_note'" in problems[0][3]
            and problems[0][4].strip().upper() == "ALTER TABLE CLUB")



GENERATED_BEGIN = "<!-- BEGIN GENERATED RELEASE INVENTORY -->"
GENERATED_END = "<!-- END GENERATED RELEASE INVENTORY -->"


def render_pack_inventory(pack):
    """Render reviewed metadata; never infer risk, phase or production applied state."""
    def cell(value):
        return str(value).replace("|", r"\|").replace("\n", " ")

    source = pack["generatedFor"]
    items = pack["migrations"]
    rounds = execution_rounds(items)
    run_no = {i: n for n, i in enumerate([i for name in EXECUTION_ROUNDS for i in rounds[name]], 1)}
    lines = [
        "## 0 来源与覆盖范围",
        "",
        "| 项 | 值 |", "|---|---|",
        "| 仓库参考基线 | `%s`；不声明生产已执行 |" % pack["baseline"]["commit"],
        "| 源提交 | `%s` |" % source["masterCommit"],
        "| 源 tree | `%s` |" % source["sourceTree"],
        "| SQL 子树 | `%s` |" % source["migrationTree"],
        "| 依赖台账 SHA-256 | `%s` |" % source["dependencySha256"],
        "| 发布集 | %d 项；新增 %d、修改 %d、删除 0 |" %
        (len(items), sum(m["change"] == "ADDED" for m in items), sum(m["change"] == "MODIFIED" for m in items)),
        "| 生产执行状态 | **UNKNOWN**（每一项均未知；以只读预检为准） |",
        "",
        "## 1 执行顺序（run = 实际执行序；新代码上线在 C 轮与 D 轮之间）",
        "",
        "| run | 轮次 | migrationId | phase |",
        "|---|---|---|---|",
    ]
    for name in EXECUTION_ROUNDS:
        for migration_id in rounds[name]:
            item = next(m for m in items if m["migrationId"] == migration_id)
            lines.append("| %d | %s | `%s` | %s |" % (run_no[migration_id], name, migration_id, item["phase"]))
            if name == DEPLOY_BETWEEN[0] and migration_id == rounds[name][-1]:
                lines.append("| — | **部署新代码** | — | — |")
    for m in items:
        if m["phase"] == "DO_NOT_RUN":
            lines.append("| ✗ | 永不执行 | `%s` | DO_NOT_RUN（取代者 `%s`） |" % (m["migrationId"], DO_NOT_RUN[m["migrationId"]]))
    lines += [
        "",
        "## 2 有序迁移清单（step = 台账拓扑序；order = 源提交全量迁移中的位置）",
        "",
        "| step | order | 文件 | 变更 | SHA-256 | dependsOn | phase |",
        "|---|---|---|---|---|---|---|",
    ]
    for m in items:
        lines.append("| %d | %d | `%s` | %s | `%s` | %s | %s |" %
                     (m["step"], m["order"], m["path"], m["change"], m["sha256"],
                      ", ".join(m["dependsOn"]) or "—", m["phase"]))
    lines += ["", "### 2.1 变更、可否重跑、锁与体量", "",
              "| step | migrationId | 变更 | 可否重跑 | 锁与体量风险 |",
              "|---|---|---|---|---|"]
    for m in items:
        lines.append("| %d | `%s` | %s | %s | %s |" %
                     (m["step"], m["migrationId"], cell(m["changes"]),
                      cell(m["idempotencyGuard"]), cell(m["lockRisk"])))
    lines += ["", "### 2.2 旧代码 / 新代码与顺序证据", "",
              "| step | migrationId | 旧代码（fa8a9d00）在执行后 | 新代码在执行前 |",
              "|---|---|---|---|"]
    for m in items:
        lines.append("| %d | `%s` | %s | %s |" % (m["step"], m["migrationId"], cell(m["oldCode"]), cell(m["newCode"])))
    gated = [m for m in items if m.get("personConfirms")]
    if gated:
        lines += ["", "### 2.3 需要人确认的数据（价格 / 主题 / 圣诞路线）", "",
                  "| step | migrationId | 人要确认什么 | 圣诞后（12-25 之后）再跑会怎样 |", "|---|---|---|---|"]
        for m in gated:
            lines.append("| %d | `%s` | %s | %s |" % (m["step"], m["migrationId"], cell(m["personConfirms"]),
                                                    cell(m.get("afterChristmas", "—"))))
    lines += ["", "### 2.4 回退", "", "| step | migrationId | 回退 |", "|---|---|---|"]
    for m in items:
        lines.append("| %d | `%s` | %s |" % (m["step"], m["migrationId"], cell(m["undo"])))
    lines += ["", "### 2.5 演练状态契约与执行后只读回读", "",
              "expectedAtBaseline 只指仓库重建的合成库，不是生产当前状态。",
              "",
              "| step | migrationId | 合成基线 | 首次执行后 | 重入策略 | 直接重跑 | SELECT-only 回读 |",
              "|---|---|---|---|---|---|---|"]
    for m in items:
        lines.append("| %d | `%s` | %s | %s | %s | %s | %s |" %
                     (m["step"], m["migrationId"], m["expectedAtBaseline"],
                      ", ".join(m["expectedAfterApply"]), m.get("rerunPolicy", "EXECUTE"), m.get("directRerun", "—"),
                      "<br>".join("`%s`" % cell(q) for q in m["verifySelectOnly"])))
    return "\n".join(lines) + "\n"


SCAFFOLD_PHASE = "UNREVIEWED"


def scaffold_item(m):
    """新迁移的占位项：phase=UNREVIEWED，静态契约测试必红，直到有人填完并改成真实 phase。"""
    todo = "TODO(review): " + m["path"]
    return {**m, "phase": SCAFFOLD_PHASE, "changes": todo, "idempotencyGuard": todo, "lockRisk": todo,
            "oldCode": todo, "newCode": todo, "undo": todo, "verifySelectOnly": [], "expectedAtBaseline": "NEEDED",
            "expectedAfterApply": ["APPLIED"]}


def scaffold_classifier(m):
    return ("SELECT %d AS exec_order, '%s' AS migration_id,\n  'UNREVIEWED' AS status,\n"
            "  'TODO(review): write the read-only classifier for %s' AS detail\nFROM DUAL" % (m["order"], m["migrationId"], m["path"]))


def refreshed_items(pack, computed, scaffold=False):
    """Unknown/removed entries need review; regeneration cannot silently invent or erase contracts."""
    reviewed = {m["migrationId"]: m for m in pack["migrations"]}
    actual = {m["migrationId"] for m in computed}
    if len(reviewed) != len(pack["migrations"]) or len(actual) != len(computed):
        raise ValueError("duplicate migration metadata")
    if set(reviewed) - actual or (set(reviewed) != actual and not scaffold):
        raise ValueError("review metadata and precheck before refresh: missing=%s extra=%s" %
                         (sorted(actual - set(reviewed)), sorted(set(reviewed) - actual)))
    return [{**(reviewed.get(m["migrationId"]) or scaffold_item(m)), **m, "step": step}
            for step, m in enumerate(computed, 1)]


CLASSIFIER_END = "\n) release_classified\nORDER BY exec_order;"


def refresh_pack(pack, diff, computed, scaffold=False):
    """Refresh only generated identity/order/hash fields, classifier order, job bean lists and Markdown tables.

    scaffold=True also adds UNREVIEWED placeholder entries (pack + precheck) for migrations that are new since
    the last refresh; the static contract test stays red until a person fills them in.
    """
    known = {m["migrationId"] for m in pack["migrations"]}
    items = refreshed_items(pack, computed, scaffold)
    for m in items:
        if hashlib.sha256((REPO / m["path"]).read_bytes()).hexdigest() != m["sha256"]:
            raise ValueError("working SQL differs from committed source: %s" % m["path"])
    precheck = PRECHECK_SQL.read_text(encoding="utf-8")
    first = re.search(r"(?m)^SELECT \d+ AS exec_order,", precheck)
    if first is None:
        raise ValueError("missing main precheck classifier")
    start = first.start()
    end = precheck.index(CLASSIFIER_END, start)
    blocks = re.split(r"\nUNION ALL\n(?=SELECT \d+ AS exec_order,)", precheck[start:end])
    classified = {}
    for block in blocks:
        migration_id = re.search(r"'([a-z0-9_]+)' AS migration_id", block).group(1)
        if migration_id in classified:
            raise ValueError("duplicate precheck classifier: %s" % migration_id)
        classified[migration_id] = block
    for m in items:
        if m["migrationId"] not in known:
            classified.setdefault(m["migrationId"], scaffold_classifier(m))
    if set(classified) != {m["migrationId"] for m in items}:
        raise ValueError("review precheck coverage before refresh")
    ordered = [re.sub(r"^SELECT \d+ AS exec_order", "SELECT %d AS exec_order" % m["order"],
                      classified[m["migrationId"]], count=1) for m in items]
    precheck = precheck[:start] + "\nUNION ALL\n".join(ordered) + precheck[end:]
    source = diff["head"]
    precheck = with_bean_blocks(precheck, job_beans(source), job_beans(pack["baseline"]["commit"]))

    def git_bytes(*args):
        return subprocess.run(["git", *args], cwd=REPO, capture_output=True, check=True).stdout

    pack = {**pack, "migrations": items,
            "generatedFor": {**pack["generatedFor"], "masterCommit": source,
                             "sourceTree": git_bytes("rev-parse", source + "^{tree}").decode().strip(),
                             "migrationTree": git_bytes("rev-parse", source + ":chengyinhub-admin/sql").decode().strip(),
                             "dependencySha256": hashlib.sha256(git_bytes(
                                 "show", source + ":ci/migration-dependencies.json")).hexdigest()},
            "ordering": {**pack["ordering"], "orderField":
                         "order = 该迁移在源提交全量 %d 个迁移拓扑序中的位置；发布集内按 step 顺序执行" %
                         diff["headMigrationCount"]},
            "separateApproval": [{**x, "sha256": hashlib.sha256((REPO / x["path"]).read_bytes()).hexdigest()}
                                 if x.get("path") else x for x in pack.get("separateApproval", [])],
            "readOnlyLooks": [{**x, "sha256": hashlib.sha256((REPO / x["path"]).read_bytes()).hexdigest()}
                              for x in pack.get("readOnlyLooks", [])]}
    doc_path = PACK_DIR / "release-migration-pack.md"
    doc = doc_path.read_text(encoding="utf-8")
    if doc.count(GENERATED_BEGIN) != 1 or doc.count(GENERATED_END) != 1:
        raise ValueError("missing/duplicate generated inventory markers")
    before, rest = doc.split(GENERATED_BEGIN)
    _, after = rest.split(GENERATED_END)
    scaffolded = [m["migrationId"] for m in items if m["phase"] == SCAFFOLD_PHASE]
    if not scaffolded:
        doc = before + GENERATED_BEGIN + "\n" + render_pack_inventory(pack) + GENERATED_END + after
    # Validate every input before writing any of the three artifacts.
    PACK_JSON.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    PRECHECK_SQL.write_text(precheck, encoding="utf-8")
    doc_path.write_text(doc, encoding="utf-8")
    print("Refreshed %d reviewed migrations from %s (production UNKNOWN)" % (len(items), source))
    if scaffolded:
        print("UNREVIEWED placeholders added (fill them in, then run --refresh-pack again): %s" % ", ".join(scaffolded))


def schema_fingerprint(cur):
    """每张表一个摘要：表属性 + 列 + 索引 + 约束 + CHECKSUM TABLE。返回 {table: sha256}。"""
    cur.execute("SELECT table_name, engine, table_collation, table_comment FROM information_schema.tables "
                "WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name")
    tables = {r[0]: list(r[1:]) for r in cur.fetchall()}
    cur.execute("SELECT table_name, ordinal_position, column_name, column_type, is_nullable, column_default, extra, "
                "collation_name, column_comment, generation_expression FROM information_schema.columns "
                "WHERE table_schema = DATABASE() ORDER BY table_name, ordinal_position")
    detail = {name: [meta] for name, meta in tables.items()}
    for row in cur.fetchall():
        if row[0] in detail:
            detail[row[0]].append(list(row[1:]))
    cur.execute("SELECT table_name, index_name, non_unique, seq_in_index, column_name, sub_part, is_visible, "
                "index_type FROM information_schema.statistics WHERE table_schema = DATABASE() "
                "ORDER BY table_name, index_name, seq_in_index")
    for row in cur.fetchall():
        if row[0] in detail:
            detail[row[0]].append(["idx"] + list(row[1:]))
    cur.execute("SELECT tc.table_name, tc.constraint_name, tc.constraint_type, cc.check_clause "
                "FROM information_schema.table_constraints tc LEFT JOIN information_schema.check_constraints cc "
                "ON cc.constraint_schema = tc.constraint_schema AND cc.constraint_name = tc.constraint_name "
                "WHERE tc.table_schema = DATABASE() ORDER BY tc.table_name, tc.constraint_name")
    for row in cur.fetchall():
        if row[0] in detail:
            detail[row[0]].append(["con"] + list(row[1:]))
    if tables:
        cur.execute("CHECKSUM TABLE " + ", ".join("`%s`" % t for t in tables) + " EXTENDED")
        for name, checksum in cur.fetchall():
            detail[name.split(".", 1)[1]].append(["checksum", checksum])
    return {name: hashlib.sha256(json.dumps(rows, default=str, ensure_ascii=False).encode()).hexdigest()
            for name, rows in detail.items()}


def table_digest(cur, table, ignored):
    """表内容摘要，跳过 ignored 列（只用于 pack 声明过的重跑元数据差异）。"""
    cur.execute("SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() "
                "AND table_name = %s ORDER BY ordinal_position", (table,))
    columns = [r[0] for r in cur.fetchall() if r[0] not in ignored]
    cur.execute("SELECT %s FROM `%s` ORDER BY %s" % (", ".join("`%s`" % x for x in columns), table,
                                                      ", ".join("`%s`" % x for x in columns)))
    return hashlib.sha256(json.dumps(cur.fetchall(), default=str, ensure_ascii=False).encode()).hexdigest()


def changed_tables(before, after):
    return sorted(set(before) ^ set(after) | {t for t in before if t in after and before[t] != after[t]})


def known_deltas(item):
    """rerunKnownDelta 可以是一项或多项 {table, ignoredColumns, reason}；每项都必须写明理由。"""
    deltas = item["rerunKnownDelta"]
    deltas = deltas if isinstance(deltas, list) else [deltas]
    tables = [d["table"] for d in deltas]
    if not deltas or len(set(tables)) != len(tables) or \
            any(not d.get("reason") or not d.get("ignoredColumns") for d in deltas):
        raise ValueError("invalid rerunKnownDelta: %s" % item["migrationId"])
    return deltas


READ_ONLY_OPEN = "START TRANSACTION READ ONLY"
READ_ONLY_CLOSE = "ROLLBACK"


def precheck_statements(text):
    """预检语句 → [(校验用视图, 执行用原文)]。

    校验用视图来自 ci/sql_splitter（剥掉注释，与门禁同一套规则）；执行用原文保留 /*+ MAX_EXECUTION_TIME */ 提示。
    原文按「行尾分号」切分，两种切法的条数与逐条视图必须一致，否则拒绝（防止注释或引号把语句切歪）。
    只允许：可选的首句 START TRANSACTION READ ONLY、末句 ROLLBACK，其余全部是 SELECT / WITH。
    """
    views = [executable_statement(s).strip().rstrip(";") for s in split_statements(text)]
    views = [v for v in views if v]
    code = "\n".join(line for line in text.splitlines() if not line.lstrip().startswith("--"))
    raws = [r.strip() for r in re.split(r";[ \t]*(?:\n|\Z)", code) if r.strip()]
    def same(raw, view):
        parsed = executable_statement(split_statements(raw + ";")[0]).strip().rstrip(";")
        return " ".join(parsed.split()) == " ".join(view.split())
    if len(raws) != len(views) or not all(same(r, v) for r, v in zip(raws, views)):
        raise SystemExit("预检脚本切分不一致（行尾分号规则），拒绝执行")
    for index, view in enumerate(views):
        upper = view.upper()
        if upper == READ_ONLY_OPEN and index == 0 or upper == READ_ONLY_CLOSE and index == len(views) - 1:
            continue
        if not view.lstrip("(").upper().startswith(("SELECT", "WITH")):
            raise SystemExit("预检脚本含非 SELECT 语句，拒绝执行：%s" % view.splitlines()[0][:80])
    if (views[0].upper() == READ_ONLY_OPEN) != (views[-1].upper() == READ_ONLY_CLOSE):
        raise SystemExit("预检脚本的只读事务必须成对：首句 START TRANSACTION READ ONLY，末句 ROLLBACK")
    return list(zip(views, raws))


def run_precheck(cur, path=None, results=None):
    """执行只读预检；返回 {migration_id: status}。预检文件里出现任何非 SELECT 语句直接拒绝。

    results 给出时，按语句序记录每条非分类查询的 (列名, 行)，供 (b) 段回读。
    """
    statuses = {}
    for index, (view, raw) in enumerate(precheck_statements((path or PRECHECK_SQL).read_text(encoding="utf-8"))):
        cur.execute(raw)
        names = [d[0] for d in cur.description or ()]
        rows = cur.fetchall() if cur.description else ()
        if "migration_id" in names and "status" in names:
            mi, si = names.index("migration_id"), names.index("status")
            for row in rows:
                statuses[row[mi]] = row[si]
        elif results is not None and names:
            results.append((names, [list(r) for r in rows]))
    return statuses


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--schema", default="cy_e2e_release_rehearsal")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=3316)
    ap.add_argument("--user", default="root")
    ap.add_argument("--report", type=pathlib.Path)
    inventory = ap.add_mutually_exclusive_group()
    inventory.add_argument("--inventory", action="store_true", help="只打印发布集清单（不连库）")
    inventory.add_argument("--refresh-pack", action="store_true", help="从已提交 HEAD 刷新已审元数据/预检顺序/文档；不连库")
    ap.add_argument("--scaffold-new", action="store_true", help="与 --refresh-pack 合用：为新迁移写 UNREVIEWED 占位项")
    ap.add_argument("--source", default="HEAD",
                    help="与 --refresh-pack 合用：包的目标提交（如负责人指定的 master 提交）；其迁移集必须与 HEAD 相同")
    a = ap.parse_args()

    pack = json.loads(PACK_JSON.read_text(encoding="utf-8"))
    diff, computed = release_set(pack)
    if a.refresh_pack:
        if a.source != "HEAD":
            target_diff, target = release_set(pack, a.source)
            strip = lambda items: [{k: m[k] for k in ("migrationId", "path", "sha256", "order", "dependsOn")} for m in items]
            if strip(target) != strip(computed):
                raise SystemExit("--source %s 的发布集与 HEAD 不同：先合并该提交再刷新" % a.source)
            diff, computed = target_diff, target
        refresh_pack(pack, diff, computed, scaffold=a.scaffold_new)
        return 0
    if a.inventory:
        print(json.dumps({"base": diff["base"], "head": diff["head"], "migrations": computed},
                         ensure_ascii=False, indent=2))
        return 0
    compare_pack(pack, computed)
    previous = json.loads(PREVIOUS_PACK_JSON.read_text(encoding="utf-8"))
    verify_previous_pack(pack)
    prev_by_id = {m["migrationId"]: m for m in previous["migrations"]}
    expected_before = {m["migrationId"]: m["expectedAtBaseline"] for m in pack["migrations"]}
    expected_after = {m["migrationId"]: set(m["expectedAfterApply"]) for m in pack["migrations"]}
    pack_by_id = {m["migrationId"]: m for m in pack["migrations"]}
    known_delta = {m["migrationId"]: known_deltas(m) for m in pack["migrations"] if m.get("rerunKnownDelta")}
    rounds = execution_rounds(pack["migrations"])
    release_ids = [i for name in EXECUTION_ROUNDS for i in rounds[name]]

    from scripts.e2e import build_schema as bs
    a.password = os.environ.get(PASSWORD_ENV, "")
    bs.validate_target(a)
    report = {"base": diff["base"], "head": diff["head"], "releaseCount": len(computed),
              "executionRounds": rounds, "steps": []}

    def fail(message, **extra):
        report["result"] = "FAIL"
        report["failure"] = message
        report.update(extra)
        write_report()
        print("FAIL: " + message)
        for key in ("drift", "unexpected", "problems", "observed", "probe"):
            if extra.get(key):
                print("  %s: %s" % (key, json.dumps(extra[key], ensure_ascii=False, sort_keys=True, default=str)[:4000]))
        return 1

    def write_report():
        if a.report:
            a.report.parent.mkdir(parents=True, exist_ok=True)
            a.report.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8")

    manifest = build_manifest(REPO, target_commit=diff["head"], dependency_path=REPO / "ci/migration-dependencies.json")
    by_id = {m["migrationId"]: m for m in manifest["migrations"]}
    plan = baseline_plan(pack, previous, manifest["migrations"], [m["migrationId"] for m in pack["migrations"]])
    report["baselinePlan"] = {"commit": pack["baseline"]["commit"], "beforeSyntheticRows": len(plan["stageA"]),
                              "afterSyntheticRows": len(plan["stageB"]), "replacedUnapplied": plan["replaced"]}

    def create_schema(schema):
        c = bs.connect(a)
        try:
            cur = c.cursor()
            cur.execute("SELECT VERSION(), @@version_comment")
            version = cur.fetchone()
            cur.execute("DROP DATABASE IF EXISTS `%s`" % schema)
            cur.execute("CREATE DATABASE `%s` DEFAULT CHARACTER SET utf8mb4" % schema)
            return "%s / %s" % version
        finally:
            c.close()

    def build_stage_a(cur, extra_rows):
        results = []
        bs.run_file(cur, bs.BASELINE, "baseline", results, keep_going=False)
        bs.run_file(cur, bs.BASELINE_SEED, "baseline-seed", results, keep_going=False)
        for m in plan["stageA"]:
            if not bs.run_file(cur, REPO / m["path"], m["migrationId"], results, keep_going=False, schema_only=True):
                break
        if not results:
            for sql in SYNTHETIC_ROWS + extra_rows:
                cur.execute(sql)
        return results

    def run_stage_b(cur, ids=None):
        """10-29 包内迁移严格执行；其后 22 项按 schema 回放口径（数据断言判假只记观察）。返回 (失败, 观察)。"""
        observations = []
        for m in plan["stageB"]:
            if ids is not None and m["migrationId"] not in ids:
                continue
            problems = []
            strict = m["migrationId"] in plan["strict"]
            ok = bs.run_file(cur, REPO / m["path"], m["migrationId"], problems, keep_going=False,
                             schema_only=not strict, observations=None if strict else observations)
            if not ok or problems:
                return (m["migrationId"], [list(p) for p in problems]), observations
        return None, observations

    report["mysql"] = create_schema(a.schema)
    if not report["mysql"].startswith("8.0."):
        return fail("演练必须在 MySQL 8.0.x 上跑，当前 %s" % report["mysql"])

    c = bs.connect(a, a.schema)
    try:
        cur = c.cursor()
        t0 = time.time()
        results = build_stage_a(cur, PRODUCTION_LIKE_ROWS)
        if results:
            return fail("模拟基线（10-29 参考基线段）建库失败", problems=[list(r) for r in results])
        error, observations = run_stage_b(cur)
        if error:
            return fail("模拟生产基线 fa8a9d00 在 %s 停止（stop-on-first-error）" % error[0], problems=error[1])
        cur.execute("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()")
        report["steps"].append({"step": "baseline", "tables": cur.fetchone()[0], **report["baselinePlan"],
                                "dataAssertObservations": [list(o) for o in observations],
                                "seconds": round(time.time() - t0, 1)})
        print("[1] 模拟生产基线 %s：合成行前 %d 个迁移，合成行 %d 组，合成行后 %d 个迁移（10-29 包 %d 项严格执行，"
              "已替代不执行 %d 项；数据断言观察 %d 条）"
              % (pack["baseline"]["commit"][:8], len(plan["stageA"]), len(SYNTHETIC_ROWS) + len(PRODUCTION_LIKE_ROWS),
                 len(plan["stageB"]), len(plan["strict"]), len(plan["replaced"]), len(observations)))

        # ---- 基线阶段回读：10-29 包的执行后状态、数据回读与直接重跑负控（这些迁移已随 fa8a9d00 落在生产）。
        historical = run_precheck(cur, PREVIOUS_PRECHECK_SQL)
        wrong = {i: historical.get(i) for i, m in prev_by_id.items()
                 if i not in REPLACED_UNAPPLIED and historical.get(i) not in set(m["expectedAfterApply"])}
        report["steps"].append({"step": "baseline-historical-precheck", "statuses": historical})
        if wrong:
            return fail("基线上 10-29 预检不符合其 expectedAfterApply（基线不是 10-29 包执行后的状态）", unexpected=wrong)
        print("[1a] 基线上 10-29 预检：%d 项全部落在 expectedAfterApply" % (len(prev_by_id) - len(plan["replaced"])))

        cur.execute("SELECT id, category_ids, wechat, wechat_qrcode FROM mms_merchant "
                    "WHERE id IN (9801,9802) ORDER BY id")
        merchant_rows = [list(row) for row in cur.fetchall()]
        expected_merchants = [[9801, "7", "", "https://example.invalid/rehearsal-qr"],
                              [9802, None, "rehearsal_wechat_id", None]]
        report["steps"].append({"step": "merchant-backfill-readback", "rows": merchant_rows})
        if merchant_rows != expected_merchants:
            return fail("商家真实迁移回填/微信搬迁未保持预期值", observed=merchant_rows)

        cur.execute("SELECT config_key, config_value FROM sys_config "
                    "WHERE config_key IN ('points.deduct.rate_yuan_per_point', "
                    "'points.deduct.max_yuan_per_order') ORDER BY config_key")
        points_rows = [list(row) for row in cur.fetchall()]
        report["steps"].append({"step": "points-config-readback", "rows": points_rows})
        if points_rows != [["points.deduct.max_yuan_per_order", "50.00"],
                           ["points.deduct.rate_yuan_per_point", "0.02"]]:
            return fail("积分配置种子回读不符合原迁移", observed=points_rows)

        cur.execute("SELECT derivatives, gallery FROM mms_merchant WHERE id = 9801")
        gallery_row = list(cur.fetchone())
        report["steps"].append({"step": "brand-gallery-readback", "row": gallery_row})
        if gallery_row[0] != "https://example.invalid/b1.jpg;https://example.invalid/b2.jpg" or \
                json.loads(gallery_row[1]) != ["https://example.invalid/b1.jpg", "https://example.invalid/b2.jpg"]:
            return fail("品牌形象图未按原顺序去重追加进相册，或 derivatives 被改动", observed=gallery_row)

        cur.execute("SELECT id, del_flag, update_by FROM cms_topic WHERE id IN (1, 6, 7, 8) ORDER BY id")
        topic_rows = [list(row) for row in cur.fetchall()]
        report["steps"].append({"step": "unlist-test-topics-readback", "rows": topic_rows})
        if topic_rows != [[1, 1, "unlist_test_topics_20261029"], [6, 0, None], [7, 0, None],
                          [8, 1, "unlist_test_topics_20261029"]]:
            return fail("测试主题下架未按 id+名称+member_id 钉住或未尊重报名守卫", observed=topic_rows)

        # Preserve the raw failure as an explicit negative control; never pretend this SQL is idempotent.
        before_probe = schema_fingerprint(cur)
        raw_problems = []
        raw_ok = bs.run_file(cur, REPO / by_id["club_welcome_note_20261022"]["path"],
                             "welcome-note-direct-rerun", raw_problems, keep_going=False)
        after_probe = schema_fingerprint(cur)
        probe = {"step": "welcome-note-direct-rerun-negative-control",
                 "problems": [list(p) for p in raw_problems], "unchanged": before_probe == after_probe}
        report["steps"].append(probe)
        if not direct_rerun_rejected_safely(raw_ok, raw_problems, before_probe, after_probe):
            return fail("welcome_note 直接重跑未按预期以 1060 拒绝或发生变更", probe=probe)
        print("[1b] 基线阶段回读：商家/积分/相册/下架符合原迁移；welcome_note 原 SQL 直接重跑 1060 且全库指纹不变")

        for sql in RELEASE_SYNTHETIC_ROWS:
            cur.execute(sql)
        seed_parts = baseline_seed_parts(pack)
        seed_dir = pathlib.Path(tempfile.mkdtemp(prefix="cy-xmas-seed-"))
        for name, data in seed_parts:
            (seed_dir / name).write_bytes(data)
            problems = []
            if not bs.run_file(cur, seed_dir / name, "xmas-seed/" + name, problems, keep_going=False) or problems:
                return fail("圣诞种子分片 %s 执行失败" % name, problems=[list(x) for x in problems])
        for sql in NEW_RELEASE_SYNTHETIC_ROWS:
            cur.execute(sql)
        print("[1c] 发布集合成行：12-01 包 %d 组 + 圣诞种子 %d 份（%s）+ 本包 %d 组"
              % (len(RELEASE_SYNTHETIC_ROWS), len(seed_parts), pack["baselineSeeds"]["xmas"]["commit"][:9],
                 len(NEW_RELEASE_SYNTHETIC_ROWS)))

        def questions():
            answers = []
            run_precheck(cur, results=answers)
            return answers

        def check_questions(answers, stage, after_deploy):
            """(b) 段：输出不含任何合成文字；计数等于合成输入；任务 bean 在当前应运行的构建里都存在。"""
            flat = json.dumps(answers, default=str, ensure_ascii=False)
            leaked = [m for m in RELEASE_SECRET_MARKERS if m in flat]
            if leaked:
                return "预检输出含合成文字（只许计数/日期/状态）：%s" % leaked
            def lookup(key):
                for names, rows in answers:
                    if names[0] == key and len(rows) == 1:
                        return dict(zip(names, rows[0]))
                    for row in rows:
                        if row[0] == key:
                            return dict(zip(names, row))
                return {}
            for key, expected in EXPECTED_QUESTIONS.items():
                got = lookup(key)
                if any(got.get(k) != v for k, v in expected.items()):
                    return "%s 问题回答不符合合成输入：%s" % (key, got)
            beans = next(rows for names, rows in answers if names[:2] == ["job_id", "bean"])
            new_missing = [r[1] for r in beans if r[3] != 1]
            old_missing = [r[1] for r in beans if r[4] != 1]
            if new_missing:
                return "sys_job 有新构建里不存在的 bean：%s" % new_missing
            if old_missing != ([] if not after_deploy else ["accountMediaErasureTask"]):
                return "旧构建缺失的 bean 与 %s 阶段预期不符：%s" % (stage, old_missing)
            places = next(rows for names, rows in answers if names[:2] == ["field", "rows_with_a_place"])
            if [r[1:3] for r in places] != [[2, 1], [1, 1]]:
                return "登录/操作地点计数不符：%s" % places
            outbox = sorted((r[0], r[1], r[2]) for names, rows in answers if names[:2] == ["queue", "state"] for r in rows)
            if outbox != [("community_erasure_job", "PENDING", 1), ("community_post_outbox", "DONE", 1),
                          ("community_post_outbox", "PENDING", 2)]:
                return "队列计数不符：%s" % outbox
            agreements = next(rows for names, rows in answers if names[:2] == ["doc_type", "version"])
            if [r[:3] for r in agreements if r[0] == "rehearsal_privacy"] != [["rehearsal_privacy", "v-rehearsal-1", 1]]:
                return "生效协议回读不符：%s" % agreements
            return None

        pre = run_precheck(cur)
        wrong = {i: pre.get(i) for i in expected_before if pre.get(i) != expected_before[i]}
        report["steps"].append({"step": "precheck-baseline", "statuses": pre})
        if wrong:
            return fail("基线库上预检不符合 pack 的 expectedAtBaseline", unexpected=wrong)
        before_answers = questions()
        report["steps"].append({"step": "questions-before", "answers": before_answers})
        problem = check_questions(before_answers, "before", after_deploy=False)
        if problem:
            return fail("发布前 (b) 段问题：" + problem)
        looks = []
        for look in pack["readOnlyLooks"]:
            path = REPO / look["path"]
            if hashlib.sha256(path.read_bytes()).hexdigest() != look["sha256"]:
                return fail("只读一看文件与 pack 钉住的 SHA-256 不符：%s" % look["path"])
            answers = []
            run_precheck(cur, path, answers)
            looks.append({"path": look["path"], "answers": answers})
        duplicates = looks[0]["answers"][0][1] if looks else []
        report["steps"].append({"step": "read-only-looks", "looks": looks})
        if [r[:3] for r in duplicates] != [["all_accounts", 1, 2], ["active_accounts", 1, 2]] or \
                any(m in json.dumps(looks, default=str) for m in RELEASE_SECRET_MARKERS):
            return fail("手机号重号只读统计不符合合成输入，或输出了号码", observed=duplicates)
        print("[2] 基线预检：%d 项全部符合 expectedAtBaseline（NEEDED %d）；(b) 段问题与手机号重号统计只出计数" %
              (len(expected_before), sum(pre[i] == "NEEDED" for i in expected_before)))

        def apply_all(ids, rerun=False):
            changes, skipped = {}, []
            for migration_id in ids:
                deltas = known_delta.get(migration_id, []) if rerun else []
                if rerun:
                    status = run_precheck(cur).get(migration_id)
                    try:
                        action = rerun_action(pack_by_id[migration_id], status)
                    except ValueError as error:
                        return changes, skipped, (migration_id, [str(error)])
                    if action == "PRECHECK_SKIP_APPLIED":
                        skipped.append(migration_id)
                        continue
                    if action != "EXECUTE":
                        return changes, skipped, (migration_id, ["release rerun must execute or skip, got %s" % action])
                before = schema_fingerprint(cur)
                narrow = {d["table"]: table_digest(cur, d["table"], d["ignoredColumns"]) for d in deltas}
                problems = []
                ok = bs.run_file(cur, REPO / by_id[migration_id]["path"], migration_id, problems, keep_going=False)
                if not ok or problems:
                    return changes, skipped, (migration_id, [list(p) for p in problems])
                changed = changed_tables(before, schema_fingerprint(cur))
                for d in deltas:
                    if d["table"] in changed and \
                            table_digest(cur, d["table"], d["ignoredColumns"]) == narrow[d["table"]]:
                        # 只有 pack 声明的列变了（例如 update_time = NOW() 被刷新）；其余列与行集合逐字节相同。
                        changed.remove(d["table"])
                        report.setdefault("rerunKnownDeltaObserved", []).append(
                            {"migrationId": migration_id, "table": d["table"], "ignoredColumns": d["ignoredColumns"]})
                changes[migration_id] = changed
            return changes, skipped, None

        first = {}
        for name in EXECUTION_ROUNDS:
            if name == DEPLOY_BETWEEN[1]:
                # 新代码上线：在合成库上只能核对「新构建里有全部 sys_job bean」（否则新 jar 启动即失败）。
                problem = check_questions(questions(), "deploy", after_deploy=False)
                if problem:
                    return fail("部署前 (b) 段问题：" + problem)
                report["steps"].append({"step": "deploy-new-code", "note": "rounds A-C done; new build has every sys_job bean"})
            changed, _, error = apply_all(rounds[name])
            if error:
                return fail("第一遍在 %s 停止（stop-on-first-error，轮次 %s）" % (error[0], name), problems=error[1])
            first.update(changed)
        report["steps"].append({"step": "run-1", "changedTables": first})
        print("[3] 第一遍：%d 个迁移按轮次 %s 全部成功（新代码上线在 C 与 D 之间；DO_NOT_RUN %d 项未执行）"
              % (len(first), "/".join("%s=%d" % (n[0], len(rounds[n])) for n in EXECUTION_ROUNDS), len(DO_NOT_RUN)))

        post = run_precheck(cur)
        wrong = {i: post.get(i) for i in expected_after if post.get(i) not in expected_after[i]}
        report["steps"].append({"step": "precheck-after-run-1", "statuses": post})
        if wrong:
            return fail("第一遍后预检状态不符合 pack 的 expectedAfterApply", unexpected=wrong)
        after_answers = questions()
        report["steps"].append({"step": "questions-after", "answers": after_answers})
        problem = check_questions(after_answers, "after", after_deploy=True)
        if problem:
            return fail("发布后 (b) 段问题：" + problem)

        cur.execute("SELECT id, self_play_price FROM cms_topic WHERE id IN (9913001, 9913002, 98700) ORDER BY id")
        price_rows = [[row[0], str(row[1])] for row in cur.fetchall()]
        cur.execute("SELECT id, cash_price, status, revision FROM marketing_product WHERE id IN (98701, 98702, 98703) "
                    "ORDER BY id")
        seat_rows = [[row[0], str(row[1]), row[2], row[3]] for row in cur.fetchall()]
        report["steps"].append({"step": "whole-yuan-readback", "topics": price_rows, "seatProducts": seat_rows})
        if price_rows != [[98700, "29.90"], [9913001, "29.00"], [9913002, "29.90"]] or \
                seat_rows != [[98701, "49.00", 1, 2], [98702, "89.00", 2, 4], [98703, "49.90", 1, 1]]:
            return fail("整元票价未按范围改价/重算，或越界改动了已删/范围外主题", observed=[price_rows, seat_rows])

        cur.execute("SELECT name, update_by FROM cms_topic WHERE id = 990059")
        prefab_topic = list(cur.fetchone())
        cur.execute("SELECT COUNT(*) FROM theme_state_key WHERE topic_id = 990059 AND state_key IN ('counter.energy', "
                    "'counter.instability', 'tag.ending_standard', 'tag.ending_together', 'tag.ending_escape')")
        prefab_keys = cur.fetchone()[0]
        cur.execute("SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 990059 "
                    "AND update_by = 'migration_20261127_prefab_life_worldclass'")
        prefab_nodes = cur.fetchone()[0]
        report["steps"].append({"step": "prefab-life-readback", "topic": prefab_topic, "stateKeys": prefab_keys,
                                "nodesUpdated": prefab_nodes})
        if prefab_topic != ["预制人生 · 完整觉醒版", "migration_20261127_prefab_life_worldclass"] or \
                prefab_keys != 5 or prefab_nodes != 5:
            return fail("预制人生升级回读不符合迁移", observed=[prefab_topic, prefab_keys, prefab_nodes])

        readback = {}
        for key, sql in (
                ("switchesOff", "SELECT config_key, config_value FROM sys_config WHERE config_key IN ('feature.flag.appDiagnostics', "
                 "'feature.flag.playTogether', 'feature.flag.supportTickets', 'feature.flag.usageRecords', "
                 "'account.media.erasure.enabled', "
                 "'apple.login.nonce.mode') ORDER BY config_key"),
                ("medalRowsOff", "SELECT COUNT(*), SUM(status = '1') FROM growth_badge WHERE badge_code LIKE 'CLUB\\_INPERSON\\_%' "
                 "OR badge_code LIKE 'CLUB\\_LEADER\\_%'"),
                ("erasureJob", "SELECT status, cron_expression FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()'"),
                ("xmasLottery", "SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9921601 "
                 "AND description LIKE '%小红书私信「城瘾」参加千元抽奖%'"),
                ("xmasSecondShanghai", "SELECT (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9921601), "
                 "(SELECT COUNT(*) FROM cms_topic_chapter WHERE topic_id = 9921601), "
                 "(SELECT COUNT(*) FROM product_role WHERE topic_id = 9921601)"),
                ("applePassCheck", "SELECT COUNT(*) FROM platform_pass_order WHERE channel = 'JSAPI' AND is_test = 0"),
                ("i18nColumns", "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() "
                 "AND column_name = 'i18n'"),
                ("wrongI18nTables", "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() "
                 "AND table_name LIKE 'cms\\_preset\\_%'")):
            cur.execute(sql)
            readback[key] = [[str(v) if v is not None else None for v in row] for row in cur.fetchall()]
        expected_readback = {
            "switchesOff": [["account.media.erasure.enabled", "false"], ["apple.login.nonce.mode", "shadow"],
                            ["feature.flag.appDiagnostics", "false"], ["feature.flag.playTogether", "false"],
                            ["feature.flag.supportTickets", "false"],
                            ["feature.flag.usageRecords", "false"]],
            "medalRowsOff": [["7", "7"]], "erasureJob": [["0", "47 23 * * * ?"]], "xmasLottery": [["17"]],
            "xmasSecondShanghai": [["4", "6", "1"]], "applePassCheck": [["1"]], "i18nColumns": [["8"]],
            "wrongI18nTables": [["0"]]}
        report["steps"].append({"step": "release-readback", "rows": readback})
        if readback != expected_readback:
            return fail("发布集数据回读不符合迁移", observed={k: (readback[k], expected_readback[k])
                                                        for k in readback if readback[k] != expected_readback[k]})
        print("[4] 第一遍后预检全部符合 expectedAfterApply；(b) 段只出计数且 bean 全在新构建；整元票价、预制人生、"
              "开关全关、7 枚勋章停用、作业行、圣诞 17 主题抽奖文字、第二上海区域、8 个 i18n 列回读符合迁移")

        second, skipped, error = apply_all(release_ids, rerun=True)
        if error:
            return fail("第二遍（重跑）在 %s 失败" % error[0], problems=error[1])
        drift = {k: v for k, v in second.items() if v}
        report["steps"].append({"step": "run-2", "changedTables": second, "skippedAfterFreshApplied": skipped})
        if drift:
            return fail("第二遍不是零变更", drift=drift)
        if sorted(skipped) != sorted(i for i in release_ids if pack_by_id[i].get("rerunPolicy") == "PRECHECK_SKIP_APPLIED"):
            return fail("第二遍跳过的项与 pack 的 PRECHECK_SKIP_APPLIED 不一致", observed=skipped)
        print("[5] 第二遍：%d 个迁移实际重跑零变更（已声明的元数据列除外：%s）；%d 个只跑一次的项在新鲜预检 APPLIED 后跳过"
              % (len(second), report.get("rerunKnownDeltaObserved", "无"), len(skipped)))

        controls = []
        for migration_id, mutation, expected in RELEASE_NEGATIVE_CONTROLS:
            cur.execute(mutation)
            status = run_precheck(cur).get(migration_id)
            control = {"migrationId": migration_id, "expected": expected, "status": status}
            controls.append(control)
            if status != expected:
                return fail("发布集负控未转红：%s 判为 %s" % (migration_id, status), negativeControls=controls)
        cur.execute("INSERT INTO sys_job(job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status) "
                    "VALUES ('rehearsal', 'DEFAULT', 'noSuchBeanTask.run()', '0 0 * * * ?', '3', '1', '1')")
        beans = next(rows for names, rows in questions() if names[:2] == ["job_id", "bean"])
        bean_control = [r[1] for r in beans if r[3] != 1]
        controls.append({"check": "b1 job bean missing in new build", "expected": ["noSuchBeanTask"], "observed": bean_control})
        if bean_control != ["noSuchBeanTask"]:
            return fail("任务 bean 负控未转红", negativeControls=controls)
        report["steps"].append({"step": "negative-controls", "controls": controls})

        baseline_controls = []
        for migration_id, mutation, expected in NEGATIVE_CONTROLS:
            cur.execute(mutation)
            status = run_precheck(cur, PREVIOUS_PRECHECK_SQL).get(migration_id)
            control = {"migrationId": migration_id, "expected": expected, "status": status}
            if migration_id in SINGLE_APPLY:
                try:
                    rerun_action(prev_by_id[migration_id], status)
                except ValueError:
                    control["rerunRefused"] = True
                else:
                    return fail("单次执行迁移坏状态未拒绝重跑/跳过", negativeControl=control)
            baseline_controls.append(control)
            if status != expected:
                return fail("基线阶段负控未转红：%s 判为 %s" % (migration_id, status),
                            negativeControls=baseline_controls)
        report["steps"].append({"step": "baseline-negative-controls", "controls": baseline_controls})
        print("[6] 负控：发布集 %d/%d（+任务 bean 1 条）、基线阶段（10-29 预检）%d/%d 被判为预期状态"
              % (len(controls) - 1, len(RELEASE_NEGATIVE_CONTROLS), len(baseline_controls), len(NEGATIVE_CONTROLS)))

        # 直接重跑探针：只跑一次的项原样再跑，必须符合 pack.directRerun（先跑拒绝类，再跑会改数据的）。
        probes = []
        singles = [i for i in release_ids if pack_by_id[i].get("rerunPolicy") == "PRECHECK_SKIP_APPLIED"]
        for migration_id in sorted(singles, key=lambda i: pack_by_id[i]["directRerun"] != "REJECTED_NO_CHANGE"):
            before = schema_fingerprint(cur)
            problems = []
            ok = bs.run_file(cur, REPO / by_id[migration_id]["path"], "direct-rerun/" + migration_id, problems, keep_going=False)
            changed = changed_tables(before, schema_fingerprint(cur))
            observed = "REJECTED_NO_CHANGE" if not ok and not changed else "CHANGES_LIVE_DATA" if ok and changed else \
                "OTHER(ok=%s changed=%s)" % (ok, changed)
            probes.append({"migrationId": migration_id, "declared": pack_by_id[migration_id]["directRerun"],
                           "observed": observed, "changedTables": changed,
                           "stoppedAt": [list(p) for p in problems][:1]})
            if observed != pack_by_id[migration_id]["directRerun"]:
                return fail("直接重跑探针与 pack.directRerun 不符：%s" % migration_id, probe=probes)
        report["steps"].append({"step": "direct-rerun-probes", "probes": probes})
        print("[7] 直接重跑探针：%s" % ", ".join("%s=%s" % (p["migrationId"], p["observed"]) for p in probes))
    finally:
        c.close()

    # 探针库：只建到生产基线，复现 20261209 的两种失败、preset_tables 从中途补齐、旧形 Apple 消息表改名保留。
    probe_schema = a.schema + "_probe"
    create_schema(probe_schema)
    c = bs.connect(a, probe_schema)
    try:
        cur = c.cursor()
        results = build_stage_a(cur, PRODUCTION_LIKE_ROWS)
        error, _ = run_stage_b(cur)
        if results or error:
            return fail("探针库建库失败", problems=[list(r) for r in results] or error[1])
        steps = {}
        old_i18n = REPO / by_id["content_i18n_20261209"]["path"]
        problems = []
        ok = bs.run_file(cur, old_i18n, "probe/content_i18n_20261209", problems, keep_going=False)
        cur.execute("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND column_name = 'i18n'")
        steps["firstRun"] = {"ok": ok, "error": problems[0][3][:80] if problems else None, "statement": problems[0][1] if problems else None,
                             "i18nColumns": cur.fetchone()[0], "status": run_precheck(cur).get("content_i18n_preset_tables_20261222")}
        before = schema_fingerprint(cur)
        problems = []
        ok = bs.run_file(cur, old_i18n, "probe/content_i18n_20261209-again", problems, keep_going=False)
        steps["secondRun"] = {"ok": ok, "error": problems[0][3][:80] if problems else None,
                              "unchanged": before == schema_fingerprint(cur)}
        problems = []
        ok = bs.run_file(cur, REPO / by_id["content_i18n_preset_tables_20261222"]["path"], "probe/preset_tables", problems, keep_going=False)
        statuses = run_precheck(cur)
        steps["presetTables"] = {"ok": ok and not problems, "status": statuses.get("content_i18n_preset_tables_20261222"),
                                 "doNotRun": statuses.get("content_i18n_20261209")}
        cur.execute("CREATE TABLE platform_pass_apple_notification (notification_uuid CHAR(36) NOT NULL PRIMARY KEY, "
                    "payload_hash CHAR(64) NOT NULL, create_time DATETIME NOT NULL)")
        cur.execute("INSERT INTO platform_pass_apple_notification VALUES (UUID(), REPEAT('b', 64), NOW())")
        shape_before = run_precheck(cur).get("20261222_apple_pass_notification_shape")
        oks = []
        for mid in ("20261222_apple_pass", "20261222_apple_pass_notification_shape"):
            problems = []
            oks.append(bs.run_file(cur, REPO / by_id[mid]["path"], "probe/" + mid, problems, keep_going=False) and not problems)
        cur.execute("SELECT COUNT(*) FROM platform_pass_apple_notification_r6a")
        kept = cur.fetchone()[0]
        steps["oldAppleNotificationTable"] = {"statusBefore": shape_before, "ran": oks, "keptRows": kept,
                                              "statusAfter": run_precheck(cur).get("20261222_apple_pass_notification_shape")}
        report["steps"].append({"step": "probe-schema", **steps})
        expected_probe = {
            "firstRun": {"ok": False, "statement": 7, "i18nColumns": 5, "status": "PARTIAL"},
            "secondRun": {"ok": False, "unchanged": True},
            "presetTables": {"ok": True, "status": "APPLIED", "doNotRun": "DO_NOT_RUN"},
            "oldAppleNotificationTable": {"statusBefore": "NEEDED", "ran": [True, True], "keptRows": 1, "statusAfter": "APPLIED"}}
        mismatch = {k: steps[k] for k, v in expected_probe.items() if any(steps[k].get(x) != y for x, y in v.items())}
        if mismatch or "1146" not in (steps["firstRun"]["error"] or "") or "1060" not in (steps["secondRun"]["error"] or ""):
            return fail("探针库结果与 pack 记载不一致", probe=steps)
        print("[8] 探针库：20261209 首跑在第 7 条语句 1146 停（已加 5 列）、再跑 1060 不改库；preset_tables 补齐 8 列；"
              "旧形 Apple 消息表改名保留 %d 行、新表六列" % kept)

        # [8b] (b) 段 b10（没人能完成的传感器站点）与 b11（两张 IM 表的结构）：每个场景整份预检跑一遍，
        #      前后全库指纹必须相同（预检不写任何东西），输出只许有编号、计数与固定词。
        # 只在本连接上关掉 information_schema 统计缓存，让 b11 的行数估计在 ANALYZE 之后可比；预检文件本身不设任何变量。
        cur.execute("SET SESSION information_schema_stats_expiry = 0")

        def sensor_im_answers():
            before = schema_fingerprint(cur)
            answers = []
            run_precheck(cur, results=answers)
            found = {"unchanged": before == schema_fingerprint(cur),
                     "leaked": [m for m in RELEASE_SECRET_MARKERS if m in json.dumps(answers, default=str, ensure_ascii=False)]}
            for names, rows in answers:
                if names[0] == "sensor_check":
                    found["summary"] = dict(zip(names, rows[0]))
                elif names[:3] == ["completes", "play_id", "stop_id"]:
                    found["list"] = [list(r) for r in rows]
                elif names[:2] == ["im_table", "structure_state"]:
                    found["im"] = {r[0]: [r[1], r[2], r[3], None if r[4] is None else int(r[4])] for r in rows}
            return found

        def im_tables(shapes, rows):
            for table in IM_SCRIPT_COLUMNS:
                cur.execute("DROP TABLE IF EXISTS `%s`" % table)
            for table, ddl in shapes.items():
                cur.execute(ddl)
            for sql in rows:
                cur.execute(sql)
            for table in shapes:
                cur.execute("ANALYZE TABLE `%s`" % table)
                cur.fetchall()

        cur.execute("SELECT (SELECT COUNT(*) FROM cms_member_template WHERE validation_method = 7), "
                    "(SELECT COUNT(*) FROM cms_template_library WHERE validation_method = 7)")
        member_vm7, library_vm7 = cur.fetchone()
        zero = {"public_plays_affected": 0, "affected_stops": 0, "running_personal_runs": 0, "running_team_games": 0,
                "member_templates_vm7": member_vm7, "library_templates_vm7": library_vm7, "in_store_plays": 0,
                "in_store_stops": 0, "team_task_stops": 0, "listed_rows_limit": 200}
        absent = {"im_message_pin": ["ABSENT", None, None, None], "im_message_revision": ["ABSENT", None, None, None]}
        scenarios = []

        def scenario(name, summary=None, listed=None, im=None):
            got = sensor_im_answers()
            got_summary = {k: int(v) for k, v in got.get("summary", {}).items() if k != "sensor_check"}
            problems = [k for k, ok in (("writes", got["unchanged"]), ("leaked", not got["leaked"]),
                                        ("summary", summary is None or got_summary == summary),
                                        ("list", listed is None or got.get("list") == listed),
                                        ("im", im is None or got.get("im") == im)) if not ok]
            scenarios.append({"scenario": name, "unchanged": got["unchanged"], "summary": got_summary,
                              "list": (got.get("list") or [])[:8], "listRows": len(got.get("list") or []),
                              "im": got.get("im"), "problems": problems})
            return not problems

        ok = scenario("no affected play, both IM tables absent", zero, [], absent)
        for sql in SENSOR_PROBE_ROWS:
            cur.execute(sql)
        affected = dict(zero, public_plays_affected=2, affected_stops=3, running_personal_runs=1, running_team_games=1,
                        member_templates_vm7=member_vm7 + 3, library_templates_vm7=library_vm7 + 1,
                        in_store_plays=2, in_store_stops=2)
        ok = scenario("one stop of each sensor type; photo filter, draft and finished games not counted; in-store apart",
                      affected, [["NEVER", 98911, 98921, "still", "LIVE_TEMPLATE"],
                                 ["NEVER", 98912, 98922, "steps", "SNAPSHOT"],
                                 ["NEVER", 98912, 98924, "audio_clip", "SNAPSHOT"],
                                 ["IN_STORE_TICKET", 98914, 98926, "still", "LIVE_TEMPLATE"],
                                 ["IN_STORE_TICKET", 98916, 98928, "audio_clip", "LIVE_TEMPLATE"]]) and ok
        base_never = [["NEVER", 98911, 98921, "still", "LIVE_TEMPLATE"], ["NEVER", 98912, 98922, "steps", "SNAPSHOT"],
                      ["NEVER", 98912, 98924, "audio_clip", "SNAPSHOT"]]
        base_store = [["IN_STORE_TICKET", 98914, 98926, "still", "LIVE_TEMPLATE"],
                      ["IN_STORE_TICKET", 98916, 98928, "audio_clip", "LIVE_TEMPLATE"]]
        for sql in SENSOR_PROBE_PURE:
            cur.execute(sql)
        ok = scenario("pure-content free explore without a shop: NEVER, its running personal run counted",
                      dict(affected, public_plays_affected=3, affected_stops=4, running_personal_runs=2),
                      base_never + [["NEVER", 98961, 98981, "still", "LIVE_TEMPLATE"]] + base_store) and ok
        for sql in SENSOR_PROBE_SHOP:
            cur.execute(sql)
        store_three = base_store + [["IN_STORE_TICKET", 98961, 98981, "still", "LIVE_TEMPLATE"]]
        ok = scenario("the same play with one approved shop stop: IN_STORE_TICKET, running run no longer counted",
                      dict(affected, in_store_plays=3, in_store_stops=3), base_never + store_three) and ok
        for sql in SENSOR_PROBE_TEAM:
            cur.execute(sql)
        team = dict(affected, public_plays_affected=3, affected_stops=4, running_team_games=2, in_store_plays=3,
                    in_store_stops=3, team_task_stops=1)
        ok = scenario("TEAM task play: stop a task points to = TEAM_TASK, the other = NEVER; running games likewise",
                      team, base_never + [["NEVER", 98962, 98984, "steps", "SNAPSHOT"],
                                          ["TEAM_TASK", 98962, 98983, "still", "SNAPSHOT"]] + store_three) and ok
        for sql in SENSOR_PROBE_MANY:
            cur.execute(sql)
        got_list_ok = scenario("206 NEVER stops: 200 lines and a MORE line",
                               dict(team, public_plays_affected=4, affected_stops=206))
        many = sensor_im_answers().get("list") or []
        never = [r for r in many if r[0] == "NEVER"]
        if len(never) != 201 or never[-1] != ["NEVER", None, None, None, "MORE_NOT_LISTED=6"] or \
                [r[0] for r in many[201:]] != ["TEAM_TASK"] + ["IN_STORE_TICKET"] * 3:
            got_list_ok = False
            scenarios[-1]["problems"].append("limit")
        ok = got_list_ok and ok
        im_tables({"im_message_revision": IM_NEW_TABLES["im_message_revision"], "im_message_pin": IM_OLD_TABLES["im_message_pin"]},
                  ["INSERT INTO im_message_revision(message_id, conversation_id, actor_member_id, action, actor_role) "
                   "VALUES (1, 1, 1, 'EDIT', 'SENDER')",
                   "INSERT INTO im_message_pin(conversation_id, message_id, sort_no, pinned_by, create_time) "
                   "VALUES (1, 1, 1, 1, NOW()), (1, 2, 2, 1, NOW())"])
        ok = scenario("revision new structure, old pin with sort_no NOT NULL", im={
            "im_message_revision": ["NEW_STRUCTURE", None, None, 1],
            "im_message_pin": ["OTHER_STRUCTURE", None, "sort_no", 2]}) and ok
        im_tables({"im_message_revision": IM_OLD_TABLES["im_message_revision"], "im_message_pin": IM_NEW_TABLES["im_message_pin"]},
                  ["INSERT INTO im_message_revision(message_id, revision_no, content, editor_id, create_time) VALUES "
                   "(1, 1, 'rehearsal-secret-im-1', 1, NOW()), (1, 2, 'rehearsal-secret-im-2', 1, NOW()), "
                   "(2, 1, 'rehearsal-secret-im-3', 1, NOW())"])
        ok = scenario("old revision structure, pin new structure", im={
            "im_message_revision": ["OTHER_STRUCTURE", "conversation_id,actor_member_id,action,actor_role,previous_content,"
                                    "previous_extra_json,new_content", "revision_no,editor_id", 3],
            "im_message_pin": ["NEW_STRUCTURE", None, None, 0]}) and ok
        im_tables({}, [])
        ok = scenario("both IM tables dropped again", im=absent) and ok
        report["steps"].append({"step": "probe-b10-b11", "scenarios": scenarios})
        if not ok:
            return fail("b10 / b11 预检回答与探针输入不符，或预检改动了库", probe=scenarios)
        print("[8b] b10 / b11：%d 个场景（无受影响玩法、三种传感器各一、拍照滤镜不计、快照优先于实时模板、进行中个人局 / 团队局、"
              "探店另列、纯内容自由探索判 NEVER、加商家站后改判探店、组队任务站另列 TEAM_TASK、200 行上限；IM 表 ABSENT / NEW_STRUCTURE / OTHER_STRUCTURE 含多出的 NOT NULL 列）全部符合，"
              "每次整份预检前后全库指纹不变" % len(scenarios))
        cur.execute("DROP DATABASE `%s`" % probe_schema)
    finally:
        c.close()

    # 基线阶段风险探针：后台角色没有任何页面授权（全新库）时，20261013 的回读断言会在
    # 文件中途判假；该文件不是 requires=transaction，前面的 INSERT 已提交。10-29 预检对这种库判 NEEDED，
    # 10-29 包据此规定「20261013 判 NEEDED 时不得执行，交 owner 处置」。探针在独立 scratch 库复现它。
    fresh_schema = a.schema + "_fresh_roles"
    create_schema(fresh_schema)
    c = bs.connect(a, fresh_schema)
    try:
        cur = c.cursor()
        results = build_stage_a(cur, [])
        if results:
            return fail("风险探针建库失败", problems=[list(r) for r in results])
        status = run_precheck(cur, PREVIOUS_PRECHECK_SQL).get(HAZARD_MIGRATION)
        order = [m["migrationId"] for m in plan["stageB"]]
        error, _ = run_stage_b(cur, set(order[:order.index(HAZARD_MIGRATION) + 1]))
        cur.execute("SELECT COUNT(*) FROM sys_role_menu rm JOIN sys_role r ON r.role_id = rm.role_id "
                    "JOIN sys_menu m ON m.menu_id = rm.menu_id WHERE r.role_key = 'cy_operator' AND m.menu_type = 'C'")
        committed_pages = cur.fetchone()[0]
        probe = {"step": "hazard-probe-fresh-roles", "precheckStatus": status,
                 "stoppedAt": error[0] if error else None, "problems": error[1] if error else [],
                 "operatorPageGrantsCommittedBeforeStop": committed_pages}
        report["steps"].append(probe)
        if status != "NEEDED" or not error or error[0] != HAZARD_MIGRATION or committed_pages == 0:
            return fail("风险探针结果与 10-29 包记载不一致（pack 需要更新）", probe=probe)
        print("[9] 风险探针（基线阶段）：无页面授权的角色上 %s 预检判 NEEDED，执行在断言处停止，已提交 %d 条页面授权"
              % (HAZARD_MIGRATION, committed_pages))
        cur.execute("DROP DATABASE `%s`" % fresh_schema)
    finally:
        c.close()

    report["result"] = "PASS"
    write_report()
    print("PASS: 生产基线 %s 之上 %d 个发布迁移在 %s 上按序落库、重入零变更"
          % (pack["baseline"]["commit"][:8], len(release_ids), report["mysql"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
