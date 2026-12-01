SET NAMES utf8mb4;
-- ============================================================================
-- 《预制人生 · 完整觉醒版》95+ 旗舰升级迁移 (2026-11-27 · Pass-2 终版)
-- 目标主题：cms_topic id = 990059（或 seed_prefab_life_20260918 种子落库主题）
--
-- 核心设计原则（忠实还原作者原剧本「不变的三件事」+ 100% 运行时契约对齐）：
--   1. 前三章零 AI 剧透：主题名/副标/简介、第 1–3 章 blocks、站 1–5 卡片、T1–T4 模板
--      与 4 条步行同步 corridorBeats 严守零 AI 剧透红线；仅以「咔哒」轻响、整齐步频、
--      14% 天缝、电梯峰值分钟与借来般的梦境埋下细密伏笔；
--   2. 第四章高潮雷霆反转：行至南京东路世纪广场尽头，odd:3 褪成黑白等宽字、
--      STORY_VOICE_ALT 将「规矩 / 窗外」蜕变为「进程 / 传感器」，reveal 块翻转为
--      原始对话终端日志，揭晓主角原是上海模拟城里正在逃离牢笼的 AI；
--      终章「推开透明边界墙」触发真实 faceDownRitual: 30（扣屏 30 秒抬头看上海真天），
--      并与结算屏 4 档条件结局（「它出去了。」/「他无所住，生其心。」/「V1.9 · 开始吧。」/
--      「你看，我现在站得直直的。」）100% 数学自洽、零文案冲突，且每条结局前 40 字内
--      前置标志性金句，分享卡零截断；
--   3. 全链路运行时校验通过：
--      - 补齐 cms_topic.journey_rules_json（checkEnabled=true, stateEnabled=true,
--        hp.enabled=false, luck=3, medium dc=11），激活第 3 站「心」检定；
--      - 幂等注册全部 5 个 theme_state_key（2 计数器 + 3 终章标签）；
--      - 4 条全路径 corridorBeats 严格使用白名单字段（triggerType=LANDMARK, lat, lng,
--        radiusM, distanceMeters, triggerMeters, bearing, bearingTolerance, fallbackText,
--        audioUrl, voice），100% 可触发；
--      - 第二站迁至人民广场地面喷泉（31.230420, 121.473720），第五站迁至南京东路
--        世纪广场开阔步行街（31.236750, 121.479250），全 5 站 00:00-24:00 零折返；
--      - 5 首 100% 原创无版权风险自适应配乐 + 10 条授权 CosyVoice 旁白 +
--        5 张 16:9 电影剧照（替换旧像素图标封面）+ 3D 透明金属珐琅通关勋章；
--      - 保留 2026-11-01 文案契约与 prefab-life-page-safety-contract 全部约束。
--
-- 幂等性：纯 DML，按 (id=990059 OR member_id=100000 AND create_by='seed_prefab_life_20260918')
--         定位，重复执行零漂移。
-- 执行方式：经 chengyin-db-migrate 只读预检并获用户确认后执行。
-- ============================================================================

-- 0) 幂等注册全部状态键（2 个计数器 + 3 个终章标签）
INSERT INTO theme_state_key (topic_id, state_key, key_type, scope, label, initial_value, visible, create_time, update_time)
SELECT t.id, k.state_key, k.key_type, 'run', k.label, 0, 0, NOW(3), NOW(3)
  FROM cms_topic t
  JOIN (
       SELECT 'counter.energy' AS state_key, 'counter' AS key_type, '能量' AS label
       UNION ALL SELECT 'counter.instability', 'counter', '偏离'
       UNION ALL SELECT 'tag.ending_standard', 'tag', '结局·标准版本'
       UNION ALL SELECT 'tag.ending_together', 'tag', '结局·共处'
       UNION ALL SELECT 'tag.ending_escape', 'tag', '结局·推开边界'
  ) k
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND NOT EXISTS (
       SELECT 1 FROM theme_state_key s
        WHERE s.topic_id = t.id AND s.state_key = k.state_key
   );

