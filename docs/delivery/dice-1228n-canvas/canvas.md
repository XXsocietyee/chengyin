# 画布调用明细

以 9a6d89b9f 的四套外观各跑一次。沿用 tests/playrun/mem 的 phone、quiz、part、play 和 book，额外记录创建、宽高写入、销毁及 WebGL 对象调用。开题后约 1.4 秒送答对回执，约 3.15 秒拆题。独立场景约 2.9 秒拆，另跑整局至 onUnload。图像是账本的模拟素材。整局主动回收路径 keepGl = −1，不能代表所有卸载路径。星、纸、末、城依次是星尘、纸本、末世、城市。

同一入口、场景、像素尺寸和归还结果合并。次数为跨外观累计实例数，不能相加推峰值。取每块观测面积最大的一帧，不包括设置宽高的单轴过程及还原过程。300×150 可能只是节点初始值。小于等于 64 像素的点图未细分创建尺寸。设备 390×844，DPR 3。屏上倍数取实际渲染档，离屏用已经乘好采样率的纹素格，按 1 倍读列，不再乘 3。单面为 RGBA8 十进制 MB，不含深度、交换链、合成、图片、纹理或驱动。

## 上屏和离屏

|创建场景|入口或创建栈|外观|类型|倍数|宽×高 px|单面 MB|退出宽×高|次数|
|---|---|---|---|---:|---:|---:|---:|---:|
|choice|q-choice|星纸末城|屏上WEBGL|2|780×1110|3.4632|1×1|4|
|choice-dot|q-dot|星纸末城|屏上2D|3|1170×2532|11.8498|1×1|4|
|hangman|q-spell|星纸末城|屏上WEBGL|2|780×644|2.0093|1×1|4|
|image|q-image|星纸末城|屏上WEBGL|2|780×1296|4.0435|1×1|4|
|match|q-match|星纸末城|屏上WEBGL|2|780×1348|4.2058|1×1|4|
|order|q-order|星纸末城|屏上2D|3|1170×1620|7.5816|1×1|4|
|sorting|q-sorting|星纸末城|屏上WEBGL|2|780×1044|3.2573|1×1|4|
|spell|q-spell|星纸末城|屏上WEBGL|2|780×744|2.3213|1×1|4|
|story|q-story|星纸末城|屏上WEBGL|2|780×1072|3.3446|1×1|4|
|上一章完成|chapter-flip|星纸末城|屏上2D|3|1170×2532|11.8498|0×0|4|
|宠物模式|run-ground|星纸末城|屏上2D|3|1170×2532|11.8498|1×1|4|
|开章|chapter-flip|星纸末城|屏上2D|3|1170×2532|11.8498|0×0|4|
|手写的话|story-echo|星纸末城|屏上2D|初始|300×150|0.1800|0×0|4|
|手写的话|story-echo|星纸末城|屏上2D|按框|420×330|0.5544|0×0|4|
|整局|q-story|星纸末城|屏上WEBGL|2|780×1460|4.5552|1×1|4|
|整局|run-ball|星纸末城|屏上2D|3|1170×2208|10.3334|1×1|4|
|整局|run-duel|星纸末城|屏上WEBGL|3|1170×2532|11.8498|1×1|12|
|整局|run-ground|星纸末城|屏上2D|3|1170×1386|6.4865|1×1|4|
|整局|run-ground|星纸末城|屏上2D|3|1170×2235|10.4598|1×1|12|
|整局|run-map|星纸末城|屏上WEBGL|1.5|585×1266|2.9624|1×1|4|
|整局|run-passport|星纸末城|屏上WEBGL|1.5|585×1266|2.9624|1×1|4|
|整局|run-pet|星纸末城|屏上2D|3|594×615|1.4612|1×1|20|
|整局|run-points|星纸末城|屏上2D|3|1170×2532|11.8498|1×1|4|
|整局|story-ending|星纸末城|屏上2D|初始|300×150|0.1800|1×1|4|
|通关翻页|chapter-flip|星纸末城|屏上2D|3|1170×2532|11.8498|0×0|4|
|choice|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|4|
|choice|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|195×278|0.2168|1×1|4|
|choice|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|780×1110|3.4632|1×1|4|
|choice-dot|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|4|
|choice-dot|playrun/components/q-kit/stage.js:11|纸末|离屏2D|1|390×844|1.3166|1×1|2|
|hangman|playrun/components/q-kit/stage.js:11|星|离屏2D|1|780×506|1.5787|1×1|1|
|hangman|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|780×644|2.0093|1×1|4|
|image|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|16|
|image|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|48×48|0.0092|1×1|16|
|image|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|617×490|1.2093|1×1|4|
|image|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|635×504|1.2802|1×1|8|
|image|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|643×510|1.3117|1×1|4|
|match|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|712×800|2.2784|1×1|4|
|order|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|4|
|order|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|192×168|0.1290|1×1|4|
|order|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|209×76|0.0635|1×1|16|
|order|playrun/components/q-kit/stage.js:11|纸末|离屏2D|1|216×224|0.1935|1×1|8|
|order|playrun/components/q-kit/stage.js:11|星|离屏2D|1|226×224|0.2025|1×1|4|
|order|playrun/components/q-kit/stage.js:11|城|离屏2D|1|232×224|0.2079|1×1|4|
|order|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|716×224|0.6415|1×1|16|
|order|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|756×224|0.6774|1×1|32|
|sorting|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|≤64 点|≤0.00026|8×8|4|
|sorting|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|736×440|1.2954|1×1|4|
|sorting|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|780×482|1.5038|1×1|4|
|sorting|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|780×834|2.6021|1×1|4|
|spell|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|780×744|2.3213|1×1|4|
|story|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|4|
|story|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|780×1072|3.3446|1×1|4|
|三颗骰子|playrun/components/run-trio/index.js:11|星末|离屏2D|1|708×449|1.2716|1×1|2|
|三颗骰子|playrun/components/run-trio/index.js:11|星纸末城|离屏2D|1|900×660|2.3760|1×1|4|
|上一章完成|playkit/components/chapter-flip/index.js:210|星纸末城|离屏2D|1|≤64 点|≤0.00026|0×0|6|
|上一章完成|playkit/components/chapter-flip/index.js:210|星纸末城|离屏2D|1|56×47|0.0105|0×0|4|
|上一章完成|playkit/components/chapter-flip/index.js:210|纸|离屏2D|1|92×92|0.0339|0×0|1|
|上一章完成|playkit/components/chapter-flip/index.js:210|星纸末城|离屏2D|1|330×260|0.3432|0×0|4|
|上一章完成|playkit/components/chapter-flip/index.js:210|星|离屏2D|1|360×378|0.5443|0×0|3|
|上一章完成|playkit/components/chapter-flip/index.js:210|末|离屏2D|1|390×420|0.6552|0×0|1|
|上一章完成|playkit/components/chapter-flip/index.js:210|末|离屏2D|1|390×844|1.3166|0×0|1|
|入场码|playkit/components/cy/dot-qr/index.js:52|星纸末城|离屏2D|1|960×762|2.9261|0×0|4|
|宠物模式|playrun/components/run-ground/index.js:60|城|离屏2D|1|26×17|0.0018|1×1|1|
|宠物模式|playrun/components/run-ground/index.js:60|末|离屏2D|1|44×44|0.0077|1×1|1|
|宠物模式|playrun/components/run-ground/index.js:60|星纸末城|离屏2D|1|64×64|0.0164|1×1|26|
|宠物模式|playrun/components/run-ground/index.js:60|纸末|离屏2D|1|128×64|0.0328|1×1|2|
|宠物模式|playrun/components/run-ground/index.js:60|纸末城|离屏2D|1|169×169|0.1142|1×1|3|
|宠物模式|playrun/components/run-ground/index.js:60|城|离屏2D|1|395×273|0.4313|1×1|1|
|宠物模式|playrun/components/run-ground/index.js:60|末|离屏2D|1|637×255|0.6497|1×1|1|
|宠物模式|playrun/components/run-ground/index.js:60|星纸末城|离屏2D|1|1300×1123|5.8396|1×1|4|
|宠物模式|playrun/components/run-ground/index.js:62|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|4|
|宠物模式|playrun/components/run-pet-mode/index.js:194|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|4|
|宠物模式|playrun/core/measure.js:6|星纸末城|离屏2D|1|≤64 点|≤0.00026|8×8|4|
|开章|playkit/components/chapter-flip/index.js:210|星纸末城|离屏2D|1|≤64 点|≤0.00026|0×0|6|
|开章|playkit/components/chapter-flip/index.js:210|纸|离屏2D|1|92×92|0.0339|0×0|1|
|开章|playkit/components/chapter-flip/index.js:210|星|离屏2D|1|360×378|0.5443|0×0|3|
|开章|playkit/components/chapter-flip/index.js:210|末|离屏2D|1|390×420|0.6552|0×0|1|
|开章|playkit/components/chapter-flip/index.js:210|末|离屏2D|1|390×844|1.3166|0×0|1|
|手写的话|playrun/components/story-echo/index.js:106|城|离屏2D|1|112×112|0.0502|1×1|1|
|整局|play/utils/proto-world.js:73|星|离屏2D|1|546×1182|2.5815|0×0|1|
|整局|playkit/components/run-map/index.js:90|星纸末城|离屏2D|1|≤64 点|≤0.00026|0×0|4|
|整局|playkit/components/run-map/index.js:90|末|离屏2D|1|1360×646|3.5142|1×1|1|
|整局|playrun/components/q-kit/stage.js:11|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|4|
|整局|playrun/components/run-ball/index.js:114|星纸末城|离屏2D|1|143×143|0.0818|1×1|4|
|整局|playrun/components/run-ball/index.js:114|星纸末城|离屏2D|1|191×191|0.1459|1×1|4|
|整局|playrun/components/run-ball/index.js:114|星纸末城|离屏2D|1|640×640|1.6384|1×1|4|
|整局|playrun/components/run-ball/index.js:114|星纸末城|离屏2D|1|900×540|1.9440|1×1|4|
|整局|playrun/components/run-duel/index.js:13|星纸末城|离屏2D|1|128×160|0.0819|1×1|12|
|整局|playrun/components/run-duel/index.js:13|星纸末城|离屏2D|1|160×160|0.1024|1×1|12|
|整局|playrun/components/run-duel/index.js:13|纸末城|离屏2D|1|470×236|0.4437|1×1|30|
|整局|playrun/components/run-duel/index.js:13|纸末城|离屏2D|1|592×236|0.5588|1×1|30|
|整局|playrun/components/run-ground/index.js:60|末城|离屏2D|1|≤64 点|≤0.00026|1×1|39|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|18×18|0.0013|1×1|6|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|26×17|0.0018|1×1|3|
|整局|playrun/components/run-ground/index.js:60|末|离屏2D|1|45×44|0.0079|1×1|3|
|整局|playrun/components/run-ground/index.js:60|星纸末城|离屏2D|1|64×64|0.0164|1×1|72|
|整局|playrun/components/run-ground/index.js:60|星纸末城|离屏2D|1|65×100|0.0260|1×1|12|
|整局|playrun/components/run-ground/index.js:60|末|离屏2D|1|73×73|0.0213|1×1|1|
|整局|playrun/components/run-ground/index.js:60|末|离屏2D|1|74×74|0.0219|1×1|1|
|整局|playrun/components/run-ground/index.js:60|末|离屏2D|1|101×101|0.0408|1×1|1|
|整局|playrun/components/run-ground/index.js:60|末|离屏2D|1|116×116|0.0538|1×1|1|
|整局|playrun/components/run-ground/index.js:60|末|离屏2D|1|117×117|0.0548|1×1|1|
|整局|playrun/components/run-ground/index.js:60|末|离屏2D|1|118×118|0.0557|1×1|1|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|118×177|0.0835|1×1|1|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|119×178|0.0847|1×1|1|
|整局|playrun/components/run-ground/index.js:60|星纸|离屏2D|1|128×64|0.0328|1×1|7|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|157×236|0.1482|1×1|1|
|整局|playrun/components/run-ground/index.js:60|星纸末城|离屏2D|1|169×169|0.1142|1×1|35|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|181×271|0.1962|1×1|1|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|186×279|0.2076|1×1|1|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|188×282|0.2121|1×1|1|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|332×273|0.3625|1×1|2|
|整局|playrun/components/run-ground/index.js:60|星纸末城|离屏2D|1|360×180|0.2592|1×1|15|
|整局|playrun/components/run-ground/index.js:60|城|离屏2D|1|364×300|0.4368|1×1|1|
|整局|playrun/components/run-ground/index.js:60|星|离屏2D|1|397×262|0.4161|1×1|1|
|整局|playrun/components/run-ground/index.js:60|星|离屏2D|1|412×271|0.4466|1×1|1|
|整局|playrun/components/run-ground/index.js:60|星末|离屏2D|1|414×273|0.4521|1×1|3|
|整局|playrun/components/run-ground/index.js:60|纸|离屏2D|1|415×273|0.4532|1×1|1|
|整局|playrun/components/run-ground/index.js:60|纸|离屏2D|1|416×275|0.4576|1×1|1|
|整局|playrun/components/run-ground/index.js:60|纸|离屏2D|1|431×284|0.4896|1×1|1|
|整局|playrun/components/run-ground/index.js:60|末|离屏2D|1|458×302|0.5533|1×1|1|
|整局|playrun/components/run-ground/index.js:60|纸城|离屏2D|1|949×949|3.6024|1×1|2|
|整局|playrun/components/run-ground/index.js:60|星纸末城|离屏2D|1|1300×1123|5.8396|1×1|16|
|整局|playrun/components/run-ground/index.js:62|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|14|
|整局|playrun/components/run-pet-mode/index.js:194|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|4|
|整局|playrun/components/run-pet/index.js:21|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|28|
|整局|playrun/components/run-points/index.js:16|星纸末城|离屏2D|1|24×24|0.0023|1×1|12|
|整局|playrun/components/run-points/index.js:16|星纸末城|离屏2D|1|50×90|0.0180|1×1|12|
|整局|playrun/components/run-points/index.js:16|星纸末城|离屏2D|1|105×105|0.0441|1×1|24|
|整局|playrun/components/story-ending/draw.js:11|星纸末城|离屏2D|1|≤64 点|≤0.00026|8×8|4|
|整局|playrun/core/measure.js:6|星纸末城|离屏2D|1|≤64 点|≤0.00026|8×8|4|
|整局|playrun/story/backdrop.js:34|纸|离屏2D|1|406×844|1.3707|0×0|1|
|整局|playrun/story/backdrop.js:34|星末|离屏2D|1|454×908|1.6489|0×0|2|
|整局|playrun/story/ground.js:14|纸|离屏2D|1|≤64 点|≤0.00026|0×0|2|
|整局|playrun/story/ground.js:14|纸|离屏2D|1|8×17|0.0005|0×0|2|
|整局|playrun/story/ground.js:14|末|离屏2D|1|12×64|0.0031|0×0|1|
|整局|playrun/story/ground.js:14|纸|离屏2D|1|23×48|0.0044|0×0|2|
|整局|playrun/story/ground.js:14|纸|离屏2D|1|256×256|0.2621|0×0|1|
|整局|playrun/story/ground.js:14|星|离屏2D|1|306×518|0.6340|0×0|1|
|整局|playrun/story/ground.js:14|末|离屏2D|1|390×209|0.3260|0×0|3|
|整局|playrun/story/ground.js:14|末|离屏2D|1|390×246|0.3838|0×0|3|
|整局|playrun/story/ground.js:14|末|离屏2D|1|390×844|1.3166|0×0|2|
|整局|playrun/story/ground.js:14|末|离屏2D|1|450×844|1.5192|0×0|1|
|整局|playrun/story/ground.js:14|末|离屏2D|1|609×209|0.5091|0×0|1|
|整局|playrun/story/ground.js:14|末|离屏2D|1|609×246|0.5993|0×0|1|
|整局|playrun/story/ground.js:14|星|离屏2D|1|628×1360|3.4163|0×0|2|
|整局|playrun/story/ground.js:14|末|离屏2D|1|900×844|3.0384|0×0|1|
|整局|subpackagePass/run-passport/index.js:397|纸|离屏2D|1|431×528|0.9103|1×1|1|
|整局|subpackagePass/run-passport/index.js:397|末|离屏2D|1|1076×660|2.8406|1×1|1|
|整局|subpackagePass/run-passport/index.js:397|星城|离屏2D|1|1076×1321|5.6856|1×1|3|
|整局|subpackagePass/run-passport/index.js:87|星纸末城|离屏2D|1|≤64 点|≤0.00026|1×1|4|
|整局|subpackagePass/run-passport/index.js:87|星纸末城|离屏2D|1|24×24|0.0023|1×1|4|
|整局|subpackagePass/run-passport/index.js:87|星纸末城|离屏2D|1|404×480|0.7757|1×1|8|
|整局|subpackagePass/run-passport/index.js:87|星纸末城|离屏2D|1|420×420|0.7056|1×1|4|
|通关翻页|playkit/components/chapter-flip/index.js:210|星纸末城|离屏2D|1|≤64 点|≤0.00026|0×0|12|
|通关翻页|playkit/components/chapter-flip/index.js:210|星纸末城|离屏2D|1|360×378|0.5443|0×0|12|

