-- ⛔ 不要执行(DO NOT RUN):本文件按 12-04 的路线内容写,业主已在 12-19 整体替换了线上内容,两边对不上。
--   守卫保证它在恢复后的内容上 0 行生效;不要为了让它生效去掉或放宽守卫,要用就按线上现行内容重写一份。
-- r17-L19 · c3 内容评审补漏:非选项题旧提示、罗盘方位、题目数据里的史实与指向错误、答案来源标签
-- 由 scripts/content/r17_l19_content.py 生成,勿手改。未执行。上线走 chengyin-db-migrate 只读预检 + 业主确认;不连生产、不在本仓执行。
--
-- 范围(20 条官方城市路线,快照 docs/handoff/official-20-topics-snapshot.json):
--   A. 23 个非选项题站(拍照 / 罗盘 / 分支 / 留言):hint1 / hint2 / answer_reveal 讲的是另一种玩法 → 由本站 hintLadder 派生;
--   B. 9 条具体条目(罗盘三处方位合一、反馈 / 提示 / 判错回复里的史实与指向错误、排序线索进题面等,见每行注释);
--   C. 110 道判对错的站写入根层 answerSource(onsite 14 / story 37 / knowledge 59),两端在玩法眉标上显示「现场观察 / 线索推理 / 知识题」。
--   共 137 条 UPDATE。
-- 不改:剧情 / 旁白 / 章节 / 站点 storyText / 过关回复 / 主题简介 / 音乐(D4、D5)。需要改这些的条目列在 docs/delivery/r17/L19.md 给业主。
--
-- ⚠️ 执行顺序:L02 sql/draft_20261222_r17_l02_stopgames_reviewed.sql → L02 sql/draft_20261222_r17_l02_weak5_onsite.sql
--   → L01 sql/draft_r17_content_align.sql → 本草稿 → L11 sql/draft_20261222_r17_mystery_meta_finale.sql。
--   L02 整段重写的站(L01 不碰):旧玩法的提示 / 史实修正随旧玩法作废,不再出现在本草稿;其中 42 站只按 L02 的新题面写 answerSource,
--   守卫 = question_name / hint1 / hint2 / answer_reveal 逐列等于 L02 写入值,L02 没跑或之后被改过的行不动。
--   L01:它按整段 JSON 守卫选项题行;所以本草稿里每条选项题行都多一个守卫「L01 已执行」:`$.qa.optionOrder IS NOT NULL`
--   (没写 optionOrder 的证据表题 9913128 认 L01 写入的 hint1)。L01 没跑时这些行不动,补跑 L01 后再跑一次本草稿即可。
-- 守卫:改 JSON 的每条路径当前值必须等于快照原值;改列的 MD5(COALESCE(列,'')) 必须等于快照原值(选项题行里 L01 改过的列只认 L01 写入值)。
--   任何一条不符,整行不动;重复执行也不动(answerSource 已存在 / 值已变)。
--
-- 备份(执行前,建议):
--   CREATE TABLE bak_r17_l19_content AS SELECT id, question_name, hint1, hint2, answer_reveal, advanced_config_json FROM cms_member_template WHERE id IN (9913041, 9913042, 9913043, 9913044, 9913047, 9913048, 9913050, 9913122, 9913124, 9913125, 9913126, 9913127, 9913128, 9913221, 9913223, 9913224, 9913226, 9913227, 9913228, 9913229, 9913341, 9913342, 9913343, 9913344, 9913345, 9913346, 9913347, 9913348, 9913349, 9913350, 9913351, 9913441, 9913442, 9913443, 9913444, 9913446, 9913447, 9913448, 9913449, 9913450, 9913541, 9913542, 9913543, 9913544, 9913545, 9913546, 9913547, 9913641, 9913642, 9913643, 9913644, 9913645, 9913647, 9913742, 9913744, 9913745, 9913746, 9913843, 9913844, 9913845, 9913847, 9913848, 9913850, 9913941, 9913942, 9913944, 9913945, 9913946, 9913947, 9913948, 9913949, 9913951, 9914041, 9914043, 9914044, 9914045, 9914046, 9914047, 9914048, 9914049, 9914050, 9914051, 9914141, 9914142, 9914143, 9914144, 9914146, 9914147, 9914148, 9914149, 9914241, 9914243, 9914244, 9914245, 9914246, 9914247, 9914341, 9914342, 9914344, 9914345, 9914346, 9914347, 9914441, 9914442, 9914443, 9914445, 9914446, 9914447, 9914543, 9914544, 9914545, 9914546, 9914642, 9914643, 9914644, 9914645, 9914646, 9914647, 9914648, 9914741, 9914742, 9914743, 9914745, 9914746, 9914747, 9914842, 9914843, 9914844, 9914845, 9914847, 9915142, 9915144, 9915147, 9915153, 9915154, 9915157, 9915158);
-- 回滚:
--   UPDATE cms_member_template t JOIN bak_r17_l19_content b ON b.id = t.id
--     SET t.question_name = b.question_name, t.hint1 = b.hint1, t.hint2 = b.hint2, t.answer_reveal = b.answer_reveal,
--         t.advanced_config_json = b.advanced_config_json, t.update_time = NOW();

