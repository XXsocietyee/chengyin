# 圣诞寻树 · 2026 新增城市路线（小红书确认）— lane xmasroutes

分支 `proto/xmasroutes-1208`（从 `origin/proto/xmas-1208` 切出）。数据源：`docs/handoff/proto-parity-1208/xhs-posts-2026.json`（169 条 2026-11/12 笔记）。
每棵树至少由 1 条笔记点名确认（`xhs_notes`）；照片 = 该树最清楚的单题笔记的 `photo.file`；只在合集/路线笔记里被点名、没有单题笔记的树不配图（图鉴显示毛衣底），避免把别的树的图挂上去。

## 结果

| 城市 | 路线 | 主题 id | 树 | 拍照站 | km / 分钟 | 状态 |
|---|---|---|---|---|---|---|
| 广州 | 天河路到珠江新城 · 声音树到天德树（`gz-c`） | 9921101 | 5 | 4 | 3.5 / 70 | 已有路线，扩到 5 棵 |
| 青岛 | 银鱼巷到琴屿路 · 树塔到考拉树（`qd-d`） | 9921301 | 5 | 4 | 2.6 / 52 | 新路线，城市放开 |
| 天津 | 五大道到泰安道 · 小店树到格纹树（`tj-d`） | 9921401 | 7 | 5 | 2.4 / 48 | 新路线，城市放开 |
| 西安 | 海德小镇到老城根 · 巨树到落雪广场（`xa-d`） | 9921501 | 5 | 4 | 1.6 / 34 | 新路线，城市放开 |
| 哈尔滨 | — | — | — | — | — | **仍隐藏**：见下文「没做成的」 |

主题 id 沿用 `9920001 + 100·k`：原 13 条路线的 id 不变（广州 `gz-c` 仍是 9921101），新路线排在最后（青岛 9921301、天津 9921401、西安 9921501）。SQL：`sql/draft_20261207_xmas_tree_hunt_31_topics.sql`（草稿，未执行），¥9.9，一条路线一个官方主题。

坐标：`trees.json` 存 WGS-84（生成器转 GCJ-02），下表给的是 **GCJ-02**（5 位小数）。本会话的网络拦了 Nominatim / OSRM / Overpass，**没有做地理编码**：标「估计」的点是按 `trees.json` 原有锚点和笔记里的街道推出来的，误差可能有一两百米，上线前必须在高德逐点取点；步行折线也只是起点→各站的直线连点（`paths.json`），不是导航线。

## 广州 · 天河路到珠江新城 · 声音树到天德树（`gz-c`）

起点：太古汇西门（地铁3号线石牌桥站）。3.5 km，约 70 分钟。建议：16:00 出发，天德广场 16:00 已亮灯。

| # | 树 | 场所 | 类型 | GCJ-02 | 坐标来源 | 级别 | 免费 | 小红书笔记 | 照片 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 太古汇 · 6米声林星愿树 | 太古汇西门外 | landmark | 113.33255, 23.13433 | trees.json 原坐标（gz-taikoohui，同一场所） | venue | 免费 | https://www.xiaohongshu.com/explore/6b1772f3000000000e002977<br>https://www.xiaohongshu.com/explore/6b17ac05000000001600abb1 | `xhs/6b1772f3000000000e002977-0.jpg` |
| 2 | 广州柏悦 · 和广州塔同框的树 📷 | 广州柏悦酒店 | hotel | 113.32591, 23.11620 | 估计：按 trees.json 锚点 gz-tiande 和笔记里的街道推位，未经地图取点，上线前须高德取点 | venue | 免费 | https://www.xiaohongshu.com/explore/6b157ccd000000001100e17d<br>https://www.xiaohongshu.com/explore/6b17ac05000000001600abb1 | `xhs/6b157ccd000000001100e17d-2.jpg` |
| 3 | igc 天汇广场 · 商场圣诞树 📷 | igc 天汇广场 | mall | 113.33243, 23.11641 | 估计：按 trees.json 锚点 gz-tiande 和笔记里的街道推位，未经地图取点，上线前须高德取点 | venue | 免费 | https://www.xiaohongshu.com/explore/6b17ac05000000001600abb1 | — |
| 4 | 广州康莱德 · 酒店圣诞树 📷 | 广州康莱德酒店 | hotel | 113.33183, 23.11671 | 估计：按 trees.json 锚点 gz-tiande 和笔记里的街道推位，未经地图取点，上线前须高德取点 | venue | 免费 | https://www.xiaohongshu.com/explore/6b17ac05000000001600abb1 | — |
| 5 | 天德广场 · 九紫天德树 📷 | 天德广场户外 | landmark | 113.33280, 23.11425 | trees.json 原坐标（gz-tiande，同一场所） | venue | 免费 | https://www.xiaohongshu.com/explore/6b142935000000000a03ebfa<br>https://www.xiaohongshu.com/explore/6b17ac05000000001600abb1 | `xhs/6b142935000000000a03ebfa-2.jpg` |

