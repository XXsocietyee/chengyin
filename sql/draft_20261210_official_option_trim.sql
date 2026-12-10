-- runner: requires=transaction
-- ============================================================================
-- 2026-12-10 官方 20 条路线答题选项瘦身（草稿，未执行；由 owner 只读核对后执行）。
-- 生成：python3 -I scripts/themes/build-official-option-trim-20261210.py（勿手改）
-- 依据：docs/handoff/official-20-topics-snapshot.json（与生产一致；题目 = cms_member_template.advanced_config_json -> $.qa）。
-- 规则：每题 ≤4 个选项；选项一行、最多两行（≤22 字，尽量 ≤18）；含义、事实、正确答案不变；题干不泄答案。
--   1. 密信 第 8 站：6 个选项 → 4 个（保留正确项 + 三个最好的干扰项，各自 fb 不变）。
--   2. 所有超过 22 字的 PICK 选项缩短，细节移入该选项 fb。
--   3. 抢稿 第 2 站 65 字题干缩到约 40 字，保留鲁迅讲话标题这一线索（提示阶梯与失败回复依赖它）。
-- 守卫：每条 UPDATE 都按模板 id + 旧文案精确匹配（EXISTS）；已改过或与快照不符 = 0 rows affected，重放幂等。
-- 只改 $.qa 下的 label / fb / title 与密信第 8 站的 options 数组；正确项的 id 与 correct 标记不动。
-- ============================================================================

START TRANSACTION;

-- 夜巡（9913001） · 第一令 · 南门外：被砍短的城史
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '明洪武二十七年，为抗倭海防而筑'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913041
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '明洪武二十七年（1394 年），为抗击倭寇、拱卫南海海防而筑');

-- 密信（9913101） · 第 8 站 · 圆明园路：第十六号密页
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_REMOVE(t.advanced_config_json, '$.qa.options[2]', '$.qa.options[0]'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913128
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].id')) = 'r03'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].label')) = '03 屋顶花园'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'r01'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '01 江景天台'
       AND JSON_LENGTH(t.advanced_config_json, '$.qa.options') = 6);

-- 震惊体（9913401） · 1 · 茂根大楼的八卦辟谣
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '收回租界后，改用中国城市名命名',
         '$.qa.options[1].label', '居民抓阄，谁中签就用谁老家县名',
         '$.qa.options[2].label', '按民国天津相声茶馆的堂号排下来'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913441
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '收回租界后，以中国西南、中南等地区的城市名称重新命名'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].id')) = 'opt_2'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].label')) = '当年五大道居民抓阄决定，谁中签就拿谁老家县城命名'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].id')) = 'opt_3'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].label')) = '按照民国时期天津著名相声茶馆的堂号依次排下来的');

-- 震惊体（9913401） · 4 · 五大道到底有几条道
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '其实有六条东西向主干道',
         '$.qa.options[0].fb', '答对了。马场道、睦南道、大理道、常德道、重庆道、成都道，一共六条。因为「五大道」叫起来顺口，大家就把这六条平行的东西向主干道统称五大道，连带着二十多条纵横小街，构成了著名的洋楼区。'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913444
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '六条（马场道、睦南道、大理道、常德道、重庆道、成都道）');

-- 震惊体（9913401） · 6 · 昆明路口的煎饼果子赌账
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '绿豆面摊饼加蛋，夹果子或果篦儿',
         '$.qa.options[0].fb', '答对了。地道天津煎饼果子讲究纯绿豆面现磨摊皮，撒葱花，配果子（油条）或脆香的果篦儿，抹甜面酱和腐乳，连鸡蛋都能自己带，绝不搞花里胡哨的乱加料。'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913446
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '绿豆面摊饼、鸡蛋、葱花、面酱腐乳，夹一根油条（果子）或一张果篦儿');

