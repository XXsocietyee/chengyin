package com.chengyinhub.common.utils.file;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import org.springframework.web.multipart.MultipartFile;

/**
 * 去掉上传音视频里的位置、设备、作者、标题、注释、日期和封面元数据(mp4/m4a/mp3/wav/aac)。
 *
 * <p>mp4/m4a 不移动任何媒体字节:stco/co64 存的是绝对文件偏移,所以要去掉的 box 原地改成同尺寸
 * {@code free} 并把内容清零;时间元数据轨道(hdlr=meta,如 iPhone 定位轨)按它自己的 stsz/stsc/stco
 * 把 mdat 里的样本清零,再整轨改 free。mp3/aac 只截掉首尾标签,wav 只保留 fmt/fact/data。
 *
 * <p>读不懂就拒(fail closed):尺寸越界、样本区间重叠、层级过深、box 数超限都拒绝,绝不退回原文件。
 * 清理后再用 {@link #verifyClean} 独立复检一次结果,复检不过同样拒绝。线性时间,最多一份字节副本。
 */
public final class MediaMetadataStripper
{
    public static final String VIDEO_REJECTED = "无法读取视频，请更换 mp4 文件";
    public static final String AUDIO_REJECTED = "无法读取音频，请更换音频文件";

    static final int MAX_DEPTH = 8;
    static final int MAX_BOXES = 20_000;
    static final int MAX_SAMPLES = 2_000_000;
    static final int MAX_TAGS = 16;
    static final int MAX_CHUNKS = 4_096;

    private static final Set<String> HANDLED = Set.of("mp4", "m4a", "mp3", "wav", "aac");

    private MediaMetadataStripper()
    {
    }

    public static boolean handles(String extension)
    {
        return extension != null && HANDLED.contains(extension.toLowerCase(Locale.ROOT));
    }

    /**
     * 上传链入口:音视频返回清理后的新文件(文件名为中性的 {@code upload.<ext>},类型按扩展名规范化,
     * 大小为清理后字节数);其它类型原样返回。读不懂时抛 IllegalArgumentException(面向用户的中文提示)。
     */
    public static MultipartFile clean(MultipartFile file)
    {
        if (file == null)
        {
            return null;
        }
        String extension = FileUploadUtils.getExtension(file);
        if (!handles(extension))
        {
            return file;
        }
        extension = extension.toLowerCase(Locale.ROOT);
        byte[] bytes;
        try
        {
            bytes = file.getBytes();
        }
        catch (IOException e)
        {
            throw new IllegalArgumentException(rejectMessage(extension), e);
        }
        return new CleanedMediaFile(file.getName(), extension, clean(bytes, extension));
    }

    /**
     * 清理并复检。mp4/m4a 会<b>原地</b>改写传入数组并返回同一数组;mp3/aac/wav 返回新数组。
     */
    public static byte[] clean(byte[] bytes, String extension)
    {
        String ext = extension == null ? "" : extension.toLowerCase(Locale.ROOT);
        if (!handles(ext))
        {
            throw new IllegalArgumentException("不支持的文件类型");
        }
        try
        {
            if (bytes == null || bytes.length == 0)
            {
                throw new Malformed("empty");
            }
            byte[] out;
            switch (ext)
            {
                case "mp4":
                case "m4a":
                    out = new Mp4(bytes, true).clean();
                    break;
                case "mp3":
                    out = Mp3.clean(bytes);
                    break;
                case "wav":
                    out = Wav.clean(bytes);
                    break;
                default:
                    out = Adts.clean(bytes);
                    break;
            }
            verify(out, ext);
            return out;
        }
        catch (Malformed | IndexOutOfBoundsException | ArithmeticException | NegativeArraySizeException e)
        {
            throw new IllegalArgumentException(rejectMessage(ext), e);
        }
    }

    /** 独立复检:结果里不得再有带内容的 udta/meta/uuid、ID3、©xyz、ISO6709 等(真实音画样本之外)。 */
    public static void verifyClean(byte[] bytes, String extension)
    {
        String ext = extension == null ? "" : extension.toLowerCase(Locale.ROOT);
        try
        {
            verify(bytes, ext);
        }
        catch (Malformed | IndexOutOfBoundsException | ArithmeticException | NegativeArraySizeException e)
        {
            throw new IllegalArgumentException(rejectMessage(ext), e);
        }
    }

    static String rejectMessage(String extension)
    {
        return "mp4".equals(extension) ? VIDEO_REJECTED : AUDIO_REJECTED;
    }

    static String contentType(String extension)
    {
        switch (extension)
        {
            case "mp4": return "video/mp4";
            case "m4a": return "audio/mp4";
            case "mp3": return "audio/mpeg";
            case "wav": return "audio/wav";
            default: return "audio/aac";
        }
    }

    private static void verify(byte[] b, String ext)
    {
        if (b == null || b.length == 0) throw new Malformed("empty");
        switch (ext)
        {
            case "mp4":
            case "m4a":
                Mp4Verifier.verify(b);
                break;
            case "mp3":
                Mp3.verify(b);
                break;
            case "wav":
                Wav.verify(b);
                break;
            case "aac":
                Adts.verify(b);
                break;
            default:
                throw new Malformed("type");
        }
    }

    /** 结构读不懂;不带栈以免攻击文件放大日志。 */
    static final class Malformed extends RuntimeException
    {
        private static final long serialVersionUID = 1L;

        Malformed(String message)
        {
            super(message, null, false, false);
        }
    }

    // ------------------------------------------------------------------ helpers

    static int fourcc(String s)
    {
        byte[] a = s.getBytes(StandardCharsets.ISO_8859_1);
        return (a[0] & 255) << 24 | (a[1] & 255) << 16 | (a[2] & 255) << 8 | (a[3] & 255);
    }

    static int i32(byte[] b, int at)
    {
        return (b[at] & 255) << 24 | (b[at + 1] & 255) << 16 | (b[at + 2] & 255) << 8 | (b[at + 3] & 255);
    }

    static long u32(byte[] b, int at)
    {
        return Integer.toUnsignedLong(i32(b, at));
    }

    static long i64(byte[] b, int at)
    {
        return (u32(b, at) << 32) | u32(b, at + 4);
    }

    static long le32(byte[] b, int at)
    {
        return (b[at] & 255L) | (b[at + 1] & 255L) << 8 | (b[at + 2] & 255L) << 16 | (b[at + 3] & 255L) << 24;
    }