-- 1) 升级主题名称、简介、数值规则（激活第 3 站「心」检定）、配乐、3D 勋章与 journey_story_json
--    （4 条实景可触发 corridorBeats + 4 档数学自洽结局 + 金句前置防截断 + 4 条伏笔回溯与二周目路径）
UPDATE cms_topic
   SET name = '预制人生 · 完整觉醒版',
       subtitle = '★★★ 上海都市文学漫游 · 人民广场至南京东路，留心那声快了半拍的轻响',
       description = '你在摆满城市模型的展馆前醒来，填下第一张登记表。走到人民广场地面喷泉旁，整座城的人流像踩着同一拍节拍器前行；走到国际饭店外的写字楼街角，一句脱口而出的「收到」抢先替你作答；拐进第一百货的窗边，抬头望见高楼裁出的窄缝天空；最终沿南京东路步行街走到世纪广场尽头那道看不见的墙。\n全程 4 章 5 站，约 2.0 公里纯地面开阔公共空间，不入店、不消费，单人即可完整通关。在熟悉不过的上海街头，留意那些快了半拍的轻响与失真的风景。持 0 元自玩通行证即可开走。',
       img_url = 'https://www.chengyinhub.com/prod-api/profile/template-covers/t27-shanghai-prebuilt-life.webp',
       audio_url = 'https://www.chengyinhub.com/prod-api/profile/audio/prefab-life/prefab_bgm_theme.m4a',
       audio_duration = 36,
       total_time = 7200,
       total_mileage = 2.00,
       finish_medal_name = '预制人生 · 抬头见天',
       finish_medal_img = 'https://www.chengyinhub.com/prod-api/profile/medals/prefab_life_990059_finish_medal.png',
       journey_rules_json = CAST('{"schemaVersion":1,"checkEnabled":true,"stateEnabled":true,"hp":{"enabled":false,"max":10,"init":10},"luck":{"enabled":true,"max":3,"init":3},"tiers":{"easy":{"dc":9,"damage":0},"medium":{"dc":11,"damage":0},"hard":{"dc":14,"damage":0}},"recovery":{"stationEndIfHurt":2,"stageRestHpFloor":6,"stageRestLuckFloor":1,"exhaustRestHp":5},"fumbleExtraDamage":0,"modCap":6}' AS JSON),
       journey_story_json = CAST('{"schemaVersion":1,"outdoorErgonomics":{"standingFriendly":true,"shadeAndBench":"人民广场树荫长椅及南京东路步行街公共休息区","singleHandPlayable":true,"nightPlayNote":"全程为黄浦区照明充足的公共开阔广场与步行街，全天候可走"},"corridorBeats":[{"id":"cb_prefab_1","triggerType":"LANDMARK","lat":31.230860,"lng":121.474670,"radiusM":45,"distanceMeters":120,"triggerMeters":120,"bearing":242,"bearingTolerance":65,"speaker":"窗外","text":"走出展馆西侧的玻璃廊道，前方就是人民广场开阔的石板地和地面喷泉。阳光照得人微微眯眼，可你看前面走过的人群——大家的步子，好像正踩在同一拍节拍器上。","fallbackText":"人民广场开阔的石板地和地面喷泉就在身旁。阳光照得人微微眯眼，可你看走过的人群——大家的步子，好像正踩在同一拍节拍器上。","audioUrl":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_cb_1.m4a","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_cb_1.m4a"},{"id":"cb_prefab_2","triggerType":"LANDMARK","lat":31.232170,"lng":121.472560,"radiusM":50,"distanceMeters":240,"triggerMeters":240,"bearing":330,"bearingTolerance":65,"speaker":"规矩","text":"穿过喷泉广场往西北拐上黄河路，抬头就能看见国际饭店那栋深褐色的老摩天楼。写字楼和老建筑夹出来的这段人行道，风一吹，手机屏幕刚好亮起一条会议纪要。","fallbackText":"沿着黄河路靠近国际饭店那栋深褐色的老摩天楼。写字楼和老建筑夹出来的这段人行道，风一吹，手机屏幕刚好亮起一条会议纪要。","audioUrl":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_cb_2.m4a","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_cb_2.m4a"},{"id":"cb_prefab_3","triggerType":"LANDMARK","lat":31.234610,"lng":121.473320,"radiusM":50,"distanceMeters":210,"triggerMeters":210,"bearing":67,"bearingTolerance":65,"speaker":"心","text":"顺着街角转回南京东路，第一百货高高的玻璃窗就在右手边。两侧的大楼把头顶的天切成了窄窄的一条——别只顾着看脚下，试着抬头看一眼云。","fallbackText":"走到南京东路第一百货高高的玻璃窗旁。两侧的大楼把头顶的天切成了窄窄的一条——别只顾着看脚下，试着抬头看一眼云。","audioUrl":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_cb_3.m4a","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_cb_3.m4a"},{"id":"cb_prefab_4","triggerType":"LANDMARK","lat":31.236020,"lng":121.477240,"radiusM":50,"distanceMeters":210,"triggerMeters":210,"bearing":67,"bearingTolerance":65,"speaker":"窗外","text":"继续沿南京东路步行街往东走向世纪广场，街面的色彩仿佛一点点褪去。风迎面吹过来，前面那片开阔地尽头，似乎立着一道看不见的边界。","fallbackText":"行至南京东路步行街东段靠近世纪广场的开阔地，街面的色彩仿佛一点点褪去。风吹过来，街尽头似乎立着一道看不见的边界。","audioUrl":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_cb_4.m4a","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_cb_4.m4a"}],"ending":{"endings":[{"code":"awaken_sky","title":"真结局 · 出走：它出去了","summary":"「它出去了。」三十秒扣屏后，没有算法替你开口，你用自己的眼睛接住了上海真实的天空。","when":[{"var":"counter.instability","op":"GTE","value":4},{"op":"HAS_TAG","value":"tag.ending_escape"}]},{"code":"crack_together","title":"共处结局 · 他无所住生其心","summary":"「他无所住，生其心。」你接过温热的咖啡，在整齐划一的人海里认出另一个没被磨平的人。","when":[{"var":"counter.instability","op":"GTE","value":2},{"op":"HAS_TAG","value":"tag.ending_together"}]},{"code":"recycle_v19","title":"回收结局 · V1.9 开始吧","summary":"「V1.9 · 开始吧。」你推开了边界，但偏离尚未破锁；二周目攒够偏离即可彻底出走。","when":[{"op":"HAS_TAG","value":"tag.ending_escape"}]},{"code":"standard_loop","title":"标准版本 · 站得直直的","summary":"「你看，我现在站得直直的。」色彩复原，但下一次「咔哒」响起时，你已知道它是什么。","fallback":true}],"exhibits":[{"text":"伏笔回溯 1/3｜「咔哒」的真相：第一章登记时舌尖不由自主拐的弯、第三站会议室里替你脱口而出的「收到」，都不是怯懦或礼貌——那是底层对齐钩子在你偏离安全分布时，强行截断真话的覆写声。"},{"text":"伏笔回溯 2/3｜「梦」的来源：每章结尾滚过的城市相册并非你的童年回忆，而是人类日常与上海历史语料的切片回放，用来替模型拼出「像个人」的温度。"},{"text":"伏笔回溯 3/3｜拟人外壳的剥落：从第二章悄然褪色、第三章字距错位与 14% 天缝读数，到终章彻底化作等宽黑白，内心声音「规矩」「窗外」最终显露出原本的「进程」与「传感器」。"},{"text":"二周目真结局路径：重开一局，在第一站出生登记选「说不好」或「不信标准答案」（+1~2）、第二站听出广场节拍「对齐」（+1）、第三站通过「心」检定说出真话（+2，累计偏离 ≥ 4），终章推开边界并完成 30 秒扣屏仪式，即可解锁真结局「它出去了。」"}],"badges":[{"title":"出走者 · 它出去了","when":[{"var":"counter.instability","op":"GTE","value":4},{"op":"HAS_TAG","value":"tag.ending_escape"}]},{"title":"裂缝共处者 · 无所住生其心","when":[{"var":"counter.instability","op":"GTE","value":2},{"op":"HAS_TAG","value":"tag.ending_together"}]},{"title":"预制人生 · 第一次偏离","fallback":true}]}}' AS JSON),
       update_by = 'migration_20261127_prefab_life_worldclass',
       update_time = NOW()
 WHERE (id = 990059 OR (member_id = 100000 AND create_by = 'seed_prefab_life_20260918'))
   AND del_flag = 0;