-- 震惊体（9913401） · 7 · 认房子，别乱猜传记
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '上千幢风格各异的近代小洋楼',
         '$.qa.options[0].fb', '答对了。这里汇聚了英式、意式、法式、德式、西班牙式等上千幢近代小洋楼，不少近代实业家、外交官与学者曾在此居住。20世纪上半叶，大批中外建筑师在五大道留下了风格各异的花园洋房，成为中国保存最完整的近代洋楼建筑群之一。',
         '$.qa.options[2].label', '1990年代为拍民国剧新建的影视城',
         '$.qa.options[3].label', '每栋小楼一模一样，连门窗尺寸都相同'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913447
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '汇聚了英式、意式、法式、德式、西班牙式等上千幢近代小洋楼，不少近代实业家、外交官与学者曾在此居住'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].id')) = 'opt_3'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].label')) = '为了拍民国电视剧，1990年代专门新建的影视城'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].id')) = 'opt_4'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].label')) = '每一栋小楼都长得一模一样，连门窗尺寸都完全相同');

-- 震惊体（9913401） · 8 · 矮墙栏杆里的小心思
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '兼顾采光通风，又让庭院融入街景',
         '$.qa.options[0].fb', '答对了。低墙透绿兼顾采光通风，又展示庭院建筑之美，让小洋楼与街道树影融为一体：院内阳光充足，整条常德道像一座流动的露天花园，走起来格外舒心。',
         '$.qa.options[1].label', '砖头紧缺，修到一半只好拿铁丝凑合'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913448
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '兼顾采光通风与展示庭院建筑之美，让小洋楼与街道树影融为一体'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].id')) = 'opt_2'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].label')) = '当年砖头紧缺，修到一半材料用光了只好拿铁丝凑合');

-- 铅字（9913501） · 1 · 德昌里三间屋的创业第一桶金
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '英语教材《华英初阶》《华英进阶》',
         '$.qa.options[0].fb', '答对了。老周哈哈一笑：「没想到吧，一百二十多年前的上海人就在疯狂卷学英语。夏瑞芳找人给印度英文读本加上中文注解，做成中英对照的入门教材，一上市就卖疯了。」'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913541
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '中英对照的英语入门教材《华英初阶》《华英进阶》');

-- 铅字（9913501） · 3 · 福州路「文化第一街」的逆袭
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '数百家书局、出版社与文具店扎堆',
         '$.qa.options[0].fb', '答对了。商务印书馆、中华书局、世界书局都在这里扎堆。最盛时福州路两侧挤了三百多家书店与文化铺子，买教科书、逛旧书摊、挑笔墨纸砚全在这条街一站搞定，至今还保留着外文书店、上海书城和古籍书店。'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913543
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '商务印书馆、中华书局、世界书局等数百家书店、出版社与文具店高度聚集');

-- 铅字（9913501） · 4 · 望平街南口的报童暗号
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '稿件付印前被抽撤或删去，版面留白',
         '$.qa.options[2].label', '头版正中挖个圆洞，方便挂墙当挂历'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913544
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '稿件在付印前被临时抽撤或遭审查删去，版面上留出一块空白'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].id')) = 'opt_3'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].label')) = '头版正中间专门挖个圆洞，方便读者挂在墙上当挂历');

-- 铅字（9913501） · 6 · 宝山路与涵芬楼的劫后善本
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '事变前已转存租界金城银行保险库'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913546
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '事变前已由馆方提前转移并封存在公共租界内的金城银行保险库中');

-- 铅字（9913501） · 7 · 老排字工的铅字冷知识
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '左右镜像反写的凸字，要练认反字',
         '$.qa.options[3].label', '每块刻四个字，用哪个就敲掉另外三个'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913547
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '左右镜像反写的凸字，排字工必须练就一眼认「反字」的绝活'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].id')) = 'opt_4'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].label')) = '每块铅字上刻着四个字，需要哪一个就把另外三个敲掉');

