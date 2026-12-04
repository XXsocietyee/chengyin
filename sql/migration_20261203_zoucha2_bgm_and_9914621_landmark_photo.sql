-- 走查2 R7：20 套官方主题配置真实爵士/电影配乐 BGM + 修复《一猫三主》第1站(9914621/9914641)拍照为固定建筑/路牌
START TRANSACTION;

UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913001.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913001;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913101.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913101;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913201.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913201;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913301.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913301;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913401.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913401;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913501.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913501;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913601.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913601;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913701.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913701;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913801.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913801;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913901.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9913901;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9914001.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9914001;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9914101.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9914101;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9914201.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9914201;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9914301.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9914301;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9914401.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9914401;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9914501.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9914501;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9914601.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9914601;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9914701.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9914701;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9914801.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9914801;
UPDATE cms_topic SET audio_url = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9915101.mp3', audio_duration = 90, update_time = NOW() WHERE id = 9915101;

UPDATE cms_topic_node SET name = '1 · 永嘉路红砖街角', description = '站在永嘉路与陕西南路交叉口外侧公共人行道，拍下路牌、红砖老院墙或老洋房门头外立面。', update_time = NOW() WHERE id = 9914621 AND topic_id = 9914601;
UPDATE cms_member_template SET title = '1 · 永嘉路红砖街角', description = '站在永嘉路与陕西南路交叉口外侧公共人行道，拍下路牌、红砖老院墙或老洋房门头外立面。', photo_require_desc = '拍下永嘉路/陕西南路路牌、沿街红砖老院墙或老洋房门头等固定建筑景物（无需拍猫，不拍路人正脸）', advanced_config_json = '{"hintLadder":[{"cost":{"points":0},"type":"TEXT","level":1,"payload":"站在永嘉路与陕西南路交叉口外侧公共人行道，拍下路牌、红砖老院墙或老洋房门头即可。"},{"cost":{"points":0},"type":"TEXT","level":2,"payload":"无需寻找活体猫咪，拍下固定不变的街道建筑、路牌或红砖围墙即可通过。"},{"cost":{"points":0},"type":"ANSWER","level":3,"payload":"清晰拍下永嘉路/陕西南路路牌、沿街红砖墙或老洋房门头外景即可铸成手账卡。"},{"cost":{"points":0},"type":"SKIP","level":4}],"photoCheck":{"xp":0,"mode":"CARD","title":"拍下永嘉路路牌、红砖老院墙或洋房门头","enabled":true,"fallback":"pass","maxTries":2,"shotNote":"站在公共人行道拍摄固定建筑或路牌，无需拍猫、不拍路人正脸","cardStyle":"foil","cardTitle":"永嘉路红砖街角手账卡","requirement":"拍下永嘉路/陕西南路路牌、沿街红砖老院墙或老洋房门头等固定建筑景物（无需拍猫，不拍路人正脸）","minConfidence":55},"outcomeRules":{"fail":{"reply":"画面略暗或不够清晰，换个角度拍清路牌或红砖建筑外立面再试一次。"},"pass":{"reply":"第一张街角手账卡贴好了。周伯瞄了一眼你的照片：“没错，就是这排红砖墙头，走吧，顺着这条路往前找。”"},"version":1},"hintChallenge":{"kind":"tap","type":"tap","count":3,"prompt":"轻点三下红砖老院墙，标记永嘉路街角起点","target":3,"enabled":true,"targetTaps":3},"schemaVersion":1,"mistakeCooldownSec":3}', update_time = NOW() WHERE id = 9914641;

COMMIT;
