# 12 月 28 日故事分包减包核对与 M 线交接

分支 `feature/dice-1228n-pkgsize`。从 `c4c86d2dc` 开工，推前同步 `7e2481db3`。所有数字由小程序目录下的 `scripts/lib/package-graph.js` 的 `build()` 和 `estimate()` 得出。1 KB 按 1024 字节，单文件向上取整，表中保留三位小数。微信开发者工具实际大小待量。

## 每步对照

| 版本 | pages/play 可达代码及资源 B | pages/play 估算 B | pages/play KB | subpackagePass KB | 本步故事包减少 B |
| --- | ---: | ---: | ---: | ---: | ---: |
| 起点 c4c86d2dc | 3215366 | 2112024 | 2062.523 | 1252.522 | — |
| e997d0d51 顶栏和商家 | 3215067 | 2111791 | 2062.296 | 1252.522 | 233 |
| dc53d5f27 角色卡和申诉 | 3208817 | 2107094 | 2057.709 | 1256.883 | 4697 |
| 5fcbf161b 背包 | 3207148 | 2105747 | 2056.394 | 1257.880 | 1347 |
| 21dd641e2 商圈 | 3207069 | 2105682 | 2056.330 | 1257.880 | 65 |
| 单独取出的同步基线 7e2481db3 | 3223566 | 2118490 | 2068.838 | 1252.547 | — |
| 同步后含上述四笔 | 3215269 | 2112148 | 2062.645 | 1257.904 | 6342（相对同步基线） |

同步前后分开比较。同步合并提交为 eb85ca6ce，两个分支没有同名改动文件。相对 7e2481db3，故事包少 6342 B，接收包多 5486 B，全包净少 856 B。距故事包 1950 KB 还差 112.645 KB，估算比 2048 KB 高 14.645 KB。主包 1935.037 KB、playkit 1948.994 KB、playrun 1974.901 KB 与同步基线一致。没有调预算或改打包配置。不能用估算判断微信收包结果。

## 已做和查找依据

在原始树和同步树检查小程序 JS、WXML、WXSS、WXS、JSON，还对照测试和构建脚本。查完整名字、词干、字符串相加、模板插值、对象解构及方括号访问，沿 require、require.async、方法混入、bind/catch、模板 include/import、条件 class、WXS 导入和 usingComponents 追到使用处。样式只合并声明完全相同且不改变覆盖关系的选择器。

| 部位 | 减少 | 谁在用、为何可改 |
| --- | ---: | --- |
| play-topbar.js | 42 B | 查 NAV_KEY、cy_play_nav_mode、cy_play_、nav_mode、读写存储、playTopbar 的点取值和动态索引。调用者只取 data 和 methods，模板、WXS、JSON 无拼接读取。删常量和对外键，保留 navMap、罗盘朝向、切换事件。原测试也要求不记上次选择。 |
| play-topbar.wxss | 134 B | 查 fx-story__radar-map、fx-story__radar、radar-map、radar__disc、--big、radarImg、map/free-map、动态 class 和组件别名。index.wxml 的大圆盘中是 radar__img 图片，无旧地图子元素。删旧的后代定位规则。再合并 chfull__tasks、chfull__opt-chev、chfull .hud2 三条 transition，逐条保留减弱动态前缀。index.wxss 的旧基础规则留给共享文件负责人。 |
| merchant/index.wxss | 57 B | 查 mp-back、mp-addr、mp-opt__、mp-sheet__、mp-cta__ 的模板拼接和按压态。八个选择器原本相邻，保留各按钮与同一按压时长。 |
| play-hud-overlays.js | 4697 B | 角色卡雷达、属性和操作约 4.16 KB，申诉理由检查约 0.16 KB，另有常量和重复参数。查工具菜单 openCharOverlay、onHudCharTap、_charView、申诉入口及动态方法表。组装随现有 subpackagePass/play/utils/play-hud-overlays-acts.js 走。首屏直接读 contact，仍在原包。loadHudCharacter、loadSessionStats、分点预取和 close 均保持原时序。 |
| theme-backpack.js | 1195 B | 查 addPickupSurprise、_showGains、_syncPolledThoughts、refreshThemeBackpack、_themeCommand、opsKit 和 clickMixin 方法表。拾取去重约 0.56 KB、轮询比对约 0.39 KB，连同提示时长及回执后刷新检查移入现有 theme-backpack-ops.js。初始库存、归属、切局、体力归零、拾取物品生成和颂歌排除分支未动。 |
| theme-backpack.wxss | 152 B | 查 tb-row、tb-detail-row、tb-button、tb-number、ch-free、ch-empty、ch-err 和 fx-tile__lock 的条件类。合并同值分隔线、最小高度、文字色、字号。小按钮覆盖规则仍在默认高度后面。 |
| circle/index.wxss | 65 B | 查 choice、choice-active 两种条件拼法、complete、cy-status--、hero、offer 等。复用反色和圆角声明。选中项反色仍排在普通选项文字色之后。 |

两处搬动均复用原有异步请求。首次失败时 clickMixin 清空失败请求，提示后再点重取，成功后同步复用。原来进场就会取用这两个动作模块的路径仍存在，不计作首屏下载节省。

## M 线清单

下表按独立代码段估算，含嵌套项，不能相加。未改加载顺序，未增加分包入口。