    static boolean ascii(byte[] b, int at, String s)
    {
        if (at < 0 || at + s.length() > b.length) return false;
        for (int i = 0; i < s.length(); i++)
        {
            if (b[at + i] != (byte) s.charAt(i)) return false;
        }
        return true;
    }

    static boolean allZero(byte[] b, int from, int to)
    {
        for (int i = from; i < to; i++)
        {
            if (b[i] != 0) return false;
        }
        return true;
    }

    static int syncsafe(byte[] b, int at)
    {
        int v = 0;
        for (int i = 0; i < 4; i++)
        {
            int x = b[at + i] & 255;
            if (x >= 0x80) throw new Malformed("id3 size");
            v = v << 7 | x;
        }
        return v;
    }

    /** ID3v2 头:"ID3"、版本 2..4、修订 != FF、4 字节 syncsafe 长度。 */
    static boolean id3Header(byte[] b, int at, int end)
    {
        if (end - at < 10 || !ascii(b, at, "ID3")) return false;
        int version = b[at + 3] & 255;
        if (version < 2 || version > 4 || (b[at + 4] & 255) == 0xFF) return false;
        for (int i = 6; i < 10; i++)
        {
            if ((b[at + i] & 255) >= 0x80) return false;
        }
        return true;
    }

    // ------------------------------------------------------------------ ISO BMFF (mp4 / m4a)

    static final int FTYP = fourcc("ftyp"), MOOV = fourcc("moov"), MDAT = fourcc("mdat"), FREE = fourcc("free"),
            SKIP = fourcc("skip"), WIDE = fourcc("wide"), MOOF = fourcc("moof"), MFRA = fourcc("mfra"),
            SIDX = fourcc("sidx"), STYP = fourcc("styp"), MVHD = fourcc("mvhd"), TRAK = fourcc("trak"),
            MVEX = fourcc("mvex"), IODS = fourcc("iods"), TREX = fourcc("trex"), TKHD = fourcc("tkhd"),
            EDTS = fourcc("edts"), TREF = fourcc("tref"), MDIA = fourcc("mdia"), MDHD = fourcc("mdhd"),
            HDLR = fourcc("hdlr"), MINF = fourcc("minf"), DINF = fourcc("dinf"), STBL = fourcc("stbl"),
            STSZ = fourcc("stsz"), STZ2 = fourcc("stz2"), STSC = fourcc("stsc"), STCO = fourcc("stco"),
            CO64 = fourcc("co64"), MFHD = fourcc("mfhd"), TRAF = fourcc("traf"), TFHD = fourcc("tfhd"),
            TRUN = fourcc("trun"), CMOV = fourcc("cmov"), UDTA = fourcc("udta"), META = fourcc("meta"),
            UUID = fourcc("uuid"), VIDE = fourcc("vide"), SOUN = fourcc("soun"), AUXV = fourcc("auxv"),
            STSD = fourcc("stsd"), DREF = fourcc("dref");

    /** 只保留真实画面/声音轨;其它 handler(meta/text/sbtl/subt/tmcd/fdsc/未知)样本清零、整轨改 free。 */
    static final Set<Integer> KEPT_HANDLERS = Set.of(VIDE, SOUN, AUXV);
    /** QuickTime 未压缩声音:stsz 里的样本大小可能是 1,真实帧长要从声音描述里算。 */
    static final Set<Integer> PCM_FORMATS = Set.of(fourcc("sowt"), fourcc("twos"), fourcc("raw "), fourcc("lpcm"),
            fourcc("in24"), fourcc("in32"), fourcc("fl32"), fourcc("fl64"), fourcc("ulaw"), fourcc("alaw"),
            fourcc("NONE"));

    /** 任何层级都要清掉的元数据 box。 */
    static final Set<Integer> METADATA_BOXES = Set.of(UDTA, META, UUID, fourcc("XMP_"), fourcc("ID32"),
            fourcc("cprt"), fourcc("loci"));
    static final Set<Integer> TOP_LEVEL_KEEP = Set.of(FTYP, MOOV, MDAT, FREE, SKIP, WIDE, MOOF, MFRA, SIDX, STYP);
    static final Set<Integer> MOOV_KEEP = Set.of(MVHD, TRAK, MVEX, IODS);
    static final Set<Integer> TRAK_KEEP = Set.of(TKHD, EDTS, TREF, MDIA, fourcc("tapt"), fourcc("trgr"),
            fourcc("clip"), fourcc("matt"), fourcc("load"), fourcc("imap"), fourcc("txas"));
    static final Set<Integer> MDIA_KEEP = Set.of(MDHD, HDLR, MINF, fourcc("elng"));
    static final Set<Integer> MOOF_KEEP = Set.of(MFHD, TRAF);
    static final Set<Integer> TRAF_KEEP = Set.of(TFHD, TRUN, fourcc("tfdt"), fourcc("sbgp"), fourcc("sgpd"),
            fourcc("subs"), fourcc("saiz"), fourcc("saio"), fourcc("senc"));
    static final Set<Integer> PADDING = Set.of(FREE, SKIP, WIDE);

    /** 常见工具写入的固定 handler 名;其它名字(可能含人名/设备名)清零。 */
    static final Set<String> FIXED_HANDLER_NAMES = Set.of("", "VideoHandler", "SoundHandler", "DataHandler",
            "Core Media Video", "Core Media Audio", "Core Media Data Handler", "Apple Video Media Handler",
            "Apple Sound Media Handler", "Apple Alias Data Handler", "Alias Data Handler",
            "ISO Media file produced by Google Inc.", "Mainconcept Video Media Handler", "L-SMASH Video Handler",
            "L-SMASH Audio Handler", "Bento4 Video Handler", "Bento4 Sound Handler", "GPAC ISO Video Handler",
            "GPAC ISO Audio Handler", "Video Media Handler", "Sound Media Handler", "Video", "Audio", "Sound");

    static boolean isMetadataBox(int type)
    {
        return METADATA_BOXES.contains(type) || (type >>> 24) == 0xA9;
    }

    /** 每个 box 的位置:start..end,header 字节数。 */
    static final class Box
    {
        final int start, header, end, type;

        Box(int start, int header, int end, int type)
        {
            this.start = start;
            this.header = header;
            this.end = end;
            this.type = type;
        }

        int data()
        {
            return start + header;
        }
    }

    /** 样本区间表:start/end/kind(0=音画 1=其它保留轨 2=元数据轨)。 */
    static final class Ranges
    {
        int[] start = new int[64], end = new int[64];
        byte[] kind = new byte[64];
        int size;

