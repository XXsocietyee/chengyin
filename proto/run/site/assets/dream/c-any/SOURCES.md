# 走进画·通用一路：图的来历
全部是程序生成的，没有用别人的素材，也没有任何一张封面的画面。

- `scene.py`：巷子的白模（楼、门窗、石阶、板凳、晾衣绳、尽头那间屋、夜里那道墙）。
- `bake.py`：用 Blender（`pip install bpy`，GPL，只当工具用）的 Cycles 把每一盏灯单独烘成一张灰度光图：布分 2×3 块六张、天光、窗里的灯、尽头的窗、夜里的门和檐灯。封面的颜色在手机上现场乘进去。
- `tile.py`：灰泥墙、石板地、木纹、积水四样细纹理（numpy 随机噪声），再把光图和顶点打包。
- 成品：`light.webp`（2048×2048 光图）、`tile.webp`（1024）、`wet.webp`（512）、`scene.bin`（顶点，每个 8 个 float）、`scene.json`。
- 纸门上阿蓬的影子用仓库里的 `pet/walk.webp`，只取轮廓。

重新生成：`python3 bake.py 1 <目录> 48 && python3 bake.py 2 <目录> 48 && python3 tile.py <目录>`（要 bpy、numpy、scipy、Pillow）。