## 同一 WebGL 上下文的创建数 / 删除数

这里按一个上下文列出对象数，末列是这类上下文出现的次数。0/0 表示该次未创建该类对象，例如地图仍在画底就退了。loseContext 一列记录实际调用扩展的次数是否非零，平台何时回收不可知。

|入口|纹理|缓冲|程序|帧缓冲|loseContext|次数|
|---|---:|---:|---:|---:|---|---:|
|q-choice|3/3|1/1|1/1|0/0|是|4|
|q-image|11/11|1/1|2/2|4/4|是|4|
|q-match|3/3|1/1|1/1|0/0|是|4|
|q-sorting|4/4|1/1|1/1|0/0|是|4|
|q-spell|5/5|1/1|1/1|0/0|是|8|
|q-story|6/6|3/3|4/4|3/3|是|6|
|q-story|9/9|3/3|7/7|6/6|是|2|
|run-duel|10/10|18/18|11/11|2/2|是|2|
|run-duel|10/10|20/20|12/12|2/2|是|2|
|run-duel|6/6|18/18|11/11|2/2|是|2|
|run-duel|6/6|20/20|12/12|2/2|是|2|
|run-duel|8/8|18/18|11/11|2/2|是|2|
|run-duel|8/8|20/20|12/12|2/2|是|2|
|run-map|4/4|0/0|7/7|0/0|是|1|
|run-map|5/5|0/0|7/7|0/0|是|3|
|run-passport|0/0|0/0|0/0|0/0|是|2|
|run-passport|2/2|17/17|8/8|0/0|是|2|