        void add(long from, long to, int k)
        {
            if (size >= MAX_SAMPLES) throw new Malformed("too many samples");
            if (size == start.length)
            {
                int n = size * 2;
                start = Arrays.copyOf(start, n);
                end = Arrays.copyOf(end, n);
                kind = Arrays.copyOf(kind, n);
            }
            start[size] = (int) from;
            end[size] = (int) to;
            kind[size] = (byte) k;
            size++;
        }

        /** 按起点排序后的下标;非空区间两两重叠即拒。 */
        int[] sortedCheckedNoOverlap()
        {
            long[] keys = new long[size];
            for (int i = 0; i < size; i++) keys[i] = ((long) start[i] << 32) | i;
            Arrays.sort(keys);
            int[] order = new int[size];
            long previousEnd = -1;
            for (int i = 0; i < size; i++)
            {
                int index = (int) keys[i];
                order[i] = index;
                if (end[index] == start[index]) continue;
                if (start[index] < previousEnd) throw new Malformed("overlapping samples");
                previousEnd = Math.max(previousEnd, end[index]);
            }
            return order;
        }
    }

    /**
     * mp4/m4a 解析器。mutate=true 时清理;false 时只读,供复检取真实音画样本区间。
     */
    static final class Mp4
    {
        final byte[] b;
        final boolean mutate;
        int boxes;
        final java.util.List<int[]> mdats = new java.util.ArrayList<int[]>();
        final java.util.Map<Integer, Integer> trackKinds = new java.util.HashMap<Integer, Integer>();
        final java.util.Map<Integer, Long> trexDefaultSize = new java.util.HashMap<Integer, Long>();
        final java.util.List<Box> metadataTraks = new java.util.ArrayList<Box>();
        final java.util.Set<Integer> removedTrackIds = new java.util.HashSet<Integer>();
        final java.util.List<Box> keptTrefs = new java.util.ArrayList<Box>();
        final Ranges ranges = new Ranges();
        /** 有 PCM 轨的真实帧长算不出时为 true:mdat 空隙不清零,只做特征串检索。 */
        boolean gapsUnknown;

        Mp4(byte[] bytes, boolean mutate)
        {
            this.b = bytes;
            this.mutate = mutate;
        }

        Box read(int at, int limit, boolean topLevel)
        {
            if (++boxes > MAX_BOXES) throw new Malformed("too many boxes");
            if (limit - at < 8) throw new Malformed("truncated header");
            long size = u32(b, at);
            int type = i32(b, at + 4);
            int header = 8;
            if (size == 1)
            {
                if (limit - at < 16) throw new Malformed("truncated header");
                size = i64(b, at + 8);
                header = 16;
            }
            else if (size == 0)
            {
                if (!topLevel) throw new Malformed("size 0 inside container");
                size = limit - at;
            }
            if (size < header || size > limit - at) throw new Malformed("box size out of range");
            return new Box(at, header, at + (int) size, type);
        }

        java.util.List<Box> children(Box parent, int depth)
        {
            if (depth > MAX_DEPTH) throw new Malformed("too deep");
            java.util.List<Box> list = new java.util.ArrayList<Box>();
            for (int at = parent.data(); at < parent.end; )
            {
                Box box = read(at, parent.end, false);
                list.add(box);
                at = box.end;
            }
            return list;
        }

        void blank(Box box)
        {
            if (!mutate) return;
            b[box.start + 4] = 'f';
            b[box.start + 5] = 'r';
            b[box.start + 6] = 'e';
            b[box.start + 7] = 'e';
            Arrays.fill(b, box.data(), box.end, (byte) 0);
        }

        void zeroPayload(Box box)
        {
            if (mutate) Arrays.fill(b, box.data(), box.end, (byte) 0);
        }

        /** 清零;只读复检模式下改为要求这段已经全是零。 */
        void clear(int from, int to)
        {
            if (mutate) Arrays.fill(b, from, to, (byte) 0);
            else if (!allZero(b, from, to)) throw new Malformed("content left");
        }

        byte[] clean()
        {
            java.util.List<Box> top = new java.util.ArrayList<Box>();
            for (int at = 0; at < b.length; )
            {
                Box box = read(at, b.length, true);
                top.add(box);
                at = box.end;
            }
            if (top.isEmpty() || top.get(0).type != FTYP) throw new Malformed("ftyp first");
            Box moov = null;
            for (Box box : top)
            {
                if (box.type == MOOV)
                {
                    if (moov != null) throw new Malformed("two moov");
                    moov = box;
                }
                else if (box.type == MDAT)
                {
                    mdats.add(new int[] { box.data(), box.end });
                }
            }
            if (moov == null) throw new Malformed("no moov");
            moov(moov);
            for (Box box : top)
            {
                if (box.type == FTYP || box.type == MDAT || box.type == MOOV || box.type == MFRA
                        || box.type == SIDX || box.type == STYP)
                {
                    continue;
                }
                if (box.type == MOOF)
                {
                    moof(box);
                }
                else if (PADDING.contains(box.type))
                {
                    zeroPayload(box);
                }
                else
                {
                    blank(box);
                }
            }
            int[] order = ranges.sortedCheckedNoOverlap();
            for (int i = 0; i < ranges.size; i++)
            {
                if (ranges.kind[i] == 2) clear(ranges.start[i], ranges.end[i]);
            }
            for (Box trak : metadataTraks) blank(trak);
            for (Box tref : keptTrefs)
            {
                if (referencesRemoved(tref)) blank(tref);
            }
            if (!gapsUnknown) clearGaps(order);
            return b;
        }

        /** mdat 里不属于任何保留样本的字节(旧 moov、被编辑器删掉的轨的样本等)清零。 */
        void clearGaps(int[] order)
        {
            int next = 0;
            for (int[] mdat : mdats)
            {
                int cursor = mdat[0];
                while (next < order.length && ranges.start[order[next]] < mdat[1])
                {
                    int index = order[next++];
                    if (ranges.kind[index] != 0) continue;
                    if (ranges.start[index] > cursor) clear(cursor, ranges.start[index]);
                    cursor = Math.max(cursor, ranges.end[index]);
                }
                if (cursor < mdat[1]) clear(cursor, mdat[1]);
            }
        }

        /** tref 子 box 里的 track_ID 只要有一个指向被删的轨,就整个 tref 改 free。 */
        boolean referencesRemoved(Box tref)
        {
            for (int at = tref.data(); at < tref.end; )
            {
                Box child = read(at, tref.end, false);
                for (int p = child.data(); p + 4 <= child.end; p += 4)
                {
                    if (removedTrackIds.contains(i32(b, p))) return true;
                }
                at = child.end;
            }
            return false;
        }

