# 城瘾（Chengyin）2026-12-03/04 走查2、支付修复、审核合规与 20 套主题交接文档

> 本文档供跨电脑交接给下一位 AI 工程师直接接手。所有代码与 SQL 迁移均已合入 `XXsocietyee/chengyin` `master`，**不含任何密钥/密码**。

---

## 一、当前线上与代码库精确状态

- **GitHub 仓库**：`XXsocietyee/chengyin`（默认分支 `master`）
- **后端生产机**：`47.103.124.64`（`spring_chengyinhub-admin.service`，JAR `/www/wwwroot/bin/chengyinhub-admin.jar`）
  - 当前已部署代码基线：`ffacb359`（PR #42，微信支付公钥模式 `RSAPublicKeyConfig` + 新商户号 `1748149454` + 回调 `XssFilter` 排除 + 大小写无关请求头，**已在真机实付《一猫三主》`T20261204F1BE6D3B` 验签通过并返回 `HTTP 204` 入票夹**）。
- **微信小程序已上传版本**：**`v2.2.1208`**（AppID `wxdf8fd71ea3c614b4`，总包 `14.7 MB`，主包 `1.7 MB`，上传时通过 `chengyinhub-xcx/scripts/release-map-style.js --dir <copy> --require` 注入 4 套腾讯个性化地图样式 `black 2 / white 1 / paper 3 / 2077 4`）。
- **生产库 `chengyinhubdb` 已执行并独立回读验证的 SQL 迁移**（全部位于仓库 `sql/` 目录）：
  1. `sql/migration_20261203_zoucha2_20topics_chapters_jubensha.sql`：20 套官方主题 68 章标题与剧情导读（20 套独立文风、零感叹号）。
  2. `sql/migration_20261203_zoucha2_88covers_and_20topic_intros.sql`：20 张主题主封面 + 68 张独立章节图上传至阿里云 OSS `chengyin-oss`（`upload/zoucha2-20261203/topics/*.jpg` & `chapters/*.jpg`），在 `app_media_asset` 注册 88 条 `APPROVED` 记录并回写 `cms_topic` / `cms_topic_chapter` 及 20 套副标题。
  3. `sql/migration_20261203_zoucha2_bgm_and_9914621_landmark_photo.sql`：20 套官方主题配置真实爵士/电影原声循环 MP3（`upload/zoucha2-20261203/bgm/<tid>.mp3`，90s / ~1MB），并修复《一猫三主》第 1 站（`9914621/9914641`）拍照目标为固定建筑/路牌（不再拍活猫）。
  4. `sql/migration_20261203_zoucha2_genre_matched_gameplay.sql`：升级 4 套标杆主题（《乐队重聚》《替身》《一猫三主》《陌生同学》）共 10 站玩法，摆脱千篇一律的侦探解谜。
  5. `sql/migration_20261204_audio_quiz_example_9914245.sql` + `sql/migration_20261204_local_shanghai_audio_quiz_9914245.sql`：为上海《替身》第 5 站（`9914225/9914245`，番禺路老影院/上影厂街区）接入**上海在地**真实听歌猜老电影选择题——周璇《天涯歌女》（1937 上海《马路天使》，OSS `upload/zoucha2-20261203/quiz/shanghai-zhouxuan-9914245.mp3`），纠正了初版误用香港电影《花样年华》配乐的跨城脱节问题。
  6. `sql/migration_20261204_overhaul_part1_podcast_mysteries_a.sql` ~ `part4_comedy_culture_tour.sql`：**全量 20 套主题（123 章 / 193 站）受众分流、剧本打磨与在地玩法重构已全部执行并独立回读通过（`20/20` 主题、`193/193` 站全部含完整现场剧本、`0` 处残留 `estimate`/`hangman`、`8` 站真实在地听歌/听配乐猜名题）**。

---

## 二、本轮已解决的全部历史问题（PR #27–#48 汇总）

1. **微信支付闭环（PR #27–#32, #42）**
   - 切至新商户号 `1748149454` 与微信支付公钥模式（`RSAPublicKeyConfig`）。
   - 修复回调 `ValidationException`：`application.yml` `xss.excludes` 排除 `/api/registration/callback` 等回调防止 `XssHttpServletRequestWrapper` 改动 JSON 原文；`WechatPaymentSdkGateway.notification()` 大小写无关读取 `wechatpay-*` 头并透传 `signType`。
