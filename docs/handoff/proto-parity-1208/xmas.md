# proto-parity 1208 · XMAS 车道（圣诞寻树）

分支 `proto/xmas-1208`。原型来源：`origin/design/prototype-web` 的 `prototype/web/mp.html`（`xmasgame.js` / `xmasgame.css` / `xmas.js`）。
原型截图在无头 Chromium 里按 390×844 截的（`docs/handoff/proto-parity-1208/xmas/`）；这台机器没有苹方 / 思源宋体，字形和真机不同，版式和数值可信。
小程序这边**没有在微信开发者工具里跑过**（云端跑不了），下表「修了」都是按原型的渲染值 / 源码逐项改的代码，像素比对要本地做。

## 一、数据（PR #70）

| 项 | 结果 |
|---|---|
| 重放 #70 的两个数据提交（a9205ded、be1173db） | 干净 cherry-pick 到 master 之上（f02af295、049889af），无冲突 |
| 重新生成 | `node scripts/xmas/build-xmas-topics.js --check` 通过；13 条路线、53 站、主题 id 9920001–9921201 |
| 只出 7 座上线城 | 上海 / 香港 / 澳门 / 北京 / 深圳 / 广州 / 成都。西安 / 哈尔滨 / 天津 / 青岛不进客户端数据，旧链接进城市页会回到选城页 |
| 故事文字检查 | 原型 `tools/audit_xmas.py` 对同一份数据：`7 cities (4 hidden) · 13 routes · 60 places · story 42,310 chars · 0 problems · 0 warnings`；小程序单测里的同一套文字规则也通过 |
| 以后加树 / 放开城 | 写在 `scripts/xmas/README.md`：改 `assets/xfer-20261207/xmas/data/trees.json`（字段表在里面），`node scripts/xmas/build-xmas-topics.js` 重新生成 SQL，路线变了再跑 `bake-xmas-maps.js --city <id>` |

注意：主题 id 按可见路线的顺序编号。放开排在中间的城（哈尔滨在北京前面）或给前面的城加路线，会让后面路线的主题 id 顺移；草稿 SQL 导入过库之后要先把新城挪到数组最后（README 里写了）。

## 二、逐屏对照

