package com.chengyinhub.business.service.support;

import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.LongSupplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

/** Temporary, personal Studio documents. No channel, merchant, publication or progress binding. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioVaultService {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Duration TTL = Duration.ofHours(24);
    private static final int MAX_PROJECTS = 3, MAX_VERSIONS = 6, MAX_BYTES = 1024 * 1024;
    private static final int MAX_WRITES = 48;
    private static final long COOLDOWN_MS = 3000;
    // The entire owner snapshot is one CAS unit, including limits, delete markers and receipts.
    private static final DefaultRedisScript<Long> CHANGE = new DefaultRedisScript<>("""
            if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
            local ttl = redis.call('PTTL', KEYS[1])
            if ttl <= 0 then return 0 end
            redis.call('SET', KEYS[1], ARGV[2], 'PX', ttl)
            return 1
            """, Long.class);

    public record Index(UUID vaultId, long expiresAt, List<Project> projects) {}
    public record Project(UUID projectId, int revision, int currentVersion, int latestVersion,
                          boolean deleted, String title) {}
    public record Copy(UUID projectId, int version, String document, StudioAdaptationService.Origin adaptation) {}
    public record Change(UUID vaultId, UUID projectId, int expectedRevision, UUID requestId, UUID adoptedProjectId) {
        public Change(UUID vaultId, UUID projectId, int expectedRevision, UUID requestId) {
            this(vaultId, projectId, expectedRevision, requestId, null);
        }
    }

    private enum Action { SAVE, RESTORE, DELETE }
    private record Entry(Project head, List<String> versions) {}
    private record Receipt(String fingerprint, Project result) {}
    private record Vault(long owner, UUID id, long expiresAt, long writableAt,
                         Map<UUID, Entry> projects, Map<UUID, Receipt> receipts) {}

    private final StudioPreviewService previews;
    private final StringRedisTemplate redis;
    private final LongSupplier clock;
    private final StudioAdaptationOrigin origins;

    @Autowired
    public StudioVaultService(StudioPreviewService previews, StringRedisTemplate redis, StudioAdaptationOrigin origins) {
        this(previews, redis, System::currentTimeMillis, origins);
    }

    StudioVaultService(StudioPreviewService previews, StringRedisTemplate redis, LongSupplier clock,
                       StudioAdaptationOrigin origins) {
        this.origins = origins;
        this.previews = previews;
        this.redis = redis;
        this.clock = clock;
    }

    /** Only explicit open allocates a generation. Expired or delayed writes cannot recreate it. */
    public Index open(Long member) {
        String key = key(member);
        String raw = redis.opsForValue().get(key);
        if (raw == null) {
            Vault empty = new Vault(member, UUID.randomUUID(), clock.getAsLong() + TTL.toMillis(), 0,
                    new LinkedHashMap<>(), new LinkedHashMap<>());
            String initial = encode(empty);
            raw = Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(key, initial, TTL))
                    ? initial : redis.opsForValue().get(key);
        }
        Vault vault = load(raw, member, null);
        return new Index(vault.id(), vault.expiresAt(), active(vault));
    }

    public Copy read(Long member, UUID vaultId, UUID projectId, int version) {
        String key = key(member);
        if (vaultId == null || projectId == null) throw missing();
        Vault vault = load(redis.opsForValue().get(key), member, vaultId);
        return copy(vault, projectId, version);
    }

    static boolean temporaryVersion(int version) { return version > 0 && version <= MAX_VERSIONS; }

    // Read the draft and the old project's tombstone from one owner-bound generation.
    // Neither checking nor recovering a submission ever opens or extends the vault.
    Copy readForRevision(Long member, UUID vaultId, UUID projectId, int version,
                         UUID baseVault, UUID baseProject, int baseVersion) {
        if (vaultId == null || projectId == null || !temporaryVersion(version)) throw bad();
        Vault vault = load(redis.opsForValue().get(key(member)), member, vaultId);
        if (vault.id().equals(baseVault) && baseVersion < MAX_VERSIONS) {
            Entry prior = vault.projects().get(baseProject);
            if (prior == null || !prior.head().deleted())
                throw new ServiceException("原项目仍可继续保存，请从原项目提交新版", 409);
        }
        return copy(vault, projectId, version);
    }

    private Copy copy(Vault vault, UUID projectId, int version) {
        Entry entry = vault.projects().get(projectId);
        if (entry == null || entry.head().deleted() || version < 1 || version > entry.versions().size()) throw missing();
        String source = entry.versions().get(version - 1);
        validate(source);
        return new Copy(projectId, version, source,
                new StudioAdaptationService.Origin(projectId, origins.requireProject(vault.owner(), projectId)));
    }

    public Project save(Long member, Change input, byte[] bytes) {
        String key = key(member);
        if (bytes == null || bytes.length == 0) throw bad();
        if (bytes.length > StudioPreviewService.MAX_BYTES) throw new ServiceException("剧本过大", 413);
        if (!previews.inspect(bytes).playable()) throw bad();
        return mutate(key, member, input, Action.SAVE, 0, new String(bytes, StandardCharsets.UTF_8));
    }

    public Project restore(Long member, Change input, int version) {
        return mutate(key(member), member, input, Action.RESTORE, version, "");
    }

    public Project delete(Long member, Change input) {
        return mutate(key(member), member, input, Action.DELETE, 0, "");
    }

    private Project mutate(String key, long member, Change input, Action action, int version, String document) {
        if (input == null || input.vaultId() == null || input.projectId() == null
                || input.requestId() == null || input.expectedRevision() < 0) throw bad();
        String raw = redis.opsForValue().get(key);
        Vault vault = load(raw, member, input.vaultId());
        UUID id = input.projectId();
        if (action == Action.SAVE) {
            var source = origins.requireProject(member, id);
            // A pre-adoption client must not overwrite a derivative as an ordinary project.
            if (source == null ? input.adoptedProjectId() != null : !id.equals(input.adoptedProjectId()))
                throw conflict();
        }
        String fingerprint = CanonicalDigest.sha256Hex(CanonicalDigest.join(action.name(), id.toString(),
                String.valueOf(input.expectedRevision()), String.valueOf(version), document));
        Receipt prior = vault.receipts().get(input.requestId());
        if (prior != null) return replay(prior, fingerprint);

        Entry previous = vault.projects().get(id);
        if (previous == null && action != Action.SAVE) throw missing();
        if (previous == null ? input.expectedRevision() != 0
                : previous.head().deleted() || previous.head().revision() != input.expectedRevision()) throw conflict();

        long now = clock.getAsLong();
        if (action != Action.DELETE) {
            if (now < vault.writableAt()) throw new ServiceException("请稍后再保存", 429);
            if (vault.receipts().size() >= MAX_WRITES) throw new ServiceException("本期保管次数已满", 429);
        }
        List<String> versions = previous == null ? new ArrayList<>() : new ArrayList<>(previous.versions());
        int current;
        String title;
        if (action == Action.DELETE) {
            versions.clear();
            current = 0;
            title = "";
            // Retain consumed request IDs only. Never replay deleted titles, bodies or digests.
            vault.receipts().replaceAll((request, receipt) ->
                    receipt.result() != null && id.equals(receipt.result().projectId()) ? new Receipt("", null) : receipt);
        } else {
            if (action == Action.SAVE) {
                if (previous == null && active(vault).size() >= MAX_PROJECTS) throw capacity();
                long used = vault.projects().values().stream().flatMap(entry -> entry.versions().stream())
                        .mapToLong(s -> s.getBytes(StandardCharsets.UTF_8).length).sum();
                if (versions.size() >= MAX_VERSIONS || used + document.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES)
                    throw capacity();
                versions.add(document);
                current = versions.size();
            } else {
                if (version < 1 || version > versions.size()) throw missing();
                current = version;
                validate(versions.get(current - 1));
            }
            title = title(versions.get(current - 1));
        }
        Project result = new Project(id, input.expectedRevision() + 1, current, versions.size(),
                action == Action.DELETE, title);
        vault.projects().put(id, new Entry(result, versions));
        vault.receipts().put(input.requestId(), new Receipt(fingerprint, result));
        long next = action == Action.DELETE ? vault.writableAt() : now + COOLDOWN_MS;
        Vault updated = new Vault(member, vault.id(), vault.expiresAt(), next, vault.projects(), vault.receipts());
        if (Long.valueOf(1L).equals(redis.execute(CHANGE, List.of(key), raw, encode(updated)))) return result;
        // Another device may have won with exactly this request. Never apply against its newer head.
        Vault winner = load(redis.opsForValue().get(key), member, input.vaultId());
        return replay(winner.receipts().get(input.requestId()), fingerprint);
    }

    private static List<Project> active(Vault vault) {
        return vault.projects().values().stream().map(Entry::head).filter(p -> !p.deleted()).toList();
    }

    private static Project replay(Receipt receipt, String fingerprint) {
        if (receipt == null || receipt.result() == null || !fingerprint.equals(receipt.fingerprint())) throw conflict();
        return receipt.result();
    }

    private void validate(String source) {
        if (!previews.inspect(source.getBytes(StandardCharsets.UTF_8)).playable()) throw bad();
    }

    private static String title(String source) {
        try {
            return JSON.readTree(source).path("story").path("title").textValue();
        } catch (JsonProcessingException e) {
            throw bad();
        }
    }

    private Vault load(String raw, long owner, UUID expected) {
        if (raw == null) throw missing();
        try {
            Vault vault = JSON.readValue(raw, Vault.class);
            if (vault == null || vault.owner() != owner || vault.id() == null || vault.expiresAt() <= clock.getAsLong()
                    || (expected != null && !expected.equals(vault.id()))) throw missing();
            return vault;
        } catch (JsonProcessingException e) {
            throw missing();
        }
    }

    private static String encode(Vault vault) {
        try {
            return JSON.writeValueAsString(vault);
        } catch (JsonProcessingException e) {
            throw new ServiceException("保管箱写入失败", 500);
        }
    }

    private static String key(Long member) {
        if (member == null || member <= 0) throw new ServiceException("请先登录", 401);
        return "studio:vault:v1:" + member;
    }

    private static ServiceException bad() { return new ServiceException("请检查剧本或保管参数", 400); }
    private static ServiceException missing() { return new ServiceException("保管箱或版本不可用", 404); }
    private static ServiceException conflict() { return new ServiceException("版本或请求冲突，请刷新保管箱", 409); }
    private static ServiceException capacity() { return new ServiceException("保管容量已满，请先取回并清理旧项目", 413); }
}
