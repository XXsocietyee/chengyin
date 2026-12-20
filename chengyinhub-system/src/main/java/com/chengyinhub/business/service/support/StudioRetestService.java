package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.StudioRetestMapper;
import com.chengyinhub.business.mapper.StudioRetestMapper.Plan;
import com.chengyinhub.business.mapper.StudioRetestMapper.ReleasePlan;
import com.chengyinhub.business.service.safety.SensitiveTextNormalizer;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.text.Normalizer;
import java.util.UUID;
import java.util.function.IntSupplier;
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
                       String observation, String change, String targetVersion, String criterion, Boolean resolved,
                       UUID submissionId, String digest, Integer scene) {
        public Save(Long topicId, Long nodeId, Integer expectedRevision, UUID requestId,
                    String observation, String change, String targetVersion, String criterion, Boolean resolved) {
            this(topicId, nodeId, expectedRevision, requestId, observation, change, targetVersion, criterion,
                    resolved, null, null, null);
        }
        public boolean release() { return submissionId != null || digest != null || scene != null; }
    }

    private static final ObjectMapper JSON = new ObjectMapper();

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
        if (input == null || input.release()) throw invalid();
        requireScope(member, input.topicId(), input.nodeId());
        Save clean = validate(input);
        Plan next = new Plan(input.topicId(), input.nodeId(), input.expectedRevision() + 1,
                clean.observation(), clean.change(), clean.targetVersion(), clean.criterion(), clean.resolved());
        // Preserve the original CMS receipt format, including outstanding retries.
        String hash = fingerprint(input.topicId().toString(), input.nodeId().toString(), clean);
        Plan current = visible(member, input.topicId(), input.nodeId(), true);
        return write(member, clean, current.revision(), hash,
                () -> current.revision() == 0 ? mapper.insert(member, next) : mapper.update(member, next))
                ? next : current;
    }

    public ReleasePlan releasePlan(Long member, UUID submission, String digest, Integer scene) {
        return approved(member, submission, digest, scene, false);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ReleasePlan saveRelease(Long member, Save input) {
        if (input == null || input.topicId() != null || input.nodeId() != null) throw invalid();
        requireMember(member);
        Save clean = validate(input);
        ReleasePlan current = approved(member, input.submissionId(), input.digest(), input.scene(), true);
        ReleasePlan next = new ReleasePlan(current.submissionId(), current.digest(), current.scene(),
                clean.expectedRevision() + 1, clean.observation(), clean.change(), clean.targetVersion(),
                clean.criterion(), clean.resolved());
        String hash = fingerprint("release:" + current.submissionId() + ":" + current.digest(),
                Integer.toString(current.scene()), clean);
        return write(member, clean, current.revision(), hash,
                () -> current.revision() == 0 ? mapper.insertRelease(member, next) : mapper.updateRelease(member, next))
                ? next : current;
    }

    private ReleasePlan approved(Long member, UUID submission, String digest, Integer scene, boolean lock) {
        requireMember(member);
        if (submission == null || digest == null || !digest.matches("[0-9a-f]{64}")
                || scene == null || scene < 1 || scene > 128) throw invalid();
        String id = submission.toString();
        // The approval is immutable. Lock it before checking receipts, even on the first write.
        String document = mapper.approvedDocument(member, id, digest, lock);
        if (document == null || !CanonicalDigest.sha256Hex(document).equals(digest)) throw unavailable();
        try {
            var scenes = JSON.readTree(document).path("story").path("scenes");
            if (!scenes.isArray() || scenes.size() > 128 || scene > scenes.size()
                    || !scenes.get(scene - 1).isObject()) throw unavailable();
        } catch (JsonProcessingException malformed) {
            throw unavailable();
        }
        ReleasePlan plan = mapper.readRelease(member, id, digest, scene);
        if (plan == null || !id.equals(plan.submissionId()) || !digest.equals(plan.digest()) || plan.scene() != scene)
            throw unavailable();
        return plan;
    }

    private static Save validate(Save input) {
        if (input.expectedRevision() == null || input.expectedRevision() < 0
                || input.expectedRevision() == Integer.MAX_VALUE || input.requestId() == null || input.resolved() == null)
            throw invalid();
        return new Save(input.topicId(), input.nodeId(), input.expectedRevision(), input.requestId(),
                text(input.observation(), 300), text(input.change(), 300), text(input.targetVersion(), 64),
                text(input.criterion(), 300), input.resolved(), input.submissionId(), input.digest(), input.scene());
    }

    private static String fingerprint(String subject, String node, Save clean) {
        return CanonicalDigest.sha256Hex(CanonicalDigest.join(subject, node, clean.expectedRevision().toString(),
                clean.observation(), clean.change(), clean.targetVersion(), clean.criterion(), clean.resolved().toString()));
    }

    private boolean write(long member, Save input, int revision, String hash, IntSupplier persist) {
        String request = input.requestId().toString();
        String prior = mapper.receipt(member, request);
        if (prior != null) {
            if (!prior.equals(hash) || revision <= input.expectedRevision()) throw conflict();
            return false;
        }
        if (revision != input.expectedRevision()) throw conflict();
        try {
            if (mapper.remember(member, request, hash) != 1 || persist.getAsInt() != 1) throw conflict();
        } catch (DuplicateKeyException reused) {
            throw conflict();
        }
        return true;
    }

    private Plan visible(long member, long topicId, long nodeId, boolean lock) {
        Plan row = mapper.read(member, topicId, nodeId, lock);
        if (row == null) throw unavailable();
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
        requireMember(member);
        if (topicId == null || topicId <= 0 || nodeId == null || nodeId <= 0) throw invalid();
    }

    private static void requireMember(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
    }

    private static ServiceException unavailable() { return new ServiceException("主题或关卡不可用", 404); }
    private static ServiceException invalid() { return new ServiceException("请检查复测计划参数和文字长度", 400); }
    private static ServiceException conflict() { return new ServiceException("复测计划或请求已变化，请刷新后重试", 409); }
}