| 状态 | 原型截图 | 差异 | 修复提交 | 还开着 |
|---|---|---|---|---|
| 选城 | `xmas/01-cities.jpg` | 卡片读数只数路线上的树（上海写 3 棵，原型 9 棵）；进页先播一段原型没有的十字绣毛衣开场 | b65882cb、7740a393 | — |
| 城市 · 路线列表 | `xmas/02-city-list.jpg`、`02b-city-sh.jpg` | 底图和镜头还是旧路线的（上海旧 4 条 → 现在 1 条）；地图只画路线上的树；图鉴读数分母不对；路线卡多了一层人工淡染 | b65882cb、b91f6825、7740a393 | 底图要等 OSS 上传（见第四节） |
| 城市 · 选中路线 | `xmas/03-city-detail.jpg`、`03b-city-sh-detail.jpg` | 3D 树不随缩放变大；点亮的树用了一个角标而不是名字后的 ✓；收费树丢了投影；起点字母钉在折线第一个点而不是路线起点；路线说明高度没有 400px 上限 | b91f6825、7740a393 | 路线上跑的那道光、整城慢慢转动没有做（见第三节） |
| 城市 · 点树 | — | 提示只有短名，原型是「全名 + 现场一句」 | b65882cb | — |
| 续玩条 / 重新开始 | `xmas/04-city-resume.jpg` | 没有差异（核对了文案、尺寸、颜色） | — | — |
| 图鉴 | `xmas/05-book.jpg` | 数据是手转的旧 11 城表，和 2026 的树对不上（澳门 3 棵、北京 1 棵、深圳 1 棵查不到）；现在由生成器产出，整城的树都在 | b65882cb | — |
| 路线说明事实（故事时长 / 歇脚 / 收费 / 往年 / 保暖） | `xmas/03-city-detail.jpg` | 没有差异 | — | 保暖那行只有哈尔滨 / 青岛有，两座城现在隐藏，看不到 |
| 选定路线 · 毛衣翻板 | `xmas/10-flip.jpg` | 小程序没有这一步（翻板被放在选城页，文案和按钮也不同）。现在在「选择这条路线」之后：−88° → 过头 8° → 放平 1100ms，「圣诞颂歌 / 城 · 路线 / 出发」，2.6s 或点一下翻走 520ms；毛衣按原型重画（9×8 细针 + 两条费尔岛花带 + 80 片雪） | 7740a393 | 翻走后进的是主题详情 / 购买页，不是直接进第一节（路线是付费主题） |
| 站卡 | `xmas/13-stopcard.jpg` | 地址上方多 2px；「怎么走」左右内距 6px → 16px | 40c5bb51 | — |
| 站卡 · 走完 · 坐下来听 | — | 原型是站卡上的金色小条，小程序是故事里多出来的一段「歇一歇」 | 66840eb9 | — |
| 更多（今天先到这儿） | `xmas/14-tools.jpg` | 小程序没有这几行。加了三行：今天先到这儿 / 下一棵树 / 本城图鉴 | 66840eb9 | 徽章、我的圣诞卡、换一条路线三行没加；原型这张底板只有圣诞的行，小程序仍带通用工具行 |
| 拍照站徽章提示 | `xmas/15-badge.jpg` | 小程序没有这个顶部提示条；现在拍完一站落下来 2.6s 并震动 | 见第三之二节 | 条上少一行离开的话 |
| 剪纸圣诞球 | `xmas/16-bauble.jpg` | 没有差异 | — | — |
| 花环 | `xmas/17-garland.jpg` | 彩球 74px → 88px；挂绳应为 0（原型渲染出来就是 0）；摆动 ±3°/0.6s → ±2°/0.7s，绕中心 | 40c5bb51 | — |
| 花环 → 圣诞卡 | — | 小程序是翻转，原型是淡出 420ms → 淡入 450ms | 40c5bb51 | — |
| 圣诞卡 | `xmas/18-card.jpg` | 金边出现时阴影没有过渡 | 40c5bb51 | 奖品一行小程序不写（`PRIZE = null`，业主未定奖品，卡上只有编号和领取码）；这是有意保留的差异 |
| 完成面板 | `xmas/19-done.jpg` | 图鉴一行写「已点亮 N」→「N / 总数」，点了去再走一条 → 现在打开本城图鉴 | 40c5bb51 | 图鉴是跳到城市页再弹出，不是盖在完成面板上 |
| 我的圣诞卡 | `xmas/20-mycards.jpg` | 原来是把完成面板的内容换掉；现在是压在上面的玻璃底板（小标题、领取码在右、「好的」，上滑 600ms） | 40c5bb51 | 只能从完成面板打开，「更多」里没有入口 |

## 三、还开着的

1. **地图和照片要先上传 OSS。** 新烘的 27 个文件（`docs/handoff/xfer-20261208-oss-manifest-xmas.json`）和补回来的 8 张树照片（`xfer-20261207-oss-manifest-xmas.json` 里新增的 bj-peninsula、bj-universal、cd-ifs、cd-raffles、sh-kerry、sh-pdkerry、sz-k11ecoast、sz-sbmixc）。没传之前城市页显示「地图加载失败，仍可直接选路线出发」，路线仍可选。
2. **烘图里的地名字体**是这台机器的文泉驿，不是原型在 Mac 上的苹方。要一致的话在本机跑一次 `bake-xmas-maps.js`。
3. **路线上跑的光、整城慢转**（原型地图是活的）没有做：底图是静态图，按 brief 的「平面俯视烘图」处理。
4. **更多里的徽章 / 我的圣诞卡 / 换一条路线**没有做：这次只在 `pages/play/index.wxml` 加了三行。
5. **章间的路段地图**（原型 `showRoute`：下一棵树 + 导航去这里 + 开始第 N 节）没有核对。
6. 旧烘图 `assets/xfer-20261207/xmas-map/`（11 城旧路线，约 10MB）已不被引用，没有删，它们登记在别的车道的清单里。

## 三之二、AUDIT.md 里归 xmas 的条目（第二轮）

