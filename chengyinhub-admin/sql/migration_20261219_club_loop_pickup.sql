-- ============================================================
-- 俱乐部聚会 · 找队友(pick-up teams)
-- 用途:
--   1) 找队友复用 play_team / play_team_member,只新增组队方式 join_mode=3(找队友:本场持票玩家开场前即时加入,
--      场次结束后队伍与群聊解散)。join_mode 已是 TINYINT,无需改列;本迁移不改 play_team 结构、不回填数据。
--   2) 新建 member_identity_verification:成员身份验证结论(cn 实名 / us ID check,地区无关)。
--      只存「谁、哪个地区、哪个服务商、是否通过、何时通过/撤销/过期」,不存姓名、证件号、照片等任何证件信息。
--      服务商尚未选定,本仓库没有写入方:表为空时所有人都是「未验证」,陌生人即时加入一律拒绝(fail-closed),
--      朋友凭加入码入队不受影响。
-- 前置条件:无(不依赖其它迁移的对象)。
-- 幂等:CREATE TABLE IF NOT EXISTS;重复执行无副作用。不插入 sys_config(feature.flag.pickupTeams 缺省即关闭)。
-- 时间:verified_at / revoked_at / expires_at 按 UTC 存储(读取方与 UTC_TIMESTAMP() 比较)。
-- 回滚(确认无服务商数据后):
--   DROP TABLE IF EXISTS member_identity_verification;
--   -- 找队友队伍改回仅邀请(按 id 逐批,带 WHERE):UPDATE play_team SET join_mode = 1 WHERE join_mode = 3 AND id IN (...);
-- ============================================================

CREATE TABLE IF NOT EXISTS member_identity_verification (
    id            BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    member_id     BIGINT       NOT NULL                COMMENT '会员 id(ums_member.id)',
    region        VARCHAR(8)   NOT NULL                COMMENT '验证地区:cn / us / ...(小写 ISO 3166-1 alpha-2)',
    provider      VARCHAR(32)  NOT NULL                COMMENT '验证服务商代码(待业主选定)',
    provider_ref  VARCHAR(128) DEFAULT NULL            COMMENT '服务商侧流水号(不含证件信息)',
    status        TINYINT      NOT NULL DEFAULT 0      COMMENT '0=处理中 1=已验证 2=未通过 3=已撤销',
    verified_at   DATETIME(3)  DEFAULT NULL            COMMENT '通过时间(UTC)',
    revoked_at    DATETIME(3)  DEFAULT NULL            COMMENT '撤销时间(UTC);非空即视为未验证',
    expires_at    DATETIME(3)  DEFAULT NULL            COMMENT '结论失效时间(UTC);为空表示不过期',
    create_time   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    update_time   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (id),
    UNIQUE KEY uk_miv_member_region_provider (member_id, region, provider),
    KEY idx_miv_member_status (member_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='成员身份验证结论(不含证件信息)';

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_name = 'member_identity_verification';

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 FROM information_schema.statistics
WHERE table_schema = DATABASE() AND table_name = 'member_identity_verification'
  AND index_name = 'uk_miv_member_region_provider' AND seq_in_index = 1 AND column_name = 'member_id'
  AND non_unique = 0;
