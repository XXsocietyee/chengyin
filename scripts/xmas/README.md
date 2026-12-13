# 圣诞寻树 · 数据与烘图

三个脚本，全部离线跑，不连任何库：

| 脚本 | 做什么 |
|---|---|
| `build-xmas-topics.js` | 读 `assets/xfer-20261207/xmas/data/*.json`，生成草稿 SQL、小程序数据、图鉴数据、图片来源、OSS 清单 |
| `bake-xmas-maps.js` | 用无头浏览器打开 HTML 原型，把每座城「全城 + 每条路线」的底图和镜头烘出来 |
| `build-xmas-markers.py` | 旧的腾讯地图标记图，城市页已不用 |

## 数据在哪

`assets/xfer-20261207/xmas/data/`（和原型 `prototype/web/src/data/xmas/` 同一份）：

- `trees.json`：城市、树、路线
- `paths.json`：每条路线的步行折线（WGS-84），键是路线 id
- `story.json`：故事正文，所有城市共用

## 加一棵树

1. 在 `trees.json` 对应城市的 `trees` 里加一项。必填：

   | 字段 | 说明 |
   |---|---|
   | `id` | `<城市id>-<名字>`，全局唯一，例如 `xa-mixc` |
   | `name` | `地点 · 这棵树`，` · ` 前面那段是地图和图鉴上显示的短名 |
   | `lng` `lat` | WGS-84。内地城市生成时自动转 GCJ-02，港澳不转 |
   | `addr` | 地址，路线说明里取前 20 个字 |
   | `kind` | `landmark` `mall` `hotel` `market` `street` `shop`。店门口的小树写 `shop`：地图上树小一号，图鉴里标「小店」 |
   | `free` | `false` = 需购票，同时写 `fee` |
   | `season` | `"2026"`。不是 2026 开头会标「往年信息」 |
   | `sources` | 至少一条来源链接 |

   选填：`say`（现场一句，点地图上的树时提示）、`style`、`photo` + `photo_time`（最佳机位）、`eat`（顺路暖一暖，数组）、`lights`、`height_m`、`dates`、`venue`。

2. 有照片：放进 `assets/xfer-20261207/xmas/img/<id>.jpg`，并在这棵树上写

   ```json
   "img": { "file": "img/<id>.jpg", "kind": "venue", "author": "…", "license": "…", "src": "https://…" }
   ```

   没写 `author` / `license` / `src` 的图不要放。没有照片的树，图鉴里显示毛衣底。

   小红书照片写 `"file": "xhs/<笔记id>-<k>.jpg"`（`src` = 笔记链接，另写 `photo_credit`），图不进仓库：放到 `assets/xfer-20261207/xmas/img/xhs/`，OSS key 是 `upload/xfer-20261207/xmas/img/xhs/<同名>`，生成器照此写 SQL、图鉴和清单。

3. 要让这棵树进路线：把它的 `id` 加进该路线的 `stops`（按走的顺序），并更新 `paths.json` 里这条路线的折线和路线的 `km` / `mins`。只加进 `trees` 不进路线的树，仍会出现在地图和图鉴里。

4. 重新生成：

   ```bash
   node scripts/xmas/build-xmas-topics.js
   ```

   文字规则（无宗教词、讲述人不自称、万斯 / 外甥 / 书记员）由单测检查：

   ```bash
   cd chengyinhub-xcx && node --test tests/unit/xmas-tree-hunt-topics.test.js tests/unit/xmas-route-picker.test.js tests/unit/xfer-xmas-20261207.test.js
   ```

5. 路线变了（加了站、改了折线、加了路线）就重烘这座城的地图：

   ```bash
   git worktree add /tmp/proto origin/design/prototype-web   # 原型要先同步同一份 trees.json / paths.json
   node scripts/xmas/bake-xmas-maps.js --web /tmp/proto/prototype/web --city <城市id>
   ```

   只加了一棵不在路线上的树不用重烘：树是按经纬度投到底图上的。

## 放开一座隐藏的城

哈尔滨在 `trees.json` 里带 `"hidden": true`，生成器整座跳过（西安、天津、青岛 2026-12-08 已按小红书笔记放开，见 `docs/handoff/proto-parity-1208/XMAS-ROUTES-2026.md`）。放开时：