-- 预检(只读):guard_ok = 0 的行执行时不会改;选项题行 l01_applied = 0 说明 L01 草稿还没执行(按 L01 写入的 hint1 判断;本草稿自己改 hint1 的 3 行执行后会变成 0,属正常)。
SELECT 9913041 AS id, (MD5(COALESCE(story_text, '')) = '37cdc700555447781469053e115d5a34' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'df20cd3842853fa8f0339539ade745b3' AS l01_applied FROM cms_member_template WHERE id = 9913041;
SELECT 9913042 AS id, (MD5(COALESCE(story_text, '')) = '7f3845a7db1f7f951dda19cb15b8abc7' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL) AS guard_ok FROM cms_member_template WHERE id = 9913042;
SELECT 9913043 AS id, (MD5(COALESCE(story_text, '')) = '7a8965162ccd6112868fcf5ae580d06b' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '26e4ba9a23d0d63ea5a31a7946fbbdf6' AS l01_applied FROM cms_member_template WHERE id = 9913043;
SELECT 9913044 AS id, (MD5(COALESCE(story_text, '')) = 'de016eb5f1b73f951d24a6d63cb79faf' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL) AS guard_ok FROM cms_member_template WHERE id = 9913044;
SELECT 9913047 AS id, (MD5(COALESCE(story_text, '')) = 'a09e1176912e246b03f866c584d7a7a2' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '0012240cd44f6bd1fae13e040aecd99a' AS l01_applied FROM cms_member_template WHERE id = 9913047;
SELECT 9913048 AS id, (MD5(COALESCE(story_text, '')) = '6698cc6f9cf53cc1f2f20a96b0250044' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.sort.prompt')) = '将这四件大鹏旧事按发生时间从早到晚排列（最早放最上）：' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '提示一：先比前两件——你小时候骑在赖府石狮上看父亲接哨，所以将军第落成一定在前。' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND MD5(COALESCE(hint1, '')) IN ('af7966d9fb05b8bf9bc927350fa9e176')) AS guard_ok FROM cms_member_template WHERE id = 9913048;
SELECT 9913050 AS id, (MD5(COALESCE(story_text, '')) = '91149c64f904156a457b51e0b648b207' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '43ddaa007db33d2196d589b08543daea' AS l01_applied FROM cms_member_template WHERE id = 9913050;
SELECT 9913122 AS id, (MD5(COALESCE(story_text, '')) = '161294b352c622f5b21ce4d60f2bc4a6' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '提示一：站在江西中路老市府大楼西北转角，抬头就能看见东西向那条路的蓝白路牌。' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL AND MD5(COALESCE(hint1, '')) IN ('e3b2ca72cd7c105cb048a187fdc6f2ea')) AS guard_ok, MD5(COALESCE(hint1, '')) = 'e3b2ca72cd7c105cb048a187fdc6f2ea' AS l01_applied FROM cms_member_template WHERE id = 9913122;
SELECT 9913124 AS id, (MD5(COALESCE(story_text, '')) = 'cd368d02a428886a4e648d11cff24e1b' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL) AS guard_ok FROM cms_member_template WHERE id = 9913124;
SELECT 9913125 AS id, (MD5(COALESCE(story_text, '')) = '011bd0ff064be97e3342e062b3299b37' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL) AS guard_ok FROM cms_member_template WHERE id = 9913125;
SELECT 9913126 AS id, (MD5(COALESCE(story_text, '')) = 'c2dc8e5abcdf6a0f45d7066e0dbce717' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '519546b004ac91a0a68858043e6ad905' AS l01_applied FROM cms_member_template WHERE id = 9913126;
SELECT 9913127 AS id, (MD5(COALESCE(story_text, '')) = '56536a172e39b162490f9977b169a12f' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL) AS guard_ok FROM cms_member_template WHERE id = 9913127;
SELECT 9913128 AS id, (MD5(COALESCE(story_text, '')) = '921859f898ffd522538933b704d989e6' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND MD5(COALESCE(hint1, '')) = '4eac329bd65568c237fa5e6a46027b23') AS guard_ok, MD5(COALESCE(hint1, '')) = '4eac329bd65568c237fa5e6a46027b23' AS l01_applied FROM cms_member_template WHERE id = 9913128;
SELECT 9913221 AS id, (MD5(COALESCE(story_text, '')) = 'dead61a913da8c5266873e3254f4ad33' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'e1dfc0dab1b4fec65f2c131037e9f29a' AS l01_applied FROM cms_member_template WHERE id = 9913221;
SELECT 9913223 AS id, (MD5(COALESCE(story_text, '')) = 'd174a584c0d16056cd4458a224b00f0a' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '2aa222e313d49faa16e676b9bf6f15ef' AND MD5(COALESCE(hint1, '')) = '2a58bc41535d5c78272f3f53d4eee651' AND MD5(COALESCE(hint2, '')) = '75eaf2dcdc9dc69d8b08eb87d729f05d' AND MD5(COALESCE(question_name, '')) = '110c92264418c484cf6ed924495f62d1')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '2aa222e313d49faa16e676b9bf6f15ef' AND MD5(COALESCE(hint1, '')) = '2a58bc41535d5c78272f3f53d4eee651' AND MD5(COALESCE(hint2, '')) = '75eaf2dcdc9dc69d8b08eb87d729f05d' AND MD5(COALESCE(question_name, '')) = '110c92264418c484cf6ed924495f62d1') AS l02_applied FROM cms_member_template WHERE id = 9913223;
SELECT 9913224 AS id, (MD5(COALESCE(story_text, '')) = 'fd59604900a7fbbc3d1dec0171845c7d' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '5368bdebbdba63873b644b582cc1bdae' AND MD5(COALESCE(hint1, '')) = '4e451471e2256e0658e6009a5235ddac' AND MD5(COALESCE(hint2, '')) = '63aeaf37c6abffcd8dc60473b5f3e227' AND MD5(COALESCE(question_name, '')) = 'c14dd442846e6e52766c910b1ad099d4')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '5368bdebbdba63873b644b582cc1bdae' AND MD5(COALESCE(hint1, '')) = '4e451471e2256e0658e6009a5235ddac' AND MD5(COALESCE(hint2, '')) = '63aeaf37c6abffcd8dc60473b5f3e227' AND MD5(COALESCE(question_name, '')) = 'c14dd442846e6e52766c910b1ad099d4') AS l02_applied FROM cms_member_template WHERE id = 9913224;
SELECT 9913226 AS id, (MD5(COALESCE(story_text, '')) = '4c62680ad624444db20c1fa8b5d7397f' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '0fa48c6c49b18ee610e4db6f48372e0b' AND MD5(COALESCE(hint1, '')) = '60db56859ec8fc45dfb042eb33bbae79' AND MD5(COALESCE(hint2, '')) = '4347487d789f56c224d9f98bb5b7a611' AND MD5(COALESCE(question_name, '')) = '09a11c60e81ab006e08bdd7e1800f705')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '0fa48c6c49b18ee610e4db6f48372e0b' AND MD5(COALESCE(hint1, '')) = '60db56859ec8fc45dfb042eb33bbae79' AND MD5(COALESCE(hint2, '')) = '4347487d789f56c224d9f98bb5b7a611' AND MD5(COALESCE(question_name, '')) = '09a11c60e81ab006e08bdd7e1800f705') AS l02_applied FROM cms_member_template WHERE id = 9913226;
SELECT 9913227 AS id, (MD5(COALESCE(story_text, '')) = '8501d2878ec7dd82b93d13c68311d549' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '4f35defb430fb8a5d313b145ba1f42af' AND MD5(COALESCE(hint1, '')) = '2c2adfcb1c39ac566d52dbaa87c4fb27' AND MD5(COALESCE(hint2, '')) = '1058de4bcfa1c4289da1a3127b49c9b2' AND MD5(COALESCE(question_name, '')) = '8fe7fd036c2679f1951ea5006327676d')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '4f35defb430fb8a5d313b145ba1f42af' AND MD5(COALESCE(hint1, '')) = '2c2adfcb1c39ac566d52dbaa87c4fb27' AND MD5(COALESCE(hint2, '')) = '1058de4bcfa1c4289da1a3127b49c9b2' AND MD5(COALESCE(question_name, '')) = '8fe7fd036c2679f1951ea5006327676d') AS l02_applied FROM cms_member_template WHERE id = 9913227;
SELECT 9913228 AS id, (MD5(COALESCE(story_text, '')) = '2066494094e1f32a87dad41e26408e7e' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '84f110d45fa75d7a8ac98058d2bd57d4' AND MD5(COALESCE(hint1, '')) = '46101425451ecbdb722ed9871d3130a5' AND MD5(COALESCE(hint2, '')) = '3e73495ceb3e8e8bc327b09c6eed1360' AND MD5(COALESCE(question_name, '')) = '657149ef4603be5bf268f78e2a4d0ee5')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '84f110d45fa75d7a8ac98058d2bd57d4' AND MD5(COALESCE(hint1, '')) = '46101425451ecbdb722ed9871d3130a5' AND MD5(COALESCE(hint2, '')) = '3e73495ceb3e8e8bc327b09c6eed1360' AND MD5(COALESCE(question_name, '')) = '657149ef4603be5bf268f78e2a4d0ee5') AS l02_applied FROM cms_member_template WHERE id = 9913228;
SELECT 9913229 AS id, (MD5(COALESCE(story_text, '')) = 'ef96fb725a3b3d21d7d3772d92326266' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '9b73d6a2815890075d10bb799cd2ff49' AND MD5(COALESCE(hint1, '')) = 'cac89676a391ed3e50510c3091c04032' AND MD5(COALESCE(hint2, '')) = '0089529be8e5dacb23fa1df78b290f17' AND MD5(COALESCE(question_name, '')) = '6c45fb04aa6db9086fb26463120be9cf')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '9b73d6a2815890075d10bb799cd2ff49' AND MD5(COALESCE(hint1, '')) = 'cac89676a391ed3e50510c3091c04032' AND MD5(COALESCE(hint2, '')) = '0089529be8e5dacb23fa1df78b290f17' AND MD5(COALESCE(question_name, '')) = '6c45fb04aa6db9086fb26463120be9cf') AS l02_applied FROM cms_member_template WHERE id = 9913229;
SELECT 9913341 AS id, (MD5(COALESCE(story_text, '')) = '9da5949578fdf47b031d8e34170a593f' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'd03bfd0aa8601170e0f75884f4a26b06' AS l01_applied FROM cms_member_template WHERE id = 9913341;
SELECT 9913342 AS id, (MD5(COALESCE(story_text, '')) = '83dc65a358b122bff698436bae4f087c' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '964dee759076de2ec87ecda93a1449f9' AND MD5(COALESCE(hint1, '')) = 'c495c7a47daa1e4ac9d55a5cc0a984f5' AND MD5(COALESCE(hint2, '')) = 'b1fa13fab9dc3fa8023e9fe377ef22aa' AND MD5(COALESCE(question_name, '')) = 'c2fa52e005cfccf97e191ee13b7b2d0b')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '964dee759076de2ec87ecda93a1449f9' AND MD5(COALESCE(hint1, '')) = 'c495c7a47daa1e4ac9d55a5cc0a984f5' AND MD5(COALESCE(hint2, '')) = 'b1fa13fab9dc3fa8023e9fe377ef22aa' AND MD5(COALESCE(question_name, '')) = 'c2fa52e005cfccf97e191ee13b7b2d0b') AS l02_applied FROM cms_member_template WHERE id = 9913342;
SELECT 9913343 AS id, (MD5(COALESCE(story_text, '')) = '613b4ce82267b5ffa041e337bfeadeec' AND MD5(COALESCE(hint1, '')) IN ('4c3bc3e05c7eff5db71c56e69d52fa9e') AND MD5(COALESCE(hint2, '')) IN ('c146181f7aab5fa40375ab72e03e22db') AND MD5(COALESCE(answer_reveal, '')) IN ('4bea3f7d0eab075e48cbe38a53a7ec8c')) AS guard_ok FROM cms_member_template WHERE id = 9913343;
SELECT 9913344 AS id, (MD5(COALESCE(story_text, '')) = '840ff3a8149c625073e77a603e3496f2' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '6fd19db9de3dd362ad9a1e50963a0ea6' AS l01_applied FROM cms_member_template WHERE id = 9913344;
SELECT 9913345 AS id, (MD5(COALESCE(story_text, '')) = '4493617ca334f8af70341cac767711c8' AND MD5(COALESCE(hint1, '')) IN ('8a1f5c1d0159c9f0b0271c4fc1f6c147') AND MD5(COALESCE(hint2, '')) IN ('55fb7f59edc322deed1c6b0640faf1cf') AND MD5(COALESCE(answer_reveal, '')) IN ('5f0c100313d03a747df92ecb8ceee97f')) AS guard_ok FROM cms_member_template WHERE id = 9913345;
SELECT 9913346 AS id, (MD5(COALESCE(story_text, '')) = '94463969284b9bb64b0c8b39a9c6efe8' AND MD5(COALESCE(hint1, '')) IN ('4567b23f79f2aca4a0dcef24ad9862c3') AND MD5(COALESCE(hint2, '')) IN ('06ac3355119f00af154a0adc39fd81be') AND MD5(COALESCE(answer_reveal, '')) IN ('5722bc45cb156cb60c883f9752e3ff2e')) AS guard_ok FROM cms_member_template WHERE id = 9913346;
SELECT 9913347 AS id, (MD5(COALESCE(story_text, '')) = '9ab6eeb2ad06c8bc9c488bf671325213' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '4d2d4c4ef37054fc49438250d375213d' AS l01_applied FROM cms_member_template WHERE id = 9913347;
SELECT 9913348 AS id, (MD5(COALESCE(story_text, '')) = '8a9d88cd5195e56004969cfe5aacaa82' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '9573478c43793b77c9f4a947eb1f13b9' AND MD5(COALESCE(hint1, '')) = 'be871ba933be34fbc784c5fd6a006465' AND MD5(COALESCE(hint2, '')) = '75ffcb2d420040e03f83a627ced60728' AND MD5(COALESCE(question_name, '')) = '039815638d256a5e2e625f4684c8d65c')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '9573478c43793b77c9f4a947eb1f13b9' AND MD5(COALESCE(hint1, '')) = 'be871ba933be34fbc784c5fd6a006465' AND MD5(COALESCE(hint2, '')) = '75ffcb2d420040e03f83a627ced60728' AND MD5(COALESCE(question_name, '')) = '039815638d256a5e2e625f4684c8d65c') AS l02_applied FROM cms_member_template WHERE id = 9913348;
SELECT 9913349 AS id, (MD5(COALESCE(story_text, '')) = 'e4a318984f92d44bf5459b3bd8572b3c' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '0ede8e5797c28c9cae26b68df80e4583' AND MD5(COALESCE(hint1, '')) = 'f326811401651671762718519827bb78' AND MD5(COALESCE(hint2, '')) = '5eeb91ea675b39fa855b394fdb8801c9' AND MD5(COALESCE(question_name, '')) = 'b2cdd4c83e7a294c9b881b0c1b23ffcf')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '0ede8e5797c28c9cae26b68df80e4583' AND MD5(COALESCE(hint1, '')) = 'f326811401651671762718519827bb78' AND MD5(COALESCE(hint2, '')) = '5eeb91ea675b39fa855b394fdb8801c9' AND MD5(COALESCE(question_name, '')) = 'b2cdd4c83e7a294c9b881b0c1b23ffcf') AS l02_applied FROM cms_member_template WHERE id = 9913349;
SELECT 9913350 AS id, (MD5(COALESCE(story_text, '')) = '3ea0a4a032d5e5ad02d0e55ae127b9c8' AND MD5(COALESCE(hint1, '')) IN ('accdddc1017e8aa639a2ec0f46494ea6') AND MD5(COALESCE(hint2, '')) IN ('954fa8384ed7cabcba9eb070b688206a') AND MD5(COALESCE(answer_reveal, '')) IN ('d92c20528654ae00f2cd53c33089b6b8')) AS guard_ok FROM cms_member_template WHERE id = 9913350;
SELECT 9913351 AS id, (MD5(COALESCE(story_text, '')) = 'c556b250702c5263f73278e3fe8d5af2' AND MD5(COALESCE(hint1, '')) IN ('029ba70bea5aed18915573d6734a241d') AND MD5(COALESCE(hint2, '')) IN ('e52d865f38d5de0a8ed7385cc0972821') AND MD5(COALESCE(answer_reveal, '')) IN ('4aed7ce56ce4f3464ab81b4ace54e473')) AS guard_ok FROM cms_member_template WHERE id = 9913351;
SELECT 9913441 AS id, (MD5(COALESCE(story_text, '')) = '35eab4bc430b0d233bb58bf3039ea025' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '533b69b4ff4f36763338675fcb1122ce' AS l01_applied FROM cms_member_template WHERE id = 9913441;
SELECT 9913442 AS id, (MD5(COALESCE(story_text, '')) = 'e940b34982d7b5d8a623dd9978f90adb' AND MD5(COALESCE(hint1, '')) IN ('57163095a681ac58b019cd87df888fb7') AND MD5(COALESCE(hint2, '')) IN ('f0b820f365d541c1f6032761a1489e3d') AND MD5(COALESCE(answer_reveal, '')) IN ('c04dfabb9eb83cf91af53015d224bfb0')) AS guard_ok FROM cms_member_template WHERE id = 9913442;
SELECT 9913443 AS id, (MD5(COALESCE(story_text, '')) = '3223947d37c64da13db3d6b65b0bbe1c' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '861451a5a40bcd9f7134f9518ccb1baa' AS l01_applied FROM cms_member_template WHERE id = 9913443;
SELECT 9913444 AS id, (MD5(COALESCE(story_text, '')) = 'f0b1b84345d13ae3ca7907d46b18b60c' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'c229415d97475e6f8ef2cc28cb9168cc' AS l01_applied FROM cms_member_template WHERE id = 9913444;
SELECT 9913446 AS id, (MD5(COALESCE(story_text, '')) = 'fbaf578da00d629e79c57225d98b1fc5' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'b5344ffda51be45646739f4441c0aa6f' AS l01_applied FROM cms_member_template WHERE id = 9913446;
SELECT 9913447 AS id, (MD5(COALESCE(story_text, '')) = 'da001b3c09b48e9021a521832acfb6b7' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '2257746cc9c567c0823c7358f02e4903' AS l01_applied FROM cms_member_template WHERE id = 9913447;
SELECT 9913448 AS id, (MD5(COALESCE(story_text, '')) = '80df427d9b99b5a08523097951eecc6d' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '6d786e7bcca58746689742c5aa7ebc16' AS l01_applied FROM cms_member_template WHERE id = 9913448;
SELECT 9913449 AS id, (MD5(COALESCE(story_text, '')) = 'd5a185892a5147621555c16d1594e525' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '34d88a25dffe7ec616a3a883a0fa8ece' AS l01_applied FROM cms_member_template WHERE id = 9913449;
SELECT 9913450 AS id, (MD5(COALESCE(story_text, '')) = 'da3c708dc1128443a494dd1e202d8cb0' AND MD5(COALESCE(hint1, '')) IN ('ae5df0c888221a5a37c717dd3b542f48') AND MD5(COALESCE(hint2, '')) IN ('1e7d419ed6361c3106e9398b39b363eb') AND MD5(COALESCE(answer_reveal, '')) IN ('d74ddaeb5623a5e507b0bb7df6ead9b9')) AS guard_ok FROM cms_member_template WHERE id = 9913450;
SELECT 9913541 AS id, (MD5(COALESCE(story_text, '')) = 'd1209466ff1ade7bf2eac3c3d792c1e9' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '4e051c4af27eb623e0f9e6feab61f7f3' AS l01_applied FROM cms_member_template WHERE id = 9913541;
SELECT 9913542 AS id, (MD5(COALESCE(story_text, '')) = '8bc0064b59def4685c5ee8daf7d3ca16' AND MD5(COALESCE(hint1, '')) IN ('000b4ea04eb5ef55ba2732d70c0b3274') AND MD5(COALESCE(hint2, '')) IN ('2324584ced7a4253d000826bb7f9fd67') AND MD5(COALESCE(answer_reveal, '')) IN ('d41d8cd98f00b204e9800998ecf8427e')) AS guard_ok FROM cms_member_template WHERE id = 9913542;
SELECT 9913543 AS id, (MD5(COALESCE(story_text, '')) = '2b8c7efd9141d3f15c6f7deb8dfdc6e6' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'ccff81abd9b7c6ba9c0bf4d4f08b54c2' AS l01_applied FROM cms_member_template WHERE id = 9913543;
SELECT 9913544 AS id, (MD5(COALESCE(story_text, '')) = '8043a15518346a64856f1eb7c3f58f6c' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '777c74b31e6c41bddb49e759cdafebf1' AS l01_applied FROM cms_member_template WHERE id = 9913544;
SELECT 9913545 AS id, (MD5(COALESCE(story_text, '')) = '688780928691cc24889d2b7e3577f57e' AND MD5(COALESCE(hint1, '')) IN ('0fb996e7d19e08970b2e01888ec79896') AND MD5(COALESCE(hint2, '')) IN ('720c767235fd9b6af87a36024d49d176') AND MD5(COALESCE(answer_reveal, '')) IN ('a27b7e7fe73f681a8021d6396588885c')) AS guard_ok FROM cms_member_template WHERE id = 9913545;
SELECT 9913546 AS id, (MD5(COALESCE(story_text, '')) = 'b66f827281054b12af59bce56167d260' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'cf9542c11b2c30351b60c8422348dec6' AS l01_applied FROM cms_member_template WHERE id = 9913546;
SELECT 9913547 AS id, (MD5(COALESCE(story_text, '')) = 'ccf1f1f1253247206a3037571fe385af' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'adb9c3ae1bbec8c0e0dab4fc42c0b079' AS l01_applied FROM cms_member_template WHERE id = 9913547;
SELECT 9913641 AS id, (MD5(COALESCE(story_text, '')) = '888d8e06eb7074d57993d32cff2984ef' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'e22a30a1d75946b1a627eb59c9fced05' AS l01_applied FROM cms_member_template WHERE id = 9913641;
SELECT 9913642 AS id, (MD5(COALESCE(story_text, '')) = '5ddffec363331606efe98692f454f366' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '686fba4baa24dd887192b5cf76ab9c7c' AND MD5(COALESCE(hint1, '')) = 'c4fea88820bd16df19fa2344c55ad146' AND MD5(COALESCE(hint2, '')) = '08a92261175e6413f3448b71cc53fb31' AND MD5(COALESCE(question_name, '')) = 'c05f244a521659284929f7e048ff4551')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '686fba4baa24dd887192b5cf76ab9c7c' AND MD5(COALESCE(hint1, '')) = 'c4fea88820bd16df19fa2344c55ad146' AND MD5(COALESCE(hint2, '')) = '08a92261175e6413f3448b71cc53fb31' AND MD5(COALESCE(question_name, '')) = 'c05f244a521659284929f7e048ff4551') AS l02_applied FROM cms_member_template WHERE id = 9913642;
SELECT 9913643 AS id, (MD5(COALESCE(story_text, '')) = 'fe93534599dc16a09f2ec70ce0ef9b07' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '946ebb7457965f3cfd4c639575701f7c' AND MD5(COALESCE(hint1, '')) = '6e3813461368c611b86665b726cbb9d8' AND MD5(COALESCE(hint2, '')) = '915c99036d660d16c884443fae57262d' AND MD5(COALESCE(question_name, '')) = '08760d3bf9f5f18abef445d5030a6862')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '946ebb7457965f3cfd4c639575701f7c' AND MD5(COALESCE(hint1, '')) = '6e3813461368c611b86665b726cbb9d8' AND MD5(COALESCE(hint2, '')) = '915c99036d660d16c884443fae57262d' AND MD5(COALESCE(question_name, '')) = '08760d3bf9f5f18abef445d5030a6862') AS l02_applied FROM cms_member_template WHERE id = 9913643;
SELECT 9913644 AS id, (MD5(COALESCE(story_text, '')) = '329c474903e1095137302f1b6027407b' AND MD5(COALESCE(hint1, '')) IN ('7f78ef091fe21df80449eaf9e8f3440c') AND MD5(COALESCE(hint2, '')) IN ('6525fe62c3b1201fd470b7ee88d76a15') AND MD5(COALESCE(answer_reveal, '')) IN ('44dc5fc4cc6e72d3bbcea9c872b98063')) AS guard_ok FROM cms_member_template WHERE id = 9913644;
SELECT 9913645 AS id, (MD5(COALESCE(story_text, '')) = 'a95ee5584e1dbe2b44775b2a41c9585d' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'de11bb224c52fccc9964dad4b14660dd' AND MD5(COALESCE(hint1, '')) = '468ec4f1c067c56ff584bfa0d331181e' AND MD5(COALESCE(hint2, '')) = 'cf625d0dc4c0151fbdf418ac2c7f7eac' AND MD5(COALESCE(question_name, '')) = '5227bb38d8d5c8b028d709fb606a1140')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'de11bb224c52fccc9964dad4b14660dd' AND MD5(COALESCE(hint1, '')) = '468ec4f1c067c56ff584bfa0d331181e' AND MD5(COALESCE(hint2, '')) = 'cf625d0dc4c0151fbdf418ac2c7f7eac' AND MD5(COALESCE(question_name, '')) = '5227bb38d8d5c8b028d709fb606a1140') AS l02_applied FROM cms_member_template WHERE id = 9913645;
SELECT 9913647 AS id, (MD5(COALESCE(story_text, '')) = 'f225bcfb02889505bc6e896213c2c7b8' AND MD5(COALESCE(hint1, '')) IN ('61a9e2a8aa8c3318ec5ac2be6bed5b60') AND MD5(COALESCE(hint2, '')) IN ('dce78ab8731aa913448a6066dc68af26') AND MD5(COALESCE(answer_reveal, '')) IN ('a11db37e2061a9a40fee2180d2a90e7f')) AS guard_ok FROM cms_member_template WHERE id = 9913647;
SELECT 9913742 AS id, (MD5(COALESCE(story_text, '')) = 'bd00d4e5f19fec92dbff5a1a98435042' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'd984fe067855b00852616923f3125d3c' AS l01_applied FROM cms_member_template WHERE id = 9913742;
SELECT 9913744 AS id, (MD5(COALESCE(story_text, '')) = 'dd7999f399db7f3dd792309e5b783db0' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL) AS guard_ok FROM cms_member_template WHERE id = 9913744;
SELECT 9913745 AS id, (MD5(COALESCE(story_text, '')) = '6073e65ca0904b12d37bf23fb32aeeec' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL) AS guard_ok FROM cms_member_template WHERE id = 9913745;
SELECT 9913746 AS id, (MD5(COALESCE(story_text, '')) = '4507895f5b4216de3b22e9f8d1012759' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'bf39e8427190b053b335934c1b480907' AS l01_applied FROM cms_member_template WHERE id = 9913746;
SELECT 9913843 AS id, (MD5(COALESCE(story_text, '')) = '46caa03e12e703801117c310d4c59a5b' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL) AS guard_ok FROM cms_member_template WHERE id = 9913843;
SELECT 9913844 AS id, (MD5(COALESCE(story_text, '')) = '60a6aeaaa44b39ef100273ada09d3163' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '4ce2376f9f74be99516f556fd718814c' AS l01_applied FROM cms_member_template WHERE id = 9913844;
SELECT 9913845 AS id, (MD5(COALESCE(story_text, '')) = '5fe0d839dd5f9c1a734830e6f122cccd' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND MD5(COALESCE(hint2, '')) IN ('8fb4cd518e34e4377c7b172ab0a81cd7')) AS guard_ok FROM cms_member_template WHERE id = 9913845;
SELECT 9913847 AS id, (MD5(COALESCE(story_text, '')) = '9c11a4e153c1825b2b038173601a2200' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'f14e24c3883a14ba3d57d743fff64b57' AS l01_applied FROM cms_member_template WHERE id = 9913847;
SELECT 9913848 AS id, (MD5(COALESCE(story_text, '')) = '6ae2af47cac1711c4eaf0cbf48d11625' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL) AS guard_ok FROM cms_member_template WHERE id = 9913848;
SELECT 9913850 AS id, (MD5(COALESCE(story_text, '')) = 'b892ddcf92925986ee6c2d6ca29c8ef4' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '4648e36d5eac1b66a926bc75d2eeb90d' AS l01_applied FROM cms_member_template WHERE id = 9913850;
SELECT 9913941 AS id, (MD5(COALESCE(story_text, '')) = '3e93da67e1396ed525f5445c4bd6f006' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '94d24148a9422e4a55e5053038e05de1' AS l01_applied FROM cms_member_template WHERE id = 9913941;
SELECT 9913942 AS id, (MD5(COALESCE(story_text, '')) = '6ea07b6b49a935e88521f5b8c5bf9f9b' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'ccf46c8fbe7299cbf5995ed6dea6a14e' AS l01_applied FROM cms_member_template WHERE id = 9913942;
SELECT 9913944 AS id, (MD5(COALESCE(story_text, '')) = '81b798c38f7b28274a242365cb165309' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '0c63db6cd8117f48682489cde0ecd031' AS l01_applied FROM cms_member_template WHERE id = 9913944;
SELECT 9913945 AS id, (MD5(COALESCE(story_text, '')) = '9f69c8e8fea1a7e6abb875d7f15a5d3e' AND MD5(COALESCE(hint1, '')) IN ('94115f8e057c23d5bf3cd8f617f66b31') AND MD5(COALESCE(hint2, '')) IN ('334bd184645c56cc53630c4ba8cbbd57') AND MD5(COALESCE(answer_reveal, '')) IN ('47d1058c0e45c9721d734745e68bfd14')) AS guard_ok FROM cms_member_template WHERE id = 9913945;
SELECT 9913946 AS id, (MD5(COALESCE(story_text, '')) = '9279b282ff2ee3be9eafa8076a6e9997' AND JSON_EXTRACT(advanced_config_json, '$.compass.bearing') = 115 AND JSON_EXTRACT(advanced_config_json, '$.compass.tolerance') = 30 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.compass.hint')) = '端平手机转向东偏南（约 115°），对准夫子庙与秦淮河方向保持 2 秒' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '面向瞻园路东段方向略向右偏，即东偏南约 115°。' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) = '方位还有偏差，端平手机朝东偏南再微调几度。' AND MD5(COALESCE(question_name, '')) IN ('faec1f03ae4c30fb74ff6eb1848ee5a6') AND MD5(COALESCE(hint1, '')) IN ('c5c020d2c2c3dd5a218524096ef4e407') AND MD5(COALESCE(hint2, '')) IN ('04502e80ea1befb575df8e8f11bf59d2') AND MD5(COALESCE(answer_reveal, '')) IN ('d1fe2f170c35089bd69c73f4ede9b3d8')) AS guard_ok FROM cms_member_template WHERE id = 9913946;
SELECT 9913947 AS id, (MD5(COALESCE(story_text, '')) = '265c801b79d554c1674bccedbc025ed9' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '67ac1e02f6216beace8026d490ebaf1b' AS l01_applied FROM cms_member_template WHERE id = 9913947;
SELECT 9913948 AS id, (MD5(COALESCE(story_text, '')) = '4dbddc44a27faa6d3e67b89b1c083ae8' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.qa.options[0].fb')) = '没错。同治年间扩建后号舍达 20644 间，可同时容纳两万余名考生应试，唐伯虎、郑板桥、吴敬梓、曾国藩等皆曾在此应考。' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '232f51510ac4998e08589292c9c72abe' AS l01_applied FROM cms_member_template WHERE id = 9913948;
SELECT 9913949 AS id, (MD5(COALESCE(story_text, '')) = '5e5a75f59b86fba660632a31713b6f5d' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '3c451a30d3efeb25f6f9b4ff30b11e35' AS l01_applied FROM cms_member_template WHERE id = 9913949;
SELECT 9913951 AS id, (MD5(COALESCE(story_text, '')) = '59300ecefb52df7fdb470df1e75a2c86' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '3740c505bba02bcb1df2e88cb5080a17' AS l01_applied FROM cms_member_template WHERE id = 9913951;
SELECT 9914041 AS id, (MD5(COALESCE(story_text, '')) = 'e10e55e81f67d2840bd173627fb1a20c' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'a2950b168b94cbe7639b27ac5ae3d076' AS l01_applied FROM cms_member_template WHERE id = 9914041;
SELECT 9914043 AS id, (MD5(COALESCE(story_text, '')) = 'eb07cd39eac6d872d7639c730dff8a54' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '5f74122159081cc8dba2af0b91070f47' AND MD5(COALESCE(hint1, '')) = 'a8d21ced6bdfa86cbaa4191eca02019d' AND MD5(COALESCE(hint2, '')) = '2b138d0c88d7a78cfbbceaa8af3d2f52' AND MD5(COALESCE(question_name, '')) = '4cb2336959c5399053851d2c76c60f52')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '5f74122159081cc8dba2af0b91070f47' AND MD5(COALESCE(hint1, '')) = 'a8d21ced6bdfa86cbaa4191eca02019d' AND MD5(COALESCE(hint2, '')) = '2b138d0c88d7a78cfbbceaa8af3d2f52' AND MD5(COALESCE(question_name, '')) = '4cb2336959c5399053851d2c76c60f52') AS l02_applied FROM cms_member_template WHERE id = 9914043;
SELECT 9914044 AS id, (MD5(COALESCE(story_text, '')) = 'fa2e1e4c3a5c4c9a30c41419fceee8c5' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '5237867f9c1ea132d05f21a2370dc4a0' AS l01_applied FROM cms_member_template WHERE id = 9914044;
SELECT 9914045 AS id, (MD5(COALESCE(story_text, '')) = '417e230b5a5158b6fe3a9b74217399bf' AND MD5(COALESCE(hint1, '')) IN ('831e181fc9a889b3f871946a03140212') AND MD5(COALESCE(hint2, '')) IN ('b07b85f69d488428af1982b29b3bdddb') AND MD5(COALESCE(answer_reveal, '')) IN ('5532e75cd0936ef50f3d32024688eef3')) AS guard_ok FROM cms_member_template WHERE id = 9914045;
SELECT 9914046 AS id, (MD5(COALESCE(story_text, '')) = 'dd5dbe9deda6660f532c114009047840' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '487e33749627c1004b70fff71f20f058' AS l01_applied FROM cms_member_template WHERE id = 9914046;
SELECT 9914047 AS id, (MD5(COALESCE(story_text, '')) = '2b8ba6bfceb0745f7db884d855b4b803' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '4ee1ab217f3ca9dcf5edfb2700964339' AND MD5(COALESCE(hint1, '')) = '4a5eae85abe08c833316df57a448eae5' AND MD5(COALESCE(hint2, '')) = 'f196c649924ccb99456fabc5c56270cb' AND MD5(COALESCE(question_name, '')) = '61595323c433de681fd9b8c8db2af2aa')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '4ee1ab217f3ca9dcf5edfb2700964339' AND MD5(COALESCE(hint1, '')) = '4a5eae85abe08c833316df57a448eae5' AND MD5(COALESCE(hint2, '')) = 'f196c649924ccb99456fabc5c56270cb' AND MD5(COALESCE(question_name, '')) = '61595323c433de681fd9b8c8db2af2aa') AS l02_applied FROM cms_member_template WHERE id = 9914047;
SELECT 9914048 AS id, (MD5(COALESCE(story_text, '')) = '896d760061f39a193e26f2d270f33186' AND MD5(COALESCE(hint1, '')) IN ('2153988f99d0cc2d2446275f36815660') AND MD5(COALESCE(hint2, '')) IN ('dbf8737e2ac55c87d68120ea949b63cb') AND MD5(COALESCE(answer_reveal, '')) IN ('b8d4cf5164aa123c4a80e152fb62f7b3')) AS guard_ok FROM cms_member_template WHERE id = 9914048;
SELECT 9914049 AS id, (MD5(COALESCE(story_text, '')) = 'f8176bcc7e9abe68e18ef939a03187eb' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '6a06ad2a701782d0f2f435712a7e3b75' AND MD5(COALESCE(hint1, '')) = 'c984ddddd247c3798fedd696cd84e612' AND MD5(COALESCE(hint2, '')) = '331fc3da5e6ae54e7ddd6f945d326158' AND MD5(COALESCE(question_name, '')) = '43623c6c59573e5e2f128046d42db393')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '6a06ad2a701782d0f2f435712a7e3b75' AND MD5(COALESCE(hint1, '')) = 'c984ddddd247c3798fedd696cd84e612' AND MD5(COALESCE(hint2, '')) = '331fc3da5e6ae54e7ddd6f945d326158' AND MD5(COALESCE(question_name, '')) = '43623c6c59573e5e2f128046d42db393') AS l02_applied FROM cms_member_template WHERE id = 9914049;
SELECT 9914050 AS id, (MD5(COALESCE(story_text, '')) = '0a4f308a0f3789f48cb8b4585b3065a9' AND MD5(COALESCE(hint1, '')) IN ('9ca31092a8c850503f1b6f29808d4765') AND MD5(COALESCE(hint2, '')) IN ('eff3ca2e11d2d6907bd83d912c4cb6ad') AND MD5(COALESCE(answer_reveal, '')) IN ('44217af834f0b8099565924d0ff2f0a1')) AS guard_ok FROM cms_member_template WHERE id = 9914050;
SELECT 9914051 AS id, (MD5(COALESCE(story_text, '')) = 'aa8ae5c9041a659083b9eb97077bc914' AND MD5(COALESCE(hint1, '')) IN ('01e643ff25bf8cc6e9955bbe012aebf8') AND MD5(COALESCE(hint2, '')) IN ('a684cc892b439d3098f22380da4a2730') AND MD5(COALESCE(answer_reveal, '')) IN ('0e5dde617d2476e5f113b5145690af90')) AS guard_ok FROM cms_member_template WHERE id = 9914051;
SELECT 9914141 AS id, (MD5(COALESCE(story_text, '')) = 'b7fd134fd6b44c3bb333520fe63166c6' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '7606225f335d1cf15289494bbc6284c9' AS l01_applied FROM cms_member_template WHERE id = 9914141;
SELECT 9914142 AS id, (MD5(COALESCE(story_text, '')) = '9863e2189ce59bb383a751a01e43f284' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '27e1c89cb41abd365b7c883457345d44' AS l01_applied FROM cms_member_template WHERE id = 9914142;
SELECT 9914143 AS id, (MD5(COALESCE(story_text, '')) = '2228e5df7be228e33ae8f05f525beeb1' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'fc70b467d60967838ae01e616e60fa8a' AS l01_applied FROM cms_member_template WHERE id = 9914143;
SELECT 9914144 AS id, (MD5(COALESCE(story_text, '')) = '58abae31ca30511c8d9acdbe646bf810' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '5295eb8e1cf69487422cbf73a314b866' AS l01_applied FROM cms_member_template WHERE id = 9914144;
SELECT 9914146 AS id, (MD5(COALESCE(story_text, '')) = '00ce891e334bf6a31bb5ab8865cb8d20' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '8397fecb31b92d7919e6a6be01b0774c' AS l01_applied FROM cms_member_template WHERE id = 9914146;
SELECT 9914147 AS id, (MD5(COALESCE(story_text, '')) = '05b6bdec779cb45a1ff0cfcc46a77787' AND MD5(COALESCE(hint1, '')) IN ('61002bc11672725b8f1435b974d1f9fb') AND MD5(COALESCE(hint2, '')) IN ('778304a7052460b2de33cbd69b2c9b5c') AND MD5(COALESCE(answer_reveal, '')) IN ('0114a038ae37b95501b86ee136d66539')) AS guard_ok FROM cms_member_template WHERE id = 9914147;
SELECT 9914148 AS id, (MD5(COALESCE(story_text, '')) = '5c1de23e3f884eaf66873f1974e4bc2f' AND JSON_EXTRACT(advanced_config_json, '$.compass.bearing') = 325 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.compass.hint')) = '端平手机转向北偏西（约 325°），指向多伦路 250 号方向保持 2 秒' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '顺着多伦路继续朝西、北方向延伸，即北偏西约 325°。' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) = '罗盘角度还有偏差，朝北偏西再微调一点。' AND MD5(COALESCE(question_name, '')) IN ('288b80dde3054f99d4a6d9a20aba9595') AND MD5(COALESCE(hint1, '')) IN ('59efc3fc0a70a81f4f32dae0e1a183e4') AND MD5(COALESCE(hint2, '')) IN ('3151d416de5ffa864b4052b3ae4b6055') AND MD5(COALESCE(answer_reveal, '')) IN ('1f30bb9ae302e44ed8a88adc0a1c538b')) AS guard_ok FROM cms_member_template WHERE id = 9914148;
SELECT 9914149 AS id, (MD5(COALESCE(story_text, '')) = 'b343d5820135b7f25d828e98fd14340c' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.qa.options[0].label')) = '负责递送交接簿的年轻伙计周砚' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[2].payload')) = '参考答案：负责递送交接簿的年轻伙计周砚。' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL AND MD5(COALESCE(answer_reveal, '')) IN ('024bd3771246f8f0afcf262b95586ed6')) AS guard_ok, MD5(COALESCE(hint1, '')) = '9a5b777bddd242a52e0ee140f1956f82' AS l01_applied FROM cms_member_template WHERE id = 9914149;
SELECT 9914241 AS id, (MD5(COALESCE(story_text, '')) = 'ff8e91d87c39ae4035298012cc7ca494' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'fcbe9f6216d04e06215b1e5aed1c8060' AS l01_applied FROM cms_member_template WHERE id = 9914241;
SELECT 9914243 AS id, (MD5(COALESCE(story_text, '')) = '3c9f3e6e880f4c58dc729bd3e05a226b' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'db15050b3a478a293382f361d160a784' AS l01_applied FROM cms_member_template WHERE id = 9914243;
SELECT 9914244 AS id, (MD5(COALESCE(story_text, '')) = 'd917fe8d1414fcbf79d9ef76a5a81b1a' AND MD5(COALESCE(hint1, '')) IN ('94965a9a10b51c153293f7c074faf8a5') AND MD5(COALESCE(hint2, '')) IN ('ff481883975b10208885ec3a63153424') AND MD5(COALESCE(answer_reveal, '')) IN ('e686cc94bf69323bca56d84c52770426')) AS guard_ok FROM cms_member_template WHERE id = 9914244;
SELECT 9914245 AS id, (MD5(COALESCE(story_text, '')) = '715aecae28cc299f484c6f01ac1bac91' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'd2febd3cc4665170398c6763fa096b15' AS l01_applied FROM cms_member_template WHERE id = 9914245;
SELECT 9914246 AS id, (MD5(COALESCE(story_text, '')) = '758b97f05d228d2c23ac1da18baae1d6' AND JSON_EXTRACT(advanced_config_json, '$.compass.bearing') = 245 AND JSON_EXTRACT(advanced_config_json, '$.compass.tolerance') = 30 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.compass.hint')) = '端平手机转向西偏南（约 245°），顺着新华路树影对准 365 弄方向保持 2 秒' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '顺着新华路往西走的方向略偏南，即西偏南约 245°。' AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) = '取景视线稍有偏差，朝西偏南（约 245°）再微调一点。' AND MD5(COALESCE(question_name, '')) IN ('df66c46c894c876739741c71b035cf42') AND MD5(COALESCE(hint1, '')) IN ('cbe3e9dd66946446ee73feebbd9d1368') AND MD5(COALESCE(hint2, '')) IN ('7ce88d79f67fbed6d3652f0d19874e9f') AND MD5(COALESCE(answer_reveal, '')) IN ('6ea053054e2bdd28fc7732eec1e46a46')) AS guard_ok FROM cms_member_template WHERE id = 9914246;
SELECT 9914247 AS id, (MD5(COALESCE(story_text, '')) = '9909c828ec2dd761c00b0d93442b024c' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '6dc49c2d849ed14056461919277bd5e7' AS l01_applied FROM cms_member_template WHERE id = 9914247;
SELECT 9914341 AS id, (MD5(COALESCE(story_text, '')) = '14d4209fc37a9c7eaee624a9438f320b' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'c035f2237861c86f47f04ec0d9a1047b' AS l01_applied FROM cms_member_template WHERE id = 9914341;
SELECT 9914342 AS id, (MD5(COALESCE(story_text, '')) = '3446dee3704d64e823b09aa9be2b1794' AND MD5(COALESCE(hint1, '')) IN ('3c2747bf1bd711e5f05b79ff42b567b8') AND MD5(COALESCE(hint2, '')) IN ('4127476a2b1b0783a11b5edddb9fbab6') AND MD5(COALESCE(answer_reveal, '')) IN ('26c183f7a523af5c300a0ba211939364')) AS guard_ok FROM cms_member_template WHERE id = 9914342;
SELECT 9914344 AS id, (MD5(COALESCE(story_text, '')) = 'aa3967ab83b99ccc18b3d771553321f3' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '90b6007e90f576d104fe8af786473345' AND MD5(COALESCE(hint1, '')) = 'd93ad934a296908e8b9dc4be863d1826' AND MD5(COALESCE(hint2, '')) = 'de48ba4764f984dee46572a472f1778a' AND MD5(COALESCE(question_name, '')) = 'ff6550f74c3a830ac14a9530860b7c18')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '90b6007e90f576d104fe8af786473345' AND MD5(COALESCE(hint1, '')) = 'd93ad934a296908e8b9dc4be863d1826' AND MD5(COALESCE(hint2, '')) = 'de48ba4764f984dee46572a472f1778a' AND MD5(COALESCE(question_name, '')) = 'ff6550f74c3a830ac14a9530860b7c18') AS l02_applied FROM cms_member_template WHERE id = 9914344;
SELECT 9914345 AS id, (MD5(COALESCE(story_text, '')) = 'f7deb7da23b7c1b042cb085300918849' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '7d2b5964bf7942630fd48989b5b190ef' AND MD5(COALESCE(hint1, '')) = '23b198a9937917a221ef73a311bb363e' AND MD5(COALESCE(hint2, '')) = '3d18cb6937bdcc0fe63dc5345f043f0c' AND MD5(COALESCE(question_name, '')) = 'f7d1bfd5fa094114c3d105d11e0beeec')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '7d2b5964bf7942630fd48989b5b190ef' AND MD5(COALESCE(hint1, '')) = '23b198a9937917a221ef73a311bb363e' AND MD5(COALESCE(hint2, '')) = '3d18cb6937bdcc0fe63dc5345f043f0c' AND MD5(COALESCE(question_name, '')) = 'f7d1bfd5fa094114c3d105d11e0beeec') AS l02_applied FROM cms_member_template WHERE id = 9914345;
SELECT 9914346 AS id, (MD5(COALESCE(story_text, '')) = 'd7c4ede65c3751b1a06b587424778ed9' AND MD5(COALESCE(hint1, '')) IN ('01d60742b4be95419af6145c46bf245e') AND MD5(COALESCE(hint2, '')) IN ('8bcfc772a29739ed9df716e9fe270e1b') AND MD5(COALESCE(answer_reveal, '')) IN ('f6c674733b28d4df56edc5f83f9b2b80')) AS guard_ok FROM cms_member_template WHERE id = 9914346;
SELECT 9914347 AS id, (MD5(COALESCE(story_text, '')) = '8f48b753a14152405b429468712d562d' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'd416cab7011da79eaef6a2b1bdc1fb21' AS l01_applied FROM cms_member_template WHERE id = 9914347;
SELECT 9914441 AS id, (MD5(COALESCE(story_text, '')) = 'dd82dcb34db7b24a5de6d4bfba51c9ae' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '12b79169cd2fd04d7eb63ead5ceeb557' AS l01_applied FROM cms_member_template WHERE id = 9914441;
SELECT 9914442 AS id, (MD5(COALESCE(story_text, '')) = 'f2cb84bca28ff73bfd168c14b924ee8e' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '07cf4835adbf2c8c0fda7c22b1309884' AS l01_applied FROM cms_member_template WHERE id = 9914442;
SELECT 9914443 AS id, (MD5(COALESCE(story_text, '')) = '0d56acd2d4e223100aeeb0137e3f4f3d' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '965ef995934ba23876f886857339e985' AS l01_applied FROM cms_member_template WHERE id = 9914443;
SELECT 9914445 AS id, (MD5(COALESCE(story_text, '')) = '4e4ff9508d22a9e5e7eb4457c0f59627' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '2309eacff792927ea6d203c0ef6d4cfe' AS l01_applied FROM cms_member_template WHERE id = 9914445;
SELECT 9914446 AS id, (MD5(COALESCE(story_text, '')) = '3bdd3c9abd934af711c4fadceb960c81' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = 'f75a9bf62a19005566a5cf45b0e46841' AS l01_applied FROM cms_member_template WHERE id = 9914446;
SELECT 9914447 AS id, (MD5(COALESCE(story_text, '')) = '713b4cac54bb3b0f902796a32cf031b5' AND MD5(COALESCE(hint1, '')) IN ('4818f1ce883b011f6cfe2690e4f79165') AND MD5(COALESCE(hint2, '')) IN ('5a677d2d1c7dbfb1d49f89340b5c6677') AND MD5(COALESCE(answer_reveal, '')) IN ('d39feb6084d261f2e56163fdaa557c52')) AS guard_ok FROM cms_member_template WHERE id = 9914447;
SELECT 9914543 AS id, (MD5(COALESCE(story_text, '')) = 'd4a6b8f8334df2b113a1f01df6c18794' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '115ccd42e2563b967be1ee8f08c220af' AND MD5(COALESCE(hint1, '')) = 'b852ecd999962bf8c24c9b332d54dd91' AND MD5(COALESCE(hint2, '')) = 'ea490bcd483f3f471eab47288db23e47' AND MD5(COALESCE(question_name, '')) = '3381270e831614fed4bf2618fbdb2c8d')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '115ccd42e2563b967be1ee8f08c220af' AND MD5(COALESCE(hint1, '')) = 'b852ecd999962bf8c24c9b332d54dd91' AND MD5(COALESCE(hint2, '')) = 'ea490bcd483f3f471eab47288db23e47' AND MD5(COALESCE(question_name, '')) = '3381270e831614fed4bf2618fbdb2c8d') AS l02_applied FROM cms_member_template WHERE id = 9914543;
SELECT 9914544 AS id, (MD5(COALESCE(story_text, '')) = '53ebdac43a00c44b7a3d9daf3057bb75' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'a059d446203a285407ddbdf7a55e8c6f' AND MD5(COALESCE(hint1, '')) = 'ae16c8709450a6bb090d4861b54fedf4' AND MD5(COALESCE(hint2, '')) = 'fd577bf33b2315dbfff0ede02e333acc' AND MD5(COALESCE(question_name, '')) = '234567fd8788f528b67db322d8c20c75')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'a059d446203a285407ddbdf7a55e8c6f' AND MD5(COALESCE(hint1, '')) = 'ae16c8709450a6bb090d4861b54fedf4' AND MD5(COALESCE(hint2, '')) = 'fd577bf33b2315dbfff0ede02e333acc' AND MD5(COALESCE(question_name, '')) = '234567fd8788f528b67db322d8c20c75') AS l02_applied FROM cms_member_template WHERE id = 9914544;
SELECT 9914545 AS id, (MD5(COALESCE(story_text, '')) = '4d335b0ca62cb2a733b52f27622c2acc' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'e5a8adba07120ebad3338b2f974aa802' AND MD5(COALESCE(hint1, '')) = 'decc4666cab968f45573256eeadf3dc8' AND MD5(COALESCE(hint2, '')) = '0c69b099870fb445eb821b91a1af8fcd' AND MD5(COALESCE(question_name, '')) = '234f167a69e311398c8085a19593f6c8')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'e5a8adba07120ebad3338b2f974aa802' AND MD5(COALESCE(hint1, '')) = 'decc4666cab968f45573256eeadf3dc8' AND MD5(COALESCE(hint2, '')) = '0c69b099870fb445eb821b91a1af8fcd' AND MD5(COALESCE(question_name, '')) = '234f167a69e311398c8085a19593f6c8') AS l02_applied FROM cms_member_template WHERE id = 9914545;
SELECT 9914546 AS id, (MD5(COALESCE(story_text, '')) = '2444f4ff5a759545e4c41bb713afbeba' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '4dcc4a2e335dd95aa1e4b62eee87878c' AND MD5(COALESCE(hint1, '')) = 'accc7a32078742d3cec6469cea0e7032' AND MD5(COALESCE(hint2, '')) = 'fd1aa3d8c189e71ce9db3a0861877502' AND MD5(COALESCE(question_name, '')) = 'e64a0999f8b5007489636b0efcb1ea91')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '4dcc4a2e335dd95aa1e4b62eee87878c' AND MD5(COALESCE(hint1, '')) = 'accc7a32078742d3cec6469cea0e7032' AND MD5(COALESCE(hint2, '')) = 'fd1aa3d8c189e71ce9db3a0861877502' AND MD5(COALESCE(question_name, '')) = 'e64a0999f8b5007489636b0efcb1ea91') AS l02_applied FROM cms_member_template WHERE id = 9914546;
SELECT 9914642 AS id, (MD5(COALESCE(story_text, '')) = '57ddd0722231f94c96fba73e7939fc41' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'dcd68708ce9c000d8f34dc8444ebeda3' AND MD5(COALESCE(hint1, '')) = '062a61b5fdb1a8aa8dc09d97e58643a8' AND MD5(COALESCE(hint2, '')) = 'ad16dfdbc3ef2488bd42c8d846219791' AND MD5(COALESCE(question_name, '')) = '653b34a5b9a267c21f397e3d7239e460')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'dcd68708ce9c000d8f34dc8444ebeda3' AND MD5(COALESCE(hint1, '')) = '062a61b5fdb1a8aa8dc09d97e58643a8' AND MD5(COALESCE(hint2, '')) = 'ad16dfdbc3ef2488bd42c8d846219791' AND MD5(COALESCE(question_name, '')) = '653b34a5b9a267c21f397e3d7239e460') AS l02_applied FROM cms_member_template WHERE id = 9914642;
SELECT 9914643 AS id, (MD5(COALESCE(story_text, '')) = '2e42be4c5e2b77f4ba609c6225cf8007' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL) AS guard_ok, MD5(COALESCE(hint1, '')) = '912b05ce10b39972981c9ab71da2c91c' AS l01_applied FROM cms_member_template WHERE id = 9914643;
SELECT 9914644 AS id, (MD5(COALESCE(story_text, '')) = '0ad59f091dcf1b89b7a0db2c876e5baf' AND MD5(COALESCE(hint1, '')) IN ('017d2ddf432fa893ecaf0f9c373b6385') AND MD5(COALESCE(hint2, '')) IN ('8dda77d84cc757f3e32efa3b6c4dc5de') AND MD5(COALESCE(answer_reveal, '')) IN ('b84c93674eae8c672541e1e703c1baea')) AS guard_ok FROM cms_member_template WHERE id = 9914644;
SELECT 9914645 AS id, (MD5(COALESCE(story_text, '')) = 'd0c0f131f0f9a9a6b3a60f4175b4a2a6' AND MD5(COALESCE(hint1, '')) IN ('14984b212430f851544035fd271c3b65') AND MD5(COALESCE(hint2, '')) IN ('b354cd4614d45c6312b19cd005d56028') AND MD5(COALESCE(answer_reveal, '')) IN ('511022e9b2e2166d0b002a763d3c1bf5')) AS guard_ok FROM cms_member_template WHERE id = 9914645;
SELECT 9914646 AS id, (MD5(COALESCE(story_text, '')) = 'bd1789b1d0a4a36d17045f00f0d19b34' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '1b10c427d80f16fbb80bd51575fc53b7' AND MD5(COALESCE(hint1, '')) = '0e2dc79f1f22cd904789bb6b8a3f30dd' AND MD5(COALESCE(hint2, '')) = 'dabdb11f4383adeab47c3c2c6488f3d3' AND MD5(COALESCE(question_name, '')) = '07882cfede57aa5d1c2b5ceaadc45c60')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '1b10c427d80f16fbb80bd51575fc53b7' AND MD5(COALESCE(hint1, '')) = '0e2dc79f1f22cd904789bb6b8a3f30dd' AND MD5(COALESCE(hint2, '')) = 'dabdb11f4383adeab47c3c2c6488f3d3' AND MD5(COALESCE(question_name, '')) = '07882cfede57aa5d1c2b5ceaadc45c60') AS l02_applied FROM cms_member_template WHERE id = 9914646;
SELECT 9914647 AS id, (MD5(COALESCE(story_text, '')) = '06a9c8ba736089348bb3edec533aa761' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '7db57e872bc8e6327bf8d64fad809942' AND MD5(COALESCE(hint1, '')) = 'de136ab2375b54971940c7528fa9109a' AND MD5(COALESCE(hint2, '')) = '435a1cc617584126560be47b4409b403' AND MD5(COALESCE(question_name, '')) = '2e5853e8f8fb430771ee4c7011b3d1ab')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '7db57e872bc8e6327bf8d64fad809942' AND MD5(COALESCE(hint1, '')) = 'de136ab2375b54971940c7528fa9109a' AND MD5(COALESCE(hint2, '')) = '435a1cc617584126560be47b4409b403' AND MD5(COALESCE(question_name, '')) = '2e5853e8f8fb430771ee4c7011b3d1ab') AS l02_applied FROM cms_member_template WHERE id = 9914647;
SELECT 9914648 AS id, (MD5(COALESCE(story_text, '')) = 'f4d44b5ae76764aeeab4a00b5802756c' AND MD5(COALESCE(question_name, '')) IN ('6644ab3a6ff5b6298161c4d1a51da766')) AS guard_ok FROM cms_member_template WHERE id = 9914648;
SELECT 9914741 AS id, (MD5(COALESCE(story_text, '')) = '751f9efe9ebd3f487ac64222eff27200' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '72fba3b90173d7be5c4ffeac7a17c593' AND MD5(COALESCE(hint1, '')) = '7e85da717ad954127937f3b35a999471' AND MD5(COALESCE(hint2, '')) = '54da17916e2efce31e06e3cc7b7adeb7' AND MD5(COALESCE(question_name, '')) = '975884c7b78aca7077261b04523ddfcc')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '72fba3b90173d7be5c4ffeac7a17c593' AND MD5(COALESCE(hint1, '')) = '7e85da717ad954127937f3b35a999471' AND MD5(COALESCE(hint2, '')) = '54da17916e2efce31e06e3cc7b7adeb7' AND MD5(COALESCE(question_name, '')) = '975884c7b78aca7077261b04523ddfcc') AS l02_applied FROM cms_member_template WHERE id = 9914741;
SELECT 9914742 AS id, (MD5(COALESCE(story_text, '')) = 'ce49adafdf381f8f2bdea531513473f1' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'e9d6218e543cb55674bc6c4002cd3917' AND MD5(COALESCE(hint1, '')) = '0adfe4835bf5be497d154e5355a59ca9' AND MD5(COALESCE(hint2, '')) = '79b5335451c13a134f71a99fef52d51a' AND MD5(COALESCE(question_name, '')) = '617f814c4cb4db5807362ee55994360e')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'e9d6218e543cb55674bc6c4002cd3917' AND MD5(COALESCE(hint1, '')) = '0adfe4835bf5be497d154e5355a59ca9' AND MD5(COALESCE(hint2, '')) = '79b5335451c13a134f71a99fef52d51a' AND MD5(COALESCE(question_name, '')) = '617f814c4cb4db5807362ee55994360e') AS l02_applied FROM cms_member_template WHERE id = 9914742;
SELECT 9914743 AS id, (MD5(COALESCE(story_text, '')) = '795943fb3c17431cb6e7d842852e82ac' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'f1a5ef9ce99f1c64363074b3b8c36d8f' AND MD5(COALESCE(hint1, '')) = '2eef191c953c3db598c1fa389858cf38' AND MD5(COALESCE(hint2, '')) = '5228c3962df23b621225828dfeb1e6ee' AND MD5(COALESCE(question_name, '')) = '17f74180dd417a63195fc5309307a1e2')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'f1a5ef9ce99f1c64363074b3b8c36d8f' AND MD5(COALESCE(hint1, '')) = '2eef191c953c3db598c1fa389858cf38' AND MD5(COALESCE(hint2, '')) = '5228c3962df23b621225828dfeb1e6ee' AND MD5(COALESCE(question_name, '')) = '17f74180dd417a63195fc5309307a1e2') AS l02_applied FROM cms_member_template WHERE id = 9914743;
SELECT 9914745 AS id, (MD5(COALESCE(story_text, '')) = 'ff0edf218109eb7242d3b5a7a84038c8' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'e8539a28471c3013ce5219fe209bd5ef' AND MD5(COALESCE(hint1, '')) = '4c1ec2e4b12d58dd05b502b9d1d192d9' AND MD5(COALESCE(hint2, '')) = '15a8c9ef49b7efea3f652e5d1c3aac19' AND MD5(COALESCE(question_name, '')) = '52f0fdafdad9341cd1fd6f74bd834e50')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'e8539a28471c3013ce5219fe209bd5ef' AND MD5(COALESCE(hint1, '')) = '4c1ec2e4b12d58dd05b502b9d1d192d9' AND MD5(COALESCE(hint2, '')) = '15a8c9ef49b7efea3f652e5d1c3aac19' AND MD5(COALESCE(question_name, '')) = '52f0fdafdad9341cd1fd6f74bd834e50') AS l02_applied FROM cms_member_template WHERE id = 9914745;
SELECT 9914746 AS id, (MD5(COALESCE(story_text, '')) = '007cc2aace45a2e29f86d514d93cd657' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'b6542610ea971b6d6696e769ca19ed27' AND MD5(COALESCE(hint1, '')) = '7c64dd536803c615a9f83559a9cd399a' AND MD5(COALESCE(hint2, '')) = '20c42d51214e9ed8c004a0ce629ec9b6' AND MD5(COALESCE(question_name, '')) = '269b343e47385a549dcdb5e59bcf6e24')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'b6542610ea971b6d6696e769ca19ed27' AND MD5(COALESCE(hint1, '')) = '7c64dd536803c615a9f83559a9cd399a' AND MD5(COALESCE(hint2, '')) = '20c42d51214e9ed8c004a0ce629ec9b6' AND MD5(COALESCE(question_name, '')) = '269b343e47385a549dcdb5e59bcf6e24') AS l02_applied FROM cms_member_template WHERE id = 9914746;
SELECT 9914747 AS id, (MD5(COALESCE(story_text, '')) = '0fa4f5cb2412b74b7d242451b4d17795' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '2e8ffa76a71ae3e24622354e454e645d' AND MD5(COALESCE(hint1, '')) = '37e74098609004b145439e15a3356b1d' AND MD5(COALESCE(hint2, '')) = '9c65807420b9f8c83915e4f07e3c94ca' AND MD5(COALESCE(question_name, '')) = '38416175591a0d628b312a73c55a789c')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '2e8ffa76a71ae3e24622354e454e645d' AND MD5(COALESCE(hint1, '')) = '37e74098609004b145439e15a3356b1d' AND MD5(COALESCE(hint2, '')) = '9c65807420b9f8c83915e4f07e3c94ca' AND MD5(COALESCE(question_name, '')) = '38416175591a0d628b312a73c55a789c') AS l02_applied FROM cms_member_template WHERE id = 9914747;
SELECT 9914842 AS id, (MD5(COALESCE(story_text, '')) = '9615ce60e42e6f9b12d76c7f74711364' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'cc9a2626fabe3f9477a020c854b7f6e1' AND MD5(COALESCE(hint1, '')) = 'd4dd02a03dea45b100fbbdcee5e69be1' AND MD5(COALESCE(hint2, '')) = '309d264c3e376eabb86b1ce29e22cd31' AND MD5(COALESCE(question_name, '')) = '5c5a1822e8b68073b8fcb701e6679f0d')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'cc9a2626fabe3f9477a020c854b7f6e1' AND MD5(COALESCE(hint1, '')) = 'd4dd02a03dea45b100fbbdcee5e69be1' AND MD5(COALESCE(hint2, '')) = '309d264c3e376eabb86b1ce29e22cd31' AND MD5(COALESCE(question_name, '')) = '5c5a1822e8b68073b8fcb701e6679f0d') AS l02_applied FROM cms_member_template WHERE id = 9914842;
SELECT 9914843 AS id, (MD5(COALESCE(story_text, '')) = 'cff2c5367f6f71e7e767c0d25c368cf0' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'ba3cb557cc81b9806c273f631db2a1e2' AND MD5(COALESCE(hint1, '')) = 'a01c175095702daea43a62696eccfab6' AND MD5(COALESCE(hint2, '')) = '02abb5b7fb5f19f817e0976f461ae752' AND MD5(COALESCE(question_name, '')) = '566c8ad248bc50368af1355d845a94c4')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'ba3cb557cc81b9806c273f631db2a1e2' AND MD5(COALESCE(hint1, '')) = 'a01c175095702daea43a62696eccfab6' AND MD5(COALESCE(hint2, '')) = '02abb5b7fb5f19f817e0976f461ae752' AND MD5(COALESCE(question_name, '')) = '566c8ad248bc50368af1355d845a94c4') AS l02_applied FROM cms_member_template WHERE id = 9914843;
SELECT 9914844 AS id, (MD5(COALESCE(story_text, '')) = '14ff860a5816e93fe3d73973f5a2c8bc' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'a1ed3781c9c96b3540a34a0a0c6de6de' AND MD5(COALESCE(hint1, '')) = '1ba82ad5a4f46a3295d0ce5fcaaa0d72' AND MD5(COALESCE(hint2, '')) = '7157e289a8b7d37fde01ebf5eb473144' AND MD5(COALESCE(question_name, '')) = 'c985672170acb1eaf66b9558f9592890')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'a1ed3781c9c96b3540a34a0a0c6de6de' AND MD5(COALESCE(hint1, '')) = '1ba82ad5a4f46a3295d0ce5fcaaa0d72' AND MD5(COALESCE(hint2, '')) = '7157e289a8b7d37fde01ebf5eb473144' AND MD5(COALESCE(question_name, '')) = 'c985672170acb1eaf66b9558f9592890') AS l02_applied FROM cms_member_template WHERE id = 9914844;
SELECT 9914845 AS id, (MD5(COALESCE(story_text, '')) = '15bea1457d41ef65245aeb573573af68' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '157c0e499fb109c182a529a025a9d71d' AND MD5(COALESCE(hint1, '')) = '3217fd83132159f612981e85108ed842' AND MD5(COALESCE(hint2, '')) = '2fed5d0707194f77eff971e152d983dc' AND MD5(COALESCE(question_name, '')) = '1695ebf1105f6191402891e32518a967')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '157c0e499fb109c182a529a025a9d71d' AND MD5(COALESCE(hint1, '')) = '3217fd83132159f612981e85108ed842' AND MD5(COALESCE(hint2, '')) = '2fed5d0707194f77eff971e152d983dc' AND MD5(COALESCE(question_name, '')) = '1695ebf1105f6191402891e32518a967') AS l02_applied FROM cms_member_template WHERE id = 9914845;
SELECT 9914847 AS id, (MD5(COALESCE(story_text, '')) = 'a53bf84bbf9b231c55a7a55ed27b982e' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '7b56e8ccfdc6fbd848bc0ac95e91dcf4' AND MD5(COALESCE(hint1, '')) = 'd35da903ea30321f3d1bce50bfb6cee6' AND MD5(COALESCE(hint2, '')) = '0e9005d0bd5bd0ceabaed62c684ac54e' AND MD5(COALESCE(question_name, '')) = 'b00f4b17de255776a8a8d3a7ba0cd011')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '7b56e8ccfdc6fbd848bc0ac95e91dcf4' AND MD5(COALESCE(hint1, '')) = 'd35da903ea30321f3d1bce50bfb6cee6' AND MD5(COALESCE(hint2, '')) = '0e9005d0bd5bd0ceabaed62c684ac54e' AND MD5(COALESCE(question_name, '')) = 'b00f4b17de255776a8a8d3a7ba0cd011') AS l02_applied FROM cms_member_template WHERE id = 9914847;
SELECT 9915142 AS id, (MD5(COALESCE(story_text, '')) = 'ded55d37d703191e77760fead82e51c4' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '1659d2c29c57d9cd3a50f3363d9d3eb9' AND MD5(COALESCE(hint1, '')) = 'b4581f52bbd883a11891283f37010dba' AND MD5(COALESCE(hint2, '')) = 'f6e82ae841662c8cadfa9bcf2d120cad' AND MD5(COALESCE(question_name, '')) = '194bb3b71e9f7540223a1d80e0cbf8d3')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '1659d2c29c57d9cd3a50f3363d9d3eb9' AND MD5(COALESCE(hint1, '')) = 'b4581f52bbd883a11891283f37010dba' AND MD5(COALESCE(hint2, '')) = 'f6e82ae841662c8cadfa9bcf2d120cad' AND MD5(COALESCE(question_name, '')) = '194bb3b71e9f7540223a1d80e0cbf8d3') AS l02_applied FROM cms_member_template WHERE id = 9915142;
SELECT 9915144 AS id, (MD5(COALESCE(story_text, '')) = '14b8178f4269d1d62e08e77d3d214e14' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = 'b92175c5935267caf8162587cb15967d' AND MD5(COALESCE(hint1, '')) = '4aa4ec2d80e92920a3b1352576134153' AND MD5(COALESCE(hint2, '')) = '27f1e97e8b1487d79e58dfc2b8b88635' AND MD5(COALESCE(question_name, '')) = 'd82c948f8c665e6141d00e916cfae07d')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = 'b92175c5935267caf8162587cb15967d' AND MD5(COALESCE(hint1, '')) = '4aa4ec2d80e92920a3b1352576134153' AND MD5(COALESCE(hint2, '')) = '27f1e97e8b1487d79e58dfc2b8b88635' AND MD5(COALESCE(question_name, '')) = 'd82c948f8c665e6141d00e916cfae07d') AS l02_applied FROM cms_member_template WHERE id = 9915144;
SELECT 9915147 AS id, (MD5(COALESCE(story_text, '')) = 'd5a5b54078a9232f67e79f3cbe6a0958' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '1876dd698237499d96ba806832dd20cb' AND MD5(COALESCE(hint1, '')) = 'b84a209f39190aeec565a9201c16ddee' AND MD5(COALESCE(hint2, '')) = 'c6ceda3fdfc63937ff6ca71326dd0798' AND MD5(COALESCE(question_name, '')) = '0865728e9c3bc5b19e5de53adcdbbcb5')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '1876dd698237499d96ba806832dd20cb' AND MD5(COALESCE(hint1, '')) = 'b84a209f39190aeec565a9201c16ddee' AND MD5(COALESCE(hint2, '')) = 'c6ceda3fdfc63937ff6ca71326dd0798' AND MD5(COALESCE(question_name, '')) = '0865728e9c3bc5b19e5de53adcdbbcb5') AS l02_applied FROM cms_member_template WHERE id = 9915147;
SELECT 9915153 AS id, (MD5(COALESCE(story_text, '')) = '418d8bc51658d4fd29e3532cc181b612' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '218bd3aa1ed2be8232131038ea1723a9' AND MD5(COALESCE(hint1, '')) = 'e8f93e9818bdb25ed181a4eecf7ba301' AND MD5(COALESCE(hint2, '')) = 'bb619623c0032c7d318aebc121cc8975' AND MD5(COALESCE(question_name, '')) = '5eef05223b9deed66066099e2dcbdd72')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '218bd3aa1ed2be8232131038ea1723a9' AND MD5(COALESCE(hint1, '')) = 'e8f93e9818bdb25ed181a4eecf7ba301' AND MD5(COALESCE(hint2, '')) = 'bb619623c0032c7d318aebc121cc8975' AND MD5(COALESCE(question_name, '')) = '5eef05223b9deed66066099e2dcbdd72') AS l02_applied FROM cms_member_template WHERE id = 9915153;
SELECT 9915154 AS id, (MD5(COALESCE(story_text, '')) = 'cd74ecae236849694524387a9059919d' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '7fb4b649c6ceb39eb0c0dc1f7c1c0e54' AND MD5(COALESCE(hint1, '')) = '1637ad531c80813cc3df6b7270ca1088' AND MD5(COALESCE(hint2, '')) = '65acea1b6005f164c908e60d34acfa28' AND MD5(COALESCE(question_name, '')) = '79b7a2d9adcc8d34cdb47fe4af2cc635')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '7fb4b649c6ceb39eb0c0dc1f7c1c0e54' AND MD5(COALESCE(hint1, '')) = '1637ad531c80813cc3df6b7270ca1088' AND MD5(COALESCE(hint2, '')) = '65acea1b6005f164c908e60d34acfa28' AND MD5(COALESCE(question_name, '')) = '79b7a2d9adcc8d34cdb47fe4af2cc635') AS l02_applied FROM cms_member_template WHERE id = 9915154;
SELECT 9915157 AS id, (MD5(COALESCE(story_text, '')) = '7b26e111348a0075609e32d7b1e0bf34' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '004f5685cc8cc00d576686fcb5e0f1e9' AND MD5(COALESCE(hint1, '')) = '4cf5a7be08d8981af594140f8c838890' AND MD5(COALESCE(hint2, '')) = 'ebed401d7ad3082a43d55cb91823570a' AND MD5(COALESCE(question_name, '')) = '57798738d778bea85bd145e49db19e89')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '004f5685cc8cc00d576686fcb5e0f1e9' AND MD5(COALESCE(hint1, '')) = '4cf5a7be08d8981af594140f8c838890' AND MD5(COALESCE(hint2, '')) = 'ebed401d7ad3082a43d55cb91823570a' AND MD5(COALESCE(question_name, '')) = '57798738d778bea85bd145e49db19e89') AS l02_applied FROM cms_member_template WHERE id = 9915157;
SELECT 9915158 AS id, (MD5(COALESCE(story_text, '')) = '82a89bc3756a1cebe0f98e87475865ed' AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL AND (MD5(COALESCE(answer_reveal, '')) = '22087bb13b02085b129f3c51e5448327' AND MD5(COALESCE(hint1, '')) = '20ecbc8dffea694984d4c28b7e8930ee' AND MD5(COALESCE(hint2, '')) = 'e0f88b8c4b7f8d2c8ba7fb5206949058' AND MD5(COALESCE(question_name, '')) = 'cc5f1ccccc3e4e3ace449c8d75407d3c')) AS guard_ok, (MD5(COALESCE(answer_reveal, '')) = '22087bb13b02085b129f3c51e5448327' AND MD5(COALESCE(hint1, '')) = '20ecbc8dffea694984d4c28b7e8930ee' AND MD5(COALESCE(hint2, '')) = 'e0f88b8c4b7f8d2c8ba7fb5206949058' AND MD5(COALESCE(question_name, '')) = 'cc5f1ccccc3e4e3ace449c8d75407d3c') AS l02_applied FROM cms_member_template WHERE id = 9915158;

START TRANSACTION;

-- 9913041 夜巡 第一令 · 南门外：被砍短的城史 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913041
  AND MD5(COALESCE(story_text, '')) = '37cdc700555447781469053e115d5a34'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913042 夜巡 第二令 · 赖府门前：三张无名夹页 · C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913042
  AND MD5(COALESCE(story_text, '')) = '7f3845a7db1f7f951dda19cb15b8abc7'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL;

-- 9913043 夜巡 第三令 · 旧匾残名：被刮去的府号 · C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913043
  AND MD5(COALESCE(story_text, '')) = '7a8965162ccd6112868fcf5ae580d06b'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913044 夜巡 第四令 · 东门外：凭空多出的 1642 · C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913044
  AND MD5(COALESCE(story_text, '')) = 'de016eb5f1b73f951d24a6d63cb79faf'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL;

-- 9913047 夜巡 第七令 · 庙门台阶下：出海人的地标 · C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913047
  AND MD5(COALESCE(story_text, '')) = 'a09e1176912e246b03f866c584d7a7a2'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913048 夜巡 第八令 · 西北村巷：灯下涂墨的真相 · B c3 A F14:排序要「将军第落成」排在「父亲接第四路」之前,唯一依据只在提示一,而且「骑石狮看接哨」推不出先后。把这条线索放进题面本身。;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.sort.prompt', '将这四件大鹏旧事按发生时间从早到晚排列（最早放最上）。家书里写着：你爹是在振威将军第落成之后才接下第四路的。', '$.hintLadder[0].payload', '提示一：先比前两件——题面里的家书原话说了，你爹是在将军第落成之后才接的第四路。', '$.answerSource', 'story'), hint1 = '先比前两件——题面里的家书原话说了，你爹是在将军第落成之后才接的第四路。', update_time = NOW()
WHERE id = 9913048
  AND MD5(COALESCE(story_text, '')) = '6698cc6f9cf53cc1f2f20a96b0250044'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.sort.prompt')) = '将这四件大鹏旧事按发生时间从早到晚排列（最早放最上）：'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '提示一：先比前两件——你小时候骑在赖府石狮上看父亲接哨，所以将军第落成一定在前。'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND MD5(COALESCE(hint1, '')) IN ('af7966d9fb05b8bf9bc927350fa9e176');

-- 9913050 夜巡 第九令 · 西门对质：三面真墙定真凶 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913050
  AND MD5(COALESCE(story_text, '')) = '91149c64f904156a457b51e0b648b207'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913122 密信 第 2 站 · 被涂掉的一边：工部局街区 · B c3 A F8:提示一叫玩家站在老市府大楼「西北转角」;本站地址是东北角(江西中路一侧)。;C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.hintLadder[0].payload', '提示一：站在江西中路老市府大楼东北转角，抬头就能看见东西向那条路的蓝白路牌。', '$.answerSource', 'onsite'), hint1 = '站在江西中路老市府大楼东北转角，抬头就能看见东西向那条路的蓝白路牌。', update_time = NOW()
WHERE id = 9913122
  AND MD5(COALESCE(story_text, '')) = '161294b352c622f5b21ce4d60f2bc4a6'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '提示一：站在江西中路老市府大楼西北转角，抬头就能看见东西向那条路的蓝白路牌。'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL
  AND MD5(COALESCE(hint1, '')) IN ('e3b2ca72cd7c105cb048a187fdc6f2ea');

-- 9913124 密信 第 4 站 · 三条马路的序数：由南向北排密电 · C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913124
  AND MD5(COALESCE(story_text, '')) = 'cd368d02a428886a4e648d11cff24e1b'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL;

-- 9913125 密信 第 5 站 · 换了名字的路：旧称新名对照表 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913125
  AND MD5(COALESCE(story_text, '')) = '011bd0ff064be97e3342e062b3299b37'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL;

-- 9913126 密信 第 6 站 · 虎丘路 20 号：博物院的旧根名 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913126
  AND MD5(COALESCE(story_text, '')) = 'c2dc8e5abcdf6a0f45d7066e0dbce717'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913127 密信 第 7 站 · 两扇窗的边界：街头实勘对账 · C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913127
  AND MD5(COALESCE(story_text, '')) = '56536a172e39b162490f9977b169a12f'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL;

-- 9913128 密信 第 8 站 · 圆明园路：第十六号密页 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913128
  AND MD5(COALESCE(story_text, '')) = '921859f898ffd522538933b704d989e6'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND MD5(COALESCE(hint1, '')) = '4eac329bd65568c237fa5e6a46027b23';

-- 9913221 消失的她 第 1 站 · 中环 7 号码头：港片旋律暗号 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913221
  AND MD5(COALESCE(story_text, '')) = 'dead61a913da8c5266873e3254f4ad33'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913223 消失的她 第 3 站 · 皇后像广场：消失的海岸线 · L02 重写的站:只标答案来源;C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913223
  AND MD5(COALESCE(story_text, '')) = 'd174a584c0d16056cd4458a224b00f0a'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '2aa222e313d49faa16e676b9bf6f15ef' AND MD5(COALESCE(hint1, '')) = '2a58bc41535d5c78272f3f53d4eee651' AND MD5(COALESCE(hint2, '')) = '75eaf2dcdc9dc69d8b08eb87d729f05d' AND MD5(COALESCE(question_name, '')) = '110c92264418c484cf6ed924495f62d1');

-- 9913224 消失的她 第 4 站 · 终审法院：蒙眼女神的天平 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913224
  AND MD5(COALESCE(story_text, '')) = 'fd59604900a7fbbc3d1dec0171845c7d'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '5368bdebbdba63873b644b582cc1bdae' AND MD5(COALESCE(hint1, '')) = '4e451471e2256e0658e6009a5235ddac' AND MD5(COALESCE(hint2, '')) = '63aeaf37c6abffcd8dc60473b5f3e227' AND MD5(COALESCE(question_name, '')) = 'c14dd442846e6e52766c910b1ad099d4');

-- 9913226 消失的她 第 6 站 · 毕打街口：大阪移交单的年份 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913226
  AND MD5(COALESCE(story_text, '')) = '4c62680ad624444db20c1fa8b5d7397f'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '0fa48c6c49b18ee610e4db6f48372e0b' AND MD5(COALESCE(hint1, '')) = '60db56859ec8fc45dfb042eb33bbae79' AND MD5(COALESCE(hint2, '')) = '4347487d789f56c224d9f98bb5b7a611' AND MD5(COALESCE(question_name, '')) = '09a11c60e81ab006e08bdd7e1800f705');

-- 9913227 消失的她 第 7 站 · 德己立街：逆序的中环年轮 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913227
  AND MD5(COALESCE(story_text, '')) = '8501d2878ec7dd82b93d13c68311d549'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '4f35defb430fb8a5d313b145ba1f42af' AND MD5(COALESCE(hint1, '')) = '2c2adfcb1c39ac566d52dbaa87c4fb27' AND MD5(COALESCE(hint2, '')) = '1058de4bcfa1c4289da1a3127b49c9b2' AND MD5(COALESCE(question_name, '')) = '8fe7fd036c2679f1951ea5006327676d');

-- 9913228 消失的她 第 8 站 · 大馆入口：倒置语音里的域多利 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913228
  AND MD5(COALESCE(story_text, '')) = '2066494094e1f32a87dad41e26408e7e'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '84f110d45fa75d7a8ac98058d2bd57d4' AND MD5(COALESCE(hint1, '')) = '46101425451ecbdb722ed9871d3130a5' AND MD5(COALESCE(hint2, '')) = '3e73495ceb3e8e8bc327b09c6eed1360' AND MD5(COALESCE(question_name, '')) = '657149ef4603be5bf268f78e2a4d0ee5');

-- 9913229 消失的她 第 9 站 · 检阅广场：奥津的《失名母本》 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913229
  AND MD5(COALESCE(story_text, '')) = 'ef96fb725a3b3d21d7d3772d92326266'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '9b73d6a2815890075d10bb799cd2ff49' AND MD5(COALESCE(hint1, '')) = 'cac89676a391ed3e50510c3091c04032' AND MD5(COALESCE(hint2, '')) = '0089529be8e5dacb23fa1df78b290f17' AND MD5(COALESCE(question_name, '')) = '6c45fb04aa6db9086fb26463120be9cf');

-- 9913341 迟到情书 1 · 东方华尔街的第一排石柱 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913341
  AND MD5(COALESCE(story_text, '')) = '9da5949578fdf47b031d8e34170a593f'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913342 迟到情书 2 · 窗间浮雕的小心思 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913342
  AND MD5(COALESCE(story_text, '')) = '83dc65a358b122bff698436bae4f087c'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '964dee759076de2ec87ecda93a1449f9' AND MD5(COALESCE(hint1, '')) = 'c495c7a47daa1e4ac9d55a5cc0a984f5' AND MD5(COALESCE(hint2, '')) = 'b1fa13fab9dc3fa8023e9fe377ef22aa' AND MD5(COALESCE(question_name, '')) = 'c2fa52e005cfccf97e191ee13b7b2d0b');

-- 9913343 迟到情书 3 · 给 80 号留一张复古底片 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在人行道上，把高大的石柱或外墙黑色风貌牌收进取景框就行。', hint2 = '斜角 45 度仰拍石柱廊，最容易出复古电影感。', answer_reveal = '拍下 80 号建筑外立面或点击跳过即可继续前行。', update_time = NOW()
WHERE id = 9913343
  AND MD5(COALESCE(story_text, '')) = '613b4ce82267b5ffa041e337bfeadeec'
  AND MD5(COALESCE(hint1, '')) IN ('4c3bc3e05c7eff5db71c56e69d52fa9e')
  AND MD5(COALESCE(hint2, '')) IN ('c146181f7aab5fa40375ab72e03e22db')
  AND MD5(COALESCE(answer_reveal, '')) IN ('4bea3f7d0eab075e48cbe38a53a7ec8c');

-- 9913344 迟到情书 4 · 维多利亚道与大龙邮票 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913344
  AND MD5(COALESCE(story_text, '')) = '840ff3a8149c625073e77a603e3496f2'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913345 迟到情书 5 · 花旗旧址的屋顶风貌 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在 90 号街对面的人行道上，把整栋建筑的上半部分收进画面最好看。', hint2 = '顺便留意屋顶正中那枚小小的盾形浮雕，很有辨识度。', answer_reveal = '拍下 90 号建筑外观或点击跳过即可进入下一站。', update_time = NOW()
WHERE id = 9913345
  AND MD5(COALESCE(story_text, '')) = '4493617ca334f8af70341cac767711c8'
  AND MD5(COALESCE(hint1, '')) IN ('8a1f5c1d0159c9f0b0271c4fc1f6c147')
  AND MD5(COALESCE(hint2, '')) IN ('55fb7f59edc322deed1c6b0640faf1cf')
  AND MD5(COALESCE(answer_reveal, '')) IN ('5f0c100313d03a747df92ecb8ceee97f');

-- 9913346 迟到情书 6 · 如果百年前你在这里寄信 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '这是个纯粹的逛街心情选择，没有对错之分。', hint2 = '选一个你最想夹进信封的小物件就行。', answer_reveal = '点击任意一个选项即可继续漫步。', update_time = NOW()
WHERE id = 9913346
  AND MD5(COALESCE(story_text, '')) = '94463969284b9bb64b0c8b39a9c6efe8'
  AND MD5(COALESCE(hint1, '')) IN ('4567b23f79f2aca4a0dcef24ad9862c3')
  AND MD5(COALESCE(hint2, '')) IN ('06ac3355119f00af154a0adc39fd81be')
  AND MD5(COALESCE(answer_reveal, '')) IN ('5722bc45cb156cb60c883f9752e3ff2e');

-- 9913347 迟到情书 7 · 红砖石柱与“北四行” · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913347
  AND MD5(COALESCE(story_text, '')) = '9ab6eeb2ad06c8bc9c488bf671325213'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913348 迟到情书 8 · 渣打为什么曾叫“麦加利” · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913348
  AND MD5(COALESCE(story_text, '')) = '8a9d88cd5195e56004969cfe5aacaa82'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '9573478c43793b77c9f4a947eb1f13b9' AND MD5(COALESCE(hint1, '')) = 'be871ba933be34fbc784c5fd6a006465' AND MD5(COALESCE(hint2, '')) = '75ffcb2d420040e03f83a627ced60728' AND MD5(COALESCE(question_name, '')) = '039815638d256a5e2e625f4684c8d65c');

-- 9913349 迟到情书 9 · 海河封河前的最后一班船 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913349
  AND MD5(COALESCE(story_text, '')) = 'e4a318984f92d44bf5459b3bd8572b3c'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '0ede8e5797c28c9cae26b68df80e4583' AND MD5(COALESCE(hint1, '')) = 'f326811401651671762718519827bb78' AND MD5(COALESCE(hint2, '')) = '5eeb91ea675b39fa855b394fdb8801c9' AND MD5(COALESCE(question_name, '')) = 'b2cdd4c83e7a294c9b881b0c1b23ffcf');

-- 9913350 迟到情书 10 · 老地方的铜门光影 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在公共人行道上，收入复古门廊、石柱或街角树影即可。', hint2 = '不需要走上台阶，在人行道取全景反而更有纵深感。', answer_reveal = '拍下门廊外观或点击跳过即可前往终点。', update_time = NOW()
WHERE id = 9913350
  AND MD5(COALESCE(story_text, '')) = '3ea0a4a032d5e5ad02d0e55ae127b9c8'
  AND MD5(COALESCE(hint1, '')) IN ('accdddc1017e8aa639a2ec0f46494ea6')
  AND MD5(COALESCE(hint2, '')) IN ('954fa8384ed7cabcba9eb070b688206a')
  AND MD5(COALESCE(answer_reveal, '')) IN ('d92c20528654ae00f2cd53c33089b6b8');

-- 9913351 迟到情书 11 · 给这封迟到的信选个落款 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '三种结局都会完整收官并记录你的专属选择。', hint2 = '没有标准答案，选最让你心里一软的那一个。', answer_reveal = '点击任意一个结局选项即可完成本趟漫步。', update_time = NOW()
WHERE id = 9913351
  AND MD5(COALESCE(story_text, '')) = 'c556b250702c5263f73278e3fe8d5af2'
  AND MD5(COALESCE(hint1, '')) IN ('029ba70bea5aed18915573d6734a241d')
  AND MD5(COALESCE(hint2, '')) IN ('e52d865f38d5de0a8ed7385cc0972821')
  AND MD5(COALESCE(answer_reveal, '')) IN ('4aed7ce56ce4f3464ab81b4ace54e473');

-- 9913441 震惊体 1 · 茂根大楼的八卦辟谣 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913441
  AND MD5(COALESCE(story_text, '')) = '35eab4bc430b0d233bb58bf3039ea025'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913442 震惊体 2 · 107号转角有图有真相 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在107号拐角宽敞处，微微仰拍转角墙体与楼身即可，无需靠近围墙。', hint2 = '拍一张107号转角建筑外观（或点击跳过）即可把实景证物发给老岔。', answer_reveal = '这一站没有标准答案：画面可见老洋楼转角外墙或屋檐轮廓，不拍路人正脸。也可以点击跳过继续。', update_time = NOW()
WHERE id = 9913442
  AND MD5(COALESCE(story_text, '')) = 'e940b34982d7b5d8a623dd9978f90adb'
  AND MD5(COALESCE(hint1, '')) IN ('57163095a681ac58b019cd87df888fb7')
  AND MD5(COALESCE(hint2, '')) IN ('f0b820f365d541c1f6032761a1489e3d')
  AND MD5(COALESCE(answer_reveal, '')) IN ('c04dfabb9eb83cf91af53015d224bfb0');

-- 9913443 震惊体 3 · 保护牌上的真等级 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913443
  AND MD5(COALESCE(story_text, '')) = '3223947d37c64da13db3d6b65b0bbe1c'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913444 震惊体 4 · 五大道到底有几条道 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913444
  AND MD5(COALESCE(story_text, '')) = 'f0b1b84345d13ae3ca7907d46b18b60c'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913446 震惊体 6 · 昆明路口的煎饼果子赌账 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913446
  AND MD5(COALESCE(story_text, '')) = 'fbaf578da00d629e79c57225d98b1fc5'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913447 震惊体 7 · 认房子，别乱猜传记 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913447
  AND MD5(COALESCE(story_text, '')) = 'da001b3c09b48e9021a521832acfb6b7'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913448 震惊体 8 · 矮墙栏杆里的小心思 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913448
  AND MD5(COALESCE(story_text, '')) = '80df427d9b99b5a08523097951eecc6d'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913449 震惊体 9 · 津门幽默里的「嘛」字学 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913449
  AND MD5(COALESCE(story_text, '')) = 'd5a185892a5147621555c16d1594e525'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913450 震惊体 10 · 69号街角实景留影 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '退到人行道宽处，把69号典雅的墙面与树影收进镜头即可，注意礼让行人。', hint2 = '拍一张69号外侧建筑轮廓（或点击跳过）即可前往斜对面树荫完成最终定版。', answer_reveal = '这一站没有标准答案：画面可见常德道69号沿街建筑外立面或围墙轮廓，不拍路人正脸。也可以点击跳过继续。', update_time = NOW()
WHERE id = 9913450
  AND MD5(COALESCE(story_text, '')) = 'da3c708dc1128443a494dd1e202d8cb0'
  AND MD5(COALESCE(hint1, '')) IN ('ae5df0c888221a5a37c717dd3b542f48')
  AND MD5(COALESCE(hint2, '')) IN ('1e7d419ed6361c3106e9398b39b363eb')
  AND MD5(COALESCE(answer_reveal, '')) IN ('d74ddaeb5623a5e507b0bb7df6ead9b9');

-- 9913541 铅字 1 · 德昌里三间屋的创业第一桶金 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913541
  AND MD5(COALESCE(story_text, '')) = 'd1209466ff1ade7bf2eac3c3d792c1e9'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913542 铅字 2 · 江西路二〇〇的百年街角 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在路口西北侧人行道，过马路前把对面气派的石柱与古典建筑外立面拍进画面即可。', hint2 = '拍一张江西中路与福州路口的老建筑外立面（或点击跳过）即可继续逛福州路。', answer_reveal = '这一站没有标准答案：画面可见老建筑石柱或古典外立面轮廓，不拍路人正脸。也可以点击跳过继续。', update_time = NOW()
WHERE id = 9913542
  AND MD5(COALESCE(story_text, '')) = '8bc0064b59def4685c5ee8daf7d3ca16'
  AND MD5(COALESCE(hint1, '')) IN ('000b4ea04eb5ef55ba2732d70c0b3274')
  AND MD5(COALESCE(hint2, '')) IN ('2324584ced7a4253d000826bb7f9fd67')
  AND MD5(COALESCE(answer_reveal, '')) IN ('d41d8cd98f00b204e9800998ecf8427e');

-- 9913543 铅字 3 · 福州路「文化第一街」的逆袭 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913543
  AND MD5(COALESCE(story_text, '')) = '2b8c7efd9141d3f15c6f7deb8dfdc6e6'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913544 铅字 4 · 望平街南口的报童暗号 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913544
  AND MD5(COALESCE(story_text, '')) = '8043a15518346a64856f1eb7c3f58f6c'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913545 铅字 5 · 申报馆旧址外打卡 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '退到路口对面或街角宽处，把申报馆旧址经典的弧形转角或立面浮雕收入画面即可。', hint2 = '拍一张申报馆旧址外立面（或点击跳过）即可转场前往宝山路商务印书馆旧址。', answer_reveal = '这一站没有标准答案：画面可见申报馆旧址建筑外立面或拐角轮廓，不拍路人正脸。也可以点击跳过继续。', update_time = NOW()
WHERE id = 9913545
  AND MD5(COALESCE(story_text, '')) = '688780928691cc24889d2b7e3577f57e'
  AND MD5(COALESCE(hint1, '')) IN ('0fb996e7d19e08970b2e01888ec79896')
  AND MD5(COALESCE(hint2, '')) IN ('720c767235fd9b6af87a36024d49d176')
  AND MD5(COALESCE(answer_reveal, '')) IN ('a27b7e7fe73f681a8021d6396588885c');

-- 9913546 铅字 6 · 宝山路与涵芬楼的劫后善本 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913546
  AND MD5(COALESCE(story_text, '')) = 'b66f827281054b12af59bce56167d260'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913547 铅字 7 · 老排字工的铅字冷知识 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913547
  AND MD5(COALESCE(story_text, '')) = 'ccf1f1f1253247206a3037571fe385af'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913641 七封信 1 · 延安东路 34 号 · 留声机里的老上海 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913641
  AND MD5(COALESCE(story_text, '')) = '888d8e06eb7074d57993d32cff2984ef'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913642 七封信 2 · 外滩七号 · 把世界拉近一条线 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913642
  AND MD5(COALESCE(story_text, '')) = '5ddffec363331606efe98692f454f366'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '686fba4baa24dd887192b5cf76ab9c7c' AND MD5(COALESCE(hint1, '')) = 'c4fea88820bd16df19fa2344c55ad146' AND MD5(COALESCE(hint2, '')) = '08a92261175e6413f3448b71cc53fb31' AND MD5(COALESCE(question_name, '')) = 'c05f244a521659284929f7e048ff4551');

-- 9913643 七封信 3 · 海关大楼 · 整点响起的江畔大钟 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913643
  AND MD5(COALESCE(story_text, '')) = 'fe93534599dc16a09f2ec70ce0ef9b07'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '946ebb7457965f3cfd4c639575701f7c' AND MD5(COALESCE(hint1, '')) = '6e3813461368c611b86665b726cbb9d8' AND MD5(COALESCE(hint2, '')) = '915c99036d660d16c884443fae57262d' AND MD5(COALESCE(question_name, '')) = '08760d3bf9f5f18abef445d5030a6862');

-- 9913644 七封信 4 · 河南路桥 · 吹一段苏州河的风 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '这是个放松心情的互动，选哪一句都可以。', hint2 = '挑一句你现在真的想发给朋友的话就行。', answer_reveal = '点选任意一项即可继续过桥前行。', update_time = NOW()
WHERE id = 9913644
  AND MD5(COALESCE(story_text, '')) = '329c474903e1095137302f1b6027407b'
  AND MD5(COALESCE(hint1, '')) IN ('7f78ef091fe21df80449eaf9e8f3440c')
  AND MD5(COALESCE(hint2, '')) IN ('6525fe62c3b1201fd470b7ee88d76a15')
  AND MD5(COALESCE(answer_reveal, '')) IN ('44dc5fc4cc6e72d3bbcea9c872b98063');

-- 9913645 七封信 5 · 邮政大楼 · 钟楼顶上的希腊信使 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913645
  AND MD5(COALESCE(story_text, '')) = 'a95ee5584e1dbe2b44775b2a41c9585d'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'de11bb224c52fccc9964dad4b14660dd' AND MD5(COALESCE(hint1, '')) = '468ec4f1c067c56ff584bfa0d331181e' AND MD5(COALESCE(hint2, '')) = 'cf625d0dc4c0151fbdf418ac2c7f7eac' AND MD5(COALESCE(question_name, '')) = '5227bb38d8d5c8b028d709fb606a1140');

-- 9913647 七封信 7 · 南苏州路 · 隔河拍一张明信片 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '沿着南苏州路滨河护栏朝北望，对岸最醒目的钟楼就是上海邮政大楼。', hint2 = '把一点河面和栏杆带进前景，明信片氛围直接拉满。', answer_reveal = '拍下隔河钟楼风景或点击跳过即可进入终点站。', update_time = NOW()
WHERE id = 9913647
  AND MD5(COALESCE(story_text, '')) = 'f225bcfb02889505bc6e896213c2c7b8'
  AND MD5(COALESCE(hint1, '')) IN ('61a9e2a8aa8c3318ec5ac2be6bed5b60')
  AND MD5(COALESCE(hint2, '')) IN ('dce78ab8731aa913448a6066dc68af26')
  AND MD5(COALESCE(answer_reveal, '')) IN ('a11db37e2061a9a40fee2180d2a90e7f');

-- 9913742 洋楼怪谈 第 2 站 · 自由道路口：夜里不走的石头人 · C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913742
  AND MD5(COALESCE(story_text, '')) = 'bd00d4e5f19fec92dbff5a1a98435042'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913744 洋楼怪谈 第 4 站 · 民族路饮冰室：四张剪报的年尺 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913744
  AND MD5(COALESCE(story_text, '')) = 'dd7999f399db7f3dd792309e5b783db0'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL;

-- 9913745 洋楼怪谈 第 5 站 · 马可波罗广场：女神手里的东西 · C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913745
  AND MD5(COALESCE(story_text, '')) = '6073e65ca0904b12d37bf23fb32aeeec'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL;

-- 9913746 洋楼怪谈 第 6 站 · 海河北岸步道：流动的河与不动的圆水 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913746
  AND MD5(COALESCE(story_text, '')) = '4507895f5b4216de3b22e9f8d1012759'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913843 蓝宝石 第三页 · 礼查饭店转角：四张海港剪签 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913843
  AND MD5(COALESCE(story_text, '')) = '46caa03e12e703801117c310d4c59a5b'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL;

-- 9913844 蓝宝石 第四页 · 远眺乍浦路桥：错写的“岸桥下的钟” · C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9913844
  AND MD5(COALESCE(story_text, '')) = '60a6aeaaa44b39ef100273ada09d3163'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913845 蓝宝石 第五页 · 红砖船库外：散落的五段航程 · B c3 A F23:旧提示二叫玩家翻第二页找「你几岁第一次走上外白渡桥」,那一页没写岁数。;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), hint2 = '每段记忆都标了你的岁数，按岁数排，托付沈舟放最后。', update_time = NOW()
WHERE id = 9913845
  AND MD5(COALESCE(story_text, '')) = '5fe0d839dd5f9c1a734830e6f122cccd'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND MD5(COALESCE(hint2, '')) IN ('8fb4cd518e34e4377c7b172ab0a81cd7');

-- 9913847 蓝宝石 第七页 · 光陆大楼转角：老上海影史绝唱 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913847
  AND MD5(COALESCE(story_text, '')) = '9c11a4e153c1825b2b038173601a2200'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913848 蓝宝石 第八页 · 安培洋行外：验明真正的收信人 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913848
  AND MD5(COALESCE(story_text, '')) = '6ae2af47cac1711c4eaf0cbf48d11625'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL;

-- 9913850 蓝宝石 第十页 · 真光大楼前：四句藏字谜签 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913850
  AND MD5(COALESCE(story_text, '')) = 'b892ddcf92925986ee6c2d6ca29c8ef4'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913941 失忆之夜 01 城砖上的名字 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913941
  AND MD5(COALESCE(story_text, '')) = '3e93da67e1396ed525f5445c4bd6f006'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913942 失忆之夜 02 芥子园外的倒扣纸页 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913942
  AND MD5(COALESCE(story_text, '')) = '6ea07b6b49a935e88521f5b8c5bf9f9b'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913944 失忆之夜 04 牌坊下的淮水坐标 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913944
  AND MD5(COALESCE(story_text, '')) = '81b798c38f7b28274a242365cb165309'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913945 失忆之夜 05 瞻园门外的旧礼数 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '无需购票入园，站在瞻园正门外宽敞的公共人行区即可完成拍摄。', hint2 = '镜头略微上扬，将白墙黛瓦的古建门头收进画面。', answer_reveal = '如遇夜间光线不足或施工遮挡，可选择跳过继续推进卷宗。', update_time = NOW()
WHERE id = 9913945
  AND MD5(COALESCE(story_text, '')) = '9f69c8e8fea1a7e6abb875d7f15a5d3e'
  AND MD5(COALESCE(hint1, '')) IN ('94115f8e057c23d5bf3cd8f617f66b31')
  AND MD5(COALESCE(hint2, '')) IN ('334bd184645c56cc53630c4ba8cbbd57')
  AND MD5(COALESCE(answer_reveal, '')) IN ('47d1058c0e45c9721d734745e68bfd14');

-- 9913946 失忆之夜 06 大四福巷口的方位 · B c3 D-P1-1:章节 t07 与旧提示说东偏北(约 64°),kit 要东偏南 115°±30;照章节走必失败。无法现场复核哪一个对,改为正东 90°±40(50°–130°),两种说法都能过。
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.compass.bearing', 90, '$.compass.tolerance', 40, '$.compass.hint', '端平手机面朝东（沿瞻园路往夫子庙方向，约 90°），保持 2 秒', '$.hintLadder[0].payload', '沿瞻园路面向夫子庙方向，大致正东（约 90°，50°–130° 都算）。', '$.outcomeRules.fail.reply', '方位还有偏差，沿瞻园路面朝东（约 90°）再微调几度。'), question_name = '请站在大四福巷口安全人行区，端平手机面朝东（约 90°，夫子庙方向）稳住 2 秒。', hint1 = '沿瞻园路面向夫子庙方向，大致正东（约 90°，50°–130° 都算）。', hint2 = '保持手机水平放置，缓慢转动身体，让指针停在目标扇区 2 秒。', answer_reveal = '面朝东（约 90°，50°–130° 都算）稳住 2 秒即可；罗盘受干扰时可以直接跳过。', update_time = NOW()
WHERE id = 9913946
  AND MD5(COALESCE(story_text, '')) = '9279b282ff2ee3be9eafa8076a6e9997'
  AND JSON_EXTRACT(advanced_config_json, '$.compass.bearing') = 115
  AND JSON_EXTRACT(advanced_config_json, '$.compass.tolerance') = 30
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.compass.hint')) = '端平手机转向东偏南（约 115°），对准夫子庙与秦淮河方向保持 2 秒'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '面向瞻园路东段方向略向右偏，即东偏南约 115°。'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) = '方位还有偏差，端平手机朝东偏南再微调几度。'
  AND MD5(COALESCE(question_name, '')) IN ('faec1f03ae4c30fb74ff6eb1848ee5a6')
  AND MD5(COALESCE(hint1, '')) IN ('c5c020d2c2c3dd5a218524096ef4e407')
  AND MD5(COALESCE(hint2, '')) IN ('04502e80ea1befb575df8e8f11bf59d2')
  AND MD5(COALESCE(answer_reveal, '')) IN ('d1fe2f170c35089bd69c73f4ede9b3d8');

-- 9913947 失忆之夜 07 大成门前的口供破绽 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913947
  AND MD5(COALESCE(story_text, '')) = '265c801b79d554c1674bccedbc025ed9'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913948 失忆之夜 08 江南贡院龙门下的名册 · B c3 P0-5 / D-P0-1:正确项反馈称曾国藩在江南贡院应考;他是湖南人,乡试在长沙。;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.qa.options[0].fb', '没错。同治年间扩建后号舍达 20644 间，可同时容纳两万余名考生应试，唐伯虎、郑板桥、吴敬梓等都曾在此应考。', '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913948
  AND MD5(COALESCE(story_text, '')) = '4dbddc44a27faa6d3e67b89b1c083ae8'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.qa.options[0].fb')) = '没错。同治年间扩建后号舍达 20644 间，可同时容纳两万余名考生应试，唐伯虎、郑板桥、吴敬梓、曾国藩等皆曾在此应考。'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913949 失忆之夜 09 秦淮河畔的琵琶声 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9913949
  AND MD5(COALESCE(story_text, '')) = '5e5a75f59b86fba660632a31713b6f5d'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9913951 失忆之夜 11 文德桥畔的最终指认 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9913951
  AND MD5(COALESCE(story_text, '')) = '59300ecefb52df7fdb470df1e75a2c86'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914041 爷爷的画 1 · 鼓楼门洞与香糕砖 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914041
  AND MD5(COALESCE(story_text, '')) = 'e10e55e81f67d2840bd173627fb1a20c'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914043 爷爷的画 3 · 大井巷口的剪刀传奇 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914043
  AND MD5(COALESCE(story_text, '')) = 'eb07cd39eac6d872d7639c730dff8a54'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '5f74122159081cc8dba2af0b91070f47' AND MD5(COALESCE(hint1, '')) = 'a8d21ced6bdfa86cbaa4191eca02019d' AND MD5(COALESCE(hint2, '')) = '2b138d0c88d7a78cfbbceaa8af3d2f52' AND MD5(COALESCE(question_name, '')) = '4cb2336959c5399053851d2c76c60f52');

