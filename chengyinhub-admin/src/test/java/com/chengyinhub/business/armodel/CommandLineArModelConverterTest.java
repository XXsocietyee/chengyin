package com.chengyinhub.business.armodel;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.chengyinhub.business.service.support.armodel.ArModelConverter;
import com.chengyinhub.business.service.support.armodel.ArModelFormat;
import com.chengyinhub.business.service.support.armodel.CommandLineArModelConverter;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class CommandLineArModelConverterTest {

    @Test
    void unconfiguredConverterSupportsNothing() {
        CommandLineArModelConverter converter = new CommandLineArModelConverter("", null);
        for (ArModelFormat f : ArModelFormat.values()) {
            assertFalse(converter.supports(f, ArModelFormat.USDZ));
            assertFalse(converter.supports(f, ArModelFormat.GLB));
        }
        assertThrows(ArModelConverter.ConversionFailed.class,
                () -> converter.convert(ArModelFormat.OBJ, new byte[1], ArModelFormat.GLB));
    }

    @Test
    void realityCannotBeConvertedEvenWhenToolsExist() {
        CommandLineArModelConverter converter = new CommandLineArModelConverter("/bin/cp {in} {out}", "/bin/cp {in} {out}");
        assertFalse(converter.supports(ArModelFormat.REALITY, ArModelFormat.GLB));
        assertFalse(converter.supports(ArModelFormat.REALITY, ArModelFormat.USDZ));
        assertTrue(converter.supports(ArModelFormat.FBX, ArModelFormat.USDZ));
        assertTrue(converter.supports(ArModelFormat.GLB, ArModelFormat.GLB), "GLB→GLB = 压缩");
    }

    @Test
    void configuredCommandRunsWithoutAShellAndReturnsItsOutput() throws Exception {
        Path cp = Path.of("/bin/cp");
        if (!Files.isExecutable(cp)) return; // 非 POSIX 环境跳过
        CommandLineArModelConverter converter = new CommandLineArModelConverter("", "/bin/cp {in} {out}");
        byte[] input = ArModelFixtures.glb(3, 0);
        assertArrayEquals(input, converter.convert(ArModelFormat.GLB, input, ArModelFormat.GLB));
    }

    @Test
    void failingCommandIsAConversionFailure() {
        if (!Files.isExecutable(Path.of("/bin/false"))) return;
        CommandLineArModelConverter converter = new CommandLineArModelConverter("/bin/false {in} {out}", "");
        assertThrows(ArModelConverter.ConversionFailed.class,
                () -> converter.convert(ArModelFormat.OBJ, "v 0 0 0".getBytes(), ArModelFormat.USDZ));
    }
}