1. 补够树和至少一条路线（首尾都是免费的大树），删掉这座城的 `"hidden": true`。
2. 城市封面在 `bgs[0]`，图放 `assets/xfer-20261207/xmas/img/`。
3. 原型那边需要有这座城的矢量底图（`prototype/web/assets/vmap/xmas-<id>.js`，11 座城都已有）。
4. 跑上面「加一棵树」的第 4、5 步。主题 id 按可见路线在文件里的顺序编号（`9920001 + 100 × k`），所以**放开一座排在中间的城（哈尔滨排在北京前面），或给前面的城加一条路线，会让它后面所有路线的主题 id 顺移**。草稿 SQL 已经导入过库的话，先把要放开的城挪到 `cities` 数组最后、新路线加在最后一座城之后，再生成。
5. `chengyinhub-xcx/subpackageJourney/pages/xmas/xmas-picker.js` 的 `HIDDEN_PAGE` 只是兜旧链接的名单，放开后可以把这座城从里面删掉（不删也不影响，它只在数据里找不到这座城时生效）。

## 生成物（勿手改）

| 文件 | 内容 |
|---|---|
| `sql/draft_20261207_xmas_tree_hunt_31_topics.sql` | 每条路线一个官方主题（草稿，未执行） |
| `chengyinhub-xcx/subpackageJourney/data/xmas-tree-hunt.js` | 城市 → 路线选择数据，含整座城的树 |
| `chengyinhub-xcx/subpackageJourney/pages/xmas/xmas-book.js` | 每棵树 `[全名, 图片名, 需购票, 小店, 现场一句]` |
| `chengyinhub-xcx/pages/play/utils/xmas-topics.js` | 主题 id → 城市、路线、徽章、整城树数 |
| `chengyinhub-xcx/subpackageRoam/utils/xmas-entry.js` | 官方线路列表里的入口卡 |
| `assets/xfer-20261207/xmas/CREDITS.md` | 每张图的作者、许可、来源 |
| `docs/handoff/xfer-20261207-oss-manifest-xmas.json` | 照片：本地路径 → OSS key |
| `assets/xfer-20261208/xmas/map/*` + `docs/handoff/xfer-20261208-oss-manifest-xmas.json` | 烘图与镜头清单：本地路径 → OSS key |

`node scripts/xmas/build-xmas-topics.js --check` 在生成物过期时返回非 0。

## 上传

图片不进小程序包。两份清单里的文件传到 `chengyin-oss` 对应的 key 后，城市页的照片和地图才会出来；没传之前地图位置显示「地图加载失败，仍可直接选路线出发」，照片位置显示毛衣底。

## 幽灵提前（Lane B，2026-12-14）

`assets/xfer-20261207/xmas/data/ghosts.json` 的 `early: true` 打开；删掉这个文件或改成 `false`，生成物与之前逐字节相同。

- **选择挪到第二节末尾**：`choice.lines` 是选择前人人都读的一句（key `gc1…`），选择站节点块排在第二节最后。选择站**节点 id 仍是每条路线最后一个**（节点最后才建），树站 id 一个不变；`sort_id` / `unlock_after_node_id` / `chapter_id` 按块流里的走的顺序重排。
- **后半程按幽灵分开**：第三、四节开头（`open.3` / `open.4`）、选择之后每一站的前一句（`before[徽章名]`，没写用 `before.any`）和后一句（`after[徽章名]` / `after.any`），每句是带对象形 `when:{op:"HAS_TAG",value:"tag.xmas_future"|"tag.xmas_past"}` 的 `text` 块，key 为 `gf-…` / `gp-…`。服务端 `ChapterBlockReadSupport.projectForPlayer` 只下发本局有这个标签的句子，站后那句等这一站做完才下发。
- **原有块不动**：生成器不改任何原有块的 key 与正文（线上块挂着旁白配音）。第四节末尾原来那句「两个幽灵都在等着……你跟谁走？」原地保留，后面接所选幽灵的 `close` 一句。
- **选完不念结局**：分支终点那一步的 `title` / `body` 用所选幽灵的 `pick`，`outcomeLabel` 仍是结局名；结局仍由 `journey_story_json` 按标签决定。
- **上线**：已上线的行不能整列覆盖（配音只在生产库）。只读导出 `SELECT id, blocks FROM cms_topic_chapter WHERE id BETWEEN 9920001 AND 9923100` 成 JSON，跑 `node scripts/xmas/carry-voice.js --prod <导出.json> --out sql/draft_….sql`：配音按「同类型 + 同正文」、再按「同 key」搬到新块，搬不了就失败、不出 SQL；只出 `UPDATE`（章节块与站数、各站顺序、选择站文字与分支配置、主题介绍里那一句）。

给内容线（Lane A）的约定：新加的站 / 时刻只要有 `badge`，就可以在 `before` / `after` 里按徽章名写两个幽灵的句子；不写也会用 `any`。不要给原有块改 key，新句子用新 key；`g` 开头的 key 留给本文件。
