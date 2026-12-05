-- ============================================================
-- 一次性一口价优惠码（活动报名 & 主题自助购买结算页）
-- 后台批量/单条生成；一个码仅可使用一次（原子核销防并发复用）
-- ============================================================

CREATE TABLE IF NOT EXISTS cms_promo_code (
    id                   BIGINT         NOT NULL AUTO_INCREMENT COMMENT '主键ID',
    code                 VARCHAR(32)    NOT NULL                COMMENT '优惠码（大写字母+数字）',
    fixed_price          DECIMAL(10, 2) NOT NULL DEFAULT 0.01   COMMENT '固定一口价（元，>=0.01）',
    status               TINYINT        NOT NULL DEFAULT 0      COMMENT '状态：0=未使用 1=已使用 2=已作废',
    remark               VARCHAR(200)   DEFAULT NULL            COMMENT '备注',
    used_member_id       BIGINT         DEFAULT NULL            COMMENT '使用人会员ID',
    used_registration_id BIGINT         DEFAULT NULL            COMMENT '关联报名/订单ID',
    used_registration_no VARCHAR(64)    DEFAULT NULL            COMMENT '关联订单号',
    used_time            DATETIME       DEFAULT NULL            COMMENT '使用时间',
    create_by            VARCHAR(64)    DEFAULT ''              COMMENT '创建者',
    create_time          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    update_time          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (id),
    UNIQUE KEY uk_cms_promo_code_code (code),
    KEY idx_cms_promo_code_status_time (status, create_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='一次性一口价优惠码';

-- 后台菜单（幂等：仅当尚未存在 business:promoCode:list 时插入）
SET @promo_menu_exists = (SELECT COUNT(1) FROM sys_menu WHERE perms = 'business:promoCode:list');
SET @promo_parent_id = COALESCE(
    (SELECT parent_id FROM sys_menu WHERE perms = 'business:coupon:list' LIMIT 1),
    0
);

INSERT INTO sys_menu (menu_name, parent_id, order_num, path, component, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time, remark)
SELECT '一口价优惠码', @promo_parent_id, 95, 'promocode', 'business/promocode/index', 1, 0, 'C', '0', '0', 'business:promoCode:list', 'money', 'admin', NOW(), '一次性一口价优惠码管理'
FROM DUAL
WHERE @promo_menu_exists = 0;

SET @promo_menu_id = (SELECT menu_id FROM sys_menu WHERE perms = 'business:promoCode:list' LIMIT 1);

INSERT INTO sys_menu (menu_name, parent_id, order_num, path, component, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time)
SELECT '优惠码查询', @promo_menu_id, 1, '', NULL, 1, 0, 'F', '0', '0', 'business:promoCode:query', '#', 'admin', NOW()
FROM DUAL
WHERE @promo_menu_exists = 0 AND @promo_menu_id IS NOT NULL;

INSERT INTO sys_menu (menu_name, parent_id, order_num, path, component, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time)
SELECT '优惠码生成', @promo_menu_id, 2, '', NULL, 1, 0, 'F', '0', '0', 'business:promoCode:add', '#', 'admin', NOW()
FROM DUAL
WHERE @promo_menu_exists = 0 AND @promo_menu_id IS NOT NULL;

INSERT INTO sys_menu (menu_name, parent_id, order_num, path, component, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time)
SELECT '优惠码作废', @promo_menu_id, 3, '', NULL, 1, 0, 'F', '0', '0', 'business:promoCode:edit', '#', 'admin', NOW()
FROM DUAL
WHERE @promo_menu_exists = 0 AND @promo_menu_id IS NOT NULL;