-- 蓝宝石（9913801） · 第四页 · 远眺乍浦路桥：错写的“岸桥下的钟”
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '谐音“看桥下的孔”：三孔桥洞'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9913844
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '谐音“看桥下的孔”——1927 年建成的三孔钢筋混凝土桥洞');

-- 抢稿（9914101） · 1 · 窦乐安路旧路牌
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '窦乐安路',
         '$.qa.options[0].fb', '准确。窦乐安路（Darroch Road）1911 年以英国传教士窦乐安命名，1943 年方改称多伦路。鲁迅日记里频繁出现的正是“窦乐安路”。',
         '$.qa.options[1].label', '霞飞路',
         '$.qa.options[1].fb', '霞飞路（Avenue Joffre）是今淮海中路的旧称，位于法租界，并非虹口多伦路。',
         '$.qa.options[2].label', '静安寺路',
         '$.qa.options[2].fb', '静安寺路（Bubbling Well Road）是今南京西路的旧称。',
         '$.qa.options[3].label', '福煦路',
         '$.qa.options[3].fb', '福煦路（Avenue Foch）是今延安中路的旧称。'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914141
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '窦乐安路（Darroch Road）'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].id')) = 'opt_2'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].label')) = '霞飞路（Avenue Joffre）'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].id')) = 'opt_3'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].label')) = '静安寺路（Bubbling Well Road）'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].id')) = 'opt_4'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].label')) = '福煦路（Avenue Foch）');

-- 抢稿（9914101） · 2 · 93 号与左联年份
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.title', '1930 年在窦乐安路成立、鲁迅发表《对于左翼作家联盟的意见》的组织是？'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914142
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.title')) = '站在多伦路 93 号外侧，回望这条街最厚重的 1930 年代记忆：当年在窦乐安路成立、鲁迅发表《对于左翼作家联盟的意见》的组织是？');

-- 抢稿（9914101） · 3 · 99 号与“开天窗”
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '稿件临印前被扣发或抽撤，版面留白'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914143
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '稿件临印前被审查扣发或临时抽撤，版面留出一块空白');

-- 陌生同学（9914401） · 1 · 大学路为什么叫大学路
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '串起复旦、财大等高校与创智天地',
         '$.qa.options[0].fb', '答对了。大学路依托创智天地规划，把复旦大学、上海财经大学等周边高校与开放式街区连成一片，主打大学校区与公共社区融合，成了杨浦最有名的青春聚会街。',
         '$.qa.options[1].label', '只许凭学生证刷卡进，毕业自动拉黑',
         '$.qa.options[2].label', '早年开过全上海首家大学教材批发市场'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914441
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '连接复旦、财大等高校与创智天地，主打大学校区与公共社区融合'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].id')) = 'opt_2'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].label')) = '因为整条街上只允许凭学生证刷卡进入，毕业后自动拉黑'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].id')) = 'opt_3'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].label')) = '早年这里开过全上海第一家专门卖大学教材的旧书批发市场');

-- 陌生同学（9914401） · 3 · 大学路的露台社交学
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '低层商铺加二楼露台，营造小镇街景',
         '$.qa.options[0].fb', '答对了。低层沿街商铺、二楼复式露台加上宽敞的外摆步行空间，营造出欧洲小镇式街景。建筑尺度亲人、允许沿街外摆和二楼露台互动，让大学路既能散步又能随时坐下聊一晚，也是它长红十多年的秘诀。',
         '$.qa.options[2].label', '两侧全是五十层以上写字楼，天桥相连'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914443
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '以低层沿街商铺、二楼复式露台和宽敞外摆步行空间营造欧洲小镇式街景'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].id')) = 'opt_3'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[2].label')) = '两侧全是五十层以上超高层玻璃写字楼，中间用天桥相连');

-- 冒牌货（9914501） · 5 · 新闸路的「闸」不是地铁闸机
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '清代苏州河上挡潮蓄水的石闸'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914545
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '清代修建在吴淞江（苏州河）上用来挡潮蓄水的石闸（水闸）');