2. **微信提审「社交-陌生人/熟人交友」退回修复（PR #46）**
   - 审核员截图指向他人个人主页 `0 好友 | 1 关注 | 0 粉丝` 与 `发消息` 按钮。
   - 已从 `chengyinhub-xcx/subpackageMember/components/cy/profile/index.wxml` 删除 `发消息` 按钮和 `好友` 栏（仅留 `关注 | 粉丝`），并从 `chengyinhub-xcx/pages/roam/index.wxml` 删除 `打个招呼` 陌生人私聊入口，单测 `profile-merchant-about-contract.test.js` 已反转护栏（52/52 PASS）防止回潮。
3. **走查2 全套视觉与交互修复（PR #33–#40, #43–#45, #47）**
   - 20 套主题封面 + 68 张独立章节图全部换为真实策展摄影/馆藏艺术（原图在 `assets/covers/official-20-topics/` 与 `assets/covers/official-20-chapters/`）。
   - 主题详情页：封面延展至标题背后并压低渐变、剧情/路线 Tab 常驻顶部购买与分享栏、路线标点 4 套无描边自适应地图样式并支持点击直调微信地图导航、剧情扇形卡支持横滑、结算页按钮入流零重叠。
   - 玩法模板页（`pages/publish/template-intro/`）：修复浮动按钮被旋转气泡遮挡，气泡换为新封面。
   - 商家入驻页（`pages/merchant/apply/`）：整屏大图底、去顶部白线、返回箭头白色、主钮白底黑字。
   - 漫游护照（`pages/roam/`）：修复底部裁切，AI 配图换真实实景图；隐私弹窗紧凑结构化。
   - 票夹（`subpackageMember/signup/`）：删除右上角 `+` 号按钮。
   - 游玩页（`pages/play/`）：
     - 保留宇宙风格上下滑动由虚到实缩放浮入动效（`.st-line` / `.from-top`），滑动时清掉 `chapterGameAnchor` 防回弹；
     - 背包恢复为 `<cy-sheet>` 底部弹窗并优化空态；
     - 旁白默认关闭（`sound-prefs.js` `voiceOn: voice === true`）；
     - **彻底删除底部悬浮操作栏（`.play-dock`）**；右上角背包仅在 `themeBag.inventoryEnabled && (capacity > 0 || items.length > 0)` 时显示，线索册仅在 `themeBag.clues.length > 0` 时显示。

---

## 三、下一步给下一位 AI 的核心任务与产品方向（用户明确要求）

### 1. 铁律：必须与「所在城市与街区地理」强绑定（用户 2026-12-04 明确纠偏！）
- **绝不允许跨城乱套文化素材**：每一站的故事、音频、电影、音乐、冷知识都必须和**当前脚下这座城市及街区**发生真实关系：
  - **上海（11 套：`9913101 密信`、`9913501 铅字`、`9913601 七封信`、`9913801 蓝宝石`、`9914101 抢稿`、`9914201 替身`、`9914301 旧物罢工`、`9914401 陌生同学`、`9914501 冒牌货`、`9914601 一猫三主`、`9915101 末日寒冬`）** → 讲**大上海与海派街区**自己的故事：老上海影史（上影厂、明星/联华公司、《马路天使》《神女》《十字街头》）、海派金曲（周璇、阮玲玉/《葬心》、《繁花》）、石库门/法租界/外滩/苏州河/多伦路/思南路/武康路/永嘉路建筑史。**绝不在上海路线里放香港电影或外地歌曲当题目。**
  - **西安（1 套：`9914701 乐队重聚`）** → 只讲**西安摇滚（张楚、许巍、郑钧、黑撒等）与西影厂（西安电影制片厂，张艺谋《红高粱》、陈凯歌《黄土地》、周星驰《大话西游》等）**以及老钢厂/城墙/大雁塔周边真实地景。
  - **香港（1 套：`9913201 消失的她`）** → 讲**港片与中环/上环/半山/油尖旺**真实港式文化与配乐（王家卫、港乐、殖民地骑楼与半山扶梯）。
  - **天津（3 套：`9913301 迟到情书`、`9913401 震惊体`、`9913701 洋楼怪谈`）** → 讲**五大道/意风区/解放北路近代洋行、民国报业、海河与津门曲艺/近代名人旧居**。
  - **南京（1 套：`9913901 失忆之夜`）** → 讲**秦淮河/夫子庙/老门东/明城墙/颐和路民国建筑**。
  - **杭州（1 套：`9914001 爷爷的画`）** → 讲**西湖/吴山/清河坊/浙派书画与江南市井**。
  - **厦门（1 套：`9914801 毕业清仓`）** → 讲**厦大/沙坡尾/中山路嘉庚骑楼/闽南海洋文化与校园青春**。
  - **深圳（1 套：`9913001 夜巡`）** → 讲**大鹏所城明清海防史与岭南卫所地理**。