📷 = 拍照站（5 个照片段落 + 最后一棵树），其余是路过站。「路线外」的树只上地图和图鉴，收费的标了「（收费）」。

## 青岛 · 银鱼巷到琴屿路 · 树塔到考拉树（`qd-d`）

起点：银鱼巷南巷口（地铁1号线中山路站D口）。2.6 km，约 52 分钟。建议：15:30 出发，16:30 后琴屿路蓝调亮灯。

| # | 树 | 场所 | 类型 | GCJ-02 | 坐标来源 | 级别 | 免费 | 小红书笔记 | 照片 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 银鱼巷 · 巷口巨型树塔 | 银鱼巷南巷口 | street | 120.31443, 36.06717 | trees.json 原坐标（qd-yinyu，同一场所） | venue | 免费 | https://www.xiaohongshu.com/explore/6b14d237000000002a007202<br>https://www.xiaohongshu.com/explore/6b167685000000001b02ae2e<br>https://www.xiaohongshu.com/explore/6b137847000000001003ef01<br>https://www.xiaohongshu.com/explore/6b128413000000000a03ea68 | `xhs/6b14d237000000002a007202-0.jpg` |
| 2 | 银鱼巷 · 每家小店的树 📷 | 银鱼巷巷内小店 | shop | 120.31464, 36.06746 | 估计：按 trees.json 锚点 qd-yinyu 和笔记里的街道推位，未经地图取点，上线前须高德取点 | street | 免费 | https://www.xiaohongshu.com/explore/6b128413000000000a03ea68<br>https://www.xiaohongshu.com/explore/6b14d237000000002a007202 | — |
| 3 | 琴屿路 · 拐杖糖拱门紫球树 📷 | 琴屿路 | street | 120.33126, 36.05579 | 估计：按 trees.json 锚点 qd-jazz 和笔记里的街道推位，未经地图取点，上线前须高德取点 | street | 免费 | https://www.xiaohongshu.com/explore/6b129ee9000000001003f521 | — |
| 4 | ECHO · 红色邮筒树 📷 | 琴屿路 ECHO | shop | 120.33166, 36.05629 | 估计：按 trees.json 锚点 qd-jazz 和笔记里的街道推位，未经地图取点，上线前须高德取点 | shop | 免费 | https://www.xiaohongshu.com/explore/6b137847000000001003ef01 | — |
| 5 | Koala one Coffee · 考拉圣诞树 📷 | 琴屿路 Koala one Coffee | shop | 120.33186, 36.05639 | 估计：按 trees.json 锚点 qd-jazz 和笔记里的街道推位，未经地图取点，上线前须高德取点 | shop | 免费 | https://www.xiaohongshu.com/explore/6b129ee9000000001003f521<br>https://www.xiaohongshu.com/explore/6b167685000000001b02ae2e<br>https://www.xiaohongshu.com/explore/6b137847000000001003ef01 | `xhs/6b129ee9000000001003f521-2.jpg` |
| 路线外 | 青岛万象城 · 东南广场树林 | 青岛万象城1号门外东南广场 | market | 120.37863, 36.06647 | trees.json 原坐标（qd-mixc-park，同一场所） | venue | 免费 | https://www.xiaohongshu.com/explore/6b15962c000000000401cad0<br>https://www.xiaohongshu.com/explore/6b16d387000000000e002654<br>https://www.xiaohongshu.com/explore/6b16555e000000000401aae6<br>https://www.xiaohongshu.com/explore/6b14b5f4000000000d032827<br>https://www.xiaohongshu.com/explore/6b167685000000001b02ae2e<br>https://www.xiaohongshu.com/explore/6b137847000000001003ef01<br>https://www.xiaohongshu.com/explore/6b128413000000000a03ea68 | `xhs/6b15962c000000000401cad0-0.jpg` |
| 路线外 | 海天MALL · G层6米中庭树 | 海天MALL G层中庭 | mall | 120.36938, 36.05682 | trees.json 原坐标（qd-haitian-mall，同一场所） | venue | 免费 | https://www.xiaohongshu.com/explore/6b128496000000001300663d<br>https://www.xiaohongshu.com/explore/6b167685000000001b02ae2e | `xhs/6b128496000000001300663d-0.jpg` |
| 路线外 | 瑞吉酒店 · 59层紫色树 | 青岛瑞吉酒店59层空中大堂 | hotel | 120.36952, 36.05695 | 估计：按 trees.json 锚点 qd-haitian-mall 和笔记里的街道推位，未经地图取点，上线前须高德取点 | venue | 免费 | https://www.xiaohongshu.com/explore/6b167685000000001b02ae2e<br>https://www.xiaohongshu.com/explore/6b128413000000000a03ea68 | — |
| 路线外 | 冬日爵士小镇 · 海边旋转木马树（收费） | 奥帆中心海上剧场 | market | 120.39463, 36.05678 | 估计：按 trees.json 锚点 qd-mixc-park 和笔记里的街道推位，未经地图取点，上线前须高德取点 | venue | 收费 门票19.9元 | https://www.xiaohongshu.com/explore/6b167685000000001b02ae2e<br>https://www.xiaohongshu.com/explore/6b137847000000001003ef01<br>https://www.xiaohongshu.com/explore/6b128413000000000a03ea68 | — |
| 路线外 | 冬日小镇 · 旧领事馆院里的旋转木马树（收费） | 比利时领事馆旧址 + 遇见米兰 | market | 120.36231, 36.05264 | trees.json 原坐标（qd-wintertown，同一场所） | venue | 收费 门票12.9元 | https://www.xiaohongshu.com/explore/6b167685000000001b02ae2e<br>https://www.xiaohongshu.com/explore/6b137847000000001003ef01<br>https://www.xiaohongshu.com/explore/6b128413000000000a03ea68 | — |
| 路线外 | 太平角 Sòf · 二楼平台海边树 | 太平角 Sòf | shop | 120.36111, 36.05084 | trees.json 原坐标（qd-sof，同一场所） | venue | 免费 | https://www.xiaohongshu.com/explore/6b137847000000001003ef01 | — |

