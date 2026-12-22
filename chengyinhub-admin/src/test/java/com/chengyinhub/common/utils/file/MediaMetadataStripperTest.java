package com.chengyinhub.common.utils.file;

import static com.chengyinhub.common.utils.file.MediaFixtures.*;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MultipartFile;

class MediaMetadataStripperTest
{
    private static final String[] PERSONAL = { SEA, "ISO6709", "\u00a9xyz", DEVICE, AUTHOR, PLACE_TITLE,
            "Example Maker", "2026-12-22", "xmpmeta", "com.apple.quicktime" };

    /** 清理一份副本(mp4 会原地改写),返回结果;原件不动以便逐字节比对。 */
    private static byte[] clean(byte[] original, String ext)
    {
        return MediaMetadataStripper.clean(original.clone(), ext);
    }

    private static void assertNoPersonalData(byte[] cleaned)
    {
        for (String needle : PERSONAL)
        {
            assertFalse(contains(cleaned, needle), "still contains: " + needle);
        }
    }

    /** 每条音画样本清理前后逐字节一致;文件长度不变(mp4 不移动字节)。 */
    private static void assertSamplesIdentical(Movie movie, byte[] original, byte[] cleaned)
    {
        assertEquals(original.length, cleaned.length);
        for (Track track : movie.tracks)
        {
            if (!"vide".equals(track.handler) && !"soun".equals(track.handler)) continue;
            for (int i = 0; i < track.samples.size(); i++)
            {
                int at = (int) track.positions[i];
                int size = track.samples.get(i).length;
                assertArrayEquals(Arrays.copyOfRange(original, at, at + size), Arrays.copyOfRange(cleaned, at, at + size),
                        "sample " + i + " of track " + track.id);
                assertArrayEquals(track.samples.get(i), Arrays.copyOfRange(cleaned, at, at + size));
            }
        }
    }

    private static int find(byte[] b, String type, int from)
    {
        byte[] t = text(type);
        for (int i = Math.max(from, 4); i + 4 <= b.length; i++)
        {
            if (b[i] == t[0] && b[i + 1] == t[1] && b[i + 2] == t[2] && b[i + 3] == t[3]) return i - 4;
        }
        return -1;
    }

    // ------------------------------------------------------------------ mp4: location and personal boxes

    @Test
    void removesXyzInMoovUdtaAndLocationKeyInMoovMeta()
    {
        Movie movie = iphoneLikeMovie();
        byte[] original = movie.build();
        assertTrue(contains(original, SEA) && contains(original, LOCATION_KEY) && contains(original, DEVICE));

        byte[] cleaned = clean(original, "mp4");

        assertNoPersonalData(cleaned);
        assertEquals(-1, find(cleaned, "udta", 0));
        assertEquals(-1, find(cleaned, "meta", 0));
        assertSamplesIdentical(movie, original, cleaned);
    }

    @Test
    void removesTheSameBoxesInsideTrakAndMdia()
    {
        Movie movie = new Movie();
        Track video = movie.track("vide").samples(3, 50, 3);
        video.trakExtra = cat(appleUdta(), appleMeta());
        video.mdiaExtra = cat(appleUdta(), xmpUuid());
        video.stblExtra = box("udta", qtString("\u00a9xyz", SEA));
        byte[] original = movie.build();

        byte[] cleaned = clean(original, "mp4");

        assertNoPersonalData(cleaned);
        assertSamplesIdentical(movie, original, cleaned);
    }

    @Test
    void timedMetadataTrackSamplesAreZeroedAndTrakBecomesFree()
    {
        Movie movie = new Movie();
        movie.track("vide").samples(4, 40, 1);
        Track location = movie.track("meta");
        for (int i = 0; i < 3; i++) location.samples.add(cat(text("ISO6709"), text(SEA), pattern(5, i)));
        movie.track("soun").samples(3, 20, 2);
        byte[] original = movie.build();

        byte[] cleaned = clean(original, "mp4");

        assertNoPersonalData(cleaned);
        for (int i = 0; i < location.samples.size(); i++)
        {
            int at = (int) location.positions[i];
            for (int j = 0; j < location.samples.get(i).length; j++) assertEquals(0, cleaned[at + j]);
        }
        assertEquals(-1, indexOf(cleaned, cat(text("hdlr"), be32(0), be32(0), text("meta"))));
        assertSamplesIdentical(movie, original, cleaned);
        // 剩下两条 trak:视频与音频
        int traks = 0;
        for (int at = find(cleaned, "trak", 0); at >= 0; at = find(cleaned, "trak", at + 8)) traks++;
        assertEquals(2, traks);
    }