-- 9914044 爷爷的画 4 · 刷在白墙上的老字号规矩 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914044
  AND MD5(COALESCE(story_text, '')) = 'fa2e1e4c3a5c4c9a30c41419fceee8c5'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914045 爷爷的画 5 · 胡庆余堂的马头墙 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在街角稍微仰拍，既能避开人群，又能把马头墙和大字拍全。', hint2 = '拍完记得在山下便利店补水，接下来有一段舒服的林荫上山石阶。', answer_reveal = '拍下胡庆余堂外墙或点击跳过即可前往吴山。', update_time = NOW()
WHERE id = 9914045
  AND MD5(COALESCE(story_text, '')) = '417e230b5a5158b6fe3a9b74217399bf'
  AND MD5(COALESCE(hint1, '')) IN ('831e181fc9a889b3f871946a03140212')
  AND MD5(COALESCE(hint2, '')) IN ('b07b85f69d488428af1982b29b3bdddb')
  AND MD5(COALESCE(answer_reveal, '')) IN ('5532e75cd0936ef50f3d32024688eef3');

-- 9914046 爷爷的画 6 · 三茅观与吴山望江 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914046
  AND MD5(COALESCE(story_text, '')) = 'dd5dbe9deda6660f532c114009047840'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914047 爷爷的画 7 · 刻在石头上的南宋红头文件 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914047
  AND MD5(COALESCE(story_text, '')) = '2b8ba6bfceb0745f7db884d855b4b803'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '4ee1ab217f3ca9dcf5edfb2700964339' AND MD5(COALESCE(hint1, '')) = '4a5eae85abe08c833316df57a448eae5' AND MD5(COALESCE(hint2, '')) = 'f196c649924ccb99456fabc5c56270cb' AND MD5(COALESCE(question_name, '')) = '61595323c433de681fd9b8c8db2af2aa');