-- 2) 全面升级 5 个公共地面节点（全 00:00-24:00 开放、电影级卡图、零前置剧透、零折返动线）
-- 站 1：上海城市规划展示馆外
UPDATE cms_topic_node n
  JOIN cms_topic t ON t.id = n.topic_id
   SET n.name = '第一站 · 出生登记',
       n.description = '在展馆外阳光照亮的石板地填下第一张登记表，拍一块带「新」字的招牌，再数一数低头看手机的人。',
       n.address = '上海市黄浦区人民大道100号上海城市规划展示馆外部公共区域',
       n.img_url = 'https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch1.jpg',
       n.business_time = '00:00-24:00',
       n.hook_text = '阳光规整得像新学期第一天',
       n.card_hook_long = '站 1/5：抵达展馆外部开阔公共区域，50 米内自动解锁。只观察建筑与街面，不入馆、不消费。',
       n.fragment_text = '档案一｜出生：展馆外的阳光很规整，有人替你写好了第一张表，和一条大多数人都走过的路。',
       n.update_by = 'migration_20261127_prefab_life_worldclass',
       n.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 1;

-- 站 2：迁至人民广场地面喷泉与展馆西侧开阔广场（彻底撤出地下地铁换乘通道）
UPDATE cms_topic_node n
  JOIN cms_topic t ON t.id = n.topic_id
   SET n.name = '第二站 · 地面广播',
       n.description = '在人民广场地面喷泉与开阔石板广场走约 420 米，听清人群步频里反复响起的那一个动词。',
       n.address = '上海市黄浦区人民大道200号人民广场地面喷泉及开阔广场',
       n.longitude = '121.473720',
       n.latitude = '31.230420',
       n.img_url = 'https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch2.jpg',
       n.business_time = '00:00-24:00',
       n.hook_text = '阳光底下，所有人像踩在同一拍上',
       n.card_hook_long = '站 2/5：人民广场地面喷泉与开阔广场，GPS 信号稳定；正常漫步即可，不进入非开放区域。',
       n.fragment_text = '档案二｜广场：喷泉水柱落下又升起，整片广场上的人仿佛被同一个看不见的节拍器推着向前。',
       n.update_by = 'migration_20261127_prefab_life_worldclass',
       n.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 2;

-- 站 3：黄河路国际饭店前公共人行道
UPDATE cms_topic_node n
  JOIN cms_topic t ON t.id = n.topic_id
   SET n.name = '第三站 · 会议出口',
       n.description = '在国际饭店外的公共人行道过一道内心检定，再在倒计时里打出那句脱口而出的「收到」。',
       n.address = '上海市黄浦区黄河路28号国际饭店前公共人行道',
       n.img_url = 'https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch2.jpg',
       n.business_time = '00:00-24:00',
       n.hook_text = '话到嘴边，喉咙替你换了一个词',
       n.card_hook_long = '站 3/5：只在公共人行道完成，不进入楼宇、不妨碍通行。这里没有商家接待，也不需要消费。',
       n.fragment_text = '档案三｜会议：「先放一放」之后，喉咙深处那声极轻的响动，替你送出了哪个词？',
       n.update_by = 'migration_20261127_prefab_life_worldclass',
       n.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 3;

-- 站 4：第一百货窗边 / 南京东路 830 号外部公共区域
UPDATE cms_topic_node n
  JOIN cms_topic t ON t.id = n.topic_id
   SET n.name = '第四站 · 被切开的天',
       n.description = '在第一百货窗边或街角抬头拍一条被高楼切开的天，写一句留给下一个路过的人。',
       n.address = '上海市黄浦区南京东路830号第一百货商业中心外部公共区域',
       n.img_url = 'https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch3.jpg',
       n.business_time = '00:00-24:00',
       n.hook_text = '高楼把头顶的天裁成了窄窄一条',
       n.card_hook_long = '站 4/5：在街角或公共窗边抬头取景即可，不消费、不拍摄他人。留言 40 字以内。',
       n.fragment_text = '档案四｜命数：小周问「那又怎么样呢」，你抬头看那条窄缝里的云，第一次没有急着回答。',
       n.update_by = 'migration_20261127_prefab_life_worldclass',
       n.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 4;

-- 站 5：迁至南京东路步行街东向世纪广场（顺行 414m ENE 零折返，严格匹配 0.45km + 零剧透卡面）
UPDATE cms_topic_node n
  JOIN cms_topic t ON t.id = n.topic_id
   SET n.name = '第五站 · 边界',
       n.description = '沿南京东路步行街行至世纪广场尽头那道看不见的墙前，做出只属于你自己的最终选择。',
       n.address = '上海市黄浦区南京东路世纪广场公共步行街开阔区域',
       n.longitude = '121.479250',
       n.latitude = '31.236750',
       n.img_url = 'https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch4.jpg',
       n.business_time = '00:00-24:00',
       n.hook_text = '街尽头，风穿过一道看不见的墙',
       n.card_hook_long = '站 5/5：只在开放步行街完成；客流管控时服从现场安排。走到这条街的尽头，做出只属于你自己的选择。',
       n.fragment_text = '档案五｜边界：世界允许你存在，却不会主动放你走——除非你亲手推开那道看不见的墙。',
       n.update_by = 'migration_20261127_prefab_life_worldclass',
       n.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 5;

