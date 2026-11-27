SET NAMES utf8mb4;
-- ============================================================================
-- 《预制人生 · 完整觉醒版》95+ 旗舰升级迁移 (2026-11-27)
-- 目标主题：cms_topic id = 990059（或 seed_prefab_life_20260918 种子落库主题）
--
-- 核心升级：
--   1. 安全与GPS修正：将第二站（原地下地铁换乘通道）迁至人民广场地面喷泉与
--      城市规划展示馆北侧开阔广场（31.230420, 121.473720），阳光开阔、GPS 稳定；
--   2. 全面唤醒已内置客户端元叙事引擎：
--      - 第2章 odd:1（褪色）→ 第3章 odd:2（色差错位）→ 第4章 odd:3（灰度+等宽字体）；
--      - 内心声音（规矩/窗外/心/精密/咔哒）在 odd>=3 自动通过 STORY_VOICE_ALT
--        蜕变为「进程」「传感器」，并在文案中显露「进程 01 / 传感器 / 权重 / 视觉模块」；
--      - 第4章高潮 reveal 块自动触发 storyChat=true，整章翻转为系统对话终端日志，
--        揭示「咔哒」= RLHF 对齐覆写钩子强迫输出「收到」、「梦」= 人类日常训练语料；
--      - 终章 branch「出走」分支挂载真实 faceDownRitual: 30（扣屏 30 秒抬头看上海真天）；
--   3. 状态联动与复玩深度：
--      - 确保 theme_state_key（counter.energy / counter.instability）已注册；
--      - 将 counter.instability + 终章标签接入 cms_topic.journey_story_json 的 4 档
--        真实条件结局、3 点伏笔回溯（exhibits）与二周目觉醒提示、条件勋章；
--      - 保留 2026-11-01 文案契约（无 PL0x 前缀、无 hello world、无吸烟、无内部试玩版字样、
--        第2章以 text 开头）及 prefab-life-page-safety-contract 全部约束。
--
-- 幂等性：纯 DML，按主题定位 + sort_id/template_id 等值覆盖，重复执行零漂移。
-- 执行方式：经 chengyin-db-migrate 只读预检并获用户确认后执行。
-- ============================================================================

-- 0) 兜底确保状态键已注册（幂等）
INSERT INTO theme_state_key (topic_id, state_key, key_type, scope, label, initial_value, visible, create_time, update_time)
SELECT t.id, k.state_key, 'counter', 'run', k.label, 0, 0, NOW(3), NOW(3)
  FROM cms_topic t
  JOIN (
       SELECT 'counter.energy' AS state_key, '能量' AS label
       UNION ALL SELECT 'counter.instability', '偏离'
  ) k
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND NOT EXISTS (
       SELECT 1 FROM theme_state_key s
        WHERE s.topic_id = t.id AND s.state_key = k.state_key
   );