-- 9914048 爷爷的画 8 · 半山树荫下的慢呼吸 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '这是个轻松的山间歇脚互动，没有对错之分。', hint2 = '按此刻最真实的体感选一个就好。', answer_reveal = '点选任意一项即可继续前行。', update_time = NOW()
WHERE id = 9914048
  AND MD5(COALESCE(story_text, '')) = '896d760061f39a193e26f2d270f33186'
  AND MD5(COALESCE(hint1, '')) IN ('2153988f99d0cc2d2446275f36815660')
  AND MD5(COALESCE(hint2, '')) IN ('dbf8737e2ac55c87d68120ea949b63cb')
  AND MD5(COALESCE(answer_reveal, '')) IN ('b8d4cf5164aa123c4a80e152fb62f7b3');

-- 9914049 爷爷的画 9 · 为什么老杭州爱叫它“城隍山” · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914049
  AND MD5(COALESCE(story_text, '')) = 'f8176bcc7e9abe68e18ef939a03187eb'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '6a06ad2a701782d0f2f435712a7e3b75' AND MD5(COALESCE(hint1, '')) = 'c984ddddd247c3798fedd696cd84e612' AND MD5(COALESCE(hint2, '')) = '331fc3da5e6ae54e7ddd6f945d326158' AND MD5(COALESCE(question_name, '')) = '43623c6c59573e5e2f128046d42db393');