        void moov(Box moov)
        {
            for (Box box : children(moov, 1))
            {
                if (box.type == MVHD) zeroTimes(box);
                else if (box.type == TRAK) trak(box);
                else if (box.type == MVEX) mvex(box);
                else if (box.type == CMOV) throw new Malformed("compressed moov");
                else if (!MOOV_KEEP.contains(box.type)) blank(box);
            }
        }

        void mvex(Box mvex)
        {
            for (Box box : children(mvex, 2))
            {
                if (box.type == TREX)
                {
                    if (box.end - box.data() < 24) throw new Malformed("trex");
                    trexDefaultSize.put(i32(b, box.data() + 4), u32(b, box.data() + 16));
                }
                else if (isMetadataBox(box.type))
                {
                    blank(box);
                }
            }
        }

        void trak(Box trak)
        {
            Box tkhd = null, mdia = null, tref = null;
            for (Box box : children(trak, 2))
            {
                if (box.type == TREF)
                {
                    if (tref != null) throw new Malformed("two tref");
                    tref = box;
                }
                else if (box.type == TKHD)
                {
                    if (tkhd != null) throw new Malformed("two tkhd");
                    tkhd = box;
                }
                else if (box.type == MDIA)
                {
                    if (mdia != null) throw new Malformed("two mdia");
                    mdia = box;
                }
                else if (!TRAK_KEEP.contains(box.type))
                {
                    blank(box);
                }
            }
            if (tkhd == null || mdia == null) throw new Malformed("trak without tkhd/mdia");
            int version = b[tkhd.data()] & 255;
            int idAt = tkhd.data() + (version == 1 ? 20 : 12);
            if (idAt + 4 > tkhd.end) throw new Malformed("tkhd");
            int trackId = i32(b, idAt);
            zeroTimes(tkhd);
            Track track = new Track();
            mdia(mdia, track);
            int kind = KEPT_HANDLERS.contains(track.handler) ? 0 : 2;
            if (trackKinds.put(trackId, kind) != null) throw new Malformed("duplicate track id");
            if (kind == 0) sampleEntries(track);
            track.addRanges(this, kind);
            if (kind == 2)
            {
                metadataTraks.add(trak);
                removedTrackIds.add(trackId);
            }
            else if (tref != null)
            {
                keptTrefs.add(tref);
            }
        }

        /**
         * 画面样本描述的 32 字节 compressorname(常写相机品牌)清零;
         * PCM 声音按声音描述算真实帧长,算不出就不清 mdat 空隙。
         */
        void sampleEntries(Track track)
        {
            if (track.stsd == null) return;
            Box stsd = track.stsd;
            if (stsd.end - stsd.data() < 8) throw new Malformed("stsd");
            long count = u32(b, stsd.data() + 4);
            long seen = 0;
            for (int at = stsd.data() + 8; at < stsd.end; seen++)
            {
                Box entry = read(at, stsd.end, false);
                int data = entry.data();
                if (track.handler == VIDE || track.handler == AUXV)
                {
                    if (entry.end - data < 78) throw new Malformed("visual sample entry");
                    clear(data + 42, data + 74);
                }
                else if (seen == 0 && PCM_FORMATS.contains(entry.type))
                {
                    track.pcmFrameBytes = pcmFrameBytes(entry);
                    track.pcm = true;
                }
                at = entry.end;
            }
            if (seen != count) throw new Malformed("stsd count");
            if (track.pcm && (count != 1 || track.pcmFrameBytes <= 0)) gapsUnknown = true;
        }

        /** QuickTime 声音描述 v0/v1/v2 的每帧字节数;不认识返回 0。 */
        long pcmFrameBytes(Box entry)
        {
            int d = entry.data();
            if (entry.end - d < 28) return 0;
            int version = (b[d + 8] & 255) << 8 | (b[d + 9] & 255);
            if (version == 0)
            {
                int channels = (b[d + 16] & 255) << 8 | (b[d + 17] & 255);
                int bits = (b[d + 18] & 255) << 8 | (b[d + 19] & 255);
                if (entry.type == fourcc("ulaw") || entry.type == fourcc("alaw")) return channels;
                return bits % 8 == 0 ? (long) channels * (bits / 8) : 0;
            }
            if (version == 1 && entry.end - d >= 44) return u32(b, d + 36);
            if (version == 2 && entry.end - d >= 64 && u32(b, d + 60) == 1) return u32(b, d + 56);
            return 0;
        }

        void mdia(Box mdia, Track track)
        {
            boolean sawHandler = false;
            for (Box box : children(mdia, 3))
            {
                if (box.type == MDHD)
                {
                    zeroTimes(box);
                }
                else if (box.type == HDLR)
                {
                    if (sawHandler) throw new Malformed("two hdlr");
                    sawHandler = true;
                    track.handler = handler(box);
                }
                else if (box.type == MINF)
                {
                    plain(box, 4, track);
                }
                else if (!MDIA_KEEP.contains(box.type))
                {
                    blank(box);
                }
            }
            if (!sawHandler) throw new Malformed("mdia without hdlr");
        }

        /** minf/dinf/stbl:只清元数据 box,其余保留;stbl 记下样本表。 */
        void plain(Box parent, int depth, Track track)
        {
            for (Box box : children(parent, depth))
            {
                if (isMetadataBox(box.type))
                {
                    blank(box);
                }
                else if (box.type == HDLR)
                {
                    handler(box);
                }
                else if (box.type == DINF)
                {
                    plain(box, depth + 1, track);
                }
                else if (box.type == DREF)
                {
                    dref(box);
                }
                else if (box.type == STSD)
                {
                    if (track.stsd != null) throw new Malformed("two stsd");
                    track.stsd = box;
                }
                else if (box.type == STBL)
                {
                    if (track.stbl) throw new Malformed("two stbl");
                    track.stbl = true;
                    plain(box, depth + 1, track);
                }
                else if (box.type == STSZ || box.type == STZ2)
                {
                    if (track.stsz != null) throw new Malformed("two stsz");
                    track.stsz = box;
                }
                else if (box.type == STSC)
                {
                    if (track.stsc != null) throw new Malformed("two stsc");
                    track.stsc = box;
                }
                else if (box.type == STCO || box.type == CO64)
                {
                    if (track.stco != null) throw new Malformed("two stco");
                    track.stco = box;
                }
            }
        }

