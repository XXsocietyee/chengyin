package com.chengyinhub.business.service.support;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * 可信发布者名单:{@code chengyin.trusted-publishers.member-ids}(逗号分隔的会员号,来自环境变量
 * {@code CHENGYIN_TRUSTED_PUBLISHER_MEMBER_IDS},默认空)。
 *
 * <p>名单为空 = 功能关闭,所有发布/定价完全按原有人工审核走。名单里任何一项不是正整数都让启动失败,
 * 报错只指出第几项,不回显内容;启动日志只写条目数。仓库里不放任何真实会员号。
 */
@Component
public class TrustedPublisherList {

    public static final String PROPERTY = "chengyin.trusted-publishers.member-ids";

    private static final Logger log = LoggerFactory.getLogger(TrustedPublisherList.class);

    private final Set<Long> memberIds;

    public TrustedPublisherList(@Value("${" + PROPERTY + ":}") String raw) {
        this.memberIds = parse(raw);
        log.info("trusted publishers: {} entries", memberIds.size());
    }

    /** 解析名单;任何一项不是正整数(含空项、0、负数、小数、超长)都抛出,让启动失败。 */
    public static Set<Long> parse(String raw) {
        if (raw == null || raw.trim().isEmpty()) return Collections.emptySet();
        Set<Long> ids = new LinkedHashSet<Long>();
        String[] parts = raw.split(",", -1);
        for (int i = 0; i < parts.length; i++) {
            String part = parts[i].trim();
            Long id = null;
            if (part.matches("[0-9]{1,18}")) {
                long value = Long.parseLong(part);
                if (value > 0L) id = value;
            }
            if (id == null) {
                throw new IllegalStateException(PROPERTY + " 第 " + (i + 1) + " 项不是正整数会员号"
                        + "(只允许逗号分隔的正整数;留空表示关闭可信发布)");
            }
            ids.add(id);
        }
        return Collections.unmodifiableSet(ids);
    }

    public boolean isEnabled() {
        return !memberIds.isEmpty();
    }

    public boolean contains(Long memberId) {
        return memberId != null && memberIds.contains(memberId);
    }

    public int size() {
        return memberIds.size();
    }
}
