package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioRetestMapper;
import com.chengyinhub.business.mapper.StudioRetestMapper.Plan;
import com.chengyinhub.business.service.safety.SensitiveTextNormalizer;
import com.chengyinhub.common.exception.ServiceException;
import java.text.Normalizer;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** A publisher's private action plan. Resolving it never changes a run, score or review decision. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioRetestService {
    public record Save(Long topicId, Long nodeId, Integer expectedRevision, UUID requestId,
                       String observation, String change, String targetVersion, String criterion, Boolean resolved) {}

    private static final Pattern PERSONAL = Pattern.compile(
            "1[3-9][0-9]{9}|[0-9]{15,}|聊天记录|私信|私聊|微信号|身份证号|手机号|电话号码|银行卡号|"
                    + "玩家原话|玩家原文|聊天原文|accesstoken|authorization|bearertoken");
    private static final Pattern TRANSCRIPT = Pattern.compile(
            "(?im)(?:^|\\s)(?:玩家|队员|用户|昵称|对方|我|客服|微信|电话|qq|wx|dm|私訊|私讯)[^\\s:]{0,12}\\s*[:=]"
                    + "|(?:^|\\n)\\s*[^\\n]{1,20}\\s+\\d{1,2}:\\d{2}\\b|(?:^|\\s)@\\S|\\+\\d{1,3}[ ()0-9.-]{7,}");
    private final StudioRetestMapper mapper;

    public StudioRetestService(StudioRetestMapper mapper) { this.mapper = mapper; }

    public Plan plan(Long member, Long topicId, Long nodeId) {
        requireScope(member, topicId, nodeId);
        return visible(member, topicId, nodeId, false);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Plan save(Long member, Save input) {
        if (input == null) throw invalid();
        requireScope(member, input.topicId(), input.nodeId());
        if (input.expectedRevision() == null || input.expectedRevision() < 0
                || input.expectedRevision() == Integer.MAX_VALUE || input.requestId() == null || input.resolved() == null)
            throw invalid();
        Plan next = new Plan(input.topicId(), input.nodeId(), input.expectedRevision() + 1,
                text(input.observation(), 300), text(input.change(), 300), text(input.targetVersion(), 64),
                text(input.criterion(), 300), input.resolved());
        String hash = CanonicalDigest.sha256Hex(CanonicalDigest.join(input.topicId().toString(), input.nodeId().toString(),
                input.expectedRevision().toString(), next.observation(), next.change(), next.targetVersion(),
                next.criterion(), input.resolved().toString()));
        String request = input.requestId().toString();

        // Lock the real node even on a first write. Recheck scope before replaying any receipt.
        Plan current = visible(member, input.topicId(), input.nodeId(), true);
        String prior = mapper.receipt(member, request);
        if (prior != null) {
            if (!prior.equals(hash)) throw conflict();
            // A late retry never overwrites or displays an older plan.
            return current;
        }
        if (current.revision() != input.expectedRevision()) throw conflict();
        try {
            if (mapper.remember(member, request, hash) != 1) throw conflict();
            int written = current.revision() == 0 ? mapper.insert(member, next) : mapper.update(member, next);
            if (written != 1) throw conflict();
        } catch (DuplicateKeyException reused) {
            throw conflict();
        }
        return next;
    }

    private Plan visible(long member, long topicId, long nodeId, boolean lock) {
        Plan row = mapper.read(member, topicId, nodeId, lock);
        if (row == null) throw new ServiceException("主题或关卡不可用", 404);
        return row;
    }

    private static String text(String raw, int max) {
        if (raw == null || raw.codePointCount(0, raw.length()) > max) throw invalid();
        String value = raw.strip();
        if (value.isBlank() || value.codePoints().anyMatch(c -> Character.isISOControl(c) && c != '\n' && c != '\r'))
            throw invalid();
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFKC);
        if (StudioPreviewService.unsafe(normalized)
                || PERSONAL.matcher(SensitiveTextNormalizer.normalize(normalized)).find()
                || TRANSCRIPT.matcher(normalized).find()) {
            throw new ServiceException("请只记录汇总现象，移除联系方式、私信原文和链接", 400);
        }
        return value;
    }

    private static void requireScope(Long member, Long topicId, Long nodeId) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
        if (topicId == null || topicId <= 0 || nodeId == null || nodeId <= 0) throw invalid();
    }

    private static ServiceException invalid() { return new ServiceException("请检查复测计划参数和文字长度", 400); }
    private static ServiceException conflict() { return new ServiceException("复测计划或请求已变化，请刷新后重试", 409); }
}
