# 官方 20 套城市定向主题风格化封面清单（9913001–9915101）

所有封面均为 **1200×750（16:10）高清无文字游戏海报插画**（OSS 源文件位于本目录，小程序端内置 480×300 压缩版位于 `chengyinhub-xcx/pages/topic/images/covers/<id>.jpg`，总计 496.3KB）。

| 主题 ID | 主题名 | 题材与画风 | OSS 源文件 | 小程序本地图 |
|---|---|---|---|---|
| 9913001 | 夜巡 | 悬疑破案 · 深圳大鹏古城暗夜灯笼与古城墙水墨悬疑风 | `9913001-night-patrol.jpg` | `/pages/topic/images/covers/9913001.jpg` |
| 9913101 | 密信 | 报社谍战 · 1949上海外滩复古民国密电报纸与暗巷剪影风 | `9913101-secret-letter.jpg` | `/pages/topic/images/covers/9913101.jpg` |
| 9913201 | 消失的她 | 电影悬疑 · 香港中环电车与霓虹雨夜王家卫电影胶片风 | `9913201-vanished-her.jpg` | `/pages/topic/images/covers/9913201.jpg` |
| 9913301 | 迟到情书 | 怀旧书信 · 天津解放北路百年银行与泛黄火漆信封复古油画风 | `9913301-belated-love-letter.jpg` | `/pages/topic/images/covers/9913301.jpg` |
| 9913401 | 震惊体 | 都市轻喜剧 · 天津五大道复古幽默小报拼贴插画风 | `9913401-clickbait-tabloid.jpg` | `/pages/topic/images/covers/9913401.jpg` |
| 9913501 | 铅字 | 历史人文 · 上海商务印书馆复古金属活字印刷与暖光木格插画 | `9913501-lead-type.jpg` | `/pages/topic/images/covers/9913501.jpg` |
| 9913601 | 七封信 | 怀旧书信 · 上海邮政大楼与飘飞复古邮戳信笺温暖手绘海报 | `9913601-seven-letters.jpg` | `/pages/topic/images/covers/9913601.jpg` |
| 9913701 | 洋楼怪谈 | 悬疑志怪 · 天津意风区哥特复古洋楼与神秘烛光志怪插画 | `9913701-mansion-tales.jpg` | `/pages/topic/images/covers/9913701.jpg` |
| 9913801 | 蓝宝石 | 航海悬疑 · 上海外白渡桥月夜与璀璨蓝宝石星盘航海插画 | `9913801-sapphire.jpg` | `/pages/topic/images/covers/9913801.jpg` |
| 9913901 | 失忆之夜 | 悬疑推理 · 南京老门东秦淮河雾夜灯影古风推理海报 | `9913901-amnesia-night.jpg` | `/pages/topic/images/covers/9913901.jpg` |
| 9914001 | 爷爷的画 | 温情怀旧 · 杭州吴山河坊街温暖水彩速写本手绘插画风 | `9914001-grandpa-painting.jpg` | `/pages/topic/images/covers/9914001.jpg` |
| 9914101 | 抢稿 | 报社谍战 · 1931上海报社复古新闻印刷机与霓虹雨夜谍影 | `9914101-scoop-rush.jpg` | `/pages/topic/images/covers/9914101.jpg` |
| 9914201 | 替身 | 黑色电影 · 上海老电影院聚光灯与双面剪影黑色电影海报风 | `9914201-body-double.jpg` | `/pages/topic/images/covers/9914201.jpg` |
| 9914301 | 旧物罢工 | 都市奇幻 · 上海武夷路宫崎骏式温暖奇幻会动的旧收音机/台灯 | `9914301-objects-on-strike.jpg` | `/pages/topic/images/covers/9914301.jpg` |
| 9914401 | 陌生同学 | 青春物语 · 上海大学路日系青春动漫感梧桐傍晚校园街角插画 | `9914401-stranger-classmate.jpg` | `/pages/topic/images/covers/9914401.jpg` |
| 9914501 | 冒牌货 | 都市轻喜剧 · 上海静安咖啡馆摩登都市轻喜剧波普插画风 | `9914501-impostor.jpg` | `/pages/topic/images/covers/9914501.jpg` |
| 9914601 | 一猫三主 | 治愈绘本 · 上海永嘉路梧桐三花/橘猫蹲在老洋房窗台插画 | `9914601-one-cat-three-owners.jpg` | `/pages/topic/images/covers/9914601.jpg` |
| 9914701 | 乐队重聚 | 摇滚青春 · 西安红砖水塔与复古电吉他磁带独立摇滚海报风 | `9914701-band-reunion.jpg` | `/pages/topic/images/covers/9914701.jpg` |
| 9914801 | 毕业清仓 | 夏日青春 · 厦门海风骑楼与彩色二手纸箱黄胶带伞插画 | `9914801-graduation-clearance.jpg` | `/pages/topic/images/covers/9914801.jpg` |
| 9915101 | 末日寒冬 | 硬核末日 · 零下28°C冰封上海暴雪夜与红色传感器警报科幻海报 | `9915101-frozen-apocalypse.jpg` | `/pages/topic/images/covers/9915101.jpg` |

## 同步流程

1. 将本目录 20 张 1200×750 `.jpg` 上传至 OSS / 后端静态目录 `profile/upload/covers/official-20-topics/`。
2. 通过 `chengyin-db-migrate` 执行 `sql/draft_zoucha2_20topics_stylized_covers.sql` 中的只读预检，确认 20 条记录 ID 与现有 `img_url` 后，经人工确认执行事务更新。
3. 小程序端 `pages/topic/utils/topic-stylized-covers.js` 已内置本地映射，购买页首张头图立即可见定制海报（原有实景图保留在后续轮播位）。