📷 = 拍照站（5 个照片段落 + 最后一棵树），其余是路过站。「路线外」的树只上地图和图鉴，收费的标了「（收费）」。

## 天津 · 五大道到泰安道 · 小店树到格纹树（`tj-d`）

起点：睦南道和尔泰餐厅（地铁8号线马场道站）。2.4 km，约 48 分钟。建议：14:00 出发慢慢逛，16:30 泰安道街角亮灯。

| # | 树 | 场所 | 类型 | GCJ-02 | 坐标来源 | 级别 | 免费 | 小红书笔记 | 照片 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 和尔泰餐厅 · 庭院发光树 | 和尔泰餐厅（睦南道） | shop | 117.20031, 39.10993 | 估计：按 trees.json 锚点 tj-minyuan 和笔记里的街道推位，未经地图取点，上线前须高德取点 | shop | 免费 | https://www.xiaohongshu.com/explore/6b10e62b0000000014018372<br>https://www.xiaohongshu.com/explore/6b16a5ff0000000028010765 | — |
| 2 | 棠礼的花园 · 蝴蝶结复古大树 | 棠礼的花园（睦南道） | shop | 117.20161, 39.10973 | 估计：按 trees.json 锚点 tj-minyuan 和笔记里的街道推位，未经地图取点，上线前须高德取点 | shop | 免费 | https://www.xiaohongshu.com/explore/6b10e62b0000000014018372<br>https://www.xiaohongshu.com/explore/6b16a5ff0000000028010765 | — |
| 3 | 睦南道104 · 咖啡馆门口的树 📷 | 104 CAFÉ&bar（睦南道104号） | shop | 117.20231, 39.10963 | 估计：按 trees.json 锚点 tj-minyuan 和笔记里的街道推位，未经地图取点，上线前须高德取点 | shop | 免费 | https://www.xiaohongshu.com/explore/6b10e62b0000000014018372<br>https://www.xiaohongshu.com/explore/6b177c17000000001003f01a<br>https://www.xiaohongshu.com/explore/6b118201000000000b0072a7<br>https://www.xiaohongshu.com/explore/6b16a5ff0000000028010765 | — |
| 4 | 布拉格餐厅 · 民园暖光树 📷 | 布拉格餐厅（民园广场西楼） | shop | 117.20499, 39.11235 | trees.json 原坐标（tj-minyuan，同为重庆道83号，同一场所） | venue | 免费 | https://www.xiaohongshu.com/explore/6b10e62b0000000014018372<br>https://www.xiaohongshu.com/explore/6b177c17000000001003f01a<br>https://www.xiaohongshu.com/explore/6b16a5ff0000000028010765 | — |
| 5 | 重庆道 · 小店门口的小树 📷 | 重庆道步行街 | street | 117.20680, 39.11502 | 估计：按 trees.json 锚点 tj-minyuan 和笔记里的街道推位，未经地图取点，上线前须高德取点 | street | 免费 | https://www.xiaohongshu.com/explore/6b177c17000000001003f01a<br>https://www.xiaohongshu.com/explore/6b118201000000000b0072a7<br>https://www.xiaohongshu.com/explore/6b1569cc000000000f02a135<br>https://www.xiaohongshu.com/explore/6b16a5ff0000000028010765 | — |
| 6 | 安里甘艺术中心 · 红砖老楼前的树 📷 | 安里甘艺术中心（泰安道） | landmark | 117.21080, 39.12162 | 估计：按 trees.json 锚点 tj-ritz 和笔记里的街道推位，未经地图取点，上线前须高德取点 | venue | 免费 | https://www.xiaohongshu.com/explore/6b177e620000000013006811<br>https://www.xiaohongshu.com/explore/6b16a5ff0000000028010765<br>https://www.xiaohongshu.com/explore/6b10e62b0000000014018372 | `xhs/6b177e620000000013006811-1.jpg` |
| 7 | 泰安道最美街角 · 12Stay 格纹树 📷 | 12Stay（泰安道街角） | shop | 117.21210, 39.12232 | 估计：按 trees.json 锚点 tj-ritz 和笔记里的街道推位，未经地图取点，上线前须高德取点 | shop | 免费 | https://www.xiaohongshu.com/explore/6b16aa1b0000000028020f3d<br>https://www.xiaohongshu.com/explore/6b177c17000000001003f01a<br>https://www.xiaohongshu.com/explore/6b118201000000000b0072a7<br>https://www.xiaohongshu.com/explore/6b1569cc000000000f02a135<br>https://www.xiaohongshu.com/explore/6b10e62b0000000014018372<br>https://www.xiaohongshu.com/explore/6b16a5ff0000000028010765 | `xhs/6b16aa1b0000000028020f3d-0.jpg` |
| 路线外 | 恒隆广场 · L1 中庭树 | 天津恒隆广场 L1 中庭 | mall | 117.20031, 39.12777 | trees.json 原坐标（tj-hanglung，同一场所） | venue | 免费 | https://www.xiaohongshu.com/explore/6b140b6f0000000028022851 | `xhs/6b140b6f0000000028022851-0.jpg` |
| 路线外 | 丽思卡尔顿 · 大堂超大圣诞树 | 天津丽思卡尔顿酒店大堂 | hotel | 117.21507, 39.12120 | trees.json 原坐标（tj-ritz，同一场所） | venue | 免费 | https://www.xiaohongshu.com/explore/6b16a5ff0000000028010765 | — |

