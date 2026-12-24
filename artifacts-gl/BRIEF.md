# 任务书：星尘进场在业主手机上一格都没演（enter-gl）
仓库公开：不写密钥、服务器地址、手机号、真实路线剧情。只推 `dice/enter-gl`（已从 `dice/merge-a` 建好），不开 PR，不启动 Actions，别的分支不碰。

## 查到的
业主那台安卓上点「开始游戏」：票夹淡出、黑、星空、骰子，进场一格没有。`_enterBad` = 「enter-star 缺 EXT_shader_texture_lod」：`subpackagePass/enter/star-front.js` 第 92 行 `kit(gl, [..., 'EXT_shader_texture_lod'])` 没有就抛错，退回 0.4 秒淡入。安卓很多手机都这样。
这台手机 webgl **有**：OES_standard_derivatives、OES_texture_float、OES_texture_float_linear、EXT_texture_filter_anisotropic、OES_vertex_array_object、WEBGL_depth_texture、OES_element_index_uint、ANGLE_instanced_arrays、EXT_blend_minmax。
**没有**：EXT_shader_texture_lod、OES_texture_half_float（连 _linear）。webgl2 开得出来，但别换：两套语言两套毛病。

## 要做的
1. `star-shade.js` 的 `lod()`：有扩展照旧用 `texture2DLodEXT`；没有就 `texture2D(t, p, l - 自动那一级)`，自动那一级用 `dFdx/dFdy` 自己算（`0.5*log2(max(dot(dx,dx),dot(dy,dy)))`，乘上贴图大小）。`dFdx/dFdy` 和取样都不能放在按像素分叉的 `if` 或会提前 `break` 的循环里，那里结果没有定义：在分叉外面先算好，再用。横着绕圈接缝那一列会跳，单独处理。做到和有扩展时逐点差不到 3 级；做不到的那几处改成固定几下取样，也不许糊成一片或出缝。
2. 光线表：没有 half_float 就用 `OES_texture_float` + `OES_texture_float_linear`（两样都有才用），再没有才走现在的字节那条。`Float32Array` 传的时候别卡超过现在那条的时间，分块让一让。
3. **四套进场、四本护照、骰子（`run-die`、`run-die-film`、`run-duel`）、地（`run-ground`）全查一遍**：凡是「没有就抛错、就退回」的，都要能在上面这张「有」的单子里演完。`OES_standard_derivatives` 可以硬要，别的都不行。`survival.js` 第 23 行那种条件也核对。
4. 真的画不了时，也不许黑一下就跳：走减弱动态那条短版，票夹盖着淡进骰子屏，中间没有黑屏。
5. **加一条自动检查**：浏览器里把 `getExtension` 收成上面那张「有」的单子（别的返回 null、`getSupportedExtensions` 也只给这些），四套进场、四本护照、四套骰子各从头跑到尾，抛错、退回、整片黑或整片一个颜色就红；再收到只剩 `OES_standard_derivatives` 跑一遍，也要能演。以后谁再硬要一个扩展，这条就红。

## 交什么
`artifacts-gl/`：星尘进场「有扩展 | 没扩展」每 200 毫秒一格并排，四套在那张单子下各 12 格；帧时间（无头浏览器的，写明不是真机）。相关测试的结果（星尘、纸本、末世、城市进场，护照，骰子，`m7-aa/same.test.js`），别派整套 20 片。
**第 1、2 条做好先推**，20 分钟内，说明里写「可以并」，phone 等着重测。包大小报净增。