        /** 只接受自包含的数据引用;外部引用(alis/url 带路径)可能含人名,直接拒。自包含条目 flags 后清零。 */
        void dref(Box dref)
        {
            if (dref.end - dref.data() < 8) throw new Malformed("dref");
            long count = u32(b, dref.data() + 4);
            long seen = 0;
            for (int at = dref.data() + 8; at < dref.end; seen++)
            {
                Box entry = read(at, dref.end, false);
                if (entry.end - entry.data() < 4) throw new Malformed("dref entry");
                if ((b[entry.data() + 3] & 1) == 0) throw new Malformed("external data reference");
                clear(entry.data() + 4, entry.end);
                at = entry.end;
            }
            if (seen != count) throw new Malformed("dref count");
        }

        /** 读 handler_type;handler 名不是常见固定串就清零(保留尺寸)。 */
        int handler(Box hdlr)
        {
            int data = hdlr.data();
            if (hdlr.end - data < 24) throw new Malformed("hdlr");
            int type = i32(b, data + 8);
            int nameFrom = data + 24;
            if (!FIXED_HANDLER_NAMES.contains(handlerName(b, nameFrom, hdlr.end)))
            {
                clear(nameFrom, hdlr.end);
            }
            return type;
        }

        /** mvhd/tkhd/mdhd:version 0 两个 32 位、version 1 两个 64 位时间清零。 */
        void zeroTimes(Box box)
        {
            int data = box.data();
            if (box.end - data < 4) throw new Malformed("full box");
            int version = b[data] & 255;
            if (version > 1) throw new Malformed("version");
            int length = version == 1 ? 16 : 8;
            if (data + 4 + length > box.end) throw new Malformed("times");
            clear(data + 4, data + 4 + length);
        }

        void inMdat(long from, long to)
        {
            if (from < 0 || to < from || to > b.length) throw new Malformed("sample out of file");
            if (from == to) return;
            // mdats 按文件顺序收集,天然有序:二分找起点不大于 from 的最后一个
            int low = 0, high = mdats.size() - 1, found = -1;
            while (low <= high)
            {
                int mid = (low + high) >>> 1;
                if (mdats.get(mid)[0] <= from)
                {
                    found = mid;
                    low = mid + 1;
                }
                else
                {
                    high = mid - 1;
                }
            }
            if (found < 0 || to > mdats.get(found)[1]) throw new Malformed("sample outside mdat");
        }

        void moof(Box moof)
        {
            long implicitBase = moof.start;
            for (Box box : children(moof, 1))
            {
                if (box.type == TRAF)
                {
                    implicitBase = traf(box, moof.start, implicitBase);
                }
                else if (!MOOF_KEEP.contains(box.type))
                {
                    blank(box);
                }
            }
        }

        /** 碎片轨:按 tfhd/trun 算样本区间;碎片里出现元数据轨直接拒(不在此处改写)。 */
        long traf(Box traf, int moofStart, long implicitBase)
        {
            Box tfhd = null;
            java.util.List<Box> truns = new java.util.ArrayList<Box>();
            for (Box box : children(traf, 2))
            {
                if (box.type == TFHD)
                {
                    if (tfhd != null) throw new Malformed("two tfhd");
                    tfhd = box;
                }
                else if (box.type == TRUN)
                {
                    truns.add(box);
                }
                else if (!TRAF_KEEP.contains(box.type))
                {
                    blank(box);
                }
            }
            if (tfhd == null) throw new Malformed("traf without tfhd");
            int at = tfhd.data();
            if (tfhd.end - at < 8) throw new Malformed("tfhd");
            int flags = i32(b, at) & 0xFFFFFF;
            int trackId = i32(b, at + 4);
            Integer kind = trackKinds.get(trackId);
            if (kind == null) throw new Malformed("fragment of unknown track");
            if (kind == 2) throw new Malformed("fragmented metadata track");
            int p = at + 8;
            long base;
            if ((flags & 0x1) != 0)
            {
                base = i64(b, p);
                p += 8;
            }
            else
            {
                base = (flags & 0x20000) != 0 ? moofStart : implicitBase;
            }
            if ((flags & 0x2) != 0) p += 4;
            if ((flags & 0x8) != 0) p += 4;
            Long defaultSize = trexDefaultSize.get(trackId);
            if ((flags & 0x10) != 0)
            {
                if (p + 4 > tfhd.end) throw new Malformed("tfhd");
                defaultSize = u32(b, p);
                p += 4;
            }
            if ((flags & 0x20) != 0) p += 4;
            if (p > tfhd.end) throw new Malformed("tfhd");
            long position = base;
            for (Box trun : truns)
            {
                int q = trun.data();
                if (trun.end - q < 8) throw new Malformed("trun");
                int tf = i32(b, q) & 0xFFFFFF;
                long count = u32(b, q + 4);
                q += 8;
                if ((tf & 0x1) != 0)
                {
                    if (q + 4 > trun.end) throw new Malformed("trun");
                    position = base + i32(b, q);
                    q += 4;
                }
                if ((tf & 0x4) != 0) q += 4;
                int per = Integer.bitCount(tf & 0xF00) * 4;
                if (count > MAX_SAMPLES || q + count * per > trun.end) throw new Malformed("trun");
                for (long i = 0; i < count; i++)
                {
                    long size;
                    if ((tf & 0x100) != 0) q += 4;
                    if ((tf & 0x200) != 0)
                    {
                        size = u32(b, q);
                        q += 4;
                    }
                    else if (defaultSize != null)
                    {
                        size = defaultSize;
                    }
                    else
                    {
                        throw new Malformed("no sample size");
                    }
                    if ((tf & 0x400) != 0) q += 4;
                    if ((tf & 0x800) != 0) q += 4;
                    long next = position + size;
                    inMdat(position, next);
                    ranges.add(position, next, kind);
                    position = next;
                }
            }
            return position;
        }
    }

    static String handlerName(byte[] b, int from, int to)
    {
        int end = to;
        while (end > from && b[end - 1] == 0) end--;
        int start = from;
        // QuickTime 写 Pascal 串:首字节是长度
        if (end > start && (b[start] & 255) == end - start - 1) start++;
        for (int i = start; i < end; i++)
        {
            int c = b[i] & 255;
            if (c < 0x20 || c > 0x7E) return "\u0000non-ascii";
        }
        return new String(b, start, end - start, StandardCharsets.ISO_8859_1);
    }

    /** 一条 trak 的样本表。 */
    static final class Track
    {
        int handler;
        boolean stbl, pcm;
        long pcmFrameBytes;
        Box stsz, stsc, stco, stsd;