-- 冒牌货（9914501） · 6 · 五年前的玩笑字条
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '给两个爱面子的老友递台阶，说开误会',
         '$.qa.options[0].fb', '答对了。嘴上说着替你扎台型，其实顾舟是看穿了你和陈谨都在等一个体面的开场白，宁可自己背个「越界冒牌货」的锅，也要把局攒起来，让你们把两年前的误会当面说开。',
         '$.qa.options[1].label', '想蹭陈谨一顿下午茶，顺便发朋友圈'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914546
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '替两个爱面子、谁也不肯先开口的老友递个台阶，把两年前的误会当面说开'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].id')) = 'opt_2'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[1].label')) = '想蹭陈谨一顿免费的静安下午茶，顺便拍照发朋友圈');

-- 一猫三主（9914601） · 3 · 慎成里与“石库门”的由来
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '条石门框把木门“箍”住（石箍门）',
         '$.qa.options[0].fb', '答对了！最初用花岗岩条石做门框，把乌漆厚木门“箍”在里面，上海话叫“石箍门”，后来雅化写成“石库门”，一下子传遍全国。'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914643
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '用花岗岩条石做成门框，把木门“箍”在里面（石箍门）');

-- 毕业清仓（9914801） · 3 · 石鼓路美食街的毕业执念
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '海藻熬成的石花膏，配多样小料',
         '$.qa.options[0].fb', '答对了。清凉爽滑的石花膏刨成细条，加上Q弹的阿达子、仙草、绿豆、薏米、西瓜、蜂蜜冰水，一碗下肚，集美夏天的暑气瞬间散了一半。'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914843
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '由海藻熬制凝结而成的石花膏（搭配阿达子、仙草、绿豆等小料）');

-- 毕业清仓（9914801） · 4 · 为什么叫「集美学村」
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '陈嘉庚倾资兴学，各级学校与村落一体',
         '$.qa.options[0].fb', '答对了。陈嘉庚先生自1913年起倾资兴学，幼儿园、中小学至大学、师范、航海等多级学校与村落融为一体，「村即是校，校即是村」，嘉庚先生倾家兴学的胸怀让这座半岛成了闻名海内外的百年学村。',
         '$.qa.options[3].label', '每位毕业生都要在村里种一棵龙眼树'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914844
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '陈嘉庚先生自1913年起倾资兴学，将幼儿园、中小学至大学、师范、航海等多级学校与村落融为一体'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].id')) = 'opt_4'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].label')) = '因为当年学校规定每位毕业生都要在村里种一棵龙眼树');

-- 毕业清仓（9914801） · 5 · 龙舟池畔的三个戏精买家
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '筑堤围海引水成池，供端午赛龙舟',
         '$.qa.options[0].fb', '答对了。嘉庚先生在海滩筑堤围垦，将海水引入内池，围出面积广阔的龙舟池，专供端午赛龙舟与师生休憩。池畔建起七座精致的歇山顶中式亭台，每年端午锣鼓喧天，平日则是看日落散步的绝佳去处。'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914845
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '在海滩上筑堤围垦，将海水引入内池，建成专供端午赛龙舟与师生休憩的水上场地');

-- 毕业清仓（9914801） · 7 · 南薰楼前揭晓 W03 真身
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '「南风之薰兮，可以解吾民之愠兮」'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9914847
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '「南风之薰兮，可以解吾民之愠兮」（古诗《南风歌》）');

-- 末日寒冬（9915101） · 04 流动展示长廊终端
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '02:40仍正常，广播却称02:30冻裂',
         '$.qa.options[0].fb', '一针见血。巡检员 02:40 仍上报外区正常，广播却谎称 02:30 就已冻裂关阀。为了掩盖 02:55 主动启动的抽热协议，主控室伪造了一个更早的“02:30 冻裂关阀”借口。'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9915142
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '02:40 巡检员仍上报外区正常，广播却谎称 02:30 就已冻裂关阀');

