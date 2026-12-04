-- 纠正《替身》第 5 站（9914225/9914245，上海番禺路老影院/上影厂街区）：
-- 严格绑定上海在地文化与老上海影史，替换为周璇《天涯歌女》（1937 上海《马路天使》插曲），不再使用香港题材配乐。
START TRANSACTION;

UPDATE cms_topic_node
SET name = '5 · 听一段老上海金嗓子猜影史（番禺路老影院街区）',
    description = '戴上耳机听这段 1937 年在上海诞生的经典唱段，猜猜它出自周璇主演的哪部老上海电影。',
    update_time = NOW()
WHERE id = 9914225;

UPDATE cms_member_template
SET title = '5 · 听一段老上海金嗓子猜影史（番禺路老影院街区）',
    description = '戴上耳机听这段 1937 年在上海诞生的经典唱段，猜猜它出自周璇主演的哪部老上海电影。',
    question_name = '点击上方播放键听这段周璇演唱的《天涯歌女》，它最早出自 1937 年在上海拍摄的哪部左翼经典电影？',
    question_audio = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/quiz/shanghai-zhouxuan-9914245.mp3',
    advanced_config_json = '{"qa":{"xp":0,"mode":"PICK","multi":false,"title":"点击上方播放键听这段老上海唱段，这首《天涯歌女》最早出自周璇主演的哪部 1937 年上海经典电影？","audioUrl":"https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/zoucha2-20261203/quiz/shanghai-zhouxuan-9914245.mp3","enabled":true,"options":[{"id":"opt_1","label":"《马路天使》","correct":true,"fb":"答对了。1937 年袁牧之执导、明星影片公司在上海出品的《马路天使》，周璇凭《天涯歌女》和《四季歌》成为“金嗓子”。"},{"id":"opt_2","label":"《神女》","correct":false,"fb":"《神女》是 1934 年阮玲玉主演的无声默片，没有同期声插曲。"},{"id":"opt_3","label":"《渔光曲》","correct":false,"fb":"《渔光曲》由王人美主演，主题曲是任光作曲的《渔光曲》。"},{"id":"opt_4","label":"《十字街头》","correct":false,"fb":"《十字街头》由赵丹、白杨主演，同样是 1937 年上海名片，但不是周璇唱《天涯歌女》那部。"}],"maxTries":0},"hintLadder":[{"cost":{"points":0},"type":"TEXT","level":1,"payload":"1937 年由赵丹与周璇搭档主演，讲上海底层吹鼓手与茶楼歌女的故事。"},{"cost":{"points":0},"type":"ANSWER","level":2,"payload":"答案：《马路天使》。"},{"cost":{"points":0},"type":"SKIP","level":3}],"outcomeRules":{"pass":{"reply":"留声机唱针落下去的那一刻，番禺路和半个世纪前的霞飞路重了影——银幕外的人总记着她的笑，却很少有人听出尾音里那半拍停顿。"},"fail":{"reply":"再听两秒旋律——“天涯呀海角，觅呀觅知音”，是赵丹与周璇 1937 年在上海合演的那部经典。"},"version":1},"schemaVersion":1,"mistakeCooldownSec":2}',
    update_time = NOW()
WHERE id = 9914245;

COMMIT;
