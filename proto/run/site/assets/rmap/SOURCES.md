- `demo.js`：街道、楼、水面、绿地，来自 © OpenStreetMap 贡献者，ODbL 1.0（https://www.openstreetmap.org/copyright）。路线是演示用的，不是上线路线。
- `demo.marks.json`：几座地标的位置、大概高度和样式，自己写的；楼的样子是按公开资料简化搭的，不是测绘。
- `demo-*.webp`、`demo-*.meta.js`：`proto/run/rmap/` 里的脚本自己渲染的，没有用别人的照片或贴图。没有楼高记录的楼，高度是估的。

重做一套：`RMAP_TMP=<临时目录> python3 proto/run/rmap/make.py demo paper`；换路线就换数据名，换主题就换后面那个词（paper、cyber、stardust、survival）。