-- 9914050 爷爷的画 10 · 江湖汇观亭的开阔风景 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在亭前宽阔平台，把古亭屋檐与远景一起收进取景框最好看。', hint2 = '遇到逆光或阴雾天，拍亭角飞檐一样很有江南韵味。', answer_reveal = '拍下亭景或点击跳过即可进入最终落款。', update_time = NOW()
WHERE id = 9914050
  AND MD5(COALESCE(story_text, '')) = '0a4f308a0f3789f48cb8b4585b3065a9'
  AND MD5(COALESCE(hint1, '')) IN ('9ca31092a8c850503f1b6f29808d4765')
  AND MD5(COALESCE(hint2, '')) IN ('eff3ca2e11d2d6907bd83d912c4cb6ad')
  AND MD5(COALESCE(answer_reveal, '')) IN ('44217af834f0b8099565924d0ff2f0a1');

-- 9914051 爷爷的画 11 · 替爷爷的画补上最后留白 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '三种结局都会完整收官并保存你的专属记忆。', hint2 = '随心选择最让你心头一暖的那一种就行。', answer_reveal = '点选任意一个结局选项即可完成本趟漫步。', update_time = NOW()
WHERE id = 9914051
  AND MD5(COALESCE(story_text, '')) = 'aa8ae5c9041a659083b9eb97077bc914'
  AND MD5(COALESCE(hint1, '')) IN ('01e643ff25bf8cc6e9955bbe012aebf8')
  AND MD5(COALESCE(hint2, '')) IN ('a684cc892b439d3098f22380da4a2730')
  AND MD5(COALESCE(answer_reveal, '')) IN ('0e5dde617d2476e5f113b5145690af90');