    @Test
    void blanksUuidXmpUnknownTopLevelBoxesAndPaddingContent()
    {
        Movie movie = iphoneLikeMovie();
        movie.beforeMoov = cat(xmpUuid(), box("free", text(AUTHOR)), box("prft", be32(0), be32(1), be64(0x1122L)),
                box("wide", text(DEVICE)));
        movie.afterAll = cat(box("skip", text(SEA)), box("XMP_", text("<x:xmpmeta/>")), box("ID32", id3v23()));
        movie.moovExtra = cat(movie.moovExtra, xmpUuid(), box("cprt", text(AUTHOR)));
        byte[] original = movie.build();

        byte[] cleaned = clean(original, "mp4");

        assertNoPersonalData(cleaned);
        assertEquals(-1, find(cleaned, "uuid", 0));
        assertEquals(-1, find(cleaned, "prft", 0));
        assertEquals(-1, find(cleaned, "XMP_", 0));
        assertEquals(-1, find(cleaned, "ID32", 0));
        assertSamplesIdentical(movie, original, cleaned);
        assertEquals("ftyp", new String(cleaned, 4, 4, java.nio.charset.StandardCharsets.ISO_8859_1));
    }

    @Test
    void zeroesCreationAndModificationTimesInVersion0And1()
    {
        for (int version = 0; version <= 1; version++)
        {
            Movie movie = iphoneLikeMovie();
            movie.mvhdVersion = version;
            for (Track t : movie.tracks) t.version = version;
            byte[] original = movie.build();

            byte[] cleaned = clean(original, "mp4");

            for (String type : new String[] { "mvhd", "tkhd", "mdhd" })
            {
                int count = 0;
                for (int at = find(cleaned, type, 0); at >= 0; at = find(cleaned, type, at + 8), count++)
                {
                    assertEquals(version, cleaned[at + 8]);
                    int length = version == 1 ? 16 : 8;
                    for (int i = 0; i < length; i++) assertEquals(0, cleaned[at + 12 + i], type + " v" + version);
                    assertTrue(Arrays.equals(original, at + 12 + length, at + 12 + length + 8,
                            cleaned, at + 12 + length, at + 12 + length + 8), "fields after the dates stay");
                }
                assertTrue(count > 0, type);
            }
            assertFalse(contains(cleaned, "\u00de\u00ad\u00be\u00ef"));
            assertSamplesIdentical(movie, original, cleaned);
        }
    }

    @Test
    void rotationMatrixAndEditListsStayUnchanged()
    {
        Movie movie = iphoneLikeMovie();
        byte[] original = movie.build();
        byte[] cleaned = clean(original, "mp4");

        byte[] rotation = matrix(ROTATE_90);
        int matrixAt = indexOf(original, rotation);
        assertTrue(matrixAt > 0);
        assertEquals(matrixAt, indexOf(cleaned, rotation));
        int tkhd = find(cleaned, "tkhd", 0);
        assertArrayEquals(Arrays.copyOfRange(original, tkhd + 20, tkhd + 92), Arrays.copyOfRange(cleaned, tkhd + 20, tkhd + 92));
        for (int at = find(original, "edts", 0); at >= 0; at = find(original, "edts", at + 8))
        {
            assertArrayEquals(Arrays.copyOfRange(original, at, at + 36), Arrays.copyOfRange(cleaned, at, at + 36));
        }
        // 样本表与 stsd 原样
        for (String type : new String[] { "stsz", "stsc", "stco", "stts", "stsd" })
        {
            for (int at = find(original, type, 0); at >= 0; at = find(original, type, at + 8))
            {
                int size = MediaMetadataStripper.i32(original, at);
                assertArrayEquals(Arrays.copyOfRange(original, at, at + size), Arrays.copyOfRange(cleaned, at, at + size), type);
            }
        }
    }

