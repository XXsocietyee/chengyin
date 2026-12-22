package com.chengyinhub.framework.web.service.session;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 登录设备的展示信息：只取客户端自报的设备名 / 系统版本或小程序 UA 里的系统，
 * 清洗并限长后存进会话。不存、不推测网络地址或位置。
 */
public final class AppSessionDeviceLabels
{
    /** 登录表单可选字段：设备名称，如 "iPhone 15 Pro"。 */
    public static final String FIELD_DEVICE_NAME = "deviceName";

    /** 登录表单可选字段：系统版本号，如 "18.2"。 */
    public static final String FIELD_SYSTEM_VERSION = "systemVersion";

    /**
     * JSON 登录接口（如 /api/login/password）把请求体里的同名字段放进这两个请求属性；
     * 建会话时与表单字段同样清洗、限长。
     */
    public static final String ATTR_DEVICE_NAME = "chengyin.session.deviceName";

    public static final String ATTR_SYSTEM_VERSION = "chengyin.session.systemVersion";

    public static final int DEVICE_NAME_MAX_LENGTH = 40;

    private static final Pattern VERSION = Pattern.compile("^\\d{1,3}(\\.\\d{1,3}){0,2}$");

    private static final Pattern MINI_IOS = Pattern.compile("\\b(iPhone|iPad); CPU (?:iPhone )?OS (\\d{1,3})_(\\d{1,3})(?:_(\\d{1,3}))?");

    private static final Pattern MINI_ANDROID = Pattern.compile("\\bAndroid (\\d{1,3}(?:\\.\\d{1,3}){0,2})\\b");

    private AppSessionDeviceLabels()
    {
    }

    /** 设备名：去控制符与格式符，只留字母、数字、空格与少量标点，压空白，最多 40 字；清完为空返回 null。 */
    public static String cleanDeviceName(String raw)
    {
        if (raw == null)
        {
            return null;
        }
        StringBuilder out = new StringBuilder();
        raw.codePoints().forEach(cp -> {
            if (Character.isLetterOrDigit(cp) || " ()-_.,+'".indexOf(cp) >= 0)
            {
                out.appendCodePoint(cp);
            }
            else if (Character.isWhitespace(cp) || Character.isSpaceChar(cp))
            {
                out.append(' ');
            }
        });
        String cleaned = out.toString().replaceAll(" {2,}", " ").trim();
        if (cleaned.isEmpty())
        {
            return null;
        }
        if (cleaned.codePointCount(0, cleaned.length()) > DEVICE_NAME_MAX_LENGTH)
        {
            cleaned = cleaned.substring(0, cleaned.offsetByCodePoints(0, DEVICE_NAME_MAX_LENGTH)).trim();
        }
        return cleaned;
    }

    /** 系统版本：只接受 1 至 3 段数字（如 18、18.2、18.2.1），否则 null。 */
    public static String cleanVersion(String raw)
    {
        if (raw == null)
        {
            return null;
        }
        String trimmed = raw.trim();
        return VERSION.matcher(trimmed).matches() ? trimmed : null;
    }

    /** 先取表单字段，没有再取 JSON 登录接口放进的请求属性。 */
    public static String fromRequest(jakarta.servlet.http.HttpServletRequest request, String field, String attribute)
    {
        String value = request.getParameter(field);
        if (value != null)
        {
            return value;
        }
        Object fromBody = request.getAttribute(attribute);
        return fromBody instanceof String ? (String) fromBody : null;
    }

    /** 微信小程序请求的 UA 才解析：返回 {设备名, 系统}，认不出的项为 null。 */
    public static String[] fromMiniProgramUserAgent(String userAgent)
    {
        String[] result = new String[2];
        if (userAgent == null || !userAgent.contains("MicroMessenger") || userAgent.length() > 1024)
        {
            return result;
        }
        Matcher ios = MINI_IOS.matcher(userAgent);
        if (ios.find())
        {
            result[0] = ios.group(1);
            result[1] = "iOS " + ios.group(2) + "." + ios.group(3) + (ios.group(4) == null ? "" : "." + ios.group(4));
            return result;
        }
        Matcher android = MINI_ANDROID.matcher(userAgent);
        if (android.find())
        {
            result[0] = "Android";
            result[1] = "Android " + android.group(1);
        }
        return result;
    }
}