| 条目 | 做了什么 | 还开着 |
|---|---|---|
| AU-03 季节票数据 | 生成器多产一份 `chengyinhub-xcx/pages/topic/utils/xmas-ticket.js`（原型 `homeExtras` 的全部字段：No.000、7 座城 / 60 棵树 / 免费 / 圣诞、「去选城市」、封面、跳转地址，以及 `isXmasTopic(id)` 供「已上架才显示」判断） | 票面没画：`pages/topic/tickets` 还没读这份数据，那是 audit 车道的票面 |
| AU-X10 圣诞识别 | 小程序端：城市 / 路线 / 徽章 / 选择站先查生成的表，表里没有的圣诞主题（外观同为 XMAS 的复制 / 另建主题）从主题名「圣诞寻树 · 城 · 路线」和节点 `hook_text` 推出来，徽章、图鉴、圣诞卡都能用 | 后端 `XmasCardClaimApplication.java` 仍按种子 createBy 认主题，没有动（改领取校验属于先问再改的范围） |
| 触感：圣诞分享卡 | 「发给朋友」出图后震一下（原型 vibrate(10)） | — |
| 触感：徽章 | 拍完一站顶上落下徽章条 2.6s（原型 `.xbadge`：金色编号圆、「获得徽章 · n / 总数」、徽章名）并震一下；进页时已走完的站不弹 | 原型条上还有一行离开的话（节点的 pass 文案），客户端拿不到，没写 |
| 触感：结局定下 | — | 没做：选择站完成后的「结局已定：X」提示和震动要挂在游玩页的完成流程里 |

## 四、动到别的车道的文件

- `chengyinhub-xcx/pages/play/index.wxml`：「更多」里加三行（`wfxKind === 'xmas'` 才出现）。
- `chengyinhub-xcx/pages/play/components/xmas-finale/**`、`pages/play/utils/xmas-play.js`、`xmas-topics.js`：圣诞收尾、站卡、主题 id 表（#102 也改过这个组件，已先合进来）。
- `chengyinhub-xcx/subpackageRoam/utils/xmas-entry.js`：生成物，入口卡一行改为「7 座城 · 60 棵圣诞树」。

## 五、改了的旧单测

- `xfer-xmas-20261207.test.js`：隐藏城不再在客户端数据里（原来断言 11 座城都在）；上海树用例改注释。
- `xmas-route-picker.test.js`：入口卡一行；城市面板用例从上海换成香港（上海现在只有一条路线）。

每处都在测试里写了一行原因。

## 六、验证（提交 432b7db1，已合入当时的 master）

| 命令 | 结果 |
|---|---|
| `npm run lint`（chengyinhub-xcx） | 通过 |
| `bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci` | 通过 |
| `bash ci/xcx-check.sh` | 通过（「全量可点击控件动作台账」那一门要先跑 `node ci/prepare-mini-artifacts.js`，它绑定当前提交） |
| `npm run test:unit` | 19877 条：19876 通过、0 失败、1 跳过（合入 master 之前那次是 19861 条里只红 A3 包体积，master 已修） |
| `node scripts/xmas/build-xmas-topics.js --check` | 通过 |
| 原型 `tools/audit_xmas.py` | 0 problems · 0 warnings |

没有做的验证：微信开发者工具里的真实渲染和像素比对；真机上的翻板、画布、徽章条的 fixed 定位、`backdrop-filter`。

## 七、包体积（`scripts/lib/package-graph.js` estimate，对开工时的 master e483e8fc，量于提交 69009187；之后的改动只加了约 4KB 代码）

| 包 | master | 本分支 | 变化 |
|---|---|---|---|
| subpackageJourney | 330,069 | 299,454 | −30,615（预算 +120KB） |
| pages/play | 1,941,641 | 1,921,501 | −20,140 |
| pages/playkit | 750,780 | 746,626 | −4,154 |
| subpackageRoam | 682,314 | 682,179 | −135 |
| MAIN | 1,974,675 | 1,974,588 | −87 |
| pages/publish、pages/publishkit | — | — | 各 +5 字节（估算跟着共享文件变，本分支没有改这两个包的文件） |

没有改 `scripts/baselines/package-size.json`。新图片都在 `assets/`，不进包。