    @Test
    void handlesMoovAfterMdat()
    {
        Movie movie = iphoneLikeMovie();
        movie.moovFirst = false;
        byte[] original = movie.build();
        assertTrue(find(original, "mdat", 0) < find(original, "moov", 0));

        byte[] cleaned = clean(original, "mp4");

        assertNoPersonalData(cleaned);
        assertSamplesIdentical(movie, original, cleaned);
    }

    @Test
    void handlesCo64And64BitBoxSizes()
    {
        Movie movie = iphoneLikeMovie();
        for (Track t : movie.tracks) t.co64 = true;
        movie.largeMdat = true;
        movie.moovExtra = cat(largeBox("udta", qtString("\u00a9xyz", SEA)), appleMeta());
        byte[] original = movie.build();
        assertTrue(find(original, "co64", 0) > 0);

        byte[] cleaned = clean(original, "mp4");

        assertNoPersonalData(cleaned);
        assertSamplesIdentical(movie, original, cleaned);
        int mdat = find(cleaned, "mdat", 0);
        assertEquals(1, MediaMetadataStripper.i32(cleaned, mdat));
    }

    @Test
    void acceptsBoxSizeZeroForTheLastTopLevelBoxOnly()
    {
        Movie movie = iphoneLikeMovie();
        movie.mdatSizeZero = true;
        byte[] original = movie.build();

        byte[] cleaned = clean(original, "mp4");
        assertNoPersonalData(cleaned);
        assertSamplesIdentical(movie, original, cleaned);

        Movie nested = iphoneLikeMovie();
        nested.moovExtra = cat(be32(0), text("udta"));
        assertThrows(IllegalArgumentException.class, () -> clean(nested.build(), "mp4"));
    }

    @Test
    void m4aWithItunesTagsAndCoverIsCleaned()
    {
        Movie movie = new Movie();
        movie.brand = "M4A ";
        movie.track("soun").samples(6, 30, 5);
        byte[] ilst = box("udta", box("meta", full("hdlr", 0, 0, be32(0), text("mdir"), text("appl"), new byte[9]),
                box("ilst", box("\u00a9nam", box("data", be32(1), be32(0), text(PLACE_TITLE))),
                        box("\u00a9ART", box("data", be32(1), be32(0), text(AUTHOR))),
                        box("covr", box("data", be32(14), be32(0), pattern(80, 3))))));
        movie.moovExtra = ilst;
        byte[] original = movie.build();

        byte[] cleaned = clean(original, "m4a");

        assertNoPersonalData(cleaned);
        assertEquals(-1, find(cleaned, "covr", 0));
        assertSamplesIdentical(movie, original, cleaned);
    }

    @Test
    void personalHandlerNamesAreZeroedFixedOnesStay()
    {
        Movie movie = new Movie();
        Track video = movie.track("vide").samples(2, 30, 1);
        video.handlerName = AUTHOR + "'s phone";
        Track sound = movie.track("soun").samples(2, 20, 2);
        sound.handlerName = "Core Media Audio";
        byte[] original = movie.build();

        byte[] cleaned = clean(original, "mp4");

        assertFalse(contains(cleaned, AUTHOR));
        assertTrue(contains(cleaned, "Core Media Audio"));
        assertSamplesIdentical(movie, original, cleaned);
    }

