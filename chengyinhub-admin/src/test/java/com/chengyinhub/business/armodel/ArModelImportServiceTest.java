package com.chengyinhub.business.armodel;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.chengyinhub.business.domain.ArModelImport;
import com.chengyinhub.business.domain.ArModelVariant;
import com.chengyinhub.business.mapper.ArModelImportMapper;
import com.chengyinhub.business.service.support.armodel.ArModelConverter;
import com.chengyinhub.business.service.support.armodel.ArModelFormat;
import com.chengyinhub.business.service.support.armodel.ArModelImportService;
import com.chengyinhub.business.service.support.armodel.ArModelInspector;
import com.chengyinhub.business.service.support.armodel.ArModelStorage;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.exception.ServiceException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ArModelImportServiceTest {
    private final Map<Long, ArModelImport> imports = new HashMap<>();
    private final List<ArModelVariant> variants = new ArrayList<>();
    private final Map<String, byte[]> objects = new HashMap<>();
    private ArModelImportMapper mapper;
    private FakeConverter converter;
    private ArModelImportService service;

    /** 可配置的假转换器:记录调用，按需返回产物或失败。 */
    static final class FakeConverter implements ArModelConverter {
        boolean usdz;
        boolean glb;
        byte[] glbOutput;
        byte[] usdzOutput;
        @Override public boolean supports(ArModelFormat source, ArModelFormat target) {
            return target == ArModelFormat.USDZ ? usdz : glb;
        }
        @Override public byte[] convert(ArModelFormat source, byte[] input, ArModelFormat target) {
            byte[] out = target == ArModelFormat.USDZ ? usdzOutput : glbOutput;
            if (out == null) throw new ConversionFailed("CONVERTER_EXIT_1");
            return out;
        }
    }

    @BeforeEach
    void setUp() {
        mapper = mock(ArModelImportMapper.class);
        when(mapper.insertImport(any())).thenAnswer(call -> {
            ArModelImport row = call.getArgument(0);
            row.setId((long) imports.size() + 1);
            imports.put(row.getId(), row);
            return 1;
        });
        when(mapper.selectImportById(anyLong())).thenAnswer(call -> imports.get((Long) call.getArgument(0)));
        when(mapper.insertVariant(any())).thenAnswer(call -> {
            ArModelVariant v = call.getArgument(0);
            v.setId((long) variants.size() + 1);
            v.setAttempts(0);
            variants.add(v);
            return 1;
        });
        when(mapper.selectVariantsByImport(anyLong())).thenAnswer(call -> {
            List<ArModelVariant> out = new ArrayList<>();
            for (ArModelVariant v : variants) if (v.getImportId().equals(call.getArgument(0))) out.add(v);
            return out;
        });
        when(mapper.selectPendingVariants(anyInt(), anyInt())).thenAnswer(call -> {
            List<ArModelVariant> out = new ArrayList<>();
            for (ArModelVariant v : variants) {
                if (ArModelVariant.PENDING.equals(v.getStatus()) && v.getAttempts() < (int) call.getArgument(0)) out.add(v);
            }
            return out;
        });
        when(mapper.updateVariantResult(any(), eq(ArModelVariant.PENDING))).thenAnswer(call -> {
            ArModelVariant row = call.getArgument(0);
            for (ArModelVariant v : variants) {
                if (v.getId().equals(row.getId()) && ArModelVariant.PENDING.equals(v.getStatus())) {
                    v.setStatus(row.getStatus()); v.setObjectKey(row.getObjectKey()); v.setBytes(row.getBytes());
                    v.setFaceCount(row.getFaceCount()); v.setReason(row.getReason()); v.setAttempts(v.getAttempts() + 1);
                    return 1;
                }
            }
            return 0;
        });
        when(mapper.bumpVariantAttempt(anyLong(), anyString())).thenAnswer(call -> {
            for (ArModelVariant v : variants) if (v.getId().equals(call.getArgument(0))) v.setAttempts(v.getAttempts() + 1);
            return 1;
        });
        when(mapper.selectImportByRequest(anyLong(), anyString())).thenAnswer(call -> {
            for (ArModelImport row : imports.values()) {
                if (row.getOwnerMemberId().equals(call.getArgument(0)) && row.getRequestId().equals(call.getArgument(1))) return row;
            }
            return null;
        });
        ArModelStorage storage = new ArModelStorage() {
            @Override public void put(String key, byte[] bytes, String contentType) {
                assertTrue(key.matches(com.chengyinhub.common.utils.file.FileOssUploadUtils.AR_MODEL_OBJECT_KEY_PATTERN), key);
                objects.put(key, bytes);
            }
            @Override public byte[] get(String key) { return objects.get(key); }
            @Override public String signedUrl(String key, int seconds) { return "https://oss.example/" + key + "?ttl=" + seconds; }
        };
        converter = new FakeConverter();
        service = new ArModelImportService(mapper, storage, converter);
    }

    private ArModelVariant variant(String target) {
        for (ArModelVariant v : variants) if (target.equals(v.getTarget())) return v;
        throw new AssertionError("missing " + target);
    }

    @Test
    void smallGlbIsReadyForMiniProgramAndWaitsForUsdzConversion() {
        AjaxResult result = service.importModel(7L, "req-glb-0001", "chair.glb", ArModelFixtures.glb(9, 0));
        assertEquals(200, result.get("code"));
        assertEquals(ArModelVariant.READY, variant(ArModelVariant.TARGET_MINI_PROGRAM).getStatus());
        assertEquals(ArModelVariant.PENDING, variant(ArModelVariant.TARGET_IOS).getStatus());
        assertEquals("USDZ", variant(ArModelVariant.TARGET_IOS).getFormat());
        @SuppressWarnings("unchecked") Map<String, Object> fact = (Map<String, Object>) result.get("data");
        assertEquals("PROCESSING", fact.get("status"));
        assertEquals(3L, fact.get("faceCount"));
    }

    @Test
    void largeGlbNeedsCompressionForMiniProgram() {
        service.importModel(7L, "req-glb-0002", "big.glb", ArModelFixtures.glb(9, (int) ArModelInspector.MINI_PROGRAM_MAX_GLB_BYTES + 10));
        ArModelVariant mp = variant(ArModelVariant.TARGET_MINI_PROGRAM);
        assertEquals(ArModelVariant.PENDING, mp.getStatus());
        assertEquals("COMPRESS_TO_10MB", mp.getReason());
    }

    @Test
    void usdzIsReadyForIosAndRealityIsIosOnly() throws Exception {
        service.importModel(7L, "req-usdz-001", "toy.usdz", ArModelFixtures.usdz("toy.usdc", "PXR-USDC", true));
        assertEquals(ArModelVariant.READY, variant(ArModelVariant.TARGET_IOS).getStatus());
        assertEquals(ArModelVariant.PENDING, variant(ArModelVariant.TARGET_MINI_PROGRAM).getStatus());
        variants.clear();
        service.importModel(7L, "req-real-001", "scene.reality", new byte[64]);
        assertEquals(ArModelVariant.READY, variant(ArModelVariant.TARGET_IOS).getStatus());
        assertEquals("REALITY", variant(ArModelVariant.TARGET_IOS).getFormat());
        assertEquals(ArModelVariant.UNSUPPORTED, variant(ArModelVariant.TARGET_MINI_PROGRAM).getStatus());
        assertEquals("REALITY_IOS_ONLY", variant(ArModelVariant.TARGET_MINI_PROGRAM).getReason());
    }

    @Test
    void sameRequestReplaysAndADifferentFileUnderTheSameRequestIsRejected() {
        byte[] glb = ArModelFixtures.glb(9, 0);
        AjaxResult first = service.importModel(7L, "req-idem-0001", "chair.glb", glb);
        AjaxResult replay = service.importModel(7L, "req-idem-0001", "chair.glb", glb);
        assertEquals(200, replay.get("code"));
        assertEquals(((Map<?, ?>) first.get("data")).get("importId"), ((Map<?, ?>) replay.get("data")).get("importId"));
        assertEquals(1, imports.size());
        assertEquals(2, variants.size(), "重放不重复写版本");
        AjaxResult other = service.importModel(7L, "req-idem-0001", "stool.glb", ArModelFixtures.glb(30, 0));
        assertEquals(409, other.get("code"));
        assertEquals(1, imports.size());
        assertEquals(Integer.valueOf(400), assertThrows(ServiceException.class,
                () -> service.importModel(7L, "short", "chair.glb", glb)).getCode(), "requestId 须 8–64 位");
    }

    @Test
    void invalidModelIsA400BeforeAnythingIsStored() {
        ServiceException e = assertThrows(ServiceException.class,
                () -> service.importModel(7L, "req-bad-0001", "x.glb", "nope".getBytes()));
        assertEquals(Integer.valueOf(400), e.getCode());
        assertTrue(objects.isEmpty());
        assertTrue(imports.isEmpty());
    }

    @Test
    void pendingStaysPendingWithoutAConfiguredConverter() {
        service.importModel(7L, "req-obj-0001", "a.obj", "v 0 0 0\nv 1 0 0\nv 1 1 0\nf 1 2 3\n".getBytes());
        Map<String, Integer> run = service.processPending(10);
        assertEquals(2, run.get("waitingForConverter"));
        assertEquals(ArModelVariant.PENDING, variant(ArModelVariant.TARGET_IOS).getStatus());
        assertEquals(0, variant(ArModelVariant.TARGET_IOS).getAttempts(), "没配置转换器不消耗重试次数");
    }

    @Test
    void conversionOutputIsRevalidatedAndStored() throws Exception {
        service.importModel(7L, "req-fbx-0001", "a.fbx", "Kaydara FBX Binary  \u0000xx".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1));
        converter.glb = true;
        converter.usdz = true;
        converter.glbOutput = ArModelFixtures.glb(30, 0);
        converter.usdzOutput = ArModelFixtures.usdz("a.usdc", "PXR-USDC", true);
        Map<String, Integer> run = service.processPending(10);
        assertEquals(2, run.get("converted"));
        ArModelVariant mp = variant(ArModelVariant.TARGET_MINI_PROGRAM);
        assertEquals(ArModelVariant.READY, mp.getStatus());
        assertEquals(Long.valueOf(10), mp.getFaceCount());
        assertArrayEquals(converter.glbOutput, objects.get(mp.getObjectKey()));
        Map<String, Object> url = service.variantUrl(7L, 1L, ArModelVariant.TARGET_MINI_PROGRAM);
        assertTrue(String.valueOf(url.get("url")).contains(mp.getObjectKey()));
        assertEquals(Integer.valueOf(404), assertThrows(ServiceException.class,
                () -> service.variantUrl(8L, 1L, ArModelVariant.TARGET_IOS)).getCode(), "非本人看不到");
    }

    @Test
    void convertedGlbOverLimitsIsFlaggedNotPublished() {
        service.importModel(7L, "req-stl-0001", "a.stl", ArModelFixtures.binaryStl(4));
        converter.glb = true;
        converter.glbOutput = ArModelFixtures.glb(300_001L * 3, 0);
        service.processPending(10);
        assertEquals(ArModelVariant.FAILED, variant(ArModelVariant.TARGET_MINI_PROGRAM).getStatus());
        assertEquals("TOO_MANY_FACES", variant(ArModelVariant.TARGET_MINI_PROGRAM).getReason());
    }

    @Test
    void miniProgramGlbOver10MbIsTooLarge() {
        service.importModel(7L, "req-stl-0002", "a.stl", ArModelFixtures.binaryStl(4));
        converter.glb = true;
        converter.glbOutput = ArModelFixtures.glb(3, (int) ArModelInspector.MINI_PROGRAM_MAX_GLB_BYTES + 100);
        service.processPending(10);
        assertEquals(ArModelVariant.TOO_LARGE, variant(ArModelVariant.TARGET_MINI_PROGRAM).getStatus());
    }

    @Test
    void failingConverterGivesUpAfterThreeAttempts() {
        service.importModel(7L, "req-stl-0003", "a.stl", ArModelFixtures.binaryStl(4));
        converter.glb = true; // glbOutput null ⇒ 转换失败
        for (int i = 0; i < 5; i++) service.processPending(10);
        ArModelVariant mp = variant(ArModelVariant.TARGET_MINI_PROGRAM);
        assertEquals(ArModelVariant.FAILED, mp.getStatus());
        assertEquals(ArModelImportService.MAX_ATTEMPTS, mp.getAttempts());
    }

    @Test
    void formatsListsEveryAcceptedFormatWithLimits() {
        Map<String, Object> formats = ArModelImportService.formats();
        assertEquals(ArModelFormat.values().length, ((List<?>) formats.get("formats")).size());
        assertEquals(50L * 1024 * 1024, formats.get("appMaxBytes"));
        assertEquals(300_000L, formats.get("appMaxFaces"));
        assertEquals(10L * 1024 * 1024, formats.get("miniProgramMaxGlbBytes"));
    }
}