        void addRanges(Mp4 mp4, int kind)
        {
            byte[] b = mp4.b;
            if (stsz == null && stsc == null && stco == null) return;
            if (stsz == null || stsc == null || stco == null) throw new Malformed("incomplete sample table");
            int z = stsz.data();
            if (stsz.end - z < 12) throw new Malformed("stsz");
            long sampleCount = u32(b, z + 8);
            long fixedSize = 0;
            int fieldBits = 32;
            if (stsz.type == STSZ)
            {
                fixedSize = u32(b, z + 4);
                if (fixedSize == 0 && 12 + sampleCount * 4 > stsz.end - z) throw new Malformed("stsz");
                // QuickTime PCM:stsz 写 1,真实每帧字节数来自声音描述
                if (pcm && fixedSize != 0 && pcmFrameBytes > fixedSize) fixedSize = pcmFrameBytes;
            }
            else
            {
                fieldBits = b[z + 7] & 255;
                if (fieldBits != 4 && fieldBits != 8 && fieldBits != 16) throw new Malformed("stz2");
                if (12 + (sampleCount * fieldBits + 7) / 8 > stsz.end - z) throw new Malformed("stz2");
            }
            if (sampleCount > MAX_SAMPLES) throw new Malformed("too many samples");
            int c = stsc.data();
            if (stsc.end - c < 8) throw new Malformed("stsc");
            long entries = u32(b, c + 4);
            if (8 + entries * 12 > stsc.end - c) throw new Malformed("stsc");
            int o = stco.data();
            if (stco.end - o < 8) throw new Malformed("stco");
            long chunks = u32(b, o + 4);
            int width = stco.type == CO64 ? 8 : 4;
            if (8 + chunks * width > stco.end - o) throw new Malformed("stco");
            if (sampleCount == 0) return;
            if (entries == 0 || chunks == 0) throw new Malformed("empty sample table");
            long sample = 0;
            int entry = 0;
            for (long chunk = 1; chunk <= chunks && sample < sampleCount; chunk++)
            {
                while (entry + 1 < entries && u32(b, c + 8 + (entry + 1) * 12) <= chunk) entry++;
                long first = u32(b, c + 8 + entry * 12);
                if (entry == 0 && first != 1) throw new Malformed("stsc first chunk");
                if (entry + 1 < entries && u32(b, c + 8 + (entry + 1) * 12) <= first)
                    throw new Malformed("stsc order");
                long perChunk = u32(b, c + 8 + entry * 12 + 4);
                if (perChunk == 0 || perChunk > sampleCount - sample) throw new Malformed("stsc count");
                long position = width == 8 ? i64(b, o + 8 + (int) ((chunk - 1) * 8))
                        : u32(b, o + 8 + (int) ((chunk - 1) * 4));
                for (long i = 0; i < perChunk; i++, sample++)
                {
                    long size;
                    if (stsz.type == STSZ)
                    {
                        size = fixedSize != 0 ? fixedSize : u32(b, z + 12 + (int) (sample * 4));
                    }
                    else if (fieldBits == 16)
                    {
                        int at = z + 12 + (int) (sample * 2);
                        size = (b[at] & 255) << 8 | (b[at + 1] & 255);
                    }
                    else if (fieldBits == 8)
                    {
                        size = b[z + 12 + (int) sample] & 255;
                    }
                    else
                    {
                        int packed = b[z + 12 + (int) (sample / 2)] & 255;
                        size = sample % 2 == 0 ? packed >>> 4 : packed & 15;
                    }
                    long next = position + size;
                    mp4.inMdat(position, next);
                    mp4.ranges.add(position, next, kind);
                    position = next;
                }
            }
            if (sample != sampleCount) throw new Malformed("sample count mismatch");
        }
    }

    /** 复检:独立遍历结果的 box 树和字节,不复用清理时的判断。 */
    static final class Mp4Verifier
    {
        static final Set<Integer> CONTAINERS = Set.of(MOOV, TRAK, MDIA, MINF, DINF, STBL, EDTS, MVEX, MOOF, TRAF);

        static void verify(byte[] b)
        {
            Mp4 reader = new Mp4(b, false);
            reader.clean();
            for (int value : reader.trackKinds.values())
            {
                if (value == 2) throw new Malformed("metadata track left");
            }
            walk(b, 0, b.length, 0, true);
            // 真实音画样本之外的所有字节扫一遍位置/元数据特征串
            int[] order = reader.ranges.sortedCheckedNoOverlap();
            int at = 0;
            for (int index : order)
            {
                if (reader.ranges.kind[index] != 0) continue;
                scan(b, at, reader.ranges.start[index]);
                at = Math.max(at, reader.ranges.end[index]);
            }
            scan(b, at, b.length);
        }

        private static void walk(byte[] b, int from, int to, int depth, boolean top)
        {
            if (depth > MAX_DEPTH) throw new Malformed("too deep");
            for (int at = from; at < to; )
            {
                if (to - at < 8) throw new Malformed("truncated");
                long size = u32(b, at);
                int type = i32(b, at + 4);
                int header = 8;
                if (size == 1)
                {
                    size = i64(b, at + 8);
                    header = 16;
                }
                else if (size == 0 && top)
                {
                    size = to - at;
                }
                if (size < header || size > to - at) throw new Malformed("size");
                int end = at + (int) size, data = at + header;
                if (isMetadataBox(type)) throw new Malformed("metadata box left");
                if (top && !TOP_LEVEL_KEEP.contains(type)) throw new Malformed("unknown top-level box left");
                if (PADDING.contains(type) && !allZero(b, data, end)) throw new Malformed("padding with content");
                if (type == MVHD || type == TKHD || type == MDHD)
                {
                    int length = (b[data] & 255) == 1 ? 16 : 8;
                    if (!allZero(b, data + 4, data + 4 + length)) throw new Malformed("date left");
                }
                if (type == HDLR && !allZero(b, data + 24, end)
                        && !FIXED_HANDLER_NAMES.contains(handlerName(b, data + 24, end)))
                {
                    throw new Malformed("handler name left");
                }
                if (CONTAINERS.contains(type)) walk(b, data, end, depth + 1, false);
                at = end;
            }
        }

        private static void scan(byte[] b, int from, int to)
        {
            for (int i = from; i < to; i++)
            {
                int c = b[i] & 255;
                if (c == 0xA9 && i + 4 <= to && b[i + 1] == 'x' && b[i + 2] == 'y' && b[i + 3] == 'z')
                    throw new Malformed("location atom left");
                if (c == 'I' && (id3Header(b, i, to) || ascii(b, i, "ISO6709") && i + 7 <= to
                        || ascii(b, i, "ID32") && i + 4 <= to))
                    throw new Malformed("id3/location left");
                if (c == 'c' && i + 19 <= to && ascii(b, i, "com.apple.quicktime"))
                    throw new Malformed("quicktime key left");
                if (c == 'x' && i + 7 <= to && ascii(b, i, "xmpmeta"))
                    throw new Malformed("xmp left");
            }
        }
    }