    @Test
    void fragmentedFileBlanksMetadataInMoofAndKeepsSamples()
    {
        byte[] s1 = pattern(33, 1), s2 = pattern(21, 2);
        byte[] trak = box("trak", full("tkhd", 0, 3, be32(5), be32(6), be32(1), be32(0), be32(0), new byte[8],
                        be16(0), be16(0), be16(0), be16(0), matrix(ROTATE_90), be32(0), be32(0)),
                box("mdia", full("mdhd", 0, 0, be32(5), be32(6), be32(1000), be32(0), be16(0), be16(0)),
                        full("hdlr", 0, 0, be32(0), text("vide"), new byte[12], text("VideoHandler\0")),
                        box("minf", full("vmhd", 0, 1, new byte[8]), box("stbl", full("stsd", 0, 0, be32(0)),
                                full("stts", 0, 0, be32(0)), full("stsc", 0, 0, be32(0)),
                                full("stsz", 0, 0, be32(0), be32(0)), full("stco", 0, 0, be32(0))))));
        byte[] moov = box("moov", full("mvhd", 0, 0, be32(5), be32(6), be32(1000), be32(0), new byte[80]), trak,
                box("mvex", full("trex", 0, 0, be32(1), be32(1), be32(0), be32(0), be32(0))), appleUdta());
        byte[] traf0 = box("traf", full("tfhd", 0, 0x20000, be32(1)),
                full("trun", 0, 0x201, be32(2), be32(0), be32(s1.length), be32(s2.length)),
                box("udta", qtString("\u00a9xyz", SEA)));
        byte[] probe = box("moof", full("mfhd", 0, 0, be32(1)), traf0);
        int dataOffset = probe.length + 8;
        byte[] traf = box("traf", full("tfhd", 0, 0x20000, be32(1)),
                full("trun", 0, 0x201, be32(2), be32(dataOffset), be32(s1.length), be32(s2.length)),
                box("udta", qtString("\u00a9xyz", SEA)));
        byte[] moof = box("moof", full("mfhd", 0, 0, be32(1)), traf);
        byte[] head = cat(ftyp("iso6"), moov, box("emsg", text(SEA)));
        byte[] original = cat(head, moof, box("mdat", s1, s2), box("mfra", full("mfro", 0, 0, be32(16))));

        byte[] cleaned = clean(original, "mp4");

        assertNoPersonalData(cleaned);
        int sampleAt = head.length + moof.length + 8;
        assertArrayEquals(cat(s1, s2), Arrays.copyOfRange(cleaned, sampleAt, sampleAt + s1.length + s2.length));
        assertEquals(original.length, cleaned.length);
    }

    // ------------------------------------------------------------------ mp4: fail closed

    @Test
    void rejectsTruncatedAndLyingSizes()
    {
        byte[] good = iphoneLikeMovie().build();
        byte[] truncated = Arrays.copyOf(good, find(good, "udta", 0) + 20);
        assertThrows(IllegalArgumentException.class, () -> clean(truncated, "mp4"));

        byte[] lying = good.clone();
        int udta = find(lying, "udta", 0);
        System.arraycopy(be32(0x7FFFFFF0L), 0, lying, udta, 4);
        IllegalArgumentException error = assertThrows(IllegalArgumentException.class, () -> clean(lying, "mp4"));
        assertEquals(MediaMetadataStripper.VIDEO_REJECTED, error.getMessage());

        byte[] tooSmall = good.clone();
        System.arraycopy(be32(4), 0, tooSmall, find(tooSmall, "udta", 0), 4);
        assertThrows(IllegalArgumentException.class, () -> clean(tooSmall, "mp4"));

        Movie outside = iphoneLikeMovie();
        outside.tracks.get(0).offsetDelta = 1_000_000;
        assertThrows(IllegalArgumentException.class, () -> clean(outside.build(), "mp4"));

        Movie intoHeader = iphoneLikeMovie();
        intoHeader.tracks.get(0).offsetDelta = -8; // 样本指向 mdat 头部
        assertThrows(IllegalArgumentException.class, () -> clean(intoHeader.build(), "mp4"));

        assertEquals(MediaMetadataStripper.AUDIO_REJECTED,
                assertThrows(IllegalArgumentException.class, () -> clean(truncated, "m4a")).getMessage());
    }

    @Test
    void rejectsOverlappingSampleRanges()
    {
        Movie movie = new Movie();
        movie.track("vide").samples(4, 40, 1);
        Track meta = movie.track("meta").samples(4, 40, 9);
        meta.shareOffsetsWith = 0; // 元数据样本与视频样本重叠:清零会毁掉画面,必须拒
        assertThrows(IllegalArgumentException.class, () -> clean(movie.build(), "mp4"));

        Movie self = new Movie();
        Track t = self.track("vide").samples(4, 40, 1);
        t.perChunk = 1;
        byte[] bytes = self.build();
        // 第二个 chunk 偏移改成第一个
        int stco = find(bytes, "stco", 0);
        System.arraycopy(bytes, stco + 16, bytes, stco + 20, 4);
        assertThrows(IllegalArgumentException.class, () -> clean(bytes, "mp4"));
    }