📷 = 拍照站（5 个照片段落 + 最后一棵树），其余是路过站。「路线外」的树只上地图和图鉴，收费的标了「（收费）」。

## 西安 · 海德小镇到老城根 · 巨树到落雪广场（`xa-d`）

起点：海德小镇（地铁8号线光化门站A口）。1.6 km，约 34 分钟。建议：16:30 出发，17:30 后老城根逢半点飘雪。

| # | 树 | 场所 | 类型 | GCJ-02 | 坐标来源 | 级别 | 免费 | 小红书笔记 | 照片 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 海德小镇 · 十几米巨型树 | 海德小镇 | street | 108.90959, 34.27988 | 估计：按 trees.json 锚点 xa-gpark 和笔记里的街道推位，未经地图取点，上线前须高德取点 | venue | 免费 | https://www.xiaohongshu.com/explore/6b138103000000000d005df4 | `xhs/6b138103000000000d005df4-2.jpg` |
| 2 | 鸳鸯Bistro · 门口挂灯小树 📷 | 老城根G PARK 鸳鸯Bistro | shop | 108.91780, 34.28419 | 估计：按 trees.json 锚点 xa-gpark 和笔记里的街道推位，未经地图取点，上线前须高德取点 | shop | 免费 | https://www.xiaohongshu.com/explore/6b153a66000000000901a020 | `xhs/6b153a66000000000901a020-0.jpg` |
| 3 | 老城根 · 小店门口的树 📷 | 老城根G PARK 街区 | street | 108.91820, 34.28449 | 估计：按 trees.json 锚点 xa-gpark 和笔记里的街道推位，未经地图取点，上线前须高德取点 | street | 免费 | https://www.xiaohongshu.com/explore/6b153414000000000e0025e3<br>https://www.xiaohongshu.com/explore/6b1530970000000013004b4c<br>https://www.xiaohongshu.com/explore/6b14409d000000000d007d4e | `xhs/6b153414000000000e0025e3-0.jpg` |
| 4 | 下沉广场 · 白色蛋糕树 📷 | 老城根G PARK 下沉广场 | landmark | 108.91860, 34.28479 | 估计：按 trees.json 锚点 xa-gpark 和笔记里的街道推位，未经地图取点，上线前须高德取点 | venue | 免费 | https://www.xiaohongshu.com/explore/6b1530970000000013004b4c<br>https://www.xiaohongshu.com/explore/6b153414000000000e0025e3 | `xhs/6b1530970000000013004b4c-0.jpg` |
| 5 | 晶梦童话广场 · 覆雪圣诞树 📷 | 老城根G PARK 晶梦童话广场 | landmark | 108.91910, 34.28519 | trees.json 原坐标（xa-gpark，同一场所），向广场微调 | venue | 免费 | https://www.xiaohongshu.com/explore/6b14409d000000000d007d4e<br>https://www.xiaohongshu.com/explore/6b13746c000000002903d347<br>https://www.xiaohongshu.com/explore/6b16b20d000000002a006368 | `xhs/6b14409d000000000d007d4e-0.jpg` |