### 2. 按「目标受众画像 + 题材流派」重构剩余 16 套主题玩法（重点！）
用户核心反馈：
- **不要 20 套主题全做成同一套“侦探解谜做卷子”**（每套都塞真伪分栏、连线、排序、估面积）。
- **先看谁会玩这套主题**：
  - 刚来城市闲逛的人 / 情侣 / 朋友 → 游戏只是**逛街的润滑剂**，轻快、零压力、有趣味冷知识与建筑观察即可，不要烧脑；
  - 电影迷 / 改编自电影的路线 → 故事流像**完整的电影解说或豆瓣影评导游**，穿插经典电影情节问答、**听电影配乐/片段猜片名**；
  - 音乐迷（如西安《乐队重聚》） → **听歌前奏猜歌名**、中国摇滚史趣味选择题、西影厂电影史问答；
  - 硬核推理/悬案玩家 → 保留专业解谜，与**固定不变的建筑/门匾/年份/罗盘**强绑定，**写作风格借鉴真实悬案播客（口语化、有现场感和真实史料感）**。
- **严禁依赖不稳定现实元素**：绝不要求拍活体动物（猫/狗）、路人、或要求问店员/进店消费；只绑定固定建筑、路牌、碑铭、雕塑、朝向等长期不变的物理锚点。

### 3. 「听歌/听配乐 → 选歌名/片名」互动的实现模板（已原生支持，无需改前端）
`pages/play/utils/playkit-view.js` 的 `qa`（`mode: 'PICK'`）已原生支持 **`audioUrl`**（见上海在地活模板 `sql/migration_20261204_local_shanghai_audio_quiz_9914245.sql`，使用周璇《天涯歌女》）：
```json
{
  "qa": {
    "mode": "PICK",
    "title": "点击播放听这段前奏，它出自哪首歌/哪部电影？",
    "audioUrl": "https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/.../clip.mp3",
    "options": [
      { "id": "opt_1", "label": "选项A", "correct": true, "fb": "解析" },
      { "id": "opt_2", "label": "选项B", "correct": false, "fb": "提示" }
    ]
  }
}
```
同时在 `cms_member_template.question_audio` 写入同一 HTTPS 音频地址即可。

### 4. 待办清单
1. **已完成**：全部 20 套主题（123 章 / 193 站）均已按 5 类目标受众与写作流派完成剧本打磨与玩法重构（真实悬案播客流 8 套 / 电影解说导游流 1 套 / 音乐摇滚回忆录流 1 套 / 情侣与闲逛轻松漫游流 5 套 / 轻喜剧文化导览流 5 套），并落地 8 站真实在地音频猜歌/猜影史题（上海周璇《天涯歌女》《四季歌》、上海《阮玲玉·葬心》、上海《繁花》、香港《花样年华》、南京《金陵十三钗·秦淮景》）。后续若拿到西安摇滚正版音频片段，可直接按同模板补给西安 `9914701 乐队重聚`。
2. **BGM 商用版权核查**：当前 `upload/zoucha2-20261203/bgm/*.mp3` 为内测体验版使用的经典爵士/电影原声，正式公开商业推广前需替换为具备商用授权的音乐。
3. **微信提审与真机确认**：在微信公众平台将 `v2.2.1208` 提审（已修复陌生人私聊退回项），并在真机确认个性化暗色/纸质/2077 地图渲染。
4. **可选交互确认**：用户曾提到“游戏内弹窗应该是中心弹窗”，如用户确认背包也需要从 `<cy-sheet>` 改为 `.lk-popwrap` 居中弹窗，可直接在 `pages/play/theme-backpack.wxml` 切换。

---

## 四、仓库内关键游戏设计资料索引

- 设计规则入口：`docs/game-design-skill-draft/SKILL-DRAFT.md`
- 场景格式与自检清单：`docs/game-design-skill-draft/references/scene-contract.md`、`review-checklist.md`
- **20 套官方主题完整数据快照（含全部 123 章剧本 + 193 站玩法配置）**：`docs/handoff/official-20-topics-snapshot.json`
- 20 套主题封面 & 68 张章节图源码：`assets/covers/official-20-topics/`、`assets/covers/official-20-chapters/`
- 前端 20 套主题文案映射：`chengyinhub-xcx/pages/topic/utils/topic-story-copy.js`
- 前端 20 套风格化封面映射：`chengyinhub-xcx/pages/topic/utils/topic-stylized-covers.js`
- 玩法渲染器（支持 `photoCheck / compass / estimate / match / classify / sort / hangman / branch / qa(含 audioUrl)`）：`chengyinhub-xcx/pages/play/utils/playkit-view.js`