    @Test
    void rejectsTooDeepTooManyBoxesMissingMoovAndCompressedMoov()
    {
        byte[] deep = box("udta");
        for (int i = 0; i < 12; i++) deep = box("dinf", deep);
        Movie tooDeep = new Movie();
        tooDeep.track("vide").samples(2, 10, 1).stblExtra = deep;
        assertThrows(IllegalArgumentException.class, () -> clean(tooDeep.build(), "mp4"));

        Movie many = new Movie();
        many.track("vide").samples(2, 10, 1);
        byte[] free = box("free");
        byte[][] lots = new byte[MediaMetadataStripper.MAX_BOXES + 1][];
        Arrays.fill(lots, free);
        many.afterAll = cat(lots);
        assertThrows(IllegalArgumentException.class, () -> clean(many.build(), "mp4"));

        assertThrows(IllegalArgumentException.class, () -> clean(cat(ftyp("isom"), box("mdat", pattern(10, 1))), "mp4"));
        assertThrows(IllegalArgumentException.class,
                () -> clean(cat(ftyp("heic"), box("meta", be32(0), full("hdlr", 0, 0, be32(0), text("pict"), new byte[13]))), "mp4"));
        assertThrows(IllegalArgumentException.class, () -> clean(cat(ftyp("isom"), box("moov", box("cmov"))), "mp4"));
        assertThrows(IllegalArgumentException.class, () -> clean(cat(box("moov"), ftyp("isom")), "mp4"));
    }

    @Test
    void textAndTimecodeTracksAreRemovedWithTheirSamplesAndTheTrefPointingAtThem()
    {
        Movie movie = new Movie();
        Track video = movie.track("vide").samples(4, 40, 1);
        movie.track("soun").samples(3, 20, 2);
        Track gps = movie.track("text");
        gps.handlerName = "DataHandler";
        for (int i = 0; i < 3; i++) gps.samples.add(text("GPS (0.1234, -20.5678, 15) #" + i));
        Track timecode = movie.track("tmcd");
        timecode.samples.add(be32(123456));
        video.trakExtra = box("tref", box("chap", be32(gps.id)));
        byte[] original = movie.build();
        assertTrue(contains(original, "GPS (0.1234"));

        byte[] cleaned = clean(original, "mp4");

        assertFalse(contains(cleaned, "GPS"));
        assertFalse(contains(cleaned, "-20.5678"));
        for (Track removed : new Track[] { gps, timecode })
        {
            for (int i = 0; i < removed.samples.size(); i++)
            {
                int at = (int) removed.positions[i];
                assertTrue(MediaMetadataStripper.allZero(cleaned, at, at + removed.samples.get(i).length));
            }
        }
        int traks = 0;
        for (int at = find(cleaned, "trak", 0); at >= 0; at = find(cleaned, "trak", at + 8)) traks++;
        assertEquals(2, traks);
        assertEquals(-1, find(cleaned, "tref", 0));
        assertEquals(-1, find(cleaned, "chap", 0));
        assertSamplesIdentical(movie, original, cleaned);
    }

    @Test
    void trefToAKeptTrackStays()
    {
        Movie movie = new Movie();
        movie.track("vide").samples(2, 30, 1);
        Track sound = movie.track("soun").samples(2, 20, 2);
        sound.trakExtra = box("tref", box("sync", be32(1)));
        byte[] original = movie.build();
        byte[] cleaned = clean(original, "mp4");
        assertTrue(find(cleaned, "tref", 0) > 0);
        assertSamplesIdentical(movie, original, cleaned);
    }

    @Test
    void leftoverBytesInMdatAreZeroedAndTheFileIsAccepted()
    {
        Movie movie = iphoneLikeMovie();
        byte[] leftover = cat(box("moov", appleUdta()), pattern(17, 3));
        movie.mdatExtra = leftover;
        byte[] original = movie.build();
        int at = indexOf(original, leftover);
        assertTrue(at > 0);

        byte[] cleaned = clean(original, "mp4");

        assertTrue(MediaMetadataStripper.allZero(cleaned, at, at + leftover.length));
        assertNoPersonalData(cleaned);
        assertSamplesIdentical(movie, original, cleaned);
    }