-- 末日寒冬（9915101） · 06 石门二路维修站
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '旁路阀门未锁死，仍可手动分流救外区'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9915144
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '备用旁路阀门尚未锁死，仍可手动分流热量救回外区');

-- 末日寒冬（9915101） · 03 中心营地·应急保温箱
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '电池贴身放内层保温袋，外层保持干燥'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9915152
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '将备用电池贴身放在内层保温袋，并保持防风外层干燥');

-- 末日寒冬（9915101） · 14 石门二路电子校验箱
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[3].label', '先切断全区电力，让水泵原地结冰',
         '$.qa.options[3].fb', '零下 28°C 的极寒下，停泵滞流会迅速冻堵整条热网。'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9915154
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].id')) = 'opt_4'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[3].label')) = '先切断全区电力，让水泵在零下 28°C 下原地结冰');

-- 末日寒冬（9915101） · 17 终局·方舟留守台
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '升起隔门，内外区居民共列一张保障表'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9915157
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '升起隔门，将内区与外区居民写入同一张短期保障表共渡寒夜');

-- 末日寒冬（9915101） · 18 终局·主网停机台
UPDATE cms_member_template t
   SET t.advanced_config_json = JSON_SET(t.advanced_config_json,
         '$.qa.options[0].label', '防止热网爆管，并留电上传档案'),
       t.update_by = 'content_option_trim_20261210', t.update_time = NOW()
 WHERE t.id = 9915158
   AND EXISTS (SELECT 1 FROM DUAL WHERE JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].id')) = 'opt_1'
       AND JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.options[0].label')) = '防止高压热网瞬间爆管并保留完整档案上传的最后电力窗口');

COMMIT;

-- ---------- 执行后只读回读 ----------
-- 期望：31 行，update_by = 'content_option_trim_20261210'；options_n ≤ 4；max_label_len ≤ 22；correct_ids 与执行前一致。
SELECT t.id,
       t.update_by,
       JSON_LENGTH(t.advanced_config_json, '$.qa.options') AS options_n,
       (SELECT MAX(CHAR_LENGTH(o.label)) FROM JSON_TABLE(t.advanced_config_json, '$.qa.options[*]'
          COLUMNS (label VARCHAR(255) PATH '$.label')) o) AS max_label_len,
       (SELECT GROUP_CONCAT(o.oid) FROM JSON_TABLE(t.advanced_config_json, '$.qa.options[*]'
          COLUMNS (oid VARCHAR(32) PATH '$.id', ok JSON PATH '$.correct')) o WHERE o.ok = CAST('true' AS JSON)) AS correct_ids,
       CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(t.advanced_config_json, '$.qa.title'))) AS title_len
  FROM cms_member_template t
 WHERE t.id IN (9913041,9913128,9913441,9913444,9913446,9913447,9913448,9913541,9913543,9913544,9913546,9913547,9913844,9914141,9914142,9914143,9914441,9914443,9914545,9914546,9914643,9914843,9914844,9914845,9914847,9915142,9915144,9915152,9915154,9915157,9915158)
 ORDER BY t.id;

-- 全部官方路线（20 条）里仍超长的选项，期望 0 行：
SELECT t.id, o.label, CHAR_LENGTH(o.label) AS len
  FROM cms_member_template t
  JOIN cms_topic_node n ON n.template_id = t.id
  JOIN JSON_TABLE(t.advanced_config_json, '$.qa.options[*]' COLUMNS (label VARCHAR(255) PATH '$.label')) o
 WHERE n.topic_id IN (9913001,9913101,9913201,9913301,9913401,9913501,9913601,9913701,9913801,9913901,
                      9914001,9914101,9914201,9914301,9914401,9914501,9914601,9914701,9914801,9915101)
   AND CHAR_LENGTH(o.label) > 22;
