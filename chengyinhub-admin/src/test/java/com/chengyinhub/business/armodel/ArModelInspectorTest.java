package com.chengyinhub.business.armodel;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.chengyinhub.business.service.support.armodel.ArModelFormat;
import com.chengyinhub.business.service.support.armodel.ArModelInspector;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.Test;

/** 业主 12-19 #51:尽量多收格式，服务端校验 50 MB / 30 万面。 */
class ArModelInspectorTest {

    private static String code(Runnable r) {
        return assertThrows(ArModelInspector.Rejected.class, r::run).getCode();
    }

    @Test
    void glbIsParsedAndTrianglesCounted() {
        ArModelInspector.Inspection i = ArModelInspector.inspect("chair.GLB", ArModelFixtures.glb(36, 0));
        assertEquals(ArModelFormat.GLB, i.format());
        assertEquals(Long.valueOf(12), i.faces());
    }

    @Test
    void glbOver300kFacesIsRejected() {
        assertEquals("TOO_MANY_FACES", code(() -> ArModelInspector.inspect("big.glb", ArModelFixtures.glb(300_001L * 3, 0))));
        ArModelInspector.inspect("edge.glb", ArModelFixtures.glb(300_000L * 3, 0));
    }

    @Test
    void corruptOrGltf1GlbIsRejected() {
        byte[] glb = ArModelFixtures.glb(3, 0);
        glb[4] = 1; // version 1
        assertEquals("UNSUPPORTED_VERSION", code(() -> ArModelInspector.inspect("old.glb", glb)));
        assertEquals("MALFORMED_MODEL", code(() -> ArModelInspector.inspect("x.glb", "not a model".getBytes())));
    }

    @Test
    void gltfMustEmbedItsBuffers() {
        String embedded = "data:application/octet-stream;base64," + Base64.getEncoder().encodeToString(new byte[4]);
        ArModelInspector.Inspection ok = ArModelInspector.inspect("scene.gltf",
                ArModelFixtures.gltfJson(6, embedded).getBytes(StandardCharsets.UTF_8));
        assertEquals(Long.valueOf(2), ok.faces());
        assertEquals("EXTERNAL_RESOURCES", code(() -> ArModelInspector.inspect("scene.gltf",
                ArModelFixtures.gltfJson(6, "scene.bin").getBytes(StandardCharsets.UTF_8))));
    }

    @Test
    void usdzMustBeStoredZipWithUsdRootAndUsdaFacesAreCounted() throws Exception {
        String usda = "#usda 1.0\ndef Mesh \"m\" { int[] faceVertexCounts = [3, 4, 4] }";
        ArModelInspector.Inspection ok = ArModelInspector.inspect("toy.usdz", ArModelFixtures.usdz("toy.usda", usda, true));
        assertEquals(Long.valueOf(5), ok.faces());
        ArModelInspector.Inspection binary = ArModelInspector.inspect("toy.usdz", ArModelFixtures.usdz("toy.usdc", "PXR-USDC", true));
        assertNull(binary.faces(), "USDC 面数在转换后核对");
        assertEquals("MALFORMED_MODEL", code(() -> {
            try { ArModelInspector.inspect("toy.usdz", ArModelFixtures.usdz("toy.usda", usda, false)); }
            catch (java.io.IOException e) { throw new RuntimeException(e); }
        }));
        assertEquals("MALFORMED_MODEL", code(() -> {
            try { ArModelInspector.inspect("toy.usdz", ArModelFixtures.usdz("readme.txt", "x", true)); }
            catch (java.io.IOException e) { throw new RuntimeException(e); }
        }));
    }

    @Test
    void objStlFbxRealityAreAccepted() {
        String obj = "v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\nf 1 2 3\n";
        assertEquals(Long.valueOf(3), ArModelInspector.inspect("a.obj", obj.getBytes()).faces());
        assertEquals(Long.valueOf(7), ArModelInspector.inspect("a.stl", ArModelFixtures.binaryStl(7)).faces());
        String asciiStl = "solid x\nfacet normal 0 0 1\nendfacet\nfacet normal 0 0 1\nendfacet\nendsolid";
        assertEquals(Long.valueOf(2), ArModelInspector.inspect("b.stl", asciiStl.getBytes()).faces());
        byte[] fbx = "Kaydara FBX Binary  \u0000\u001a\u0000".getBytes(StandardCharsets.ISO_8859_1);
        assertNull(ArModelInspector.inspect("a.fbx", fbx).faces());
        assertEquals(ArModelFormat.REALITY, ArModelInspector.inspect("a.reality", new byte[64]).format());
        assertEquals("NO_GEOMETRY", code(() -> ArModelInspector.inspect("empty.obj", "# nothing".getBytes())));
    }

    @Test
    void unknownFormatEmptyAndOversizedAreRejected() {
        assertEquals("UNSUPPORTED_FORMAT", code(() -> ArModelInspector.inspect("a.blend", new byte[10])));
        assertEquals("UNSUPPORTED_FORMAT", code(() -> ArModelInspector.inspect("noext", new byte[10])));
        assertEquals("EMPTY_FILE", code(() -> ArModelInspector.inspect("a.glb", new byte[0])));
        assertEquals("FILE_TOO_LARGE", code(() -> ArModelInspector.inspect("a.glb",
                new byte[(int) ArModelInspector.APP_MAX_BYTES + 1])));
    }
}