    @Test
    void pcmSoundWithStszSizeOneStaysByteIdentical()
    {
        Movie movie = new Movie();
        movie.track("vide").samples(3, 30, 1);
        Track pcm = movie.track("soun");
        pcm.pcmFrameBytes = 4;
        pcm.perChunk = 6;
        pcm.stsdEntries = java.util.List.of(soundEntry("sowt", 2, 16));
        for (int i = 0; i < 12; i++) pcm.samples.add(pattern(4, 40 + i));
        movie.mdatExtra = text("\u00a9xyz" + SEA);
        byte[] original = movie.build();

        byte[] cleaned = clean(original, "mp4");

        int from = (int) pcm.positions[0];
        assertArrayEquals(Arrays.copyOfRange(original, from, from + 48), Arrays.copyOfRange(cleaned, from, from + 48));
        assertNoPersonalData(cleaned); // 帧长算得出:空隙照常清零
        assertSamplesIdentical(movie, original, cleaned);

        // 帧长算不出(12 位样本):空隙原样保留,只做特征串检索
        Movie unknown = new Movie();
        Track odd = unknown.track("soun");
        odd.pcmFrameBytes = 3;
        odd.perChunk = 4;
        odd.stsdEntries = java.util.List.of(soundEntry("twos", 2, 12));
        for (int i = 0; i < 8; i++) odd.samples.add(pattern(3, 60 + i));
        byte[] unknownOriginal = unknown.build();
        byte[] unknownCleaned = clean(unknownOriginal, "mp4");
        int start = (int) odd.positions[0];
        assertArrayEquals(Arrays.copyOfRange(unknownOriginal, start, start + 24),
                Arrays.copyOfRange(unknownCleaned, start, start + 24));
        unknown.mdatExtra = text("\u00a9xyz" + SEA);
        assertThrows(IllegalArgumentException.class, () -> clean(unknown.build(), "mp4"));
    }

    @Test
    void externalDataReferenceIsRefusedSelfContainedEntryIsZeroed()
    {
        Movie external = new Movie();
        external.track("vide").samples(2, 30, 1).dref = full("dref", 0, 0, be32(1),
                full("url ", 0, 0, text("file:///Users/" + AUTHOR + "/clip.mov\0")));
        assertThrows(IllegalArgumentException.class, () -> clean(external.build(), "mp4"));

        Movie alias = new Movie();
        alias.track("vide").samples(2, 30, 1).dref = full("dref", 0, 0, be32(1), full("alis", 0, 0, text(AUTHOR)));
        assertThrows(IllegalArgumentException.class, () -> clean(alias.build(), "mp4"));

        Movie self = new Movie();
        self.track("vide").samples(2, 30, 1).dref = full("dref", 0, 0, be32(1),
                full("url ", 0, 1, text("file:///Users/" + AUTHOR + "/clip.mov\0")));
        byte[] original = self.build();
        byte[] cleaned = clean(original, "mp4");
        assertFalse(contains(cleaned, AUTHOR));
        assertTrue(contains(cleaned, "url "));
        assertSamplesIdentical(self, original, cleaned);
    }

    @Test
    void compressorNameInPictureEntriesIsZeroed()
    {
        Movie movie = new Movie();
        movie.track("vide").samples(2, 30, 1).stsdEntries = java.util.List.of(visualEntry("avc1", DEVICE));
        byte[] original = movie.build();
        assertTrue(contains(original, DEVICE));

        byte[] cleaned = clean(original, "mp4");

        assertFalse(contains(cleaned, DEVICE));
        int entry = find(cleaned, "avc1", 0);
        assertArrayEquals(Arrays.copyOfRange(original, entry, entry + 50), Arrays.copyOfRange(cleaned, entry, entry + 50));
        assertTrue(MediaMetadataStripper.allZero(cleaned, entry + 50, entry + 82));
        int end = MediaMetadataStripper.i32(original, entry) + entry;
        assertArrayEquals(Arrays.copyOfRange(original, entry + 82, end), Arrays.copyOfRange(cleaned, entry + 82, end));
        assertSamplesIdentical(movie, original, cleaned);
    }