-- 9914141 抢稿 1 · 窦乐安路旧路牌 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914141
  AND MD5(COALESCE(story_text, '')) = 'b7fd134fd6b44c3bb333520fe63166c6'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914142 抢稿 2 · 93 号与左联年份 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914142
  AND MD5(COALESCE(story_text, '')) = '9863e2189ce59bb383a751a01e43f284'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914143 抢稿 3 · 99 号与“开天窗” · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914143
  AND MD5(COALESCE(story_text, '')) = '2228e5df7be228e33ae8f05f525beeb1'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914144 抢稿 4 · 夕拾钟楼的暗语 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914144
  AND MD5(COALESCE(story_text, '')) = '58abae31ca30511c8d9acdbe646bf810'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914146 抢稿 6 · 145 号与景云里邻人 · C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914146
  AND MD5(COALESCE(story_text, '')) = '00ce891e334bf6a31bb5ab8865cb8d20'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914147 抢稿 7 · 柱廊公馆外的清样 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在多伦路中段北侧石板街上即可取景，切勿翻越或进入私人院落。', hint2 = '将洋房门廊的白色立柱与外墙收进画面即可通过。', answer_reveal = '如夜间反光或遮挡严重，可选择跳过进入下一站。', update_time = NOW()
WHERE id = 9914147
  AND MD5(COALESCE(story_text, '')) = '05b6bdec779cb45a1ff0cfcc46a77787'
  AND MD5(COALESCE(hint1, '')) IN ('61002bc11672725b8f1435b974d1f9fb')
  AND MD5(COALESCE(hint2, '')) IN ('778304a7052460b2de33cbd69b2c9b5c')
  AND MD5(COALESCE(answer_reveal, '')) IN ('0114a038ae37b95501b86ee136d66539');