    // ------------------------------------------------------------------ mp3

    static final class Mp3
    {
        private static final int[][] BITRATES = {
                { 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448 }, // V1 L1
                { 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384 },    // V1 L2
                { 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320 },     // V1 L3
                { 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256 },    // V2 L1
                { 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160 } };       // V2 L2/L3
        private static final int[][] RATES = { { 11025, 12000, 8000 }, null, { 22050, 24000, 16000 },
                { 44100, 48000, 32000 } };

        /** 帧长;不是合法帧头返回 -1。key 写入 [0] 供一致性检查。 */
        static int frameLength(byte[] b, int at, int end, int[] key)
        {
            if (end - at < 4 || (b[at] & 255) != 0xFF || (b[at + 1] & 0xE0) != 0xE0) return -1;
            int version = (b[at + 1] >> 3) & 3, layer = (b[at + 1] >> 1) & 3;
            int bitrateIndex = (b[at + 2] >> 4) & 15, rateIndex = (b[at + 2] >> 2) & 3;
            int padding = (b[at + 2] >> 1) & 1;
            if (version == 1 || layer == 0 || bitrateIndex == 0 || bitrateIndex == 15 || rateIndex == 3) return -1;
            boolean v1 = version == 3;
            int table = v1 ? 3 - layer : (layer == 3 ? 3 : 4);
            int bitrate = BITRATES[table][bitrateIndex - 1] * 1000;
            int rate = RATES[version][rateIndex];
            int length;
            if (layer == 3) length = (12 * bitrate / rate + padding) * 4;
            else if (layer == 1 && !v1) length = 72 * bitrate / rate + padding;
            else length = 144 * bitrate / rate + padding;
            int k = version << 4 | layer << 2 | rateIndex;
            if (key[0] < 0) key[0] = k;
            else if (key[0] != k) return -1;
            return length;
        }

        static byte[] clean(byte[] b)
        {
            return cleanFrames(b, Mp3::frameLength, 4);
        }

        static void verify(byte[] b)
        {
            verifyFrames(b, Mp3::frameLength, 4);
        }
    }

    /** 帧长函数:不是合法帧头返回负数。 */
    interface FrameLength
    {
        int of(byte[] b, int at, int end, int[] key);
    }

    static final int MAX_JUNK = 64 * 1024;
    static final int MIN_FRAMES_BEFORE_TAIL_CUT = 3;

    /**
     * mp3/aac 共用:去首尾标签;起点在 64 KiB 内找"连续两个合法帧";帧链断开时,
     * 已读够几帧且剩余不多就截掉剩余(含被截断的末帧),否则拒。只截不留。
     */
    static byte[] cleanFrames(byte[] b, FrameLength frame, int minLength)
    {
        int start = skipLeadingId3(b);
        int end = stripTrailingTags(b, start, b.length);
        int from = -1;
        for (int p = start; p <= end - minLength && p - start <= MAX_JUNK; p++)
        {
            int[] key = { -1 };
            int length = frame.of(b, p, end, key);
            if (length < minLength || length > end - p) continue;
            if (p + length == end || frame.of(b, p + length, end, key) >= minLength)
            {
                from = p;
                break;
            }
        }
        if (from < 0) throw new Malformed("no frames");
        int[] key = { -1 };
        int at = from, frames = 0;
        while (at < end)
        {
            int length = frame.of(b, at, end, key);
            if (length < minLength || length > end - at) break;
            at += length;
            frames++;
        }
        if (at < end && (frames < MIN_FRAMES_BEFORE_TAIL_CUT || end - at > MAX_JUNK))
            throw new Malformed("data after frames");
        return Arrays.copyOfRange(b, from, at);
    }

    /** 复检:无首尾标签,帧链从第 0 字节起正好覆盖到文件末尾。 */
    static void verifyFrames(byte[] b, FrameLength frame, int minLength)
    {
        if (ascii(b, 0, "ID3")) throw new Malformed("id3 left");
        if (stripTrailingTags(b, 0, b.length) != b.length) throw new Malformed("tail tag left");
        int[] key = { -1 };
        int at = 0, frames = 0;
        while (at < b.length)
        {
            int length = frame.of(b, at, b.length, key);
            if (length < minLength || length > b.length - at) throw new Malformed("not a frame");
            at += length;
            frames++;
        }
        if (frames == 0) throw new Malformed("no frames");
    }

    /** 开头连续的 ID3v2(含 v2.4 footer),再跳过标签后的零填充。 */
    static int skipLeadingId3(byte[] b)
    {
        int at = 0, tags = 0;
        while (b.length - at >= 3 && ascii(b, at, "ID3"))
        {
            if (!id3Header(b, at, b.length) || ++tags > MAX_TAGS) throw new Malformed("id3");
            int version = b[at + 3] & 255;
            long total = 10L + syncsafe(b, at + 6) + (version == 4 && (b[at + 5] & 0x10) != 0 ? 10 : 0);
            if (total > b.length - at) throw new Malformed("id3 size");
            at += (int) total;
            int zeros = 0;
            while (at < b.length && b[at] == 0)
            {
                if (++zeros > 65536) throw new Malformed("padding");
                at++;
            }
        }
        return at;
    }

