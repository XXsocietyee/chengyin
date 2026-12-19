package com.chengyinhub.business.service.support.armodel;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 调外部工具做模型转换。两条命令模板由运维配置，默认为空 = 不转换(版本保持 PENDING,不报失败):
 * <pre>
 * chengyin.ar-model.converter.to-usdz: "/opt/ar/to-usdz {in} {out}"   # 例:Blender/usd 工具链封装脚本
 * chengyin.ar-model.converter.to-glb:  "/opt/ar/to-glb {in} {out}"    # 例:FBX2glTF / assimp / gltf-transform 封装脚本
 * </pre>
 * {in} 的扩展名就是源格式扩展名，脚本按扩展名分派。不经 shell(ProcessBuilder 直接 exec),参数不拼接用户输入，
 * 临时目录用完即删;超时 180 秒强杀。
 */
@Component
public class CommandLineArModelConverter implements ArModelConverter {
    static final long TIMEOUT_SECONDS = 180;

    private final String toUsdzCommand;
    private final String toGlbCommand;

    public CommandLineArModelConverter(
            @Value("${chengyin.ar-model.converter.to-usdz:}") String toUsdzCommand,
            @Value("${chengyin.ar-model.converter.to-glb:}") String toGlbCommand) {
        this.toUsdzCommand = toUsdzCommand == null ? "" : toUsdzCommand.trim();
        this.toGlbCommand = toGlbCommand == null ? "" : toGlbCommand.trim();
    }

    @Override
    public boolean supports(ArModelFormat source, ArModelFormat target) {
        if (source == null || target == null) return false;
        if (target == ArModelFormat.USDZ) return source.convertibleToUsdz() && !toUsdzCommand.isEmpty();
        if (target == ArModelFormat.GLB) {
            boolean convertible = source.convertibleToGlb() || source == ArModelFormat.GLB; // GLB→GLB = 压缩到 10 MB
            return convertible && !toGlbCommand.isEmpty();
        }
        return false;
    }

    @Override
    public byte[] convert(ArModelFormat source, byte[] input, ArModelFormat target) {
        if (!supports(source, target)) throw new ConversionFailed("CONVERTER_NOT_CONFIGURED");
        String template = target == ArModelFormat.USDZ ? toUsdzCommand : toGlbCommand;
        Path dir = null;
        try {
            dir = Files.createTempDirectory("ar-model-");
            Path in = dir.resolve("source." + source.extension());
            Path out = dir.resolve("output." + target.extension());
            Files.write(in, input);
            List<String> command = new ArrayList<>();
            for (String token : template.split("\\s+")) {
                command.add(token.replace("{in}", in.toString()).replace("{out}", out.toString()));
            }
            Process process = new ProcessBuilder(command).directory(dir.toFile())
                    .redirectErrorStream(true).redirectOutput(dir.resolve("log.txt").toFile()).start();
            if (!process.waitFor(TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
                process.destroyForcibly();
                throw new ConversionFailed("CONVERTER_TIMEOUT");
            }
            if (process.exitValue() != 0) throw new ConversionFailed("CONVERTER_EXIT_" + process.exitValue());
            if (!Files.isRegularFile(out)) throw new ConversionFailed("CONVERTER_NO_OUTPUT");
            long size = Files.size(out);
            if (size == 0 || size > ArModelInspector.APP_MAX_BYTES) throw new ConversionFailed("CONVERTER_OUTPUT_SIZE");
            return Files.readAllBytes(out);
        } catch (IOException e) {
            throw new ConversionFailed("CONVERTER_IO", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ConversionFailed("CONVERTER_INTERRUPTED", e);
        } finally {
            deleteQuietly(dir);
        }
    }

    private static void deleteQuietly(Path dir) {
        if (dir == null) return;
        try (Stream<Path> walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                try { Files.deleteIfExists(p); } catch (IOException ignored) { }
            });
        } catch (IOException ignored) { }
    }
}