-- 9914148 抢稿 8 · 倒读的第八页 · B c3 D P2(抢稿 c3b05):旧提示写 349°、稳住三秒,kit 要 325°±30;两者取中 337°±30(307°–7°)。稳住时长保持 kit 的 2 秒(多稳一秒照样能过)。
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.compass.bearing', 337, '$.compass.hint', '端平手机朝北偏西（约 337°），指向多伦路 250 号方向保持 2 秒', '$.hintLadder[0].payload', '顺着多伦路往 250 号白色公馆方向看，北偏西（约 337°，307°–7° 都算）。', '$.outcomeRules.fail.reply', '罗盘角度还有偏差，朝北偏西（约 337°）再微调一点。'), question_name = '站在 210 号公馆北侧石板街，端平手机朝北偏西（约 337°）多伦路 250 号方向稳住 2 秒。', hint1 = '顺着多伦路往 250 号白色公馆方向看，北偏西（约 337°，307°–7° 都算）。', hint2 = '保持手机水平，缓慢旋转身体使罗盘指针稳住 2 秒。', answer_reveal = '面朝北偏西（约 337°）稳住 2 秒即可前往 250 号；罗盘受干扰时可以直接跳过。', update_time = NOW()
WHERE id = 9914148
  AND MD5(COALESCE(story_text, '')) = '5c1de23e3f884eaf66873f1974e4bc2f'
  AND JSON_EXTRACT(advanced_config_json, '$.compass.bearing') = 325
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.compass.hint')) = '端平手机转向北偏西（约 325°），指向多伦路 250 号方向保持 2 秒'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '顺着多伦路继续朝西、北方向延伸，即北偏西约 325°。'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) = '罗盘角度还有偏差，朝北偏西再微调一点。'
  AND MD5(COALESCE(question_name, '')) IN ('288b80dde3054f99d4a6d9a20aba9595')
  AND MD5(COALESCE(hint1, '')) IN ('59efc3fc0a70a81f4f32dae0e1a183e4')
  AND MD5(COALESCE(hint2, '')) IN ('3151d416de5ffa864b4052b3ae4b6055')
  AND MD5(COALESCE(answer_reveal, '')) IN ('1f30bb9ae302e44ed8a88adc0a1c538b');

-- 9914149 抢稿 9 · 250 号终局指认 · B c3 D P2:正确项写周砚是「年轻伙计」;章节里他是「临时抄稿人」。;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.qa.options[0].label', '负责递送交接簿的临时抄稿人周砚', '$.hintLadder[2].payload', '参考答案：负责递送交接簿的临时抄稿人周砚。', '$.answerSource', 'story'), answer_reveal = '负责递送交接簿的临时抄稿人周砚', update_time = NOW()
WHERE id = 9914149
  AND MD5(COALESCE(story_text, '')) = 'b343d5820135b7f25d828e98fd14340c'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.qa.options[0].label')) = '负责递送交接簿的年轻伙计周砚'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[2].payload')) = '参考答案：负责递送交接簿的年轻伙计周砚。'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL
  AND MD5(COALESCE(answer_reveal, '')) IN ('024bd3771246f8f0afcf262b95586ed6');

-- 9914241 替身 1 · 幸福里开镜与片场替身 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914241
  AND MD5(COALESCE(story_text, '')) = 'ff8e91d87c39ae4035298012cc7ca494'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914243 替身 3 · 上海影城与国际电影节 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914243
  AND MD5(COALESCE(story_text, '')) = '3c9f3e6e880f4c58dc729bd3e05a226b'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914244 替身 4 · 打卡上海影城 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在上海影城东侧广场外围公共人行道即可完整拍到建筑立面。', hint2 = '无需进入影院大堂，镜头略微上扬避开行人正脸即可。', answer_reveal = '如遇夜间反光或人群遮挡，可点击跳过继续下一场。', update_time = NOW()
WHERE id = 9914244
  AND MD5(COALESCE(story_text, '')) = 'd917fe8d1414fcbf79d9ef76a5a81b1a'
  AND MD5(COALESCE(hint1, '')) IN ('94965a9a10b51c153293f7c074faf8a5')
  AND MD5(COALESCE(hint2, '')) IN ('ff481883975b10208885ec3a63153424')
  AND MD5(COALESCE(answer_reveal, '')) IN ('e686cc94bf69323bca56d84c52770426');

-- 9914245 替身 5 · 听周璇《天涯歌女》猜老上海影史 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914245
  AND MD5(COALESCE(story_text, '')) = '715aecae28cc299f484c6f01ac1bac91'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914246 替身 6 · 梧桐深处的取景视线 · B c3 D-P1-2:章节 l6-text / c2-end 与旧提示说西偏北约 283°,kit 要 245°±30(215°–275°,283 不在内)。新华路走向待现场复核,改为 264°±35(229°–299°),两种说法都能过。
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.compass.bearing', 264, '$.compass.tolerance', 35, '$.compass.hint', '端平手机面朝西（顺着新华路往 365 弄方向，约 264°），保持 2 秒', '$.hintLadder[0].payload', '顺着新华路往门牌号变大的方向（365 弄、定西路）看，大致朝西（约 264°，229°–299° 都算）。', '$.outcomeRules.fail.reply', '取景视线稍有偏差，顺着新华路朝西（约 264°）再微调一点。'), question_name = '请站在上海影城西侧新华路人行道，端平手机面朝西（约 264°，新华路 365 弄方向）稳住 2 秒。', hint1 = '顺着新华路往门牌号变大的方向（365 弄、定西路）看，大致朝西（约 264°，229°–299° 都算）。', hint2 = '水平端平手机，缓慢微调角度稳住 2 秒即可。', answer_reveal = '面朝西（约 264°，229°–299° 都算）稳住 2 秒即可；罗盘受干扰时可以直接跳过。', update_time = NOW()
WHERE id = 9914246
  AND MD5(COALESCE(story_text, '')) = '758b97f05d228d2c23ac1da18baae1d6'
  AND JSON_EXTRACT(advanced_config_json, '$.compass.bearing') = 245
  AND JSON_EXTRACT(advanced_config_json, '$.compass.tolerance') = 30
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.compass.hint')) = '端平手机转向西偏南（约 245°），顺着新华路树影对准 365 弄方向保持 2 秒'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0].payload')) = '顺着新华路往西走的方向略偏南，即西偏南约 245°。'
  AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.fail.reply')) = '取景视线稍有偏差，朝西偏南（约 245°）再微调一点。'
  AND MD5(COALESCE(question_name, '')) IN ('df66c46c894c876739741c71b035cf42')
  AND MD5(COALESCE(hint1, '')) IN ('cbe3e9dd66946446ee73feebbd9d1368')
  AND MD5(COALESCE(hint2, '')) IN ('7ce88d79f67fbed6d3652f0d19874e9f')
  AND MD5(COALESCE(answer_reveal, '')) IN ('6ea053054e2bdd28fc7732eec1e46a46');

-- 9914247 替身 7 · 听黄莺莺《葬心》猜联华影史 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914247
  AND MD5(COALESCE(story_text, '')) = '9909c828ec2dd761c00b0d93442b024c'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914341 旧物罢工 1 · 155 号窗台的老电表吐槽 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914341
  AND MD5(COALESCE(story_text, '')) = '14d4209fc37a9c7eaee624a9438f320b'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914342 旧物罢工 2 · 如果你家的旧物也罢工 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '这是个轻松搞笑的共鸣选择，选谁都能接着逛。', hint2 = '挑一个最戳中你日常生活的选项就行。', answer_reveal = '点选任意一项即可继续往前漫步。', update_time = NOW()
WHERE id = 9914342
  AND MD5(COALESCE(story_text, '')) = '3446dee3704d64e823b09aa9be2b1794'
  AND MD5(COALESCE(hint1, '')) IN ('3c2747bf1bd711e5f05b79ff42b567b8')
  AND MD5(COALESCE(hint2, '')) IN ('4127476a2b1b0783a11b5edddb9fbab6')
  AND MD5(COALESCE(answer_reveal, '')) IN ('26c183f7a523af5c300a0ba211939364');

-- 9914344 旧物罢工 4 · 1984 年的“小飞乐”传奇 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914344
  AND MD5(COALESCE(story_text, '')) = 'aa3967ab83b99ccc18b3d771553321f3'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '90b6007e90f576d104fe8af786473345' AND MD5(COALESCE(hint1, '')) = 'd93ad934a296908e8b9dc4be863d1826' AND MD5(COALESCE(hint2, '')) = 'de48ba4764f984dee46572a472f1778a' AND MD5(COALESCE(question_name, '')) = 'ff6550f74c3a830ac14a9530860b7c18');

-- 9914345 旧物罢工 5 · 196 号的梧桐与洋房皮肤 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914345
  AND MD5(COALESCE(story_text, '')) = 'f7deb7da23b7c1b042cb085300918849'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '7d2b5964bf7942630fd48989b5b190ef' AND MD5(COALESCE(hint1, '')) = '23b198a9937917a221ef73a311bb363e' AND MD5(COALESCE(hint2, '')) = '3d18cb6937bdcc0fe63dc5345f043f0c' AND MD5(COALESCE(question_name, '')) = 'f7d1bfd5fa094114c3d105d11e0beeec');

-- 9914346 旧物罢工 6 · 给梧桐马路留一张街角光影 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '拍路边梧桐树荫、老院墙或武夷路路牌都可以。', hint2 = '不需要进院子，在公共人行道随手构图就很好看。', answer_reveal = '拍下武夷路街景或点击跳过即可前往下一站。', update_time = NOW()
WHERE id = 9914346
  AND MD5(COALESCE(story_text, '')) = 'd7c4ede65c3751b1a06b587424778ed9'
  AND MD5(COALESCE(hint1, '')) IN ('01d60742b4be95419af6145c46bf245e')
  AND MD5(COALESCE(hint2, '')) IN ('8bcfc772a29739ed9df716e9fe270e1b')
  AND MD5(COALESCE(answer_reveal, '')) IN ('f6c674733b28d4df56edc5f83f9b2b80');

-- 9914347 旧物罢工 7 · 320 弄口的 90 年代上海旋律 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914347
  AND MD5(COALESCE(story_text, '')) = '8f48b753a14152405b429468712d562d'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914441 陌生同学 1 · 大学路为什么叫大学路 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914441
  AND MD5(COALESCE(story_text, '')) = 'dd82dcb34db7b24a5de6d4bfba51c9ae'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914442 陌生同学 2 · 五角场群聊外号考古 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914442
  AND MD5(COALESCE(story_text, '')) = 'f2cb84bca28ff73bfd168c14b924ee8e'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914443 陌生同学 3 · 大学路的露台社交学 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914443
  AND MD5(COALESCE(story_text, '')) = '0d56acd2d4e223100aeeb0137e3f4f3d'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914445 陌生同学 5 · 沈川的甩锅大戏 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914445
  AND MD5(COALESCE(story_text, '')) = '4e4ff9508d22a9e5e7eb4457c0f59627'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914446 陌生同学 6 · 伟德路上的书店暗号 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914446
  AND MD5(COALESCE(story_text, '')) = '3bdd3c9abd934af711c4fadceb960c81'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914447 陌生同学 7 · 街角留一张签到明信片 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在路口安全的人行道边，抬头收入路牌或街角书店街的建筑外墙即可。', hint2 = '拍一张伟德路与锦建路街角风景（或点击跳过）即可完成附照准备。', answer_reveal = '这一站没有标准答案：画面可见街角路牌、梧桐树影或街区建筑轮廓，不拍路人正脸。也可以点击跳过继续。', update_time = NOW()
WHERE id = 9914447
  AND MD5(COALESCE(story_text, '')) = '713b4cac54bb3b0f902796a32cf031b5'
  AND MD5(COALESCE(hint1, '')) IN ('4818f1ce883b011f6cfe2690e4f79165')
  AND MD5(COALESCE(hint2, '')) IN ('5a677d2d1c7dbfb1d49f89340b5c6677')
  AND MD5(COALESCE(answer_reveal, '')) IN ('d39feb6084d261f2e56163fdaa557c52');

-- 9914543 冒牌货 3 · 静安「延武胶」的混搭哲学 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914543
  AND MD5(COALESCE(story_text, '')) = 'd4a6b8f8334df2b113a1f01df6c18794'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '115ccd42e2563b967be1ee8f08c220af' AND MD5(COALESCE(hint1, '')) = 'b852ecd999962bf8c24c9b332d54dd91' AND MD5(COALESCE(hint2, '')) = 'ea490bcd483f3f471eab47288db23e47' AND MD5(COALESCE(question_name, '')) = '3381270e831614fed4bf2618fbdb2c8d');

