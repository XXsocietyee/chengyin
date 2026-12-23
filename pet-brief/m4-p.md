# M4-p 手按在毛上：陷、歪、弹、掉毛
网页：`play3d.js` 第 39～43 行（`pg` 14×14、`sf`、`flesh()`）、88～97 行（`touch`、`down`、`move`、`up`）、128 行、`puff`。组长已经写了第一版（`run-pet/mesh.js`、`run-pet/body.js`、`run-pet/painter.js`、`run-ground/scene.js` 的 `press / stroke / loose / prod / tuft`、`run-pet-mode/index.js` 的 `onDown / onMove / onUp / poke`）。你把它和网页对到一样，再补测试。

归你改：`run-pet/{mesh,body,painter}.js`；`run-ground/scene.js` 里上面五个方法和画宠物那几行；`run-pet-mode/index.js` 的 `onDown / onMove / onUp / onCancel / poke`。`hold / fling / lift / drop / watch` 归 M4-g，不碰。

1. **数值对上**：写 `run-pet/test/flesh.test.js`，把网页 `flesh()` 原样抄进测试当标准，同一串手指动作两边各跑一遍，逐帧比 15×15 个点的位置，误差不超过 0.005 个身高。覆盖：按住不动、快慢来回摸、停住、松手、点头、点肚子左右、和跳 / 压扁 / 左右歪叠在一起。
2. **画面没有缝**：全身任何一块、任何一帧（含换动作那 140 毫秒）不能看见格子线、破口、重影。把弯得最厉害的几帧放大三倍看，纸、雪、石板、星空四种地各看一次。
3. **掉毛要看得见**：网页每摸 150 像素从手指那儿飞出一撮。先在网页上取出那一撮从冒出来到消失的连续帧，再对我们的：大小、亮度、飞多高、多久没。颜色按宠物走（`run-pet/pets.js` 的 `FUR`）。
4. **快**：量一帧画一次要多久、调用多少次 `drawImage`。目标是一帧里宠物这部分不超过 2 毫秒（写明是什么机器）。块数能少就少，但不能露缝。
5. **没有手指时不多画**：弹完以后 `frame()` 要回到不重画。`reduced` 时跟手但不晃、不掉毛。
6. 五处点法（头、肚子左、肚子右、脚、连点四下）各出连续图：网页在上，小程序在下，33、66、130、270、500 毫秒。
