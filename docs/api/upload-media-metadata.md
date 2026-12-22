# 上传音视频的元数据清理(Upload media metadata removal)

适用入口:`POST /api/common/uploadOSS`(小程序/App 会员、商家、店员的所有音频与视频上传都走这条,见 `AppUploadService.prepareOssUpload`)。
实现:`chengyinhub-common/.../utils/file/MediaMetadataStripper.java`。图片仍按原样重编码去 EXIF(`UploadImagePolicy.sanitizeMetadata`)。

## 处理哪些文件

| 扩展名 | 去掉什么 | 怎么去 |
| --- | --- | --- |
| mp4 / m4a | `udta`、`meta`、`uuid`(XMP 等)、`XMP_`、`ID32`、`cprt`、`loci`、所有 `©…` box(文件顶层、moov、trak、mdia、minf/stbl、moof/traf 都查);顶层除 ftyp/moov/mdat/free/skip/wide/moof/mfra/sidx/styp 外的未知 box;已有 free/skip/wide 的内容;mvhd/tkhd/mdhd 的创建与修改时间;不是常见固定串的 hdlr 名;画面样本描述里 32 字节的 `compressorname`(常写相机品牌);自包含 `dref` 条目 flags 之后的内容;**除画面(`vide`)、声音(`soun`)、辅助画面(`auxv`)外的所有轨**——时间元数据(`meta`,如 iPhone 定位轨)、文字/字幕(`text`/`sbtl`/`subt`,有的相机/无人机把坐标写成文字)、时间码(`tmcd`)、`fdsc` 与未知轨——连同样本;指向被删轨的 `tref`;**`mdat` 里不属于任何保留样本的字节**(旧 moov 残留、被编辑器删掉的轨的样本等) | 原地改写:box 尺寸不变、类型改 `free`、内容清零;被删轨的样本按它自己的 stsz/stsc/stco/co64 在 mdat 里清零。**不移动任何字节**,文件长度不变。QuickTime 未压缩声音(`sowt`/`twos`/`raw `/`lpcm`/`in24`…)的 stsz 可能写 1,真实帧长从声音描述算;算不出时 mdat 空隙原样保留,只做特征串检索 |
| mp3 | 开头的 ID3v2(可多个,含 v2.4 footer);结尾的 ID3v1、`TAG+`、APEv2、Lyrics3 v1/v2、追加的 ID3v2.4;标签与首帧之间、末帧之后的零或杂字节 | 截掉首尾;音频帧(含 Xing/Info/LAME 信息帧)原样保留。起点在标签后 64 KiB 内找"连续两个合法帧";帧链断开时,已读到至少 3 帧且剩余不超过 64 KiB 就截掉剩余(含被截断的末帧),否则拒。只截不留 |
| wav | 除 `fmt `、`fact`、`data` 外的所有块(LIST/INFO、bext、iXML、`id3 `、cue 等) | 重写 RIFF 头,大小与填充字节按规范 |
| aac (ADTS) | 开头的 ID3 标签、结尾的标签;首帧前、末帧后的零或杂字节 | 截掉;ADTS 帧原样保留;起点与末尾规则同 mp3 |

位置(©xyz、`com.apple.quicktime.location.ISO6709`、定位轨)、设备型号与系统版本、作者/艺术家、标题、注释、录制日期、封面图都在上表范围内。

## App 可以依赖什么

- 存下来的文件就是清理后的文件;之后的审核、存储、返回的 `byteSize` / `mimeType` 都基于清理后的字节。
- 声音与画面不变:同样的画面/声音轨、时长、编辑列表、旋转(tkhd 矩阵)、每个音画样本逐字节相同。文字、字幕、章节、时间码和元数据轨不保留。
- 存储时的文件名是服务端生成的随机名 + 扩展名;手机上的原始文件名不会传下去。
- 读不懂的文件直接拒绝,不会退回去存原文件:视频提示「无法读取视频，请更换 mp4 文件」,音频提示「无法读取音频，请更换音频文件」(HTTP 400)。会被拒的情况:尺寸越界或互相矛盾、样本区间重叠或落在 mdat 外、层级过深、box/块数超上限、碎片文件里含要删的轨、压缩的 moov(cmov)、外部数据引用(`dref` 指向别的文件)、wav 有多个 data 块、mp3/aac 首帧前或末帧后的杂字节超过 64 KiB 等。
- 清理后还有一道独立复检(不得留下带内容的 udta/meta/uuid、非音画轨、未清零的 mdat 空隙/compressorname/dref;音画样本之外不得出现 ID3、©xyz、ISO6709、XMP、QuickTime 元数据 key;mp3/aac 帧链须正好覆盖整个文件),不通过同样拒绝。

## 不包括

- **已经存下的文件不变**。需要另行批准的清理任务,本改动不做。
- 编码器写进音画样本内部的信息(例如 x264 在第一帧 SEI 里写的编码参数)属于样本本身,保持不变。
- 外部小游戏包(`/api/external-game/submissions`)里的 mp3/wav 不在此处理:包有作者签的内容摘要,改字节会让摘要失效。