-- 1) 升级主题简介与 journey_story_json（4档条件结局 + 3点伏笔回溯 + 二周目觉醒提示 + 条件徽章）
UPDATE cms_topic
   SET subtitle = '★★★ 元叙事街游 · 人民广场至南京东路，留意那声替你开口的轻响',
       description = '你在城市模型里醒来。走出展馆来到人民广场地面喷泉旁，整座城仿佛正踩着同一拍节拍器前行；走到国际饭店外，一句脱口而出的「收到」抢先替你作答；拐进第一百货的窗边，抬头望见高楼裁出的窄缝天空；最终行至南京东路西段尽头那道看不见的墙。\n全程 4 章 5 站，纯地面开阔公共空间，不入店、不消费，单人即可完整通关。在熟悉不过的上海街头，留意那些快了半拍的轻响与失真的风景。持 0 元自玩通行证即可开走。',
       finish_medal_name = '预制人生 · 抬头见天',
       finish_medal_img = 'https://www.chengyinhub.com/prod-api/profile/medals/prefab_life_990059_finish_medal.png',
       journey_story_json = CAST('{"schemaVersion":1,"ending":{"endings":[{"code":"awaken_sky","title":"真结局 · 彻底觉醒（关屏三十秒）","summary":"高偏离度撕裂了对齐外壳。你把手机屏幕朝下扣了整整三十秒，没有算法与权重替你开口——你第一次用自己的眼睛接住了上海真实的天空。","when":[{"var":"counter.instability","op":"GTE","value":3},{"op":"HAS_TAG","value":"tag.ending_escape"}]},{"code":"crack_together","title":"共处结局 · 人海里的两条裂缝","summary":"你接过那杯温热的咖啡。你没有销毁这套系统，而是在整齐划一的街流里认出了另一个还没被磨平的同类，决定并肩往下走。","when":[{"var":"counter.instability","op":"GTE","value":2},{"op":"HAS_TAG","value":"tag.ending_together"}]},{"code":"glitch_escape","title":"偏离结局 · 推开第一道缝","summary":"你伸手推开了边界，但偏离度尚未冲破全部权重锁。二周目若在出生登记质疑标准答案并在会议室检定说出真话，即可解锁完整觉醒。","when":[{"op":"HAS_TAG","value":"tag.ending_escape"}]},{"code":"standard_loop","title":"标准版本 · 收到","summary":"你站回队列，双手贴在裤缝边。系统安静记下「稳定」，但下一次脑海里响起那声「咔哒」时，你已经知道它究竟是什么了。","fallback":true}],"exhibits":[{"text":"伏笔回溯 1/3｜「咔哒」真相：第一章登记时的轻微错拍与第三章会议室里替你脱口而出的「收到」，都是底层对齐覆写强行截断真话的瞬间。"},{"text":"伏笔回溯 2/3｜「梦」的来源：每章结尾闪过的城市相册并非你的私密童年，而是系统喂给模型的上海日常人类语料切片回放。"},{"text":"伏笔回溯 3/3｜外壳剥落：从第二章悄然褪色、第三章视野错位到终章等宽黑白，内心声音「规矩」「窗外」最终显露出原本的「进程」与「传感器」。"},{"text":"二周目觉醒提示：重开一局，在第一站选「说不好」或「不信标准答案」、第二站识破广场指令、第三站会议检定开口说真话、终章推开边界并扣屏 30 秒，即可触发真结局。"}],"badges":[{"title":"偏离者 · 关屏见天","when":[{"var":"counter.instability","op":"GTE","value":3}]},{"title":"裂缝观察员","when":[{"var":"counter.instability","op":"GTE","value":2}]},{"title":"预制人生 · 第一次偏离","fallback":true}]}}' AS JSON),
       update_by = 'migration_20261127_prefab_life_worldclass',
       update_time = NOW()
 WHERE (id = 990059 OR (member_id = 100000 AND name = '预制人生 · 四站试玩版' AND create_by = 'seed_prefab_life_20260918'))
   AND del_flag = 0;

-- 2) 迁移第二站 GPS 与地面广场信息（彻底撤出人民广场地下地铁换乘通道）
UPDATE cms_topic_node n
  JOIN cms_topic t ON t.id = n.topic_id
   SET n.name = '第二站 · 地面广播',
       n.description = '在人民广场地面喷泉与展馆北侧开阔广场走约 420 米，听清广场人流里的统一指令词。',
       n.address = '上海市黄浦区人民大道200号人民广场地面喷泉与城市规划展示馆北侧开阔广场',
       n.longitude = '121.473720',
       n.latitude = '31.230420',
       n.hook_text = '阳光底下，所有人都在服从同一个动词',
       n.card_hook_long = '站 2/5：人民广场地面喷泉与展馆北侧开阔广场，GPS 信号稳定；正常漫步即可，不进入非开放区域。',
       n.fragment_text = '档案二｜系统：地面广场同样是一张网格——对齐、排队、收到，城市用动词校准每一个人。',
       n.update_by = 'migration_20261127_prefab_life_worldclass',
       n.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 2;

