-- 12-12 圣诞颂歌改用业主朗读稿(宗教词保留、8 段圣诞树都是拍照点、6 张插画) · 主题 9920301 第 a 步:删掉本主题种子写的章节 / 模板 / 站点(runner 不允许在事务模式里 DELETE,故单独一步;紧接着跑同号 b1、b2)
DELETE FROM cms_topic_node WHERE topic_id = 9920301 AND create_by = 'seed_xmas_tree_hunt_20261207';
DELETE FROM cms_member_template WHERE id BETWEEN 9920341 AND 9920399 AND create_by = 'seed_xmas_tree_hunt_20261207';
DELETE FROM cms_topic_chapter WHERE topic_id = 9920301 AND create_by = 'seed_xmas_tree_hunt_20261207';