📷 = 拍照站（5 个照片段落 + 最后一棵树），其余是路过站。「路线外」的树只上地图和图鉴，收费的标了「（收费）」。

## 首发 6 城：换成 2026 照片

只换了有**单题笔记**、能确认照片就是这棵树的路线站：

| 树 | 原图 | 新照片 | 笔记 |
|---|---|---|---|
| 皇后像广场 · 22米冬日小镇巨树 | Wikimedia Commons | `xhs/6b0ee831000000002803958e-0.jpg` | https://www.xiaohongshu.com/explore/6b0ee831000000002803958e |
| 大馆 · 检阅广场12米树 | Wikimedia Commons | `xhs/6b167e9b000000000c00d20d-0.jpg` | https://www.xiaohongshu.com/explore/6b167e9b000000000c00d20d |
| 西九艺术公园 · 维港边12米树 | Wikimedia Commons | `xhs/6b1524b5000000000f032423-0.jpg` | https://www.xiaohongshu.com/explore/6b1524b5000000000f032423 |
| 海港城 · 8米白色走入式树 | Wikimedia Commons | `xhs/6b140a74000000000d032ecd-0.jpg` | https://www.xiaohongshu.com/explore/6b140a74000000000d032ecd |
| 巴黎人 · 17米倒挂缎结树 | Wikimedia Commons | `xhs/6b16e077000000000402454f-0.jpg` | https://www.xiaohongshu.com/explore/6b16e077000000000402454f |

没换的：大仟里（深圳）、环贸ICD / SM广场（成都）、北京三条路线站、上海三站、澳门其余站——笔记里没有它们的单题帖（只有合集里一句话），或者合集的封面看不出是哪棵树。天德广场（广州）已在 `gz-c` 里补图。没有加第二条首发城路线：北京三里屯机电院有 7 家小店树（笔记 6b174e82、6b178ffc），但都在 300 米内，凑不成 1.5 km 的路线。

## 没做成的

