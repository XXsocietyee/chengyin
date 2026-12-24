# 怎么接 run-ground
`<run-ground id="pet" show look pal pet reduced mode="duel|free|arrive" data="{{ {pos} }}" bindact bindfeel binddone>`，铺满父容器，方法照 `../run-pet/API.md`。

- 掷骰（`duel`）时地是透明的，叠在故事页的底色上；父页面不要再铺底。`free`、`arrive` 自己铺满底色。
- 取图地址用底座 `skins/assets-manifest.js` 的 `petArt`，档位 `stage`。
- 骰子落地时调 `ripple({x, near, v})`，骰子挪动时调 `glow({die:{x, near}})`；骰子颜色和地面太近时再加 `dc:[r,g,b], da:0~1`。
- 走路：`road(n)` 让镜头往前。原型每次走 8，一整段 130。一次给太多，宠物会先贴到镜头前。
- 放东西：`things([...])`，字段见 `things.js`；`scale` 直接用 `tools/run-assets/pet-props/list.json` 里的。
- 掷骰时镜头往前压、往旁边挪：每帧调 `gaze({dz, dx})`（地面单位），纸本的地和折纸城跟着动，别的主题不理它。
- `<slot/>` 在画布上面、气泡下面。