    /** 从尾部剥 ID3v1/TAG+、APEv2、Lyrics3 v1/v2、追加的 ID3v2.4(footer "3DI"),可多层。 */
    static int stripTrailingTags(byte[] b, int start, int end)
    {
        for (int tags = 0; ; tags++)
        {
            if (tags > MAX_TAGS) throw new Malformed("too many tags");
            if (end - start >= 128 && ascii(b, end - 128, "TAG"))
            {
                end -= 128;
                if (end - start >= 227 && ascii(b, end - 227, "TAG+")) end -= 227;
                continue;
            }
            if (end - start >= 32 && ascii(b, end - 32, "APETAGEX"))
            {
                long size = le32(b, end - 32 + 12);
                boolean header = (le32(b, end - 32 + 20) & 0x80000000L) != 0;
                long total = size + (header ? 32 : 0);
                if (size < 32 || total > end - start) throw new Malformed("ape size");
                end -= (int) total;
                continue;
            }
            if (end - start >= 15 && ascii(b, end - 9, "LYRICS200"))
            {
                long size = 0;
                for (int i = end - 15; i < end - 9; i++)
                {
                    int d = b[i] - '0';
                    if (d < 0 || d > 9) throw new Malformed("lyrics size");
                    size = size * 10 + d;
                }
                long total = size + 15;
                if (total > end - start || !ascii(b, (int) (end - total), "LYRICSBEGIN"))
                    throw new Malformed("lyrics");
                end -= (int) total;
                continue;
            }
            if (end - start >= 20 && ascii(b, end - 9, "LYRICSEND"))
            {
                int found = -1;
                for (int i = end - 20; i >= Math.max(start, end - 5100 - 9); i--)
                {
                    if (ascii(b, i, "LYRICSBEGIN"))
                    {
                        found = i;
                        break;
                    }
                }
                if (found < 0) throw new Malformed("lyrics");
                end = found;
                continue;
            }
            if (end - start >= 20 && ascii(b, end - 10, "3DI"))
            {
                long total = 20L + syncsafe(b, end - 4);
                if (total > end - start || !ascii(b, (int) (end - total), "ID3")) throw new Malformed("id3 footer");
                end -= (int) total;
                continue;
            }
            return end;
        }
    }

    // ------------------------------------------------------------------ wav

    static final class Wav
    {
        static final Set<String> KEEP = Set.of("fmt ", "fact", "data");

        static byte[] clean(byte[] b)
        {
            int[][] kept = chunks(b, false);
            int total = 12;
            for (int[] chunk : kept) total = Math.addExact(total, 8 + chunk[1] + (chunk[1] & 1));
            byte[] out = new byte[total];
            System.arraycopy(b, 0, out, 0, 12);
            writeLe32(out, 4, total - 8);
            int at = 12;
            for (int[] chunk : kept)
            {
                System.arraycopy(b, chunk[0], out, at, 8 + chunk[1]);
                at += 8 + chunk[1] + (chunk[1] & 1); // 填充字节写 0
            }
            return out;
        }

        static void verify(byte[] b)
        {
            if (le32(b, 4) != b.length - 8L) throw new Malformed("riff size");
            for (int[] chunk : chunks(b, true))
            {
                int pad = chunk[0] + 8 + chunk[1];
                if ((chunk[1] & 1) == 1 && (pad >= b.length || b[pad] != 0)) throw new Malformed("pad");
            }
        }

        /** 返回要保留的块 {offset, size};strict 时出现其它块即拒。 */
        static int[][] chunks(byte[] b, boolean strict)
        {
            if (b.length < 12 || !ascii(b, 0, "RIFF") || !ascii(b, 8, "WAVE")) throw new Malformed("riff");
            long riffEnd = 8 + le32(b, 4);
            if (riffEnd > b.length || riffEnd < 12) throw new Malformed("riff size");
            java.util.List<int[]> kept = new java.util.ArrayList<int[]>();
            java.util.Set<String> seen = new java.util.HashSet<String>();
            int count = 0;
            for (long at = 12; at < riffEnd; )
            {
                if (++count > MAX_CHUNKS) throw new Malformed("too many chunks");
                if (riffEnd - at < 8) throw new Malformed("truncated chunk");
                String id = new String(b, (int) at, 4, StandardCharsets.ISO_8859_1);
                long size = le32(b, (int) at + 4);
                if (size > riffEnd - at - 8) throw new Malformed("chunk size");
                if (KEEP.contains(id))
                {
                    if (!seen.add(id)) throw new Malformed("duplicate " + id);
                    if ("data".equals(id) && !seen.contains("fmt ")) throw new Malformed("data before fmt");
                    kept.add(new int[] { (int) at, (int) size });
                }
                else if (strict)
                {
                    throw new Malformed("extra chunk left");
                }
                at += 8 + size + (size & 1);
            }
            if (!seen.contains("fmt ") || !seen.contains("data")) throw new Malformed("fmt/data missing");
            return kept.toArray(new int[0][]);
        }

        static void writeLe32(byte[] b, int at, long v)
        {
            b[at] = (byte) v;
            b[at + 1] = (byte) (v >> 8);
            b[at + 2] = (byte) (v >> 16);
            b[at + 3] = (byte) (v >> 24);
        }
    }

    // ------------------------------------------------------------------ aac (ADTS)

    static final class Adts
    {
        static int frameLength(byte[] b, int at, int end, int[] key)
        {
            if (end - at < 7 || (b[at] & 255) != 0xFF || (b[at + 1] & 0xF6) != 0xF0) return -1;
            int rateIndex = (b[at + 2] >> 2) & 15;
            if (rateIndex > 12) return -1;
            int length = (b[at + 3] & 3) << 11 | (b[at + 4] & 255) << 3 | (b[at + 5] & 255) >>> 5;
            int headerLength = (b[at + 1] & 1) == 1 ? 7 : 9;
            if (length < headerLength) return -1;
            int k = (b[at + 1] & 8) << 8 | (b[at + 2] & 0xFC);
            if (key[0] < 0) key[0] = k;
            else if (key[0] != k) return -1;
            return length;
        }

        static byte[] clean(byte[] b)
        {
            return cleanFrames(b, Adts::frameLength, 7);
        }

        static void verify(byte[] b)
        {
            verifyFrames(b, Adts::frameLength, 7);
        }
    }

    // ------------------------------------------------------------------ cleaned upload

    /** 清理后的上传文件:不带手机原始文件名,类型/大小与清理后字节一致。 */
    static final class CleanedMediaFile implements MultipartFile
    {
        private final String name;
        private final String extension;
        private final byte[] bytes;

        CleanedMediaFile(String name, String extension, byte[] bytes)
        {
            this.name = name == null ? "file" : name;
            this.extension = extension;
            this.bytes = bytes;
        }

        @Override
        public String getName()
        {
            return name;
        }

        @Override
        public String getOriginalFilename()
        {
            return "upload." + extension;
        }

        @Override
        public String getContentType()
        {
            return contentType(extension);
        }

        @Override
        public boolean isEmpty()
        {
            return bytes.length == 0;
        }

        @Override
        public long getSize()
        {
            return bytes.length;
        }

        @Override
        public byte[] getBytes()
        {
            return bytes.clone();
        }

        @Override
        public InputStream getInputStream()
        {
            return new ByteArrayInputStream(bytes);
        }

        @Override
        public void transferTo(File dest) throws IOException
        {
            Files.write(dest.toPath(), bytes);
        }
    }
}
