-- 示范：为《替身》第 5 站（9914225/9914245）接入真实音频听歌/听配乐猜片名选择题（qa.audioUrl + question_audio）
START TRANSACTION;

UPDATE cms_topic_node
SET name = '5 · 听一段胶片配乐猜电影（番禺路老影院街区）',
    description = '戴上耳机点开这段经典弦乐前奏，猜猜它出自哪部海派经典电影。',
    update_time = NOW()
WHERE id = 9914225;

UPDATE cms_member_template
SET title = '5 · 听一段胶片配乐猜电影（番禺路老影院街区）',
    description = '戴上耳机点开这段经典弦乐前奏，猜猜它出自哪部海派经典电影。',
    question_name = '点击上方播放键听这段经典配乐（梅林茂《Yumeji''s Theme》），它最著名地出现在哪部华语经典电影中？',
    question_audio = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913101.mp3',
    advanced_config_json = '{"qa":{"xp":0,"mode":"PICK","multi":false,"title":"点击上方播放键听这段经典配乐，它最著名地出现在哪部华语经典电影中？","audioUrl":"https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/bgm/9913101.mp3","enabled":true,"options":[{"id":"opt_1","label":"《花样年华》","correct":true,"fb":"正是王家卫的《花样年华》，梅林茂的弦乐把克制与思念拉到了极致。"},{"id":"opt_2","label":"《重庆森林》","correct":false,"fb":"《重庆森林》的代表旋律是《California Dreamin''》和《梦中人》。"},{"id":"opt_3","label":"《霸王别姬》","correct":false,"fb":"《霸王别姬》以京剧锣鼓与赵季平的民族管弦乐为主。"},{"id":"opt_4","label":"《大话西游》","correct":false,"fb":"《大话西游》的标志配乐是《一生所爱》。"}],"maxTries":0},"hintLadder":[{"cost":{"points":0},"type":"TEXT","level":1,"payload":"王家卫执导，梁朝伟与张曼玉主演，旗袍、窄巷与慢镜头是标志。"},{"cost":{"points":0},"type":"ANSWER","level":2,"payload":"答案：《花样年华》。"},{"cost":{"points":0},"type":"SKIP","level":3}],"outcomeRules":{"pass":{"reply":"弦乐落下的一瞬间，你突然懂了那 0.9 秒的停顿——银幕外的人总以为那是 NG，其实那是她唯一一次忘了演戏。"},"fail":{"reply":"再点开听两秒弦乐的节拍，想想那部旗袍与窄巷的王家卫电影。"},"version":1},"schemaVersion":1,"mistakeCooldownSec":2}',
    update_time = NOW()
WHERE id = 9914245;

COMMIT;
