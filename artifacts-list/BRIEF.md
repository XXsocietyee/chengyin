# 任务书：片子的清单另起一份，只有掷骰的线去取

底是 `dice/base-11` 432e849fb。只推 `dice/fin-list`。小程序里开场那段片子的地址，以前打算加在线上旧的线路清单里；总负责定：**旧清单一个字不改，另传一份新名字的，代码指过去**。新的已经传好。

## 新清单
- 地址：`https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/finale-film/list-1/<线路编号>.json`
- 样子：`{ "film": { "<外观>-<配色>": { video, first, last, map, camera } } }`，五个都是整条 https 地址。`list-1` 是版本，以后换片子就传 `list-2`，不覆盖。
- 没有片子的线取到 404，是平常事，不报错、不重试、不打日志。

## 改哪里
`chengyinhub-xcx/pages/play/utils/play-fly.js` 的 `_flyPrep`：
1. 开了掷骰（`(this.data.dice || {}).on`）才去取新清单，和旧清单**同时**发，谁也不等谁。旧清单、代码画的底、`ready()` 的时刻一毫秒都不许因为它晚。
2. 现在那句 `G.fetchFilm(this._look, L, base)`：掷骰的线改成等新清单回来、`this._flyFor === id && this._flyLayout === L` 还成立，才把 `L.film` 换成新清单里的 `film` 再叫 `G.fetchFilm`。
3. 没开掷骰的主题：一个请求都不多发，也不再读旧清单里的 `film`，走法和 master 一样。
4. 新清单在旧清单前回来、后回来、不回来、回来一页网页、`film` 缺、外观配色对不上：都照没有片子走。
5. `playkit/utils/film.js` 文件头那段说明里「配置在哪」改成现在的样子；别的不动。`play-order.js`、`dice-run.js`、`run-stage` 不许动。
6. 开场、结局路线图拿片子的那两处不改；先看一遍它们是不是到用的时候才读 `L.film`，晚到的片子能不能用上，写进说明。
7. 预览那条路（`isPreview`）不变。

截图台和测试里要能递一份本地的，跟现在 `_flyBase` 的做法一致，别另造一套。

## 测试
- 新增或补在 `tests/playrun/fly-film/`、`tests/unit/` 现有的同类文件里：上面 1～4 每一样一条；没开掷骰的那条要数请求次数。旧代码上至少有一条要红。
- 重跑：`tests/playrun/fly-film/*`、单元测试里提到 `play-fly`、`fetchFilm`、`route-fly` 的、没开掷骰的主题那组（搜 `没开掷骰`）。`ci/xcx-check.sh` 照工作流的次序先生成源码再跑。包大小报一下：`pages/play`、`pages/playkit`、`pages/playrun`。
- 慢的拆开并行，一条命令别超过两分钟。

## 规矩
- 仓库是公开的：不写真站点、真坐标、答案、线路名，任务里的线路编号也别写进代码、测试和说明，测试用编的编号和 https://web/ 的假地址。
- 不连线上、不上传、不部署。改动最小，不顺手改别的。
- 页面代码单独一笔，标题「给 base 审：片子的清单另取一份，只有掷骰的线去取」；测试另一笔。都带 `[skip ci]`。
- 说明写在 `artifacts-list/说明.md`。最后一笔标题「可以并：片子清单」。手机没看过就写没看过。
