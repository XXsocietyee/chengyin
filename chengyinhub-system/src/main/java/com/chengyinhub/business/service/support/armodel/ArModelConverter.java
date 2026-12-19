package com.chengyinhub.business.service.support.armodel;

/**
 * 服务端模型转换(→ USDZ 给 iOS,→ GLB 给小程序，GLB 也用于压到 10 MB 以内)。
 * 实现不在 Java 里重写几何管线，而是调用运维配置的外部工具(见 {@link CommandLineArModelConverter})。
 */
public interface ArModelConverter {
    /** 未配置该方向的工具时为 false;此时版本保持 PENDING,不算失败。 */
    boolean supports(ArModelFormat source, ArModelFormat target);

    /** 返回转换后的字节;失败抛 {@link ConversionFailed}。 */
    byte[] convert(ArModelFormat source, byte[] input, ArModelFormat target);

    final class ConversionFailed extends RuntimeException {
        public ConversionFailed(String message) { super(message); }
        public ConversionFailed(String message, Throwable cause) { super(message, cause); }
    }
}
