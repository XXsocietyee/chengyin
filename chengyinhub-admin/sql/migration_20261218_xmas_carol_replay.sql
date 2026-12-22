-- 2026-12-18 业主(1.06 走查问题 D「再买一张票 / 再玩一次要不要从头开」→ 要):16 城《圣诞颂歌》开放重玩。
-- 收尾页「再玩一次」走现有 /api/play/theme/replay:持有效票、上一局已结束、且是最新一局时新开一局(playInstanceId = replay:<旧局>),旧局与记录保留。
-- 只改发布态与草稿态主题运行配置里的 replayEnabled 一个键;两列均为合法 JSON(预检 16 行 JSON_VALID=1,原无此键)。重复执行结果不变。
UPDATE cms_topic
SET published_theme_runtime_config_json = JSON_SET(published_theme_runtime_config_json, '$.replayEnabled', true),
    theme_runtime_config_json = JSON_SET(theme_runtime_config_json, '$.replayEnabled', true),
    update_time = NOW()
WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
  AND JSON_VALID(published_theme_runtime_config_json) AND JSON_VALID(theme_runtime_config_json);
