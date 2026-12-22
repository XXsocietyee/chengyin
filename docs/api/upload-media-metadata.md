# 上传音视频的元数据清理(Upload media metadata removal)

适用入口:`POST /api/common/uploadOSS`(小程序/App 会员、商家、店员的所有音频与视频上传都走这条,见 `AppUploadService.prepareOssUpload`)。
实现:`chengyinhub-common/.../utils/file/MediaMetadataStripper.java`。图片仍按原样重编码去 EXIF(`UploadImagePolicy.sanitizeMetadata`)。

## 处理哪些文件

| 扩展名 | 去掉什么 | 怎么去 |
| --- | --- | --- |
| mp4 / m4a | `udta`、`meta`、`uuid`(XMP 等)、`XMP_`、`ID32`、`cprt`、`loci`、所有 `©…` box(文件顶层、moov、trak、mdia、minf/stbl、moof/traf 都查);顶层除 ftyp/moov/mdat/free/skip/wide/moof/mfra/sidx/styp 外的未知 box;已有 free/skip/wide 的内容;mvhd/tkhd/mdhd 的创建与修改时间;不是常见固定串的 hdlr 名;时间元数据轨(hdlr=`meta`,如 iPhone 定位轨)及其样本 | 原地改写:box 尺寸不变、类型改 `free`、内容清零;元数据轨样本按它自己的 stsz/stsc/stco/co64 在 mdat 里清零。**不移动任何字节**,文件长度不变 |
| mp3 | 开头的 ID3v2(可多个,含 v2.4 footer);结尾的 ID3v1、`TAG+`、APEv2、Lyrics3 v1/v2、追加的 ID3v2.4 | 截掉首尾;音频帧(含 Xing/Info/LAME 信息帧)原样保留 |
| wav | 除 `fmt `、`fact`、`data` 外的所有块(LIST/INFO、bext、iXML、`id3 `、cue 等) | 重写 RIFF 头,大小与填充字节按规范 |
| aac (ADTS) | 开头的 ID3 标签、结尾的标签 | 截掉;ADTS 帧原样保留 |

位置(©xyz、`com.apple.quicktime.location.ISO6709`、定位轨)、设备型号与系统版本、作者/艺术家、标题、注释、录制日期、封面图都在上表范围内。

## App 可以依赖什么

- 存下来的文件就是清理后的文件;之后的审核、存储、返回的 `byteSize` / `mimeType` 都基于清理后的字节。
- 声音与画面不变:同样的轨道、时长、编辑列表、旋转(tkhd 矩阵)、每个音画样本逐字节相同。
- 存储时的文件名是服务端生成的随机名 + 扩展名;手机上的原始文件名不会传下去。
- 读不懂的文件直接拒绝,不会退回去存原文件:视频提示「无法读取视频，请更换 mp4 文件」,音频提示「无法读取音频，请更换音频文件」(HTTP 400)。会被拒的情况:尺寸越界或互相矛盾、样本区间重叠或落在 mdat 外、层级过深、box/块数超上限、碎片文件里含元数据轨、压缩的 moov(cmov)、wav 有多个 data 块等。
- 清理后还有一道独立复检(音画样本之外不得出现 ID3、©xyz、ISO6709、XMP、QuickTime 元数据 key,不得留下带内容的 udta/meta/uuid),不通过同样拒绝。

## 不包括

- **已经存下的文件不变**。需要另行批准的清理任务,本改动不做。
- 编码器写进音画样本内部的信息(例如 x264 在第一帧 SEI 里写的编码参数)属于样本本身,保持不变。
- 外部小游戏包(`/api/external-game/submissions`)里的 mp3/wav 不在此处理:包有作者签的内容摘要,改字节会让摘要失效。