## 改前题面上传

仅列 texImage2D，按 GL 的格式估传输大小。空数据分配也记调用。重复须同句柄、同宽高和格式、上次与本次均为数组且逐字节相等。未对图片或画布读回比对，不根据地址判断。0 次重复不证明从不重传。

|题面|像素|格式|单次 MB|记录次数|其中重复|
|---|---|---|---:|---:|---:|
|q-choice|195×278|LA|0.10842|4|0|
|q-choice|512×512|LA|0.52429|4|0|
|q-choice|780×1110|RGBA|3.46320|4|0|
|q-image|195×276|RGBA|0.21528|9|1|
|q-image|1×1|RGBA|0.00000|16|0|
|q-image|48×48|RGBA|0.00922|16|0|
|q-image|4×1|RGBA|0.00002|4|0|
|q-image|512×512|RGBA|1.04858|4|0|
|q-image|617×490|RGBA|1.20932|4|0|
|q-image|635×504|RGBA|1.28016|8|0|
|q-image|643×510|RGBA|1.31172|4|0|
|q-match|1024×1|LA|0.00205|4|0|
|q-match|512×512|LA|0.52429|4|0|
|q-match|712×800|LA|1.13920|4|0|
|q-sorting|195×121|RGBA|0.09438|4|0|
|q-sorting|195×209|RGBA|0.16302|5|0|
|q-sorting|49×31|LA|0.00304|4|0|
|q-sorting|49×53|LA|0.00519|5|1|
|q-sorting|512×512|LA|0.52429|4|0|
|q-sorting|780×482|RGBA|1.50384|4|0|
|q-sorting|780×834|RGBA|2.60208|4|0|
|q-spell|195×161|LA|0.06279|102|27|
|q-spell|195×186|LA|0.07254|36|5|
|q-spell|1×1|L|0.00000|6|0|
|q-spell|1×1|LA|0.00000|6|0|
|q-spell|390×322|L|0.12558|24|23|
|q-spell|390×372|L|0.14508|5|4|
|q-spell|512×512|LA|0.52429|8|0|
|q-spell|780×644|RGBA|2.00928|4|0|
|q-spell|780×744|RGBA|2.32128|4|0|
|q-spell|98×81|LA|0.01588|24|23|
|q-spell|98×93|LA|0.01823|5|4|
|q-story|128×64|RGBA|0.03277|124|3|
|q-story|195×268|RGBA|0.20904|12|0|
|q-story|195×365|RGBA|0.28470|12|0|
|q-story|512×512|LA|0.52429|8|0|
|q-story|780×1072|RGBA|3.34464|7|0|
|q-story|780×1460|RGBA|4.55520|3|0|
