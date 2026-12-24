# 场景图怎么用
真材质的地方，掷骰、宠物模式、进场落地、恢复球、结局共用这一份。

## 宠物站在图上（掷骰已经是这样；宠物模式、到站）
```xml
<run-ground scene="{{true}}" mode="free" dim="{{0.2}}" … />
```
只多一个 `scene`。取图、放图、压暗、脚下踩实的影、顺着主光倒下去的影、湿地上的倒影都在里面。没有图的主题配色不用管，照旧画原来的地。父页面不要再铺底。
图不会跟着 `road()` 往后退；要走一段的，用 `gaze({dz, dx})` 让镜头压近。

## 只要那块地方当底
```json
"scene-pic": "../scene-pic/index"
```
```xml
<scene-pic id="scene" look="{{look}}" pal="{{pal}}" reduced="{{reduced}}" part="story" dim="{{0.3}}" />
```
- `part`：`layers` 三层（默认），`story` 压暗的那一张。`mode`：镜头，默认 `duel`。`dim`：再压暗 0～1，0.35 秒过去。
- 铺满父容器。拿不到图一直是包里那张小的，不会空、不会闪。
- 三层都解好、静了半秒才换上，发一次 `ready`。台上有东西在动就每下叫一次 `busy()`，它会等。
- `gaze({dz, dx})`：镜头压近、横挪，三层自己错开，边上不露底。
- 拆掉组件图就放了。

## 自己画（进场最后落地）
`scene.js`，不碰页面：
- `setOf(look, pal)` 有没有这一套，没有是 `null`；`early(look, pal)` 先取着；`layers(look, pal)` → 三层在手机里的地址，有一张没来就是 `null`；`story(look, pal)`。
- `fit(W, H, mode)` → `{ z, x, y, cx, hor }`：原图 1400×3100，左上角放在 `x, y`，一个图像素是 `z` 个页面像素。`boxes(set, f)` 是三层各自的框，远、中、近依次叠。照这个摆，和掷骰那一屏一个像素都不差。
- 影子：`run-ground/pic.js` 的 `createPic(make).tread(…)`。

地址只写在 `scene.js`，换图换 `v1`。

## 换镜头
`mode` 变了不重摆、不重解：整块（`.sp__cam`）绕灭点挪过去，半秒，三次缓出。`run-ground/scene.js` 的 `SHIFT`、`ease` 是同一条曲线、同一段时间，要改两边一起改，`tests/playrun/dg-scene` 逐刻对着。