- **哈尔滨**：笔记里能落到具体地点的 2026 树只有中华巴洛克的大列巴面包树（6b16b671、6b1688d0、6b0d5c72）。「中央大街旁的咖啡店树」（6b163f89）、SNare lab、叶子咖啡、阳房子礼物商店都没写店址；群力翠湖天地哈哈小馆在 10 km 外；6b16ed08 是临沂，6b0d6b10 看不出城市。凑不出 1.5–3 km、≥5 棵的线，保持 `hidden: true`，数据没动。
- **广州 `gz-c` 约 3.5 km**，比 1.5–3 km 长一点：太古汇到珠江新城这一段本来就有 2 km。珠江新城那一头（柏悦 → 天汇 → 康莱德 → 天德）只有 4 棵确认的树。
- 天津 `tj-d` 的睦南道三家、布拉格、重庆道小店，青岛的 ECHO / 银鱼巷小店，广州天汇 / 康莱德：笔记只在合集里点名，没有单题照片。
- 照片署名：笔记数据里没有发布者昵称，`author` / `photo_credit` 暂写 `小红书 @<nickname unknown> · <笔记链接>`（按 brief 的格式）。补上昵称后改 `trees.json` 的 `img.author` / `photo_credit`，重跑 `node scripts/xmas/build-xmas-topics.js`。
- 烘图（`assets/xfer-20261208/xmas/map/xmas-{gz,qd,tj,xa}-*`）按估计坐标烘的；高德取点后坐标变了要重烘：`node scripts/xmas/bake-xmas-maps.js --web <原型>/prototype/web --city <id>`。原型那边（`prototype/web/src/data/xmas/`）要同步同一份 `trees.json` / `paths.json`，照片放 `prototype/web/assets/xmas/xhs/`。

## 负责人要导出的照片（共 20 张）

按原名放到 `assets/xfer-20261207/xmas/img/xhs/`，上传到 OSS `upload/xfer-20261207/xmas/img/xhs/<同名>`（已写进 `docs/handoff/xfer-20261207-oss-manifest-xmas.json`）：

- `xhs/6b0ee831000000002803958e-0.jpg`
- `xhs/6b128496000000001300663d-0.jpg`
- `xhs/6b129ee9000000001003f521-2.jpg`
- `xhs/6b138103000000000d005df4-2.jpg`
- `xhs/6b140a74000000000d032ecd-0.jpg`
- `xhs/6b140b6f0000000028022851-0.jpg`
- `xhs/6b142935000000000a03ebfa-2.jpg`
- `xhs/6b14409d000000000d007d4e-0.jpg`
- `xhs/6b14d237000000002a007202-0.jpg`
- `xhs/6b1524b5000000000f032423-0.jpg`
- `xhs/6b1530970000000013004b4c-0.jpg`
- `xhs/6b153414000000000e0025e3-0.jpg`
- `xhs/6b153a66000000000901a020-0.jpg`
- `xhs/6b157ccd000000001100e17d-2.jpg`
- `xhs/6b15962c000000000401cad0-0.jpg`
- `xhs/6b167e9b000000000c00d20d-0.jpg`
- `xhs/6b16aa1b0000000028020f3d-0.jpg`
- `xhs/6b16e077000000000402454f-0.jpg`
- `xhs/6b1772f3000000000e002977-0.jpg`
- `xhs/6b177e620000000013006811-1.jpg`

## 验证

| 命令 | 结果 |
|---|---|
| `node scripts/xmas/build-xmas-topics.js --check` | 通过：16 条路线 · 76 站 · id 9920001–9923100 |
| 原型 `prototype/tools/audit_xmas.py`（同一份 trees/paths） | `10 cities (1 hidden) · 16 routes · 88 places · 0 problems · 0 warnings`（20 张小红书照片用空占位文件代替；不放占位时只报「image file missing」） |
| `node --test tests/unit/xmas-tree-hunt-topics.test.js tests/unit/xmas-route-picker.test.js tests/unit/xfer-xmas-20261207.test.js` | 28 通过 |
| `npm run lint`、`bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci` | 通过 |
| `npm run test:unit`（合入最新 proto/xmas-1208 后） | 19877：19876 通过、1 跳过、0 失败 |

改了的旧单测（城数 7→10、路线 13→16、隐藏城只剩哈尔滨；图片测试认 `img/xhs/` 且查本文件的导出清单），每处写了一行原因。`subpackageJourney/pages/xmas/xmas-picker.js` 的 `HIDDEN_PAGE` 只留哈尔滨。