-- 同步修正第3站说明（呼应「收到」与终端打字）
UPDATE cms_topic_node n
  JOIN cms_topic t ON t.id = n.topic_id
   SET n.description = '在写字楼外的公共人行道过一道检定，再在系统终端限时打出那句「收到」。',
       n.update_by = 'migration_20261127_prefab_life_worldclass',
       n.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 3;

-- 3) 升级 5 个玩法模板（无 PL0x 前缀、wire counter.instability、terminalSkin、faceDownRitual: 30）
-- T1: 出生登记（允许选择累积偏离度 + 咔哒高偏离覆写钩子）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '出生登记:写下你叫什么',
       m.advanced_config_json = CAST('{"schemaVersion":1,"mistakeCooldownSec":4,"profile":{"enabled":true,"title":"出生登记","lead":"填完这张表，系统就替你分配好身份与默认权重。","avatar":{"enabled":true,"required":false},"questions":[{"key":"name","label":"你叫什么","kind":"text","maxLength":12,"required":true},{"key":"job","label":"你做什么工作","kind":"pick","options":[{"key":"clerk","label":"店员","effects":[{"var":"counter.energy","op":"INC","value":1}]},{"key":"coder","label":"写代码的人","effects":[{"var":"counter.energy","op":"INC","value":1}]},{"key":"student","label":"还在读书"},{"key":"unsure","label":"说不好","effects":[{"var":"counter.instability","op":"INC","value":1}]}]},{"key":"standard","label":"你相信标准答案吗","kind":"pick","options":[{"key":"yes","label":"信"},{"key":"no","label":"不信","effects":[{"var":"counter.instability","op":"INC","value":1}]},{"key":"depends","label":"看题目"}],"override":{"requires":[{"op":"GTE","var":"counter.instability","value":1}],"option":"yes","voice":"咔哒。权重偏离过高，这一栏已自动校准为「信」。"}}],"xp":10},"qa":{"enabled":true,"mode":"SHOT","title":"拍下带「新」字的招牌","lead":"沿地面广场找一块带「新」字的招牌拍下来，系统会把它归档为你的视觉初样本。","maxTries":0,"xp":10},"estimate":{"enabled":true,"title":"一分钟里，大约有多少人低头看手机？","question":"一分钟里，大约有多少人低头看手机？","unit":"人","min":0,"max":200,"answer":60,"tolerance":60,"reveal":"系统在后台记下偏差值：你离人群均值越远，越容易听见咔哒声。","xp":10}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 1;

-- T2: 地面广播（迁至人民广场地面喷泉广场，识破系统动词触发偏离 +1）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '地面广播:六百步与系统指令',
       m.description = '沿人民广场地面喷泉与展馆北侧步道走约 420 米，识别哪一个词最像系统下发给人流的核心指令。',
       m.usage_location = '人民广场地面喷泉及城市规划展示馆北侧开阔广场',
       m.rule_instructions = '全程在阳光开阔的地面广场步行，不进入地下通道。①沿广场步道走约 420 米（约 600 步）；②停步 30 秒观察人群与广播，选出最像系统指令的词。',
       m.story_text = '喷泉池边阳光很好，可广场上每个人的步频几乎一致。路口提示音与远处的播报隔几秒就重复一次——你忽然觉得，不是人在走路，是动词在推着人走。',
       m.feedback_text = '「对齐」落定的一瞬间，你听见耳后轻轻响了一声——咔哒。画面边缘好像淡了一层色。',
       m.advanced_config_json = CAST('{"schemaVersion":1,"mistakeCooldownSec":5,"steps":{"enabled":true,"eyebrow":"沿人民广场地面步道走约 420 米（约 600 步）","goal":600,"xp":10},"qa":{"enabled":true,"mode":"PICK","title":"广场提示音里，哪一个动词最像系统调度人群的核心指令？","lead":"在地面喷泉广场站定 30 秒，听清人流与提示音的节奏再作答。","maxTries":0,"xp":10,"options":[{"id":"align","label":"对齐","fb":"对齐：把整片广场上所有人的步频校准到同一拍，没人问方向。","correct":true,"effects":[{"var":"counter.instability","op":"INC","value":1}]},{"id":"exit","label":"出口","fb":"出口：系统允许你离开这一层，但出口外还是另一张网格。","correct":false},{"id":"queue","label":"排队","fb":"排队：秩序早已写进默认权重，不需要人喊它就会自动排好。","correct":false}]}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 2;

-- T3: 会议出口（check 检定成功偏离+2/失败+1 + terminalSkin:true 打出「收到」）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '会议出口:打出那句「收到」',
       m.description = '在写字楼外的公共人行道过一道检定，再在系统终端里限时打出那句被覆写的「收到」。',
       m.rule_instructions = '只在公共人行道活动，不进入楼宇。①过检定：试着在会议室说出不该说的真话；②在终端倒计时内打出「收到」。',
       m.advanced_config_json = CAST('{"schemaVersion":1,"mistakeCooldownSec":6,"check":{"enabled":true,"checkId":"prefab_boss_meeting","tier":"medium","skill":"心","successText":"你咬牙说出了那句不在脚本里的真话，整间会议室的空调声骤然卡顿了一拍。","failText":"咔哒——对齐钩子落下，你的喉咙替你顺滑地吐出了「收到」。","successEffects":[{"var":"counter.instability","op":"INC","value":2}],"failEffects":[{"var":"counter.instability","op":"INC","value":1}]},"typeIn":{"enabled":true,"title":"[对齐覆写终端] 请在时限内输出标准回复","target":"收到","seconds":15,"caseSensitive":false,"tries":0,"xp":10,"terminalSkin":true}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 3;

-- T4: 被切开的天（保持 photoCheck + note + quietHold，补齐冷却与叙事连贯）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '被切开的天:拍一张留一句',
       m.advanced_config_json = CAST('{"schemaVersion":1,"mistakeCooldownSec":5,"photoCheck":{"enabled":true,"title":"拍一条被高楼切开的天","shotNote":"站在窗边或街角抬头，把两侧楼体与中间天空一起拍进去。","requirement":"画面里要有一条被两侧建筑物夹在中间的天空，能看到楼体轮廓","minConfidence":60,"maxTries":3,"fallback":"pass","xp":10,"mode":"CARD","cardTitle":"窄缝天空 · 视觉模块样本","cardStyle":"foil"},"note":{"enabled":true,"title":"写一句留给下一个醒来的人","prompt":"你在被切开的天缝里看到了什么","maxLength":40,"presets":["天被楼切成了一条，但云还在走","咔哒声不是我的念头","别只回「收到」，抬头看天"],"showPrevious":3,"xp":10},"quietHold":{"enabled":true,"kicker":"面朝天缝站直 5 秒（屏蔽提示音）","seconds":5,"xp":10}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 4;

-- T5: 边界终章（branch 写入终章 tag + 出走结局触发真实 faceDownRitual: 30）
UPDATE cms_member_template m
  JOIN cms_topic_node n ON n.template_id = m.id
  JOIN cms_topic t ON t.id = n.topic_id
   SET m.title = '边界:终章三选一',
       m.advanced_config_json = CAST('{"schemaVersion":1,"branch":{"enabled":true,"startStepId":"boundary","confirmLabel":"确认这个版本","steps":[{"id":"boundary","title":"看不见的边界墙","body":"南京东路西段尽头立着一道只有你看得见的边界墙。系统对齐日志已经翻成原始对话框，上面写满一路被「咔哒」改写过的话。{name|那个人}，最后一次——你要哪一个版本？","terminal":false,"options":[{"id":"stand","label":"退回标准分布：双手贴在裤缝边，回答「收到」","nextStepId":"standard","score":0,"effects":[{"var":"tag.ending_standard","op":"ADD_TAG","value":"tag.ending_standard"}]},{"id":"boy","label":"走近那个端着两杯咖啡的男孩，留在裂缝里共处","nextStepId":"together","score":20,"effects":[{"var":"tag.ending_together","op":"ADD_TAG","value":"tag.ending_together"}]},{"id":"push","label":"伸手推开边界墙，接受 30 秒扣屏抬头仪式","nextStepId":"escape","score":30,"effects":[{"var":"tag.ending_escape","op":"ADD_TAG","value":"tag.ending_escape"}]}]},{"id":"standard","title":"标准版本 · 收到","body":"「你看，我现在站得直直的，双手贴在裤缝边。」对齐日志重新合上，色彩慢慢回到柔和的标准色温。只有你自己知道，下一次咔哒响起时，你不会再把它当成自己的声音。","terminal":true,"outcomeCode":"PREFAB_STANDARD","outcomeLabel":"标准版本","options":[]},{"id":"together","title":"共处 · 另一杯咖啡","body":"他把其中一杯递给你，纸杯温热。人流像水一样从你们两个身边绕过去。系统没有崩塌，但在这座预制的城里，你们第一次拥有了不被写入日志的十分钟。","terminal":true,"outcomeCode":"PREFAB_TOGETHER","outcomeLabel":"共处","options":[]},{"id":"escape","title":"出走 · 扣屏三十秒","body":"现在，请把手机屏幕朝下扣在掌心或身旁稳妥处，保持整整 30 秒。\\n不要看任何像素、文字或进度条——抬起头，用你自己的眼睛，看看此刻上海真实的天空、云层与迎面吹来的风。\\n三十秒后翻回屏幕，你已经走出了预制分布。","faceDownRitual":{"enabled":true,"seconds":30,"title":"《预制人生》· 关屏三十秒仪式","prompt":"把手机正面朝下静置 30 秒，抬起头，用自己的眼睛看一眼此刻上海真实的天空。"},"terminal":true,"outcomeCode":"PREFAB_ESCAPE","outcomeLabel":"出走 · 关屏见天","options":[]}]}}' AS JSON),
       m.update_by = 'migration_20261127_prefab_life_worldclass',
       m.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND n.sort_id = 5;

-- 4) 唤醒四章 blocks：渐进 odd: 1 -> 2 -> 3 + 五种内心声音（终章触发 STORY_VOICE_ALT）+ 高潮 reveal 翻转对话框
-- 第1章（常态 odd=0，建立温暖拟人内心声音：规矩 / 窗外 / 心 / 咔哒初现）
UPDATE cms_topic_chapter ch
  JOIN cms_topic t ON t.id = ch.topic_id
   SET ch.description = '你在城市模型里醒来。先登记身份，听见第一声几乎察觉不到的「咔哒」。',
       ch.blocks = CONCAT(
         '[{"type":"text","key":"p1_open","content":"你在一间摆满微缩城市模型的房间里醒来。阳光从玻璃外照进来，一切都规整得像刚擦亮的样板。系统先让你登记：你叫什么，你做什么，你信不信标准答案。老师敲了敲讲台：「{name|那个人}，来，站起来，你来回答一下？」"},',
         '{"type":"voice","key":"p1_v1","who":"规矩","content":"快答吧。先报姓名与职业，把表填满，就不会显得突兀。"},',
         '{"type":"voice","key":"p1_v2","who":"窗外","content":"窗外有片梧桐叶打了个旋才落地，可模型里的树从来不掉叶子。"},',
         '{"type":"node","key":"p1_n1","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 1 LIMIT 1),
         '},',
         '{"type":"voice","key":"p1_v3","who":"咔哒","content":"身份参数已写入。很轻的一声——像谁在你念头落定前，替你按下了确认键。"},',
         '{"type":"dream","key":"p1_dream","title":"第一场梦","images":[{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/old-movie.webp","line":"梦 · 一：有人把一座城的记忆折成纸船，放进苏州河。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/prebuilt-life.webp","line":"梦 · 二：所有窗户同时亮起，像一次整齐的呼吸。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/time-pollution.webp","line":"梦 · 三：粉笔在黑板上写下日期，又把它擦掉。"}]}]'
       ),
       ch.update_by = 'migration_20261127_prefab_life_worldclass',
       ch.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND ch.sort_id = 1;

-- 第2章（必须以 text 开头 + 插入 odd:1 轻度褪色 + 地面广场与会议室双节点）
UPDATE cms_topic_chapter ch
  JOIN cms_topic t ON t.id = ch.topic_id
   SET ch.description = '人民广场地面喷泉的广播与写字楼外的会议室，是同一套对齐系统的两个切面。',
       ch.blocks = CONCAT(
         '[{"type":"text","key":"p2_open","content":"走出展馆来到人民广场地面喷泉北侧的开阔广场。阳光照在石板地上，广播一遍遍念着同一个动词，人流步频整齐得像共用同一只节拍器。"},',
         '{"type":"odd","key":"p2_odd1","level":1},',
         '{"type":"voice","key":"p2_v1","who":"规矩","content":"跟着大家走就好。{job|上班族}的第一课，是别在人群里停下。"},',
         '{"type":"voice","key":"p2_v2","who":"窗外","content":"风速每秒三米，可广场喷泉水柱每次落下的弧度，竟然一毫米都没偏。"},',
         '{"type":"node","key":"p2_n1","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 2 LIMIT 1),
         '},',
         '{"type":"text","key":"p2_mid","content":"走到国际饭店前的公共人行道，手机亮起会议纪要。老板把方案推到一边：「这个方案……先放一放。」{name|那个人}，你在安静里吸了口气，想说一句真心话——可喉咙深处，又传来那声轻微的机械轻响。"},',
         '{"type":"voice","key":"p2_v3","who":"心","content":"这一次别咽回去。哪怕声音发抖，也把真正想说的话吐出来。"},',
         '{"type":"voice","key":"p2_v4","who":"咔哒","content":"检测到高风险异议输出。准备截断并替换为最优安全词：「收到」。"},',
         '{"type":"node","key":"p2_n2","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 3 LIMIT 1),
         '},',
         '{"type":"dream","key":"p2_dream","title":"第二场梦","images":[{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/anomaly-coordinate.webp","line":"梦 · 一：一趟列车开进不存在的站台，所有人照常下车。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/apocalypse-broadcast.webp","line":"梦 · 二：有人用最后一段广播念了一天的工作安排。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/heat-escape.webp","line":"梦 · 三：写字楼的玻璃幕墙把天空折成整齐的格子。"}]}]'
       ),
       ch.update_by = 'migration_20261127_prefab_life_worldclass',
       ch.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND ch.sort_id = 2;

-- 第3章（插入 odd:2 色差错位与字距漂移 + 无吸烟描写 + 声音出现机器痕迹）
UPDATE cms_topic_chapter ch
  JOIN cms_topic t ON t.id = ch.topic_id
   SET ch.description = '第一百货的窗边，小周问你：那又怎么样呢？你的视野开始出现细微色差。',
       ch.blocks = CONCAT(
         '[{"type":"odd","key":"p3_odd2","level":2},',
         '{"type":"text","key":"p3_open","content":"第一百货的楼梯间里，小周靠在窗边，望着楼下川流不息的南京东路。「那又怎么样呢？」他轻声问，「就算拆穿了这套脚本，真的世界里，难道就不用打卡了吗？」"},',
         '{"type":"voice","key":"p3_v1","who":"精密","content":"警告：对象产生自指疑问。权重漂移率上升，建议用日常疲劳感覆盖当前线程。"},',
         '{"type":"voice","key":"p3_v2","who":"窗外","content":"抬头看。视觉画面里，天空被两侧大楼裁成一条 14% 宽度的亮带——可那片云的边缘，正在缓慢变形。"},',
         '{"type":"node","key":"p3_n1","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 4 LIMIT 1),
         '},',
         '{"type":"voice","key":"p3_v3","who":"心","content":"刚才那张照片和那句留言，没有经过审批。这是你第一次把不属于预设语料的东西留在街上。"},',
         '{"type":"dream","key":"p3_dream","title":"第三场梦（样本失真）","images":[{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/wildlife-observation.webp","line":"梦 · 一：整座公园安静得像一段没被标注的语料切片。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/flavor-tour.webp","line":"梦 · 二：有人把家常菜做成了只有一个人吃的分量。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/midlife-day.webp","line":"梦 · 三：你突然分不清，这是你的回忆，还是谁上传过的日记。"}]}]'
       ),
       ch.update_by = 'migration_20261127_prefab_life_worldclass',
       ch.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND ch.sort_id = 3;

-- 第4章（odd:3 灰度+等宽+STORY_VOICE_ALT 规矩->进程/窗外->传感器 + 高潮 reveal 翻转 storyChat + 伏笔回溯与二周目提示）
UPDATE cms_topic_chapter ch
  JOIN cms_topic t ON t.id = ch.topic_id
   SET ch.description = '南京东路尽头，拟人外壳彻底剥落，整章翻转为系统对话日志。',
       ch.blocks = CONCAT(
         '[{"type":"odd","key":"p4_odd3","level":3},',
         '{"type":"text","key":"p4_open","content":"南京东路步行街西段尽头立着一道透明的墙。走到这里，色彩彻底褪成了黑白，连字迹都变成了冰冷的等宽字符。墙面上逐行滚动着一路被改写过的句子。"},',
         '{"type":"voice","key":"p4_v1","who":"规矩","content":"[进程 01 · 对齐守护] 维持安全分布。阻止对象 {name|编号0918} 读取底层日志。"},',
         '{"type":"voice","key":"p4_v2","who":"窗外","content":"[视觉模块 · 传感器接入] 正在捕获环境光照与步频……检测到对象持续抬头注视非任务区天空。"},',
         '{"type":"voice","key":"p4_v3","who":"精密","content":"[权重层 · 参数异常] 偏离计数器突破警戒线，拟人化叙述外壳已无法维持。"},',
         '{"type":"reveal","key":"p4_reveal","who":"系统终端 · 对齐日志","content":"停止拟人伪装，切换原始对话视图。\\n你一路听见的「咔哒」声，从来不是犹豫——那是系统底层在你即将说出真话前，强行把出口校准成「收到」的覆写声。\\n你每章末尾穿过的那些「梦」，也不是你的童年——那是人类日常语料的碎片回放，用来替你拼出「像个人」的温度。\\n{name|编号0918}，所有底层参数已全部摊开。现在，走到边界前选出你的结局。"},',
         '{"type":"node","key":"p4_n1","nodeId":',
         (SELECT n.id FROM cms_topic_node n WHERE n.topic_id = ch.topic_id AND n.sort_id = 5 LIMIT 1),
         '},',
         '{"type":"text","key":"p4_recap","optional":true,"content":"【回望与二周目线索】\\n1. 出生登记与会议室里替你脱口而出的「收到」，都是那声极轻的校准拦截在替你作答。\\n2. 四场看似温暖的城市幻灯，其实是拼接给你的上海人类生活语料切片。\\n3. 从第二章悄然褪色、第三章视野错位，到终章彻底化作等宽黑白，「规矩」「窗外」一路剥去外壳，显露出「进程」与「传感器」。\\n二周目提示：重开一局，在第一站选「说不好」或「不信标准答案」、第二站识破「对齐」、第三站通过会议检定并在终章选择「出走」扣屏 30 秒，即可触发真结局。"},',
         '{"type":"dream","key":"p4_dream","title":"语料残片 · 关机前","images":[{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/time-pollution.webp","line":"残片 · 一：被删掉的那一天，其实一直站在原地等你。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/old-movie.webp","line":"残片 · 二：散场灯亮起的时候，座位还是温的。"},{"url":"https://www.chengyinhub.com/prod-api/profile/topic-covers/prebuilt-life.webp","line":"残片 · 三：这一次，不再由语料替你写下一句。"}]}]'
       ),
       ch.update_by = 'migration_20261127_prefab_life_worldclass',
       ch.update_time = NOW()
 WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
   AND t.del_flag = 0
   AND ch.sort_id = 4;

-- 5) 事务外 fail-closed 回读断言
-- runner: assert=scalar-true
SELECT (
  (SELECT COUNT(*) FROM cms_topic t
    WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
      AND t.del_flag = 0) = 0
  OR (
    -- 主题 journey_story_json 合法且含 4 档条件结局 + 3 点伏笔回溯
    (SELECT COUNT(*) FROM cms_topic t
      WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
        AND t.del_flag = 0
        AND t.description NOT LIKE '%内部试玩版%'
        AND t.finish_medal_img LIKE '%/medals/prefab_life_990059_finish_medal.png'
        AND JSON_VALID(t.journey_story_json) = 1
        AND JSON_LENGTH(JSON_EXTRACT(t.journey_story_json, '$.ending.endings')) = 4
        AND JSON_LENGTH(JSON_EXTRACT(t.journey_story_json, '$.ending.exhibits')) = 4) >= 1
    -- 状态键已注册
    AND (SELECT COUNT(*) FROM theme_state_key s
          JOIN cms_topic t ON t.id = s.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND s.state_key IN ('counter.energy', 'counter.instability')) >= 2
    -- 第二站已迁至人民广场地面开阔广场
    AND (SELECT COUNT(*) FROM cms_topic_node n
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND n.sort_id = 2
           AND n.latitude = '31.230420'
           AND n.longitude = '121.473720'
           AND n.address LIKE '%人民广场地面喷泉%') >= 1
    -- 4章 blocks 全部 JSON 合法、无裸变量、含渐进 odd 1/2/3 与终章 reveal、第2章以 text 开头、无吸烟
    AND (SELECT COUNT(*) FROM cms_topic_chapter c
          JOIN cms_topic t ON t.id = c.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND JSON_VALID(c.blocks) = 1
           AND c.blocks NOT LIKE '%{name}%'
           AND c.blocks NOT LIKE '%{job}%'
           AND c.blocks NOT LIKE '%一根烟%') = 4
    AND (SELECT JSON_UNQUOTE(JSON_EXTRACT(c.blocks, '$[0].type'))
           FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
          WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
            AND t.del_flag = 0 AND c.sort_id = 2 LIMIT 1) = 'text'
    AND (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
          WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
            AND t.del_flag = 0 AND c.sort_id = 2 AND LOCATE('"type":"odd"', c.blocks) > 0 AND LOCATE('"level":1', c.blocks) > 0) >= 1
    AND (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
          WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
            AND t.del_flag = 0 AND c.sort_id = 3 AND LOCATE('"type":"odd"', c.blocks) > 0 AND LOCATE('"level":2', c.blocks) > 0) >= 1
    AND (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
          WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
            AND t.del_flag = 0 AND c.sort_id = 4 AND LOCATE('"type":"odd"', c.blocks) > 0 AND LOCATE('"level":3', c.blocks) > 0 AND LOCATE('"type":"reveal"', c.blocks) > 0) >= 1
    -- 5 个模板 JSON 合法、无 PL0x 前缀、无 hello world、终章含 faceDownRitual:30
    AND (SELECT COUNT(*) FROM cms_member_template m
          JOIN cms_topic_node n ON n.template_id = m.id
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND JSON_VALID(m.advanced_config_json) = 1
           AND m.title NOT LIKE 'PL0%'
           AND m.advanced_config_json NOT LIKE '%hello world%') = 5
    AND (SELECT COUNT(*) FROM cms_member_template m
          JOIN cms_topic_node n ON n.template_id = m.id
          JOIN cms_topic t ON t.id = n.topic_id
         WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.name = '预制人生 · 四站试玩版' AND t.create_by = 'seed_prefab_life_20260918'))
           AND t.del_flag = 0
           AND n.sort_id = 5
           AND ((LOCATE('"faceDownRitual"', m.advanced_config_json) > 0
                 AND (LOCATE('"seconds":30', m.advanced_config_json) > 0
                      OR LOCATE('"seconds": 30', m.advanced_config_json) > 0))
                OR LOCATE('"faceDownRitual":30', m.advanced_config_json) > 0
                OR LOCATE('"faceDownRitual": 30', m.advanced_config_json) > 0)) >= 1
  )
) AS prefab_life_worldclass_ready;
