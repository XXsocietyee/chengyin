-- TEST, after migration_ai_generation_log.sql. Leave legacy and non-shop rows unattributed.
ALTER TABLE ai_generation_log
    ADD COLUMN topic_id BIGINT NULL COMMENT '门店文字或语音转文字模型调用时服务端核验的主题';
