# M1-c 素材  分支 `dice/m1-c`
只能写：`tools/run-assets/`，和一个文件 `chengyinhub-xcx/pages/playrun/skins/assets-manifest.js`。
1. **宠物图不用切**：五个宠物的成品由 pets5 组出好，组长上传。规格：`<宠物>/<动作>@stage.webp`（一格 360×381）、`@small.webp`（240×254），8 列，另有 `still@small.webp`；13 个动作名和帧数见 `dice/pet-integ` 分支的 `components/run-pet/clips.js`。图已上传，`assets-manifest.js` 组长已写好 `petArt`、`petStill`，不许改，只加字体；另写检查：清单和 `clips.js` 对得上、五个一致。
2. 写一个检查脚本：给一个目录，核对每张的尺寸、帧数、解开后内存（单张 ≤ 12 MB，任何一边 ≤ 4096，超过 2048 的列出来标「安卓待真机」）。
3. 字体：手写体和文楷按「样例主题 + 玩家可能写的常用字」切小。注意玩家会自己写话，不能只切样例的字：给出常用 3500 字的大小和按需分段两种方案的体积，选一种写明原因。字体文件从系统包或官方开源地址取，附许可。
4. `assets-manifest.js` 加 `fonts`：名字、分段文件、字数、体积。地址先留相对路径，上传后组长补前缀。
5. `tools/run-assets/README.md`：怎么跑、每个文件多大、总共多大、要上传到哪个相对路径。**你不上传。** 切好的图不提交进仓库（写进 `.gitignore`），只提交脚本和清单。
完成：检查通过，字体体积表齐。图片处理用 Python Pillow 或 sharp，装在临时目录，不改仓库依赖。
