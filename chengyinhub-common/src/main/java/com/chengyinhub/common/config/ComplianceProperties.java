package com.chengyinhub.common.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 合规留痕文档版本映射(配置化)。
 * 发布新版法律文件时改 application.yml 即可,无需改代码,避免版本号漂移导致留痕失真。
 * application.yml 格式:
 * compliance.doc-versions.privacy_policy=v2.1
 * compliance.doc-versions.user_service_agreement=v2.1
 * 版本号真源见发布候选包「17_法律文件总目录与发布说明」。
 *
 * @author chengyinhub
 */
@Component
@ConfigurationProperties(prefix = "compliance")
public class ComplianceProperties
{
    /** docType -> 当前生效版本号 */
    private Map<String, String> docVersions = new HashMap<>();

    /**
     * 只有这两份文件允许「不同客户端展示不同版本」:App 与小程序共用同一 docType,但各自展示自己的文本。
     * 其余文件(支付、提现、报名信息共享、声音、照片等)仍只认 doc-versions 一个版本,不得放宽。
     */
    public static final Set<String> CLIENT_VERSIONED_DOCS =
            Collections.unmodifiableSet(new LinkedHashSet<>(java.util.Arrays.asList("privacy_policy", "user_service_agreement")));

    /**
     * docType -> 除 doc-versions 默认版本外同样有效的版本(compliance.accepted-versions.*),交付为空。
     * 例:compliance.accepted-versions.privacy_policy[0]=v2.2。只许配置 {@link #CLIENT_VERSIONED_DOCS}。
     */
    private Map<String, List<String>> acceptedVersions = new HashMap<>();

    public Map<String, String> getDocVersions()
    {
        return docVersions;
    }

    public void setDocVersions(Map<String, String> docVersions)
    {
        this.docVersions = docVersions;
    }

    /** 取某 docType 的生效版本号;未配置返回 null(视为非法 docType)。 */
    public String versionOf(String docType)
    {
        return docType == null ? null : docVersions.get(docType);
    }

    public Map<String, List<String>> getAcceptedVersions()
    {
        return acceptedVersions;
    }

    public void setAcceptedVersions(Map<String, List<String>> acceptedVersions)
    {
        Map<String, List<String>> copy = new HashMap<>();
        if (acceptedVersions != null)
        {
            for (Map.Entry<String, List<String>> entry : acceptedVersions.entrySet())
            {
                // 配错文件类型时启动即失败,而不是悄悄不生效或放宽其他文件。
                if (!CLIENT_VERSIONED_DOCS.contains(entry.getKey()))
                {
                    throw new IllegalArgumentException("compliance.accepted-versions 不支持文件类型: " + entry.getKey());
                }
                List<String> versions = new java.util.ArrayList<>();
                if (entry.getValue() != null)
                {
                    for (String version : entry.getValue())
                    {
                        if (version == null || version.trim().isEmpty() || !version.equals(version.trim()))
                        {
                            throw new IllegalArgumentException("compliance.accepted-versions 版本号不合法: " + entry.getKey());
                        }
                        versions.add(version);
                    }
                }
                copy.put(entry.getKey(), Collections.unmodifiableList(versions));
            }
        }
        this.acceptedVersions = copy;
    }

    /** 该文件是否允许客户端声明自己展示的版本(仅隐私政策与用户服务协议)。 */
    public boolean isClientVersioned(String docType)
    {
        return docType != null && CLIENT_VERSIONED_DOCS.contains(docType);
    }

    /** 默认版本 + 额外有效版本;未配置默认版本返回空集。非客户端分版本文件只含默认版本。 */
    public Set<String> validVersionsOf(String docType)
    {
        String current = versionOf(docType);
        if (current == null) return Collections.emptySet();
        Set<String> result = new LinkedHashSet<>();
        result.add(current);
        if (isClientVersioned(docType))
        {
            List<String> extra = acceptedVersions.get(docType);
            if (extra != null) result.addAll(extra);
        }
        return Collections.unmodifiableSet(result);
    }

    /** 某条记录的版本对该文件是否仍有效(默认版本或额外有效版本)。 */
    public boolean isValidVersion(String docType, String docVersion)
    {
        return docVersion != null && validVersionsOf(docType).contains(docVersion);
    }

    /** 只读视图,防止外部改动。 */
    public Map<String, String> asUnmodifiable()
    {
        return Collections.unmodifiableMap(docVersions);
    }
}
