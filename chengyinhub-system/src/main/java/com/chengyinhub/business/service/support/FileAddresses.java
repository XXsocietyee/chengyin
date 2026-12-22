package com.chengyinhub.business.service.support;

import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 从一段列值里认出本站文件。值可以是单个地址、分隔符拼接的多个地址、JSON 或带签名的长链接。
 *
 * <p>同一个文件的各种写法归成同一个对象键:完整 https 地址、裸键、带签名或图片处理参数、文件名后面接缩略图后缀、
 * JSON 转义的斜杠、URL 编码的斜杠。认不出本站形状的地址(微信头像等外部图片)直接忽略。
 * 域名不参与判断:同形状的外站地址最多让任务去查本桶里有没有这个键,能不能删只看上传归属。
 */
public final class FileAddresses {
    /** 服务端随机命名的上传对象;只有这种键允许被删除。 */
    private static final Pattern ERASABLE = Pattern.compile("upload/[0-9a-f]{32}\\.[a-z0-9]{1,10}");
    /** 存量清理脚本用同一条正则;改这里要同步改脚本,AccountMediaErasureMySqlIT 会比对两边结果。 */
    public static final String KEY_REGEX =
            "(/profile/)?upload/([0-9a-f]{32}[.][a-z0-9]{1,10}|[A-Za-z0-9_./-]*[.][A-Za-z0-9]{1,10})";
    private static final Pattern KEY = Pattern.compile(KEY_REGEX);
    private static final Pattern ASSET = Pattern.compile("media-asset:([1-9][0-9]{0,17})");
    private static final int MAX_KEY = 255;

    private FileAddresses() {
    }

    public static Set<String> objectKeys(String value) {
        Set<String> keys = new LinkedHashSet<>();
        if (value == null) return keys;
        Matcher matcher = KEY.matcher(value.replace("\\/", "/").replace("%2F", "/").replace("%2f", "/"));
        while (matcher.find()) {
            if (matcher.group().length() <= MAX_KEY) keys.add(matcher.group());
        }
        return keys;
    }

    public static Set<Long> assetIds(String value) {
        Set<Long> ids = new LinkedHashSet<>();
        if (value == null) return ids;
        Matcher matcher = ASSET.matcher(value);
        while (matcher.find()) ids.add(Long.valueOf(matcher.group(1)));
        return ids;
    }

    public static boolean isErasable(String objectKey) {
        return objectKey != null && ERASABLE.matcher(objectKey).matches();
    }

    /** 32 位随机名。任何写法的地址都会原样带着它,所以按它找使用处不依赖域名、签名或后缀。 */
    public static String fingerprint(String erasableKey) {
        return erasableKey.substring("upload/".length(), "upload/".length() + 32);
    }
}