    @Test
    void independentVerifierRejectsUncleanedFiles()
    {
        byte[] dirty = iphoneLikeMovie().build();
        assertThrows(IllegalArgumentException.class, () -> MediaMetadataStripper.verifyClean(dirty, "mp4"));
        assertThrows(IllegalArgumentException.class, () -> MediaMetadataStripper.verifyClean(taggedMp3(), "mp3"));
        assertThrows(IllegalArgumentException.class, () -> MediaMetadataStripper.verifyClean(taggedWav(), "wav"));
        assertThrows(IllegalArgumentException.class,
                () -> MediaMetadataStripper.verifyClean(cat(id3v23(), adtsFrames()), "aac"));
        byte[] cleaned = clean(dirty, "mp4");
        MediaMetadataStripper.verifyClean(cleaned, "mp4");
        // 复检扫样本外的字节:在 stsd 里藏一个 ©xyz 也会被拦
        Movie hidden = new Movie();
        hidden.track("vide").samples(2, 30, 1).stblExtra = box("sgpd", qtString("\u00a9xyz", SEA));
        assertThrows(IllegalArgumentException.class, () -> clean(hidden.build(), "mp4"));
    }

    // ------------------------------------------------------------------ mp3 / wav / aac

    @Test
    void mp3DropsId3v23Id3v24WithFooterApev2Lyrics3AndId3v1KeepsXingAndFrames()
    {
        byte[] original = taggedMp3();
        assertTrue(contains(original, AUTHOR) && contains(original, SEA));

        byte[] cleaned = clean(original, "mp3");

        assertArrayEquals(mp3Frames(), cleaned);
        assertTrue(contains(cleaned, "Xing") && contains(cleaned, "LAME3.100"));
        assertNoPersonalData(cleaned);
        assertFalse(contains(cleaned, "ID3") || contains(cleaned, "APETAGEX") || contains(cleaned, "TAG"));
    }

    @Test
    void mp3FailsClosed()
    {
        assertThrows(IllegalArgumentException.class, () -> clean(cat(id3v23(), text("not audio at all")), "mp3"));
        // 帧链断开后剩下的太多:拒
        assertThrows(IllegalArgumentException.class,
                () -> clean(cat(mp3Frames(), pattern(MediaMetadataStripper.MAX_JUNK + 1, 1)), "mp3"));
        // 只读到不足 3 帧就断:拒
        assertThrows(IllegalArgumentException.class, () -> clean(cat(mp3Frame(1), mp3Frame(2), pattern(40, 1)), "mp3"));
        // 开头 64 KiB 内找不到连续两帧:拒
        assertThrows(IllegalArgumentException.class,
                () -> clean(cat(pattern(MediaMetadataStripper.MAX_JUNK + 2, 3), mp3Frames()), "mp3"));
        byte[] lyingId3 = id3v23();
        System.arraycopy(syncsafe(0x0FFFFFFF), 0, lyingId3, 6, 4);
        assertThrows(IllegalArgumentException.class, () -> clean(cat(lyingId3, mp3Frames()), "mp3"));
        byte[] lyingApe = cat(mp3Frames(), apev2());
        System.arraycopy(le32(0x7FFFFFF0L), 0, lyingApe, lyingApe.length - 20, 4);
        assertThrows(IllegalArgumentException.class, () -> clean(lyingApe, "mp3"));
        assertEquals(MediaMetadataStripper.AUDIO_REJECTED, assertThrows(IllegalArgumentException.class,
                () -> clean(new byte[] { 'I', 'D', '3' }, "mp3")).getMessage());
    }

    @Test
    void mp3CutsJunkAfterTheTagAndAfterTheLastFrame()
    {
        assertArrayEquals(mp3Frames(), clean(cat(id3v23(), pattern(100, 7), mp3Frames(), new byte[300]), "mp3"));
        assertArrayEquals(mp3Frames(), clean(cat(mp3Frames(), pattern(40, 1), mp3Frame(5)), "mp3"));
        assertArrayEquals(mp3Frames(), clean(cat(mp3Frames(), Arrays.copyOf(mp3Frame(9), 100)), "mp3"));
        // 单个假帧头后面不是帧:不当作起点
        byte[] fakeSync = cat(new byte[] { (byte) 0xFF, (byte) 0xFB, (byte) 0x90, 0x40 }, pattern(30, 2));
        assertArrayEquals(mp3Frames(), clean(cat(id3v23(), fakeSync, mp3Frames()), "mp3"));
    }

