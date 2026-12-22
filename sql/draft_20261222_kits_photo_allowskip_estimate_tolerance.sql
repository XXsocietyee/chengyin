-- review-1221 kits 车道:只改玩法配置,不动任何剧本 / 回复文字(业主 12-22 规则)。未执行。上线走 chengyin-db-migrate 只读预检 + 业主确认。
-- 每条都以「当前值仍是旧值」为前提:可重复执行,线上已改过则不动。字段都在 cms_member_template.advanced_config_json(同 draft_20261220_match_fail_reply_count_neutral.sql 的 JSON_SET 写法)。
--
-- ① K-P1-3 / B-S3:四个拍照站没有 allowSkip(其余拍照站都有)。夜里 / 下雨 / 人多 / 不想把照片交给第三方模型时只能硬拍满 maxTries 次才兜底放行;
--    z37 真机 乐队重聚 st4 因此卡死过(TIER1-z37 第 25 / 36 / 40 行)。补 "allowSkip": true,与其余拍照站一致。
--    模板:一猫三主 st1 9914641 · 乐队重聚 st4 9914744 · 毕业清仓 st1 9914841 · 旧物罢工 st3 9914343
-- ② Part B #8:爷爷的画 st7(模板 9914047,估数 1150 ±10)—— 提示专门提醒别多加一(1131 + 20 = 1151),可 1151 照样判过,过关又说「公元 1150 年」。
--    容差 10 → 0。猜数字现在数字两边有 −1 / +1(commit「猜数字数字两边加 −1 / +1 微调」),量程 1100–1250 能点准。
-- ③ Part B #22:迟到情书 st1(模板 9913341,数柱子 8 ±1)—— 过关说「八根，一根不少！」,7 根、9 根也判过。容差 1 → 0。
--    ⚠ ②③ 的副作用:服务端「差一点」档是 deviation ≤ tolerance × 3(AdvancedActionJudgement.submitEstimate),容差 0 时没有「差一点」,
--    不中一律「差得有点远」。业主不想要这个副作用就只执行 ①。
-- 字段已核:photoCheck.allowSkip 由 AdvancedActionJudgement 读(config.path("photoCheck").path("allowSkip"));estimate.tolerance 由 submitEstimate 读。

-- 预检(只读)
SELECT id, title,
       JSON_EXTRACT(advanced_config_json, '$.photoCheck.allowSkip') AS allow_skip,
       JSON_EXTRACT(advanced_config_json, '$.photoCheck.fallback') AS fallback,
       JSON_EXTRACT(advanced_config_json, '$.photoCheck.maxTries') AS max_tries
FROM cms_member_template WHERE id IN (9914641, 9914744, 9914841, 9914343);
SELECT id, title,
       JSON_EXTRACT(advanced_config_json, '$.estimate.answer') AS answer,
       JSON_EXTRACT(advanced_config_json, '$.estimate.tolerance') AS tolerance
FROM cms_member_template WHERE id IN (9914047, 9913341);

-- ① 拍照站补 allowSkip(只在 photoCheck 开着、还没有 allowSkip 时)
UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json, '$.photoCheck.allowSkip', TRUE),
    update_time = NOW()
WHERE id IN (9914641, 9914744, 9914841, 9914343)
  AND JSON_EXTRACT(advanced_config_json, '$.photoCheck.enabled') = TRUE
  AND JSON_EXTRACT(advanced_config_json, '$.photoCheck.allowSkip') IS NULL;

-- ② 爷爷的画 st7:容差 10 → 0
UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json, '$.estimate.tolerance', 0),
    update_time = NOW()
WHERE id = 9914047
  AND JSON_EXTRACT(advanced_config_json, '$.estimate.answer') = 1150
  AND JSON_EXTRACT(advanced_config_json, '$.estimate.tolerance') = 10;

-- ③ 迟到情书 st1:容差 1 → 0
UPDATE cms_member_template
SET advanced_config_json = JSON_SET(advanced_config_json, '$.estimate.tolerance', 0),
    update_time = NOW()
WHERE id = 9913341
  AND JSON_EXTRACT(advanced_config_json, '$.estimate.answer') = 8
  AND JSON_EXTRACT(advanced_config_json, '$.estimate.tolerance') = 1;

-- 回读
SELECT id, JSON_EXTRACT(advanced_config_json, '$.photoCheck.allowSkip') AS allow_skip
FROM cms_member_template WHERE id IN (9914641, 9914744, 9914841, 9914343);
SELECT id, JSON_EXTRACT(advanced_config_json, '$.estimate.tolerance') AS tolerance
FROM cms_member_template WHERE id IN (9914047, 9913341);
