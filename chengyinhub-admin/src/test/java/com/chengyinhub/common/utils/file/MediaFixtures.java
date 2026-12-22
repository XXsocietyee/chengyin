package com.chengyinhub.common.utils.file;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * 在代码里拼出最小可解析的音视频文件,不下载、不含任何真人媒体。
 * 位置一律是虚构的大西洋公海坐标 {@link #SEA};设备/作者都是虚构名字。
 */
public final class MediaFixtures
{
    /** 虚构坐标:赤道附近大西洋公海。 */
    public static final String SEA = "+00.1234-020.5678/";
    public static final String DEVICE = "Testphone 1";
    public static final String AUTHOR = "Example Author";
    public static final String PLACE_TITLE = "Open Sea Spot";
    public static final String LOCATION_KEY = "com.apple.quicktime.location.ISO6709";
    /** 旋转 90° 的 tkhd 矩阵。 */
    public static final int[] ROTATE_90 = { 0, 0x10000, 0, -0x10000, 0, 0, 0, 0, 0x40000000 };

    private MediaFixtures()
    {
    }

    // ------------------------------------------------------------------ bytes

    public static byte[] cat(byte[]... parts)
    {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] part : parts) out.writeBytes(part);
        return out.toByteArray();
    }

    public static byte[] be16(int v)
    {
        return new byte[] { (byte) (v >> 8), (byte) v };
    }

    public static byte[] be32(long v)
    {
        return new byte[] { (byte) (v >> 24), (byte) (v >> 16), (byte) (v >> 8), (byte) v };
    }

    public static byte[] be64(long v)
    {
        return cat(be32(v >>> 32), be32(v));
    }

    public static byte[] le32(long v)
    {
        return new byte[] { (byte) v, (byte) (v >> 8), (byte) (v >> 16), (byte) (v >> 24) };
    }

    public static byte[] le16(int v)
    {
        return new byte[] { (byte) v, (byte) (v >> 8) };
    }

    public static byte[] text(String s)
    {
        return s.getBytes(StandardCharsets.ISO_8859_1);
    }

    public static byte[] pattern(int length, int seed)
    {
        byte[] b = new byte[length];
        int x = seed * 7919 + 17;
        for (int i = 0; i < length; i++)
        {
            x = x * 1103515245 + 12345;
            // 只用 0x30..0x5f 之间偶数位,避开 'TAG'、'ID3'、0xFF 帧同步等特征
            b[i] = (byte) (0x30 + ((x >>> 16) & 0x0E));
        }
        return b;
    }

    public static int indexOf(byte[] haystack, byte[] needle)
    {
        outer:
        for (int i = 0; i + needle.length <= haystack.length; i++)
        {
            for (int j = 0; j < needle.length; j++)
            {
                if (haystack[i + j] != needle[j]) continue outer;
            }
            return i;
        }
        return -1;
    }

    public static boolean contains(byte[] haystack, String needle)
    {
        return indexOf(haystack, text(needle)) >= 0;
    }

    // ------------------------------------------------------------------ ISO BMFF

    public static byte[] box(String type, byte[]... payload)
    {
        byte[] data = cat(payload);
        return cat(be32(8 + data.length), text(type), data);
    }

    public static byte[] box(int type, byte[]... payload)
    {
        byte[] data = cat(payload);
        return cat(be32(8 + data.length), be32(type), data);
    }

    /** size=1 + 64 位 largesize。 */
    public static byte[] largeBox(String type, byte[]... payload)
    {
        byte[] data = cat(payload);
        return cat(be32(1), text(type), be64(16 + data.length), data);
    }

    public static byte[] full(String type, int version, int flags, byte[]... payload)
    {
        return box(type, cat(new byte[] { (byte) version }, new byte[] { (byte) (flags >> 16), (byte) (flags >> 8), (byte) flags }), cat(payload));
    }

    public static byte[] ftyp(String brand)
    {
        return box("ftyp", text(brand), be32(0), text(brand), text("isom"));
    }

    /** iPhone 式 moov/udta:©xyz 位置 + ©mak/©mod/©swr/©day + ©ART 作者。 */
    public static byte[] appleUdta()
    {
        return box("udta", qtString("\u00a9xyz", SEA), qtString("\u00a9mak", "Example Maker"),
                qtString("\u00a9mod", DEVICE), qtString("\u00a9swr", "17.0"),
                qtString("\u00a9day", "2026-12-22T10:00:00Z"), qtString("\u00a9ART", AUTHOR),
                box("cprt", be32(0), text("(c) " + AUTHOR)), box("loci", be32(0), text(PLACE_TITLE)));
    }

    public static byte[] qtString(String type, String value)
    {
        return box(type, be16(value.length()), be16(0x15c7), text(value));
    }

    /** QuickTime moov/meta:hdlr mdta + keys(location ISO6709) + ilst(值是 SEA) + 封面。 */
    public static byte[] appleMeta()
    {
        byte[] key = text(LOCATION_KEY);
        byte[] model = text("com.apple.quicktime.model");
        return box("meta",
                full("hdlr", 0, 0, be32(0), text("mdta"), new byte[12], new byte[1]),
                full("keys", 0, 0, be32(2), be32(8 + key.length), text("mdta"), key,
                        be32(8 + model.length), text("mdta"), model),
                box("ilst",
                        box(1, box("data", be32(1), be32(0), text(SEA))),
                        box(2, box("data", be32(1), be32(0), text(DEVICE))),
                        box("covr", box("data", be32(13), be32(0), pattern(64, 9)))));
    }

    /** Adobe XMP uuid box。 */
    public static byte[] xmpUuid()
    {
        byte[] uuid = { (byte) 0xBE, 0x7A, (byte) 0xCF, (byte) 0xCB, (byte) 0x97, (byte) 0xA9, 0x42, (byte) 0xE8,
                (byte) 0x9C, 0x71, (byte) 0x99, (byte) 0x94, (byte) 0x91, (byte) 0xE3, (byte) 0xAF, (byte) 0xAC };
        return box("uuid", uuid, text("<x:xmpmeta xmlns:x='adobe:ns:meta/'><dc:creator>" + AUTHOR
                + "</dc:creator><exif:GPSLatitude>0,7.404N</exif:GPSLatitude></x:xmpmeta>"));
    }

    public static final class Track
    {
        public String handler = "vide";
        public String handlerName = "VideoHandler";
        public final List<byte[]> samples = new ArrayList<byte[]>();
        public int perChunk = 2;
        public boolean co64;
        public int version;
        public int id;
        public int[] matrix = ROTATE_90;
        public byte[] trakExtra = new byte[0];
        public byte[] mdiaExtra = new byte[0];
        public byte[] stblExtra = new byte[0];
        /** stsd 的样本描述条目;null 时写 0 条。 */
        public List<byte[]> stsdEntries;
        /** 非空时替换默认的自包含 dref。 */
        public byte[] dref;
        /** >0:QuickTime PCM,每个"样本"是一帧这么多字节,stsz 写固定大小 1。 */
        public int pcmFrameBytes;
        /** 非负时与该轨共用 chunk 偏移(制造样本区间重叠)。 */
        public int shareOffsetsWith = -1;
        public long offsetDelta;
        /** 构建后每个样本的绝对位置。 */
        public long[] positions;

        public Track samples(int count, int size, int seed)
        {
            for (int i = 0; i < count; i++) samples.add(pattern(size + i % 7, seed * 31 + i));
            return this;
        }
    }

    public static final class Movie
    {
        public String brand = "qt  ";
        public final List<Track> tracks = new ArrayList<Track>();
        public byte[] beforeMoov = new byte[0];
        public byte[] moovExtra = new byte[0];
        public byte[] afterAll = new byte[0];
        public boolean moovFirst = true;
        public boolean largeMdat;
        public boolean mdatSizeZero;
        public int mvhdVersion;
        public int timeSeconds = 1;
        /** 追加在 mdat 末尾、不属于任何样本的残留字节。 */
        public byte[] mdatExtra = new byte[0];

        public Track track(String handler)
        {
            Track track = new Track();
            track.handler = handler;
            track.handlerName = "soun".equals(handler) ? "SoundHandler" : "meta".equals(handler)
                    ? "Core Media Metadata" : "VideoHandler";
            track.id = tracks.size() + 1;
            tracks.add(track);
            return track;
        }

        public byte[] build()
        {
            byte[] ftyp = ftyp(brand);
            int mdatHeader = largeMdat ? 16 : 8;
            byte[] probe = moov(0);
            long mdatStart = moovFirst ? ftyp.length + beforeMoov.length + probe.length
                    : ftyp.length + beforeMoov.length;
            long dataStart = mdatStart + mdatHeader;
            ByteArrayOutputStream mdat = new ByteArrayOutputStream();
            for (Track track : tracks)
            {
                track.positions = new long[track.samples.size()];
                if (track.shareOffsetsWith >= 0)
                {
                    long[] other = tracks.get(track.shareOffsetsWith).positions;
                    System.arraycopy(other, 0, track.positions, 0, track.positions.length);
                    continue;
                }
                for (int i = 0; i < track.samples.size(); i++)
                {
                    track.positions[i] = dataStart + mdat.size();
                    mdat.writeBytes(track.samples.get(i));
                }
            }
            byte[] moov = moov(1);
            mdat.writeBytes(mdatExtra);
            byte[] payload = mdat.toByteArray();
            byte[] mdatBox = largeMdat ? cat(be32(1), text("mdat"), be64(16 + payload.length), payload)
                    : cat(be32(mdatSizeZero ? 0 : 8 + payload.length), text("mdat"), payload);
            return moovFirst ? cat(ftyp, beforeMoov, moov, mdatBox, afterAll)
                    : cat(ftyp, beforeMoov, mdatBox, moov, afterAll);
        }

        private byte[] moov(int pass)
        {
            byte[] mvhd = mvhdVersion == 1
                    ? full("mvhd", 1, 0, be64(0x1122334455L), be64(0x1122334466L), be32(1000), be64(timeSeconds * 1000L),
                            be32(0x10000), be16(0x100), new byte[10], matrix(ROTATE_IDENTITY), new byte[24], be32(9))
                    : full("mvhd", 0, 0, be32(0xDEADBEEFL), be32(0xDEADBEF0L), be32(1000), be32(timeSeconds * 1000L),
                            be32(0x10000), be16(0x100), new byte[10], matrix(ROTATE_IDENTITY), new byte[24], be32(9));
            ByteArrayOutputStream traks = new ByteArrayOutputStream();
            for (Track track : tracks) traks.writeBytes(trak(track, pass));
            return box("moov", mvhd, traks.toByteArray(), moovExtra);
        }

        private byte[] trak(Track t, int pass)
        {
            byte[] tkhd = t.version == 1
                    ? full("tkhd", 1, 3, be64(0x1122334455L), be64(0x1122334466L), be32(t.id), be32(0),
                            be64(timeSeconds * 1000L), new byte[8], be16(0), be16(0), be16(0x100), be16(0),
                            matrix(t.matrix), be32(320 << 16), be32(240 << 16))
                    : full("tkhd", 0, 3, be32(0xDEADBEEFL), be32(0xDEADBEF0L), be32(t.id), be32(0),
                            be32(timeSeconds * 1000L), new byte[8], be16(0), be16(0), be16(0x100), be16(0),
                            matrix(t.matrix), be32(320 << 16), be32(240 << 16));
            byte[] mdhd = t.version == 1
                    ? full("mdhd", 1, 0, be64(0x1122334455L), be64(0x1122334466L), be32(1000), be64(timeSeconds * 1000L),
                            be16(0x55c4), be16(0))
                    : full("mdhd", 0, 0, be32(0xDEADBEEFL), be32(0xDEADBEF0L), be32(1000), be32(timeSeconds * 1000L),
                            be16(0x55c4), be16(0));
            byte[] name = cat(text(t.handlerName), new byte[1]);
            byte[] hdlr = full("hdlr", 0, 0, be32(0), text(t.handler), new byte[12], name);
            byte[] header = "vide".equals(t.handler) ? full("vmhd", 0, 1, new byte[8])
                    : "soun".equals(t.handler) ? full("smhd", 0, 0, new byte[4]) : full("nmhd", 0, 0);
            byte[] dinf = box("dinf", t.dref != null ? t.dref : full("dref", 0, 0, be32(1), full("url ", 0, 1)));
            byte[] stsd = t.stsdEntries == null ? full("stsd", 0, 0, be32(0))
                    : full("stsd", 0, 0, be32(t.stsdEntries.size()), cat(t.stsdEntries.toArray(new byte[0][])));
            byte[] stbl = box("stbl", stsd,
                    full("stts", 0, 0, be32(1), be32(t.samples.size()), be32(1)),
                    stsc(t), stsz(t), stco(t, pass), t.stblExtra);
            byte[] minf = box("minf", header, dinf, stbl);
            byte[] mdia = box("mdia", mdhd, hdlr, minf, t.mdiaExtra);
            byte[] edts = box("edts", full("elst", 0, 0, be32(1), be32(timeSeconds * 1000L), be32(0), be32(0x10000)));
            return box("trak", tkhd, edts, mdia, t.trakExtra);
        }

        private static byte[] stsc(Track t)
        {
            int n = t.samples.size(), full = n / t.perChunk, rest = n % t.perChunk;
            if (rest == 0 || full == 0)
                return full("stsc", 0, 0, be32(1), be32(1), be32(full == 0 ? rest : t.perChunk), be32(1));
            return full("stsc", 0, 0, be32(2), be32(1), be32(t.perChunk), be32(1), be32(full + 1), be32(rest), be32(1));
        }

        private static byte[] stsz(Track t)
        {
            if (t.pcmFrameBytes > 0) return full("stsz", 0, 0, be32(1), be32(t.samples.size()));
            ByteArrayOutputStream sizes = new ByteArrayOutputStream();
            for (byte[] s : t.samples) sizes.writeBytes(be32(s.length));
            return full("stsz", 0, 0, be32(0), be32(t.samples.size()), sizes.toByteArray());
        }

        private static byte[] stco(Track t, int pass)
        {
            int n = t.samples.size(), chunks = (n + t.perChunk - 1) / t.perChunk;
            ByteArrayOutputStream offsets = new ByteArrayOutputStream();
            for (int c = 0; c < chunks; c++)
            {
                long offset = pass == 0 || t.positions == null ? 0 : t.positions[c * t.perChunk] + t.offsetDelta;
                offsets.writeBytes(t.co64 ? be64(offset) : be32(offset));
            }
            return full(t.co64 ? "co64" : "stco", 0, 0, be32(chunks), offsets.toByteArray());
        }
    }

    /** 画面样本描述(VisualSampleEntry),compressorname 32 字节。 */
    public static byte[] visualEntry(String format, String compressorName)
    {
        byte[] name = new byte[32];
        name[0] = (byte) compressorName.length();
        System.arraycopy(text(compressorName), 0, name, 1, compressorName.length());
        return box(format, new byte[6], be16(1), be16(0), be16(0), new byte[12], be16(320), be16(240),
                be32(0x480000), be32(0x480000), be32(0), be16(1), name, be16(0x18), be16(0xFFFF),
                box("avcC", new byte[] { 1, 0x42, 0, 0x1E, (byte) 0xFF }));
    }

    /** QuickTime 声音描述 v0。 */
    public static byte[] soundEntry(String format, int channels, int bits)
    {
        return box(format, new byte[6], be16(1), be16(0), be16(0), be32(0), be16(channels), be16(bits),
                be16(0), be16(0), be32(8000L << 16));
    }

    static final int[] ROTATE_IDENTITY = { 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000 };

    public static byte[] matrix(int[] m)
    {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (int v : m) out.writeBytes(be32(v));
        return out.toByteArray();
    }

    /** 一个典型 iPhone 式视频:视频+音频轨、moov/udta ©xyz、moov/meta 位置 key。 */
    public static Movie iphoneLikeMovie()
    {
        Movie movie = new Movie();
        movie.track("vide").samples(5, 40, 1);
        movie.track("soun").samples(4, 24, 2);
        movie.moovExtra = cat(appleUdta(), appleMeta());
        return movie;
    }

    // ------------------------------------------------------------------ mp3

    /** MPEG-1 Layer III 128 kbps 44.1 kHz,不带 padding:每帧 417 字节。 */
    public static byte[] mp3Frame(int seed)
    {
        return cat(new byte[] { (byte) 0xFF, (byte) 0xFB, (byte) 0x90, 0x40 }, pattern(413, seed));
    }

    /** 首帧是 Xing/LAME 信息帧(LAME 写的标准位置:立体声 side info 32 字节之后)。 */
    public static byte[] mp3XingFrame()
    {
        byte[] frame = mp3Frame(99);
        byte[] xing = cat(text("Xing"), be32(0x0F), be32(3), be32(417 * 4), new byte[100], be32(0),
                text("LAME3.100"));
        System.arraycopy(xing, 0, frame, 36, xing.length);
        return frame;
    }

    public static byte[] mp3Frames()
    {
        return cat(mp3XingFrame(), mp3Frame(1), mp3Frame(2), mp3Frame(3));
    }

    public static byte[] syncsafe(int v)
    {
        return new byte[] { (byte) ((v >> 21) & 0x7F), (byte) ((v >> 14) & 0x7F), (byte) ((v >> 7) & 0x7F), (byte) (v & 0x7F) };
    }

    private static byte[] id3v23Frame(String id, String value)
    {
        byte[] data = cat(new byte[1], text(value));
        return cat(text(id), be32(data.length), be16(0), data);
    }

    private static byte[] id3v24Frame(String id, byte[] data)
    {
        return cat(text(id), syncsafe(data.length), be16(0), data);
    }

    public static byte[] id3v23()
    {
        byte[] body = cat(id3v23Frame("TIT2", PLACE_TITLE), id3v23Frame("TPE1", AUTHOR),
                id3v23Frame("TDRC", "2026-12-22"), id3v23Frame("TXXX", "location\0" + SEA), new byte[32]);
        return cat(text("ID3"), new byte[] { 3, 0, 0 }, syncsafe(body.length), body);
    }

    /** ID3v2.4 带 footer("3DI")。 */
    public static byte[] id3v24WithFooter()
    {
        byte[] body = cat(id3v24Frame("TIT2", cat(new byte[] { 3 }, text(PLACE_TITLE))),
                id3v24Frame("APIC", cat(new byte[] { 0 }, text("image/png\0"), new byte[] { 3 }, text("\0"),
                        pattern(48, 5))));
        byte[] flags = { 4, 0, 0x10 };
        return cat(text("ID3"), flags, syncsafe(body.length), body, text("3DI"), flags, syncsafe(body.length));
    }

    public static byte[] id3v1()
    {
        byte[] tag = new byte[128];
        System.arraycopy(text("TAG"), 0, tag, 0, 3);
        System.arraycopy(text(PLACE_TITLE), 0, tag, 3, PLACE_TITLE.length());
        System.arraycopy(text(AUTHOR), 0, tag, 33, AUTHOR.length());
        System.arraycopy(text("2026"), 0, tag, 93, 4);
        return tag;
    }

    public static byte[] apev2()
    {
        byte[] item1 = cat(le32(AUTHOR.length()), le32(0), text("Artist\0"), text(AUTHOR));
        byte[] item2 = cat(le32(SEA.length()), le32(0), text("Location\0"), text(SEA));
        byte[] items = cat(item1, item2);
        long size = items.length + 32;
        byte[] header = cat(text("APETAGEX"), le32(2000), le32(size), le32(2), le32(0xA0000000L), new byte[8]);
        byte[] footer = cat(text("APETAGEX"), le32(2000), le32(size), le32(2), le32(0x80000000L), new byte[8]);
        return cat(header, items, footer);
    }

    public static byte[] lyrics3v2()
    {
        byte[] body = cat(text("LYRICSBEGIN"), text("IND00002"), text("10"), text("LYR"),
                text(String.format("%05d", PLACE_TITLE.length())), text(PLACE_TITLE));
        return cat(body, text(String.format("%06d", body.length)), text("LYRICS200"));
    }

    public static byte[] taggedMp3()
    {
        return cat(id3v23(), id3v24WithFooter(), mp3Frames(), apev2(), lyrics3v2(), id3v1());
    }

    // ------------------------------------------------------------------ wav

    public static byte[] wavChunk(String id, byte[] data)
    {
        byte[] padded = data.length % 2 == 1 ? cat(data, new byte[1]) : data;
        return cat(text(id), le32(data.length), padded);
    }

    public static byte[] wavFmt()
    {
        return wavChunk("fmt ", cat(le16(1), le16(1), le32(8000), le32(16000), le16(2), le16(16)));
    }

    public static byte[] wavData()
    {
        return pattern(15, 4); // 奇数长度,验证填充字节
    }

    public static byte[] wav(byte[]... chunks)
    {
        byte[] body = cat(chunks);
        return cat(text("RIFF"), le32(4 + body.length), text("WAVE"), body);
    }

    public static byte[] taggedWav()
    {
        byte[] list = wavChunk("LIST", cat(text("INFO"), wavChunk("INAM", text(PLACE_TITLE + "\0")),
                wavChunk("IART", text(AUTHOR + "\0")), wavChunk("ICRD", text("2026-12-22\0"))));
        byte[] bext = wavChunk("bext", cat(text(PLACE_TITLE), new byte[256 - PLACE_TITLE.length()],
                text(AUTHOR), new byte[32 - AUTHOR.length()], text("2026-12-22"), text("10:00:00")));
        byte[] ixml = wavChunk("iXML", text("<BWFXML><NOTE>" + SEA + "</NOTE></BWFXML>"));
        return wav(list, wavFmt(), bext, wavChunk("data", wavData()), ixml);
    }

    // ------------------------------------------------------------------ aac (ADTS)

    public static byte[] adtsFrame(int payload, int seed)
    {
        int length = 7 + payload;
        byte[] header = { (byte) 0xFF, (byte) 0xF1, 0x50, (byte) (0x80 | ((length >> 11) & 3)),
                (byte) ((length >> 3) & 0xFF), (byte) (((length & 7) << 5) | 0x1F), (byte) 0xFC };
        return cat(header, pattern(payload, seed));
    }

    public static byte[] adtsFrames()
    {
        return cat(adtsFrame(30, 1), adtsFrame(31, 2), adtsFrame(29, 3));
    }
}
