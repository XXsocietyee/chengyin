package com.chengyinhub.common.utils.ip;

/**
 * 登录 / 操作日志里「地点」一栏的文字。
 *
 * <p>不把 IP 发给任何外部服务换地点：隐私政策没有这一项，也没有开关可以打开它。只区分内网与外网。</p>
 *
 * @author ruoyi
 */
public class AddressUtils
{
    // 未知地址
    public static final String UNKNOWN = "XX XX";

    public static String getRealAddressByIP(String ip)
    {
        return IpUtils.internalIp(ip) ? "内网IP" : UNKNOWN;
    }
}
