# 雨伞调亮、明信片补第二盏灯

脚本已经改好：同目录 `art-make.py`（伞布颜色在 `CLOTH` 一行；明信片画两盏灯的循环在 `card_art()`）。你只管渲、看、微调。

1. `git clone --filter=blob:none --single-branch --branch tmp/pet-lose-art "$(git remote get-url origin)" /home/user/art && cd /home/user/art`，用 `dice/w100-brief` 的 `w100/chat/art-make.py` 盖掉 `artifacts-art/make.py`。旧图先留一份当「改前」。
2. `pip install bpy pillow numpy scipy imagequant`，先 `--draft` 各渲一张看，再出正式的，后台跑。
3. 伞：伞布在三种深底（黑、深棕、深蓝灰）上缩到 48 像素，伞的外形要一眼看清；伞布平均亮度对底至少 3:1，算出来写上。放大看仍是有布纹、有水珠的旧布伞，不能发白、像塑料。木柄、标签、摆法不变。在浅底上也要清楚。
4. 明信片：两盏灯都要亮、都有水里的倒影，近大远小，48 像素时能数出两盏；别被邮票、邮戳、折角挡住。别的不变。
5. 不用外部素材，不用 AI 生图。每张 512，带透明，量化后不超过 200 KB。
6. 交：推到 `tmp/pet-lose-art`，提交信息末尾 `[skip ci]`；`artifacts-art/umbrella.png`、`postcard.png`、`make.py`、`compare2.png`（改前改后并排，四种底，大图和 48 像素两档）、`来源.md` 补一句改了什么。每张自己打开看过。
7. 不开 PR，不上传到任何地方，不碰别的支，不建定时任务。做不到就写明，别凑。
