# M1-c 素材  分支 `dice/m1-c`
只能写：`tools/run-assets/`，和一个文件 `chengyinhub-xcx/pages/playrun/skins/assets-manifest.js`。
1. 切图脚本：输入原型的宠物序列图 `proto/run/site/pet/*.webp`（13 张，格子和帧数见原型 `proto/run/site/pet.js`、`hands.js` 以及 `dice/pet-integ` 分支 `components/run-pet/clips.js`），输出手机用的切图。单张解开后不超过 12 MB 内存、任何一边不超过 2048；一个动作太大就分成几张，清单里写清每张有哪几帧。给 192 和 256 两档格子。
2. 五个宠物同一套规格：`peng douya gudu mashu mian`。现在只有 `peng` 的图；脚本按目录名处理，其余四个由 pets5 组给图后直接跑。写一个检查：格子大小、帧数、脚底位置五个必须一致，差一个像素就报错。
3. 字体：手写体和文楷按「样例主题 + 玩家可能写的常用字」切小。注意玩家会自己写话，不能只切样例的字：给出常用 3500 字的大小和按需分段两种方案的体积，选一种写明原因。字体文件从系统包或官方开源地址取，附许可。
4. `assets-manifest.js`：`宠物 → 动作 → {files, cell, frames, fps, foot}`，路径写相对路径，不写域名。
5. `tools/run-assets/README.md`：怎么跑、每个文件多大、总共多大、要上传到哪个相对路径。**你不上传。** 切好的图不提交进仓库（写进 `.gitignore`），只提交脚本、清单和一张 5×13 缩略总览图（≤ 300 KB）。
完成：脚本从原图一条命令跑完，检查通过，体积表齐。图片处理用 Python Pillow 或 sharp，装在临时目录，不改仓库依赖。