| 范围 | 估算 KB | 调用者和下一步 |
| --- | ---: | --- |
| index.js / index.wxml / index.wxss | 442.51 / 184.07 / 162.30 | 进场、正文、题目共用。M 和画面线同时涉及的入口保持原样。建议先按启动实际调用划分，保留 warm.js 本轮顺序。 |
| cast-play.js | 40.51 | 首屏建角色档和对话，人物详情与语音约 5.80 KB，翻记录与回复约 2.94 KB。详情仍可从颂歌进入，语音退出必须同步停止。要先分清同步清理与异步打开，确认旧局和返回中断，再考虑用同类操作分包。 |
| play-topbar.js 案件册与奖励 | 1.21 | 菜单打开和关闭、网络回包共享页面令牌。可评估只让打开动作走 clickMixin，关闭和过期回包检查留本地。直接改为异步会影响快速返回，未移。 |
| theme-backpack.js 剩余 | 26.16 | retainBag 约 2.68，presentZeroHp 约 1.17，刷新和重进可立即用。pickupSurprise 约 1.33，含颂歌排除和背包计数，保留。 |
| play-stage-pops.js | 10.39 | 开题封面和翻页下标约 0.49，依赖站图解析。kitTypeLabel 还被 advanced-game 的 node 观察器同步用作等待文案，不能把整个模块后移。 |
| playkit-view.js / advanced-game/index.js | 34.77 / 34.54 | 同步读玩法类型、投影和题目占位。高级玩法及地点挑战移包仍待业主决定，playkit 也仅余约 1 KB。 |
| play-quiz.js / dice-run.js / play-fly.js | 47.65 / 52.01 / 23.60 | 重进恢复题目、掷骰和路线图都能在首屏触发。保留入口和时序。 |

### 已排除的候选

- 图里不可达的原始文件共 61802 B，估算已排除。cy-frames 6.47 KB 有图标测试，roadmap 11.98 KB 与 play-roadmap.js 2.35 KB 有路线图契约，flip-gates.js 17.86 KB 与 look-fx.js 21.69 KB 有同源副本和外观测试。删除这些文件不能降低本次估算。
- 四张 d_topic 图片共 1.77 KB，开发预览、自动化用例和商家截图脚本仍读。未删图或改忽略规则。
- 只找到测试直接调用的导出包括 chapter-flip-data.buildFinale 约 2.42 KB（chapter-flip、finale-souvenir），sensor-contract.relativeThresholdText 约 0.20 KB（sensor-games-trust-boundary）。前一模块还给章节门和共享副本提供数据，后一模块承担传感器契约。保留原实现和测试。
- 只找到测试直接调用的页面方法包括 _firstTryCount 0.23 KB、_failClosedRouteState 0.57 KB、_openMedalScreen 0.02 KB、_diceStuckClear 0.04 KB、_diceLastRollLine 0.08 KB。属其他线入口、兼容或保护方法，不据此删除。flySeek 另有调试脚本调用。
- 同步后复查发现，_keepSpellReview 约 0.44 KB 在起点只有测试直接调用，到 7e2481db3 已由 pages/playrun/story/quiz.js 的选字回看调用，必须保留。
- flow.wxss 四种外观与外观覆盖各有相同声明，约 0.32 KB。外观覆盖有独立层级和顺序约束。保留四套原规则，不为合并改旧断言。

## 验证

新增 play-size-1228、play-size-acts-1228、play-size-bag-1228，逐组先看失败。角色卡和背包从 WXML 绑定取方法，模拟第一次取包失败、再点成功、复用数据及去重。旧测试只改两处来源路径，access-1228/panels 仍用真实 protoChar 量操作区，sky-c-sweep-z51 仍从真实实现验证 note 和模板。断言不变。

真机待核微信实际包体、首次进场、切换雷达、减弱动态、弱网重开角色和背包、同物品不重复、商圈选中颜色及商家按钮反馈。

| 轮次 | 结果 |
| --- | --- |
| 顶栏和商家 | 67 个文件。首次 917 过、1 跳过、1 个文件缺本地台账。用仓库脚本生成忽略的测试输入后，缺台账的文件单跑 6/6。 |
| 角色卡和申诉 | 33 个文件，397 过，两个体积检查红。用云端 Chromium 复跑了操作区尺寸。 |
| 背包 | 76 个文件，1049 过、3 红、1 跳过。两项体积，另一个是动画时间窗。story-land/pet 单跑 9/9。 |
| 商圈 | 17 个文件，121 过，两个体积检查红。 |
| 间接引用 | 另跑 61 个文件，539 过、2 红。m7-i/page 在开场超时，最后一例输出后进程未退，停止该测试进程。同步后单文件重跑 13/13。另一个是旧画布快照。 |
| 同步复跑 | 按路径、方法名、测试装配入口及上游相关改动去重 178 个文件。2250 项，2246 过、3 红、1 跳过。 |

三项红在单独取出的 7e2481db3 上均复现。play-package-split-guard 对照 1950 KB，package-graph-shipped 对照 15445.8 KB（全包估算从 18012.002 降至 18011.166 KB）。m7-paper/ground 与留存快照不符，直接比较同步树和本分支，21 组画布调用的次数和指纹全部相同。未更新快照。POP-STANDARD 相机检查因本地没有 origin/master 跳过，另用原检查的路径和内容正则核了对同步树改动的四张样式表，均不涉及相机。另比对 98 组角色卡输出和 6 组申诉输入，与同步基线相同。各组有重叠，数字不累加。没有派全量。