    @Test
    void wavKeepsOnlyFmtFactAndDataWithCorrectSizeAndPadding()
    {
        byte[] original = taggedWav();

        byte[] cleaned = clean(original, "wav");

        assertArrayEquals(wav(wavFmt(), wavChunk("data", wavData())), cleaned);
        assertEquals(cleaned.length - 8, MediaMetadataStripper.le32(cleaned, 4));
        assertEquals(0, cleaned[cleaned.length - 1]); // 奇数 data 的填充字节
        assertNoPersonalData(cleaned);
        assertFalse(contains(cleaned, "LIST") || contains(cleaned, "bext") || contains(cleaned, "iXML"));

        byte[] withFact = wav(wavFmt(), wavChunk("fact", le32(15)), wavChunk("id3 ", id3v23()), wavChunk("data", wavData()));
        assertArrayEquals(wav(wavFmt(), wavChunk("fact", le32(15)), wavChunk("data", wavData())), clean(withFact, "wav"));
    }

    @Test
    void wavFailsClosed()
    {
        byte[] lying = taggedWav();
        System.arraycopy(le32(0x7FFFFFF0L), 0, lying, 4, 4);
        assertThrows(IllegalArgumentException.class, () -> clean(lying, "wav"));
        byte[] chunkTooBig = wav(wavFmt(), cat(text("data"), le32(1000), wavData()));
        assertThrows(IllegalArgumentException.class, () -> clean(chunkTooBig, "wav"));
        assertThrows(IllegalArgumentException.class, () -> clean(wav(wavChunk("data", wavData())), "wav"));
        assertThrows(IllegalArgumentException.class,
                () -> clean(wav(wavFmt(), wavChunk("data", wavData()), wavChunk("data", wavData())), "wav"));
    }

    @Test
    void aacDropsLeadingId3AndKeepsAdtsFrames()
    {
        byte[] cleaned = clean(cat(id3v23(), adtsFrames()), "aac");
        assertArrayEquals(adtsFrames(), cleaned);
        assertNoPersonalData(cleaned);
        assertArrayEquals(adtsFrames(), clean(adtsFrames(), "aac"));
        assertArrayEquals(adtsFrames(), clean(cat(adtsFrames(), text("junk junk")), "aac"));
        assertArrayEquals(adtsFrames(), clean(cat(id3v23(), new byte[40], adtsFrames(), new byte[9]), "aac"));
        assertThrows(IllegalArgumentException.class, () -> clean(cat(adtsFrame(30, 1), pattern(50, 1)), "aac"));
    }

    // ------------------------------------------------------------------ upload wrapper

    @Test
    void multipartResultCarriesCleanedBytesNeutralNameTypeAndSize() throws Exception
    {
        MockMultipartFile upload = new MockMultipartFile("file", "IMG_0001 " + AUTHOR + ".mp3", "audio/mp3", taggedMp3());

        MultipartFile cleaned = MediaMetadataStripper.clean(upload);

        assertNotEquals(upload, cleaned);
        assertEquals("upload.mp3", cleaned.getOriginalFilename());
        assertEquals("audio/mpeg", cleaned.getContentType());
        assertEquals(mp3Frames().length, cleaned.getSize());
        assertArrayEquals(mp3Frames(), cleaned.getBytes());
        assertArrayEquals(mp3Frames(), cleaned.getInputStream().readAllBytes());
        assertEquals("file", cleaned.getName());

        MockMultipartFile video = new MockMultipartFile("file", "clip.MP4", "video/mp4", iphoneLikeMovie().build());
        MultipartFile cleanedVideo = MediaMetadataStripper.clean(video);
        assertEquals("upload.mp4", cleanedVideo.getOriginalFilename());
        assertEquals("video/mp4", cleanedVideo.getContentType());
        assertFalse(contains(cleanedVideo.getBytes(), SEA));

        MockMultipartFile image = new MockMultipartFile("file", "a.png", "image/png", new byte[] { 1 });
        assertSame(image, MediaMetadataStripper.clean(image));
    }

    @Test
    void largeSampleTableStaysLinear()
    {
        Movie movie = new Movie();
        Track video = movie.track("vide").samples(20_000, 3, 1);
        video.perChunk = 7;
        movie.moovExtra = appleUdta();
        byte[] original = movie.build();
        long started = System.nanoTime();
        byte[] cleaned = clean(original, "mp4");
        assertTrue(System.nanoTime() - started < 5_000_000_000L);
        assertSamplesIdentical(movie, original, cleaned);
    }
}