-- 9914544 冒牌货 4 · 听配乐猜沪上饭局江湖 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914544
  AND MD5(COALESCE(story_text, '')) = '53ebdac43a00c44b7a3d9daf3057bb75'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'a059d446203a285407ddbdf7a55e8c6f' AND MD5(COALESCE(hint1, '')) = 'ae16c8709450a6bb090d4861b54fedf4' AND MD5(COALESCE(hint2, '')) = 'fd577bf33b2315dbfff0ede02e333acc' AND MD5(COALESCE(question_name, '')) = '234567fd8788f528b67db322d8c20c75');

-- 9914545 冒牌货 5 · 新闸路的「闸」不是地铁闸机 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914545
  AND MD5(COALESCE(story_text, '')) = '4d335b0ca62cb2a733b52f27622c2acc'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'e5a8adba07120ebad3338b2f974aa802' AND MD5(COALESCE(hint1, '')) = 'decc4666cab968f45573256eeadf3dc8' AND MD5(COALESCE(hint2, '')) = '0c69b099870fb445eb821b91a1af8fcd' AND MD5(COALESCE(question_name, '')) = '234f167a69e311398c8085a19593f6c8');

-- 9914546 冒牌货 6 · 五年前的玩笑字条 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914546
  AND MD5(COALESCE(story_text, '')) = '2444f4ff5a759545e4c41bb713afbeba'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '4dcc4a2e335dd95aa1e4b62eee87878c' AND MD5(COALESCE(hint1, '')) = 'accc7a32078742d3cec6469cea0e7032' AND MD5(COALESCE(hint2, '')) = 'fd1aa3d8c189e71ce9db3a0861877502' AND MD5(COALESCE(question_name, '')) = 'e64a0999f8b5007489636b0efcb1ea91');

-- 9914642 一猫三主 2 · 永嘉路的老名字 · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914642
  AND MD5(COALESCE(story_text, '')) = '57ddd0722231f94c96fba73e7939fc41'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'dcd68708ce9c000d8f34dc8444ebeda3' AND MD5(COALESCE(hint1, '')) = '062a61b5fdb1a8aa8dc09d97e58643a8' AND MD5(COALESCE(hint2, '')) = 'ad16dfdbc3ef2488bd42c8d846219791' AND MD5(COALESCE(question_name, '')) = '653b34a5b9a267c21f397e3d7239e460');

-- 9914643 一猫三主 3 · 慎成里与“石库门”的由来 · C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914643
  AND MD5(COALESCE(story_text, '')) = '2e42be4c5e2b77f4ba609c6225cf8007'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND JSON_EXTRACT(advanced_config_json, '$.qa.optionOrder') IS NOT NULL;

-- 9914644 一猫三主 4 · 嘉澜庭红砖拱廊打卡 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '站在 309 号临街公共区域，拍红砖拱廊、院墙或招牌都可以。', hint2 = '只拍固定建筑与景观，不打扰路人，也无需拍摄动物。', answer_reveal = '拍下嘉澜庭红砖建筑或点击跳过即可继续。', update_time = NOW()
WHERE id = 9914644
  AND MD5(COALESCE(story_text, '')) = '0ad59f091dcf1b89b7a0db2c876e5baf'
  AND MD5(COALESCE(hint1, '')) IN ('017d2ddf432fa893ecaf0f9c373b6385')
  AND MD5(COALESCE(hint2, '')) IN ('8dda77d84cc757f3e32efa3b6c4dc5de')
  AND MD5(COALESCE(answer_reveal, '')) IN ('b84c93674eae8c672541e1e703c1baea');

-- 9914645 一猫三主 5 · 梧桐区的理想周末下午 · A 旧提示/揭晓属于另一种玩法 → 由本站 hintLadder 派生
UPDATE cms_member_template SET hint1 = '这是个轻松的生活方式选择，选哪个都很棒。', hint2 = '凭此刻的心情挑一个最想做的事就行。', answer_reveal = '点选任意一项即可继续前行。', update_time = NOW()
WHERE id = 9914645
  AND MD5(COALESCE(story_text, '')) = 'd0c0f131f0f9a9a6b3a60f4175b4a2a6'
  AND MD5(COALESCE(hint1, '')) IN ('14984b212430f851544035fd271c3b65')
  AND MD5(COALESCE(hint2, '')) IN ('b354cd4614d45c6312b19cd005d56028')
  AND MD5(COALESCE(answer_reveal, '')) IN ('511022e9b2e2166d0b002a763d3c1bf5');

-- 9914646 一猫三主 6 · “法国梧桐”其实不姓梧桐？ · L02 重写的站:只标答案来源;C answerSource=knowledge
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'knowledge'), update_time = NOW()
WHERE id = 9914646
  AND MD5(COALESCE(story_text, '')) = 'bd1789b1d0a4a36d17045f00f0d19b34'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '1b10c427d80f16fbb80bd51575fc53b7' AND MD5(COALESCE(hint1, '')) = '0e2dc79f1f22cd904789bb6b8a3f30dd' AND MD5(COALESCE(hint2, '')) = 'dabdb11f4383adeab47c3c2c6488f3d3' AND MD5(COALESCE(question_name, '')) = '07882cfede57aa5d1c2b5ceaadc45c60');

-- 9914647 一猫三主 7 · 步高里牌楼与 1930 年 · L02 重写的站:只标答案来源;C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9914647
  AND MD5(COALESCE(story_text, '')) = '06a9c8ba736089348bb3edec533aa761'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '7db57e872bc8e6327bf8d64fad809942' AND MD5(COALESCE(hint1, '')) = 'de136ab2375b54971940c7528fa9109a' AND MD5(COALESCE(hint2, '')) = '435a1cc617584126560be47b4409b403' AND MD5(COALESCE(question_name, '')) = '2e5853e8f8fb430771ee4c7011b3d1ab');

-- 9914648 一猫三主 8 · 门楼下的温柔告别 · B c3 E-P1-1:题干写「替即将搬家的陆眉」;章节 c2b10 和三个结局里要搬去松江的是小苏(猫是陆眉的)。
UPDATE cms_member_template SET question_name = '替即将搬家的小苏和三位永嘉路街坊，选定一种最舒服的告别安排。', update_time = NOW()
WHERE id = 9914648
  AND MD5(COALESCE(story_text, '')) = 'f4d44b5ae76764aeeab4a00b5802756c'
  AND MD5(COALESCE(question_name, '')) IN ('6644ab3a6ff5b6298161c4d1a51da766');

-- 9914741 乐队重聚 1 · 西影路上的金熊记忆（466 号北入口） · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914741
  AND MD5(COALESCE(story_text, '')) = '751f9efe9ebd3f487ac64222eff27200'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '72fba3b90173d7be5c4ffeac7a17c593' AND MD5(COALESCE(hint1, '')) = '7e85da717ad954127937f3b35a999471' AND MD5(COALESCE(hint2, '')) = '54da17916e2efce31e06e3cc7b7adeb7' AND MD5(COALESCE(question_name, '')) = '975884c7b78aca7077261b04523ddfcc');

-- 9914742 乐队重聚 2 · 贴在排练墙上的张楚（红砖前院） · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914742
  AND MD5(COALESCE(story_text, '')) = 'ce49adafdf381f8f2bdea531513473f1'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'e9d6218e543cb55674bc6c4002cd3917' AND MD5(COALESCE(hint1, '')) = '0adfe4835bf5be497d154e5355a59ca9' AND MD5(COALESCE(hint2, '')) = '79b5335451c13a134f71a99fef52d51a' AND MD5(COALESCE(question_name, '')) = '617f814c4cb4db5807362ee55994360e');

-- 9914743 乐队重聚 3 · 水塔下的《赤裸裸》（旧水塔北侧） · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914743
  AND MD5(COALESCE(story_text, '')) = '795943fb3c17431cb6e7d842852e82ac'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'f1a5ef9ce99f1c64363074b3b8c36d8f' AND MD5(COALESCE(hint1, '')) = '2eef191c953c3db598c1fa389858cf38' AND MD5(COALESCE(hint2, '')) = '5228c3962df23b621225828dfeb1e6ee' AND MD5(COALESCE(question_name, '')) = '17f74180dd417a63195fc5309307a1e2');

-- 9914745 乐队重聚 5 · 大烟囱下的《蓝莲花》（旧烟囱北侧） · L02 重写的站:只标答案来源;C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9914745
  AND MD5(COALESCE(story_text, '')) = 'ff0edf218109eb7242d3b5a7a84038c8'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'e8539a28471c3013ce5219fe209bd5ef' AND MD5(COALESCE(hint1, '')) = '4c1ec2e4b12d58dd05b502b9d1d192d9' AND MD5(COALESCE(hint2, '')) = '15a8c9ef49b7efea3f652e5d1c3aac19' AND MD5(COALESCE(question_name, '')) = '52f0fdafdad9341cd1fd6f74bd834e50');

-- 9914746 乐队重聚 6 · 烟囱中庭的西影胶片（旧烟囱南侧中庭） · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914746
  AND MD5(COALESCE(story_text, '')) = '007cc2aace45a2e29f86d514d93cd657'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'b6542610ea971b6d6696e769ca19ed27' AND MD5(COALESCE(hint1, '')) = '7c64dd536803c615a9f83559a9cd399a' AND MD5(COALESCE(hint2, '')) = '20c42d51214e9ed8c004a0ce629ec9b6' AND MD5(COALESCE(question_name, '')) = '269b343e47385a549dcdb5e59bcf6e24');

-- 9914747 乐队重聚 7 · 双塔广场的陕西方言暗号（双塔广场西侧） · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914747
  AND MD5(COALESCE(story_text, '')) = '0fa4f5cb2412b74b7d242451b4d17795'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '2e8ffa76a71ae3e24622354e454e645d' AND MD5(COALESCE(hint1, '')) = '37e74098609004b145439e15a3356b1d' AND MD5(COALESCE(hint2, '')) = '9c65807420b9f8c83915e4f07e3c94ca' AND MD5(COALESCE(question_name, '')) = '38416175591a0d628b312a73c55a789c');

-- 9914842 毕业清仓 2 · 穿西装戴斗笠的嘉庚骑楼 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914842
  AND MD5(COALESCE(story_text, '')) = '9615ce60e42e6f9b12d76c7f74711364'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'cc9a2626fabe3f9477a020c854b7f6e1' AND MD5(COALESCE(hint1, '')) = 'd4dd02a03dea45b100fbbdcee5e69be1' AND MD5(COALESCE(hint2, '')) = '309d264c3e376eabb86b1ce29e22cd31' AND MD5(COALESCE(question_name, '')) = '5c5a1822e8b68073b8fcb701e6679f0d');

-- 9914843 毕业清仓 3 · 石鼓路美食街的毕业执念 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914843
  AND MD5(COALESCE(story_text, '')) = 'cff2c5367f6f71e7e767c0d25c368cf0'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'ba3cb557cc81b9806c273f631db2a1e2' AND MD5(COALESCE(hint1, '')) = 'a01c175095702daea43a62696eccfab6' AND MD5(COALESCE(hint2, '')) = '02abb5b7fb5f19f817e0976f461ae752' AND MD5(COALESCE(question_name, '')) = '566c8ad248bc50368af1355d845a94c4');

-- 9914844 毕业清仓 4 · 为什么叫「集美学村」 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914844
  AND MD5(COALESCE(story_text, '')) = '14ff860a5816e93fe3d73973f5a2c8bc'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'a1ed3781c9c96b3540a34a0a0c6de6de' AND MD5(COALESCE(hint1, '')) = '1ba82ad5a4f46a3295d0ce5fcaaa0d72' AND MD5(COALESCE(hint2, '')) = '7157e289a8b7d37fde01ebf5eb473144' AND MD5(COALESCE(question_name, '')) = 'c985672170acb1eaf66b9558f9592890');

-- 9914845 毕业清仓 5 · 龙舟池畔的三个戏精买家 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914845
  AND MD5(COALESCE(story_text, '')) = '15bea1457d41ef65245aeb573573af68'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '157c0e499fb109c182a529a025a9d71d' AND MD5(COALESCE(hint1, '')) = '3217fd83132159f612981e85108ed842' AND MD5(COALESCE(hint2, '')) = '2fed5d0707194f77eff971e152d983dc' AND MD5(COALESCE(question_name, '')) = '1695ebf1105f6191402891e32518a967');

-- 9914847 毕业清仓 7 · 南薰楼前揭晓 W03 真身 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9914847
  AND MD5(COALESCE(story_text, '')) = 'a53bf84bbf9b231c55a7a55ed27b982e'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '7b56e8ccfdc6fbd848bc0ac95e91dcf4' AND MD5(COALESCE(hint1, '')) = 'd35da903ea30321f3d1bce50bfb6cee6' AND MD5(COALESCE(hint2, '')) = '0e9005d0bd5bd0ceabaed62c684ac54e' AND MD5(COALESCE(question_name, '')) = 'b00f4b17de255776a8a8d3a7ba0cd011');

-- 9915142 末日寒冬 04 流动展示长廊终端 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9915142
  AND MD5(COALESCE(story_text, '')) = 'ded55d37d703191e77760fead82e51c4'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '1659d2c29c57d9cd3a50f3363d9d3eb9' AND MD5(COALESCE(hint1, '')) = 'b4581f52bbd883a11891283f37010dba' AND MD5(COALESCE(hint2, '')) = 'f6e82ae841662c8cadfa9bcf2d120cad' AND MD5(COALESCE(question_name, '')) = '194bb3b71e9f7540223a1d80e0cbf8d3');

-- 9915144 末日寒冬 06 石门二路维修站 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9915144
  AND MD5(COALESCE(story_text, '')) = '14b8178f4269d1d62e08e77d3d214e14'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = 'b92175c5935267caf8162587cb15967d' AND MD5(COALESCE(hint1, '')) = '4aa4ec2d80e92920a3b1352576134153' AND MD5(COALESCE(hint2, '')) = '27f1e97e8b1487d79e58dfc2b8b88635' AND MD5(COALESCE(question_name, '')) = 'd82c948f8c665e6141d00e916cfae07d');

-- 9915147 末日寒冬 09 东侧物资回收点 · L02 重写的站:只标答案来源;C answerSource=onsite
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'onsite'), update_time = NOW()
WHERE id = 9915147
  AND MD5(COALESCE(story_text, '')) = 'd5a5b54078a9232f67e79f3cbe6a0958'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '1876dd698237499d96ba806832dd20cb' AND MD5(COALESCE(hint1, '')) = 'b84a209f39190aeec565a9201c16ddee' AND MD5(COALESCE(hint2, '')) = 'c6ceda3fdfc63937ff6ca71326dd0798' AND MD5(COALESCE(question_name, '')) = '0865728e9c3bc5b19e5de53adcdbbcb5');

-- 9915153 末日寒冬 13 东廊物资整备台 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9915153
  AND MD5(COALESCE(story_text, '')) = '418d8bc51658d4fd29e3532cc181b612'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '218bd3aa1ed2be8232131038ea1723a9' AND MD5(COALESCE(hint1, '')) = 'e8f93e9818bdb25ed181a4eecf7ba301' AND MD5(COALESCE(hint2, '')) = 'bb619623c0032c7d318aebc121cc8975' AND MD5(COALESCE(question_name, '')) = '5eef05223b9deed66066099e2dcbdd72');

-- 9915154 末日寒冬 14 石门二路电子校验箱 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9915154
  AND MD5(COALESCE(story_text, '')) = 'cd74ecae236849694524387a9059919d'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '7fb4b649c6ceb39eb0c0dc1f7c1c0e54' AND MD5(COALESCE(hint1, '')) = '1637ad531c80813cc3df6b7270ca1088' AND MD5(COALESCE(hint2, '')) = '65acea1b6005f164c908e60d34acfa28' AND MD5(COALESCE(question_name, '')) = '79b7a2d9adcc8d34cdb47fe4af2cc635');

-- 9915157 末日寒冬 17 终局·方舟留守台 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9915157
  AND MD5(COALESCE(story_text, '')) = '7b26e111348a0075609e32d7b1e0bf34'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '004f5685cc8cc00d576686fcb5e0f1e9' AND MD5(COALESCE(hint1, '')) = '4cf5a7be08d8981af594140f8c838890' AND MD5(COALESCE(hint2, '')) = 'ebed401d7ad3082a43d55cb91823570a' AND MD5(COALESCE(question_name, '')) = '57798738d778bea85bd145e49db19e89');

-- 9915158 末日寒冬 18 终局·主网停机台 · L02 重写的站:只标答案来源;C answerSource=story
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.answerSource', 'story'), update_time = NOW()
WHERE id = 9915158
  AND MD5(COALESCE(story_text, '')) = '82a89bc3756a1cebe0f98e87475865ed'
  AND JSON_EXTRACT(advanced_config_json, '$.answerSource') IS NULL
  AND (MD5(COALESCE(answer_reveal, '')) = '22087bb13b02085b129f3c51e5448327' AND MD5(COALESCE(hint1, '')) = '20ecbc8dffea694984d4c28b7e8930ee' AND MD5(COALESCE(hint2, '')) = 'e0f88b8c4b7f8d2c8ba7fb5206949058' AND MD5(COALESCE(question_name, '')) = 'cc5f1ccccc3e4e3ace449c8d75407d3c');

COMMIT;

-- 复核(只读):
SELECT id, title, update_time, JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.answerSource')) AS answer_source
FROM cms_member_template WHERE id IN (9913041, 9913042, 9913043, 9913044, 9913047, 9913048, 9913050, 9913122, 9913124, 9913125, 9913126, 9913127, 9913128, 9913221, 9913223, 9913224, 9913226, 9913227, 9913228, 9913229, 9913341, 9913342, 9913343, 9913344, 9913345, 9913346, 9913347, 9913348, 9913349, 9913350, 9913351, 9913441, 9913442, 9913443, 9913444, 9913446, 9913447, 9913448, 9913449, 9913450, 9913541, 9913542, 9913543, 9913544, 9913545, 9913546, 9913547, 9913641, 9913642, 9913643, 9913644, 9913645, 9913647, 9913742, 9913744, 9913745, 9913746, 9913843, 9913844, 9913845, 9913847, 9913848, 9913850, 9913941, 9913942, 9913944, 9913945, 9913946, 9913947, 9913948, 9913949, 9913951, 9914041, 9914043, 9914044, 9914045, 9914046, 9914047, 9914048, 9914049, 9914050, 9914051, 9914141, 9914142, 9914143, 9914144, 9914146, 9914147, 9914148, 9914149, 9914241, 9914243, 9914244, 9914245, 9914246, 9914247, 9914341, 9914342, 9914344, 9914345, 9914346, 9914347, 9914441, 9914442, 9914443, 9914445, 9914446, 9914447, 9914543, 9914544, 9914545, 9914546, 9914642, 9914643, 9914644, 9914645, 9914646, 9914647, 9914648, 9914741, 9914742, 9914743, 9914745, 9914746, 9914747, 9914842, 9914843, 9914844, 9914845, 9914847, 9915142, 9915144, 9915147, 9915153, 9915154, 9915157, 9915158);