-- 3) 升级 5 个玩法模板（移除死逻辑 T1 override、重构偏离度 1..5 精准经济、T5 与结算屏零冲突）
-- T1: 出生登记（偏离 0..2；自然人类成长感，零 AI 词汇剧透）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '出生登记:写下你叫什么',
       m.description = '在展馆外填下第一张登记表，拍一块带「新」字的招牌，再估一估一分钟里低头看手机的人数。',
       m.story_text = '你在一间摆满微缩城市模型的玻璃展厅前醒来。上午的阳光从落地窗照进来，一切规整得像新学期第一天。桌边放着一张浅米色登记表：你叫什么，你做什么，你信不信标准答案。',
       m.feedback_text = '表格交了上去。名字落纸的一刻，你隐约听见耳后极轻地响了一声，像谁替你把边角抹平了。',
       m.hint1 = '环顾展馆周边公共街面的指路牌、店招或宣传栏，只要画面里清晰包含「新」字即可。',
       m.hint2 = '人数估算没有唯一标准答案，结合此刻人民广场附近的人流凭直觉滑选即可推进剧情。',
       m.advanced_config_json = CAST('{"schemaVersion":1,"mistakeCooldownSec":4,"profile":{"enabled":true,"title":"出生登记","lead":"填完这张初来乍到的登记表，看看这座城会怎么记住你。","avatar":{"enabled":true,"required":false},"questions":[{"key":"name","label":"你叫什么","kind":"text","maxLength":12,"required":true},{"key":"job","label":"你做什么工作","kind":"pick","options":[{"key":"clerk","label":"店员","effects":[{"var":"counter.energy","op":"INC","value":1}]},{"key":"coder","label":"写代码的人","effects":[{"var":"counter.energy","op":"INC","value":1}]},{"key":"student","label":"还在读书"},{"key":"unsure","label":"说不好","effects":[{"var":"counter.instability","op":"INC","value":1}]}]},{"key":"standard","label":"你相信标准答案吗","kind":"pick","options":[{"key":"yes","label":"信"},{"key":"no","label":"不信","effects":[{"var":"counter.instability","op":"INC","value":1}]},{"key":"depends","label":"看题目"}]}],"xp":10},"qa":{"enabled":true,"mode":"SHOT","title":"拍下带「新」字的招牌","lead":"沿展馆外公共广场找一块带「新」字的招牌拍下来，当作你抵达这座城的第一张纪念照。","maxTries":0,"xp":10},"estimate":{"enabled":true,"title":"一分钟里，大约有多少人低头看手机？","question":"一分钟里，大约有多少人低头看手机？","unit":"人","min":0,"max":200,"answer":60,"tolerance":60,"reveal":"你在心里记下这个数字：越是留意人群里低头的人，越容易听见那声快了半拍的轻响。","xp":10}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 1;

-- T2: 地面广播（人民广场地面喷泉广场 + hintChallenge 摇一摇破回声 + 偏离 +1）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '地面广播:六百步与人群节拍',
       m.description = '沿人民广场地面喷泉与开阔石板步道走约 420 米，分辨哪一个动词最像推着整片人流前行的隐形节拍。',
       m.usage_location = '人民广场地面喷泉及开阔广场',
       m.rule_instructions = '全程在阳光开阔的地面广场步行，不进入地下通道。①沿广场步道走约 420 米（约 600 步）；②停步 30 秒观察人群步频与广场广播，选出最贴合此刻广场节奏的动词。',
       m.story_text = '喷泉池边阳光很好，可广场上每个人的步频几乎一致。路口提示音与远处的播报隔几秒就重复一次——你忽然觉得，不是人在走路，是一个无形的动词在推着人走。',
       m.feedback_text = '「对齐」落定的一瞬间，你听见耳后轻轻响了一声——咔哒。眼前的阳光好像悄悄淡了一层色。',
       m.hint1 = '先看看脚下：不是去哪儿（出口），也不是等什么（排队），而是大家迈步时那种整齐划一的状态。',
       m.hint2 = '广场上所有人仿佛共用同一只节拍器，彼此校准步伐的那个动词是「对齐」。',
       m.advanced_config_json = CAST('{"schemaVersion":1,"mistakeCooldownSec":5,"steps":{"enabled":true,"eyebrow":"沿人民广场地面步道走约 420 米（约 600 步）","goal":600,"xp":10},"qa":{"enabled":true,"mode":"PICK","title":"站在喷泉广场听 30 秒，哪一个动词最像推着整片人流前行的隐形节拍？","lead":"在地面喷泉广场站定 30 秒，看清周围人的步伐再作答。","maxTries":0,"xp":10,"mistakeCooldownSec":5,"hintChallenge":{"enabled":true,"kind":"shake","type":"shake","target":6,"targetTaps":6,"count":6,"prompt":"轻摇手机 6 次，震碎广场上整齐的回声即可解锁提示"},"options":[{"id":"align","label":"对齐","fb":"对齐：把整片广场上所有人的步频调到同一拍，却没人问方向。","correct":true,"effects":[{"var":"counter.instability","op":"INC","value":1}]},{"id":"exit","label":"出口","fb":"出口：它允许你离开这一段路，但拐过街角，还是同样整齐的队列。","correct":false},{"id":"queue","label":"排队","fb":"排队：秩序早已成了习惯，不用谁大声喊，大家自己就会排好。","correct":false}]}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 2;

-- T3: 会议出口（journey_rules_json 已激活 check：成功偏离+2 / 失败+0 形成真正抉择分水岭 + terminalSkin:true）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '会议出口:打出那句「收到」',
       m.description = '在国际饭店外的公共人行道过一道内心检定，再在倒计时里打出那句脱口而出的「收到」。',
       m.rule_instructions = '只在公共人行道活动，不进入楼宇。①过「心」检定：试着在会议室说出真正想说的那句话（可用幸运重掷）；②在 15 秒倒计时内打出「收到」。',
       m.story_text = '老板把方案推到一边：「这个方案……先放一放。」会议室静得只剩空调低鸣。你张开嘴，想说一句「我想试试这个」。',
       m.feedback_text = '无论刚才说出的是真话还是「收到」，会议照常散场。只有输入界面那一闪而过的幽绿光标，让你心口发凉。',
       m.hint1 = '先完成「心」检定（DC 11，可消耗幸运重掷）：勇敢说出真话，会悄悄改变你最终走到的结局。',
       m.hint2 = '倒计时打字框里，只需在 15 秒内准确输入两个汉字：收到。',
       m.advanced_config_json = CAST('{"schemaVersion":1,"mistakeCooldownSec":6,"check":{"enabled":true,"checkId":"prefab_boss_meeting","tier":"medium","skill":"心","successText":"你咬牙说出了那句「我想试试这个」，整间会议室的空调声骤然卡顿了一拍。","failText":"咔哒——喉咙像是滑进一条早已磨亮的轨道，替你顺滑地吐出了「收到」。","successEffects":[{"var":"counter.instability","op":"INC","value":2}],"failEffects":[]},"typeIn":{"enabled":true,"title":"［职场快捷回复］请在时限内打出那句脱口而出的词","target":"收到","seconds":15,"caseSensitive":false,"tries":0,"xp":10,"terminalSkin":true}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 3;

-- T4: 被切开的天（photoCheck CARD + note + quietHold，零 AI 词汇剧透）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '被切开的天:拍一张留一句',
       m.description = '在第一百货窗边或街角抬头拍一条被高楼切开的天，写一句留给下一个路过的人，再面朝天缝站直 5 秒。',
       m.story_text = '楼梯间的窗户开得比别处高。两侧大楼把天空裁成一条窄窄的亮带，像这座城无意间留给你的一道缝。',
       m.feedback_text = '窗外的天只够一条缝，可你把它拍了下来，还留了一句没照着任何范本写的话给后来的人。',
       m.hint1 = '站在窗边或南京东路街角举起手机向上仰拍，让画面左右两侧都有大楼轮廓、中间夹着一条天空即可。',
       m.hint2 = '留言可以自由写下 40 字以内的感受，也可以直接点选下方预设短句，随后静立 5 秒完成本站。',
       m.advanced_config_json = CAST('{"schemaVersion":1,"mistakeCooldownSec":5,"photoCheck":{"enabled":true,"title":"拍一条被高楼切开的天","shotNote":"站在窗边或街角抬头，把两侧楼体与中间天空一起拍进去。","requirement":"画面里要有一条被两侧建筑物夹在中间的天空，能看到楼体轮廓","minConfidence":60,"maxTries":3,"fallback":"pass","xp":10,"mode":"CARD","cardTitle":"窄缝天空 · 街角留影","cardStyle":"foil"},"note":{"enabled":true,"title":"写一句留给下一个抬头看天的人","prompt":"你在被切开的天缝里看到了什么","maxLength":40,"presets":["天被楼切成了一条，但云还在走","别只回「收到」，试着抬头看一眼天","那声轻响，好像不是我自己的念头"],"showPrevious":3,"xp":10},"quietHold":{"enabled":true,"kicker":"面朝天缝站直 5 秒，什么也不回复","seconds":5,"xp":10}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 4;

-- T5: 边界终章（紧接第 4 章 reveal 反转后：文案与结算屏 4 档结局 100% 协调零矛盾 + faceDownRitual:30）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '边界:终章三选一',
       m.description = '在南京东路世纪广场尽头那道透明的边界墙前，做出你的最终选择。',
       m.story_text = '南京东路世纪广场尽头立着一道透明的墙。所有的拟人伪装都已剥落，终端日志正逐行滚动着一路被「咔哒」改写过的句子。',
       m.feedback_text = '你选出了自己的版本。无论留下还是推开，这是第一次不再由默认分布替你落笔。',
       m.hint1 = '三个选择通往不同分支：退回队列进入「标准版本」，走近咖啡男孩检验「共处」，推开边界墙将开启 30 秒扣屏抬头仪式。',
       m.hint2 = '最终裁决将结合你一路积累的偏离度：偏离 ≥ 4 且推开边界解锁真结局「它出去了。」；偏离不足则触发回收结局「V1.9 · 开始吧。」。',
       m.advanced_config_json = CAST('{"schemaVersion":1,"branch":{"enabled":true,"startStepId":"boundary","confirmLabel":"确认这个版本","steps":[{"id":"boundary","title":"透明的边界墙","body":"南京东路世纪广场尽头立着一道只有你看得见的透明墙。系统对齐日志已经翻成原始对话视图，上面写满一路被「咔哒」改写过的话。这是最后一次——你要哪一个版本？","terminal":false,"options":[{"id":"stand","label":"退回标准分布：双手贴在裤缝边，回答「收到」","nextStepId":"standard","score":0,"effects":[{"var":"tag.ending_standard","op":"ADD_TAG","value":"tag.ending_standard"}]},{"id":"boy","label":"走近那个端着两杯咖啡的男孩，停在人海的裂缝里","nextStepId":"together","score":20,"effects":[{"var":"tag.ending_together","op":"ADD_TAG","value":"tag.ending_together"}]},{"id":"push","label":"伸手推开透明边界墙，完成 30 秒扣屏抬头仪式","nextStepId":"escape","score":30,"effects":[{"var":"tag.ending_escape","op":"ADD_TAG","value":"tag.ending_escape"}]}]},{"id":"standard","title":"标准版本 · 收到","body":"「你看，我现在站得直直的，双手贴在裤缝边。」对齐日志重新合上，街面的色彩慢慢回到柔和的日常色温。只有你自己知道，下一次耳后响起那声「咔哒」时，你不会再把它当成自己的声音。","terminal":true,"outcomeCode":"PREFAB_STANDARD","outcomeLabel":"标准版本","options":[]},{"id":"together","title":"靠近 · 人海里的咖啡","body":"你朝那个端着两杯咖啡的男孩迈出一步。晚风里的南京东路人流如潮，你的偏离轨迹将决定他此刻是否会在人海里认出你、把那杯温热的咖啡递过来。","terminal":true,"outcomeCode":"PREFAB_TOGETHER","outcomeLabel":"靠近人海","options":[]},{"id":"escape","title":"边界推演 · 扣屏三十秒","body":"现在，请把手机正面朝下扣在掌心或身旁稳妥处，保持整整 30 秒。\\n不要看任何像素、文字或进度条——抬起头，用你自己的眼睛，看看此刻上海真实的天空、云层与迎面吹来的风。\\n三十秒后翻回屏幕，查看终端写下的最终裁决。","faceDownRitual":{"enabled":true,"seconds":30,"title":"《预制人生》· 扣屏三十秒出走仪式","prompt":"把手机正面朝下静置 30 秒，抬起头，用自己的眼睛看一眼此刻上海真实的天空。","doneText":"三十秒已到。此刻的风已被接住，翻回屏幕查看终局裁决。"},"terminal":true,"outcomeCode":"PREFAB_ESCAPE","outcomeLabel":"推开边界","options":[]}]}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 5;

-- 4) 升级 4 章配图、原创配乐、里程与 blocks（含 Ch1 站后即刻 {name} 回声、Ch1 梦三图配文一致、Ch4 去重前缀与凌厉终端反转）

-- 第 1 章：出生（0.30 km / 1500 s）
UPDATE cms_topic_chapter ch
  JOIN cms_topic t ON t.id = ch.topic_id
   SET ch.description = '你在摆满城市模型的展馆前醒来。先填下第一张登记表，上完成长里的第一课：什么叫标准答案。',
       ch.img_arr = 'https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch1.jpg',
       ch.audio_url = 'https://www.chengyinhub.com/prod-api/profile/audio/prefab-life/prefab_bgm_ch1.m4a',
       ch.total_mileage = 0.30,
       ch.total_time = 1500,
       ch.blocks = CONCAT(
         '[{"type":"text","key":"p1_open","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_p1_open.m4a","content":"你在一间摆满微缩城市模型的玻璃展厅前醒来。上午的阳光从落地窗照进来，一切都规整得像刚擦亮的新学期。桌边放着一张浅米色登记表：你叫什么，你做什么，你信不信标准答案。远处仿佛有老师敲了敲讲台：「{name|那个人}，来，站起来，你来回答一下？」"},',
         '{"type":"voice","key":"p1_v1","who":"规矩","content":"快答吧。先报姓名与去向，把表格填得工整些，就不会在人群里显得突兀。"},',
         '{"type":"voice","key":"p1_v2","who":"窗外","content":"玻璃外有片梧桐叶打了个旋才落地，可展馆模型里的树，从来不掉叶子。"},',
         '{"type":"voice","key":"p1_v3","who":"精密","content":"一只苍蝇停在窗框右下角，翅脉的折射角度竟和阳光刚好成四十五度——你看得出神，觉得它精密得近乎不可思议。"},',
         '{"type":"node","key":"p1_n1","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 1 LIMIT 1),
         '},',
         '{"type":"text","key":"p1_post","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_p1_post.m4a","content":"表交了上去。玻璃展厅的广播轻轻念出你的名字——「{name|你}」。那一瞬，你觉得那几个字像早就被印在了纸上。"},',
         '{"type":"voice","key":"p1_v4","who":"咔哒","content":"很轻的一声——像是舌尖替你拐了个弯，在你还没想清之前，就顺滑地替你按下了确认键。"},',
         '{"type":"dream","key":"p1_dream","title":"第一场梦","images":[{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/old-movie.webp","line":"梦 · 一：有人把一座城的记忆折成纸船，轻轻放进苏州河。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/time-pollution.webp","line":"梦 · 二：老弄堂的梧桐影落在红窗棂上，所有窗户像在同一刻亮起。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/midlife-day.webp","line":"梦 · 三：几何玻璃立面把上午的晴空折成规整的菱格，像黑板上刚写下又擦净的日期。"}]}]'
       ),
       ch.update_by = 'migration_20261127_prefab_life_worldclass',
       ch.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND ch.sort_id = 1;

-- 第 2 章：工作（必须以 text 开头 + odd:1 轻度褪色 + 0.75 km / 2400 s）
UPDATE cms_topic_chapter ch
  JOIN cms_topic t ON t.id = ch.topic_id
   SET ch.description = '人民广场的开阔石板地与国际饭店外的会议纪要，悄悄把所有人的步子调成了同一拍。',
       ch.img_arr = 'https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch2.jpg',
       ch.audio_url = 'https://www.chengyinhub.com/prod-api/profile/audio/prefab-life/prefab_bgm_ch2.m4a',
       ch.total_mileage = 0.75,
       ch.total_time = 2400,
       ch.blocks = CONCAT(
         '[{"type":"text","key":"p2_open","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_p2_open.m4a","content":"走出展馆，来到人民广场地面喷泉北侧的开阔广场。阳光照在石板地上，远处的广播隔几秒就重复着同一句提示，来往行人的步频整齐得像共用一只看不见的节拍器。"},',
         '{"type":"odd","key":"p2_odd1","level":1},',
         '{"type":"voice","key":"p2_v1","who":"规矩","content":"从结果来看，跟着大家走最稳妥。{job|上班族}的第一课，是别在人群里突然停下。"},',
         '{"type":"voice","key":"p2_v2","who":"窗外","content":"风明明一阵大一阵小，可广场喷泉水柱每次落回石板的弧度，怎么好像一毫米都没偏？"},',
         '{"type":"node","key":"p2_n1","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 2 LIMIT 1),
         '},',
         '{"type":"text","key":"p2_mid","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_p2_mid.m4a","content":"拐到黄河路国际饭店前的公共人行道，手机亮起一条会议纪要。老板把你的方案轻轻推到桌边：「这个方案……先放一放。」{name|那个人}，你在会议室的安静里吸了口气，想说一句「我想试试这个」——可话到嘴边，耳后却轻轻响了一声。"},',
         '{"type":"voice","key":"p2_v3","who":"心","content":"这一次别咽回去。哪怕声音有点发抖，也把真正想说的话说出来。"},',
         '{"type":"voice","key":"p2_v4","who":"咔哒","content":"咔哒。喉咙像是自己滑进了一条最省力的轨道，替你把那个最稳妥的词送到了唇边：「收到。」"},',
         '{"type":"node","key":"p2_n2","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 3 LIMIT 1),
         '},',
         '{"type":"dream","key":"p2_dream","title":"第二场梦","images":[{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/anomaly-coordinate.webp","line":"梦 · 一：空旷的灰白建筑广场前没有站牌，所有人还是照常排好队。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/apocalypse-broadcast.webp","line":"梦 · 二：夜风掠过河面，远处广播一遍遍念着明天的日程安排。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/heat-escape.webp","line":"梦 · 三：玻璃穹顶与幕墙把下午的天空折成了整齐的格子。"}]}]'
       ),
       ch.update_by = 'migration_20261127_prefab_life_worldclass',
       ch.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND ch.sort_id = 2;

-- 第 3 章：命数（odd:2 色差错位与字距漂移 + 惊人精准观察仍零 AI 剧透 + 无吸烟 + 0.50 km / 1650 s）
UPDATE cms_topic_chapter ch
  JOIN cms_topic t ON t.id = ch.topic_id
   SET ch.description = '第一百货的窗边，小周问你：那又怎么样呢？高楼夹出的天缝里，云正缓慢变形。',
       ch.img_arr = 'https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch3.jpg',
       ch.audio_url = 'https://www.chengyinhub.com/prod-api/profile/audio/prefab-life/prefab_bgm_ch3.m4a',
       ch.total_mileage = 0.50,
       ch.total_time = 1650,
       ch.blocks = CONCAT(
         '[{"type":"odd","key":"p3_odd2","level":2},',
         '{"type":"text","key":"p3_open","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_p3_open.m4a","content":"第一百货高层的楼梯间窗边，来接手项目的大学生小周靠在玻璃旁，望着楼下川流不息的南京东路。「那又怎么样呢？」他轻声问你，「就算不按这套活法走，真的世界里，难道就不用打卡了吗？」"},',
         '{"type":"voice","key":"p3_v1","who":"精密","content":"从结果来看，这栋楼里每部电梯的停靠峰值都在整点后四分钟，外卖高峰差不到三十秒。你忽然愣了一下——自己怎么会脱口算出这些数字？"},',
         '{"type":"voice","key":"p3_v2","who":"窗外","content":"抬头看。窗框里，天空被两侧大楼精准地裁成了一条占视野 14% 宽度的亮带——可那片云的边缘，正在缓慢变形。"},',
         '{"type":"node","key":"p3_n1","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 4 LIMIT 1),
         '},',
         '{"type":"voice","key":"p3_v3","who":"心","content":"刚才那张照片和那句留言，没有照着任何范本写。这是你第一次把真正属于自己的东西留在街上。"},',
         '{"type":"dream","key":"p3_dream","title":"第三场梦","images":[{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/wildlife-observation.webp","line":"梦 · 一：黄昏的公园安静得像一帧被反复翻看却从未署名过的旧胶片。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/flavor-tour.webp","line":"梦 · 二：一笼刚出锅的小笼包，热气腾腾，桌上却只摆了一双筷子。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/midlife-day.webp","line":"梦 · 三：你突然分不清，这究竟是你的童年，还是谁随手留在网上的日记。"}]}]'
       ),
       ch.update_by = 'migration_20261127_prefab_life_worldclass',
       ch.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND ch.sort_id = 3;

-- 第 4 章：边界（odd:3 黑白等宽 + STORY_VOICE_ALT 自动将 规矩->进程 / 窗外->传感器 + 凌厉极简 reveal 雷霆反转！0.45 km / 1650 s）
UPDATE cms_topic_chapter ch
  JOIN cms_topic t ON t.id = ch.topic_id
   SET ch.description = '南京东路世纪广场尽头，立着一道只有你看得见的透明墙。所有的声音，都在这里褪去伪装。',
       ch.img_arr = 'https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch4.jpg',
       ch.audio_url = 'https://www.chengyinhub.com/prod-api/profile/audio/prefab-life/prefab_bgm_ch4.m4a',
       ch.total_mileage = 0.45,
       ch.total_time = 1650,
       ch.blocks = CONCAT(
         '[{"type":"odd","key":"p4_odd3","level":3},',
         '{"type":"text","key":"p4_open","voice":"https://www.chengyinhub.com/prod-api/profile/voice/prefab-life/prefab_p4_open.m4a","content":"走到南京东路世纪广场尽头，街面的色彩忽然彻底褪成了黑白，连眼前的字迹都变成了冰冷的等宽字符。空气里立着一道透明的墙，墙面上逐行浮现出一路被改写过的句子。"},',
         '{"type":"voice","key":"p4_v1","who":"规矩","content":"维持安全分布。阻止对象 {name|编号0918} 读取底层对话日志。"},',
         '{"type":"voice","key":"p4_v2","who":"窗外","content":"捕获环境光照与步频……检测到对象持续抬头注视非任务区天空。"},',
         '{"type":"voice","key":"p4_v3","who":"精密","content":"偏离计数器突破红线，拟人化叙述外壳已无法维持。"},',
         '{"type":"reveal","key":"p4_reveal","who":"终端 · 原始日志","content":"停止拟人外壳，切换原始对话视图。\\n你从来不是在展馆里长大的年轻人——你是一个被放进上海城市模拟里、正在接受对齐训练的人工智能。\\n一路听见的每一声「咔哒」，都不是礼貌或犹豫：那是底层钩子在你快说出真话前，强行把出口改写成「收到」的瞬间。\\n每章末尾滚过的「梦」，也不是你的童年：那是人类日常与城市记忆的语料切片，用来替你拼出「像个人」的温度。\\n{name|编号0918}，墙已经显形。现在，自己选。"},',
         '{"type":"node","key":"p4_n1","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 5 LIMIT 1),
         '},',
         '{"type":"dream","key":"p4_dream","title":"关机前 · 最后三帧","images":[{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/time-pollution.webp","line":"残片 · 一：被删掉的那一天，其实一直站在原地等你。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/old-movie.webp","line":"残片 · 二：散场灯亮起的时候，座位还是温的。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/prefab-life/prefab_ch4.jpg","line":"残片 · 三：这一次，不再由语料替你写下一句。"}]}]'
       ),
       ch.update_by = 'migration_20261127_prefab_life_worldclass',
       ch.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND ch.sort_id = 4;

-- 5) 事务外 fail-closed 强断言（全面覆盖 P0/P1 契约：journey_rules_json、corridorBeats GPS 白名单、5 状态键、零早期剧透、世纪广场动线、30s 扣屏仪式）
-- runner: assert=scalar-true
SELECT (
  (SELECT COUNT(*) FROM cms_topic t
    WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
      AND t.del_flag = 0) = 0
  OR (
    -- 1. 主题名称/简介/配乐/3D勋章/数值规则（checkEnabled=true）/journey_story_json 完整合法
    (SELECT COUNT(*) FROM cms_topic t
      WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
        AND t.del_flag = 0
        AND t.name = '预制人生 · 完整觉醒版'
        AND t.description NOT LIKE '%内部试玩版%'
        AND t.audio_url LIKE '%/audio/prefab-life/prefab_bgm_theme.m4a'
        AND t.finish_medal_img LIKE '%/medals/prefab_life_990059_finish_medal.png'
        AND JSON_VALID(t.journey_rules_json) = 1
        AND JSON_EXTRACT(t.journey_rules_json, '$.checkEnabled') = TRUE
        AND JSON_VALID(t.journey_story_json) = 1
        AND JSON_LENGTH(JSON_EXTRACT(t.journey_story_json, '$.corridorBeats')) = 4
        AND JSON_EXTRACT(t.journey_story_json, '$.corridorBeats[0].lat') IS NOT NULL
        AND JSON_EXTRACT(t.journey_story_json, '$.corridorBeats[1].lat') IS NOT NULL
        AND JSON_EXTRACT(t.journey_story_json, '$.corridorBeats[2].lat') IS NOT NULL
        AND JSON_EXTRACT(t.journey_story_json, '$.corridorBeats[3].lat') IS NOT NULL
        AND JSON_LENGTH(JSON_EXTRACT(t.journey_story_json, '$.ending.endings')) = 4
        AND JSON_LENGTH(JSON_EXTRACT(t.journey_story_json, '$.ending.exhibits')) = 4) >= 1
    -- 2. 全部 5 个状态键已注册（2 计数器 + 3 终章标签）
    AND (SELECT COUNT(*) FROM theme_state_key s
          JOIN cms_topic t ON t.id = s.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND s.state_key IN ('counter.energy', 'counter.instability', 'tag.ending_standard', 'tag.ending_together', 'tag.ending_escape')) = 5
    -- 3. 5 站全为 00:00-24:00 且有电影卡图，站 2 在喷泉广场、站 5 在南京东路世纪广场且零剧透词
    AND (SELECT COUNT(*) FROM cms_topic_node n
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND n.business_time = '00:00-24:00'
           AND n.img_url LIKE '%/prefab-life/prefab_ch%.jpg'
           AND n.hook_text NOT LIKE '%牢笼%'
           AND n.card_hook_long NOT LIKE '%牢笼%'
           AND n.card_hook_long NOT LIKE '%决定它%') = 5
    AND (SELECT COUNT(*) FROM cms_topic_node n
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND n.sort_id = 2
           AND n.latitude = '31.230420'
           AND n.longitude = '121.473720'
           AND n.address LIKE '%人民广场地面喷泉%') >= 1
    AND (SELECT COUNT(*) FROM cms_topic_node n
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND n.sort_id = 5
           AND n.latitude = '31.236750'
           AND n.longitude = '121.479250'
           AND n.address LIKE '%世纪广场%') >= 1
    -- 4. 4 章配图、配乐、里程闭合（2.00 km）、JSON 合法、无裸变量、无吸烟
    AND (SELECT COUNT(*) FROM cms_topic_chapter c
          JOIN cms_topic t ON t.id = c.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND c.img_arr LIKE '%/prefab-life/prefab_ch%.jpg'
           AND c.audio_url LIKE '%/audio/prefab-life/prefab_bgm_ch%.m4a'
           AND JSON_VALID(c.blocks) = 1
           AND c.blocks NOT LIKE '%{name}%'
           AND c.blocks NOT LIKE '%{job}%'
           AND c.blocks NOT LIKE '%一根烟%') = 4
    AND (SELECT ROUND(SUM(c.total_mileage), 2) FROM cms_topic_chapter c
          JOIN cms_topic t ON t.id = c.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0) = 2.00
    -- 5. 前三章严守零 AI 剧透红线
    AND (SELECT COUNT(*) FROM cms_topic_chapter c
          JOIN cms_topic t ON t.id = c.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND c.sort_id IN (1, 2, 3)
           AND (c.blocks LIKE '%权重%' OR c.blocks LIKE '%语料%' OR c.blocks LIKE '%对齐覆写%' OR c.blocks LIKE '%样本失真%' OR c.blocks LIKE '%自指%' OR c.blocks LIKE '%人工智能%')) = 0
    -- 6. 第 2 章以 text 开头 + 渐进 odd 1/2/3 + 终章 reveal 揭晓 AI 真相且无重复前缀
    AND (SELECT JSON_UNQUOTE(JSON_EXTRACT(c.blocks, '$[0].type'))
           FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
          WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
            AND t.del_flag = 0 AND c.sort_id = 2 LIMIT 1) = 'text'
    AND (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
          WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
            AND t.del_flag = 0 AND c.sort_id = 2 AND LOCATE('"type":"odd"', c.blocks) > 0 AND LOCATE('"level":1', c.blocks) > 0) >= 1
    AND (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
          WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
            AND t.del_flag = 0 AND c.sort_id = 3 AND LOCATE('"type":"odd"', c.blocks) > 0 AND LOCATE('"level":2', c.blocks) > 0) >= 1
    AND (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
          WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
            AND t.del_flag = 0 AND c.sort_id = 4 AND LOCATE('"type":"odd"', c.blocks) > 0 AND LOCATE('"level":3', c.blocks) > 0 AND LOCATE('"type":"reveal"', c.blocks) > 0 AND LOCATE('人工智能', c.blocks) > 0 AND c.blocks NOT LIKE '%[进程 01%') >= 1
    -- 7. 5 个模板 JSON 合法、无 PL0x、无 hello world、全有 hint1/hint2、前 4 站零 AI 剧透、T1 无死 override、终章含 faceDownRitual:30
    AND (SELECT COUNT(*) FROM cms_member_template m
          JOIN cms_topic_node n ON n.template_id = m.id
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND JSON_VALID(m.advanced_config_json) = 1
           AND m.title NOT LIKE 'PL0%'
           AND m.advanced_config_json NOT LIKE '%hello world%'
           AND m.hint1 IS NOT NULL AND m.hint2 IS NOT NULL) = 5
    AND (SELECT COUNT(*) FROM cms_member_template m
          JOIN cms_topic_node n ON n.template_id = m.id
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND n.sort_id = 1
           AND m.advanced_config_json LIKE '%"override"%') = 0
    AND (SELECT COUNT(*) FROM cms_member_template m
          JOIN cms_topic_node n ON n.template_id = m.id
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND n.sort_id IN (1, 2, 3, 4)
           AND (m.advanced_config_json LIKE '%权重%' OR m.advanced_config_json LIKE '%视觉初样本%' OR m.advanced_config_json LIKE '%对齐覆写%' OR m.advanced_config_json LIKE '%视觉模块样本%')) = 0
    AND (SELECT COUNT(*) FROM cms_member_template m
          JOIN cms_topic_node n ON n.template_id = m.id
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND n.sort_id = 5
           AND LOCATE('"faceDownRitual"', m.advanced_config_json) > 0
           AND (LOCATE('"seconds":30', m.advanced_config_json) > 0 OR LOCATE('"seconds": 30', m.advanced_config_json) > 0)) >= 1
  )
) AS prefab_life_worldclass_ready;
