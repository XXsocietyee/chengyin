package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.vo.CatalogPlaceVO;
import com.chengyinhub.business.mapper.RoamMapper;
import com.chengyinhub.business.mapper.StudioSiteBindingMapper;
import com.chengyinhub.business.mapper.StudioSiteBindingMapper.Binding;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.service.impl.AppMediaAssetService;
import com.chengyinhub.business.service.support.StudioSiteSurvey.Survey;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.chengyinhub.business.mapper.StudioSiteBindingMapper.Source;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.TreeSet;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Only approved copies can refer to public catalog entries. Never a check-in or routing authority. */
@Service
@Profile("studio-test & !prod & !production")
@ConditionalOnProperty(name = "chengyin.studio.preview-enabled", havingValue = "true")
public class StudioSiteBindingService {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final Pattern TIME = Pattern.compile("(?:[01][0-9]|2[0-3]):[0-5][0-9]");
    private static final Pattern INDOOR = Pattern.compile("虚构|仅查档|只查档|仅室内|示例城|示例地点|示例站点|虚拟地点|待绑定|待核实|未核验|占位|测试地点"
            + "|fictional|archive-?only|placeholder|examplesite");
    private final StudioSiteBindingMapper mapper;
    private final RoamMapper catalog;
    private final StudioPreviewService preview;
    private final Clock clock;

    private final StudioSiteSurvey surveys;

    @Autowired
    public StudioSiteBindingService(StudioSiteBindingMapper mapper, RoamMapper catalog, StudioPreviewService preview,
                                    StudioPublisherMapper reviewers, AppMediaAssetService media) {
        this(mapper, catalog, preview, Clock.systemUTC(), reviewers, (id, key) -> StudioSiteThumbnail.load(media, id, key));
    }

    StudioSiteBindingService(StudioSiteBindingMapper mapper, RoamMapper catalog, StudioPreviewService preview,
                             Clock clock, StudioPublisherMapper reviewers, StudioSiteSurvey.Reader reader) {
        this.surveys = new StudioSiteSurvey(mapper, reviewers, clock, reader);
        this.mapper = mapper;
        this.catalog = catalog;
        this.preview = preview;
        this.clock = clock;
    }

    public record Bind(UUID submissionId, UUID projectId, int version, UUID sceneId, UUID requestId,
                       Integer expectedRevision, String mode, Long placeId, String observation,
                       String accessibleAlternative, String opensAt, String closesAt,
                       @JsonInclude(JsonInclude.Include.NON_NULL) List<String> closedDates,
                       @JsonInclude(JsonInclude.Include.NON_NULL) Survey survey) {
        public Bind(UUID submissionId, UUID projectId, int version, UUID sceneId, UUID requestId, Integer expectedRevision,
                    String mode, Long placeId, String observation, String accessibleAlternative, String opensAt,
                    String closesAt, List<String> closedDates) {
            this(submissionId, projectId, version, sceneId, requestId, expectedRevision, mode, placeId,
                    observation, accessibleAlternative, opensAt, closesAt, closedDates, null);
        }
    }
    public record Review(UUID bindingId, UUID requestId, Integer expectedRevision, String mode, String basis,
                         Long validUntil, String feedback, @JsonInclude(JsonInclude.Include.NON_NULL) UUID previewId) {
        public Review(UUID bindingId, UUID requestId, Integer expectedRevision, String mode, String basis,
                      Long validUntil, String feedback) {
            this(bindingId, requestId, expectedRevision, mode, basis, validUntil, feedback, null);
        }
    }
    public record Snapshot(String submissionId, String projectId, int version, String sceneId,
                           String bindingId, int bindingRevision, String mode, boolean canVisit, Long placeId,
                           String observation, String accessibleAlternative, String opensAt, String closesAt,
                           Long validUntil, String feedback, List<String> closedDates, Survey survey,
                           String surveyState, Long checkedAt, boolean photoAvailable) {}
    public record Detail(String landmark, String catalogName, String catalogAddress, boolean matchesCatalog,
                         Snapshot binding) {}
    public record QueueItem(long id, String bindingId, int revision, String mode, Long validUntil, String surveyState) {}
    public record QueuePage(List<QueueItem> items, String nextBeforeId) {}
    public record Landmark(int number, String sceneId, String landmark) {}
    public record Landmarks(String submissionId, String digest, List<Landmark> sites) {}

    public record Search(UUID submissionId, UUID projectId, int version, UUID sceneId,
                         String city, String query, Long afterId) {}
    public record Place(long placeId, String name, String address) {}
    public record PlacePage(String submissionId, String digest, String sceneId, String city,
                            List<Place> items, Long nextAfterId) {}

    private static final int SEARCH_PAGE_SIZE = 20;
    private static final java.util.Set<String> SEARCH_CITIES = java.util.Set.of(
            "SH", "BJ", "HZ", "CD", "XA", "CQ", "SZ", "GZ", "WH", "HK", "XM");
    private static final Pattern SEARCH_INVALID_CHAR =
            Pattern.compile("[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Zl}\\p{Zp}]");
    private static boolean searchQuery(String query) {
        if (!text(query, 48) || query.codePointCount(0, query.length()) < 2
                || StudioPreviewService.unsafe(query) || SEARCH_INVALID_CHAR.matcher(query).find()) return false;
        int first = query.codePointAt(0), last = query.codePointBefore(query.length());
        return !(Character.isWhitespace(first) || Character.isSpaceChar(first)
                || Character.isWhitespace(last) || Character.isSpaceChar(last));
    }

    public PlacePage search(Long owner, Search input) {
        if (input == null || input.city() == null || !SEARCH_CITIES.contains(input.city())
                || !searchQuery(input.query())
                || (input.afterId() != null && input.afterId() <= 0)) throw invalid();

        Source source = source(owner, input.submissionId(), input.projectId(),
                input.version(), input.sceneId());
        if (indoor(landmark(source))) throw new ServiceException("此场景仅支持查档", 422);

        var rows = mapper.search(input.city(), input.query(), input.afterId(), SEARCH_PAGE_SIZE + 1);
        var items = new ArrayList<Place>(SEARCH_PAGE_SIZE);
        int count = Math.min(rows.size(), SEARCH_PAGE_SIZE);
        for (int i = 0; i < count; i++) {
            CatalogPlaceVO p = rows.get(i);
            if (p == null || !input.city().equals(p.getCityCode())
                    || p.getPoiId() == null || p.getPoiId() <= 0 || !available(p, p.getPoiId()) || !text(p.getAddress(), 256)
                    || StudioPreviewService.unsafe(p.getName()) || StudioPreviewService.unsafe(p.getAddress())
                    || SEARCH_INVALID_CHAR.matcher(p.getName()).find()
                    || SEARCH_INVALID_CHAR.matcher(p.getAddress()).find()) continue;
            items.add(new Place(p.getPoiId(), p.getName().strip(), p.getAddress().strip()));
        }
        // 游标取第 20 条原始记录，即使本页所有记录均被过滤也能继续翻页。
        Long next = rows.size() > SEARCH_PAGE_SIZE
                ? rows.get(SEARCH_PAGE_SIZE - 1).getPoiId() : null;
        return new PlacePage(source.submissionId(), source.digest(), source.sceneId(),
                input.city(), List.copyOf(items), next);
    }

    public Landmarks landmarks(Long owner, UUID submissionId) {
        actor(owner);
        if (submissionId == null) throw invalid();
        Source source = mapper.landmarks(owner, submissionId.toString());
        var sites = new ArrayList<Landmark>();
        int number = 0;
        for (var scene : verifiedScenes(source)) {
            number++;
            if (isSite(scene)) {
                sites.add(new Landmark(number, scene.path("id").asText(), scene.path("clueA").asText().strip()));
            }
        }
        return new Landmarks(source.submissionId(), source.digest(), List.copyOf(sites));
    }

    public Snapshot status(Long owner, UUID submissionId, UUID projectId, int version, UUID sceneId) {
        Source source = source(owner, submissionId, projectId, version, sceneId);
        String label = landmark(source);
        Binding current = current(source);
        return snapshot(source, label, current, place(current));
    }

    public StudioSiteSurvey.Page photos(Long owner, Long beforeId) {
        actor(owner);
        return surveys.photos(owner, beforeId);
    }

    public StudioSiteSurvey.Preview photo(Long reviewer, StudioSiteSurvey.Open request) {
        actor(reviewer);
        if (request == null || request.bindingId() == null || request.expectedRevision() <= 0) throw invalid();
        Source source = mapper.reviewSource(request.bindingId().toString());
        landmark(source);
        Binding binding = current(source);
        if (binding == null || !binding.bindingId().equals(request.bindingId().toString())
                || binding.revision() != request.expectedRevision()) throw conflict();
        return surveys.preview(reviewer, binding);
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PublicVisit(String landmark, String address, int revision, String observation, String alternative,
                              String safetyNotice, String indoorAlternative, Long verifiedUntil, Long openUntil) {
        public PublicVisit(String landmark, String address, int revision, String observation, String alternative,
                           String safetyNotice, String indoorAlternative, Long verifiedUntil) {
            this(landmark, address, revision, observation, alternative, safetyNotice, indoorAlternative, verifiedUntil, null);
        }
        public PublicVisit(String landmark, String address, int revision, String observation, String alternative) {
            this(landmark, address, revision, observation, alternative, null, null, null);
        }
    }

    /** Authorisation, notes, reviewer identity and coordinates stay off the player wire. */
    PublicVisit visitInstructions(String submissionId, String sceneId, String digest) {
        if (submissionId == null || sceneId == null || digest == null) return null;
        try {
            var now = clock.instant();
            var visit = mapper.visit(submissionId.toLowerCase(Locale.ROOT), sceneId.toLowerCase(Locale.ROOT),
                    digest, now.toEpochMilli());
            if (visit == null || visit.placeId() == null) return null;
            var closed = dates(visit.closedDates());
            if (!openAt(now, visit.opensAt(), visit.closesAt(), closed)) return null;
            var place = catalog.selectCatalogPlaceById(visit.placeId());
            if (!available(place, visit.placeId()) || !stamp(place).equals(visit.placeStamp())) return null;
            var evidence = surveys.status(visit.bindingId(), visit.revision(), "reviewed", visit.validUntil());
            if ("RECHECK".equals(evidence.state())) return null;
            Survey survey = evidence.survey();
            long deadline = visitDeadline(now, visit.closesAt(), closed, visit.validUntil());
            if (deadline <= clock.millis()) return null;
            String name = place.getName().strip();
            return text(name, 128) && name.lines().count() == 1 && !name.contains("\u2028") && !name.contains("\u2029")
                    && text(place.getAddress(), 256) && text(visit.observation(), 300)
                    && text(visit.accessibleAlternative(), 300)
                    ? new PublicVisit(name, place.getAddress().strip(), visit.revision(),
                            visit.observation(), visit.accessibleAlternative(),
                            survey == null ? null : survey.safetyNotice(),
                            survey == null ? null : survey.indoorAlternative(),
                            survey == null ? null : deadline,
                            survey == null ? deadline : null) : null;
        } catch (ServiceException | org.springframework.dao.DataAccessException unavailable) {
            return null;
        }
    }

    @Transactional(rollbackFor = Exception.class)
    public Snapshot bind(Long owner, Bind command) {
        if (command == null || command.requestId() == null || command.expectedRevision() == null
                || command.expectedRevision() < 0) throw invalid();
        Source source = source(owner, command.submissionId(), command.projectId(), command.version(), command.sceneId());
        String label = landmark(source);
        boolean candidate = "candidate".equals(command.mode());
        boolean closures = "closures".equals(command.mode());
        if (candidate) {
            if (indoor(label)) throw new ServiceException("此场景仅支持查档", 422);
            if (command.placeId() == null || command.placeId() <= 0 || !text(command.observation(), 300)
                    || !text(command.accessibleAlternative(), 300) || !window(command.opensAt(), command.closesAt())) {
                throw invalid();
            }
        } else if ((!closures && !"archiveOnly".equals(command.mode())) || command.placeId() != null || command.observation() != null
                || command.accessibleAlternative() != null || command.opensAt() != null || command.closesAt() != null) {
            throw invalid();
        }
        if (!candidate && (command.survey() != null || !closures && command.closedDates() != null)) throw invalid();
        var closed = validateDates(command.closedDates());
        Binding previous = current(source);
        String hash = fingerprint(owner, "author", command);
        if (replay(previous, command.requestId(), command.expectedRevision(), hash)) {
            return snapshot(source, label, previous, place(previous));
        }
        // A closure may only take access away. Reopening, changing the window or replacing a place requires review.
        if (closures) {
            if (previous == null || !"reviewed".equals(previous.mode())) throw conflict();
            if (closed.isEmpty()) throw invalid();
            closed.addAll(dates(previous.closedDates()));
            if (closed.size() > 366) throw invalid();
            var restricted = new Binding(previous.bindingId(), source.submissionId(), source.sceneId(), source.digest(),
                    previous.revision() + 1, previous.mode(), previous.placeId(), previous.placeStamp(), previous.observation(),
                    previous.accessibleAlternative(), previous.opensAt(), previous.closesAt(), previous.validUntil(),
                    previous.feedback(), command.requestId().toString(), hash, String.join(",", closed));
            if (mapper.closeDates(owner, restricted, previous.revision()) != 1) throw conflict();
            surveys.archive(restricted, mapper.evidence(previous.bindingId(), previous.revision()));
            return snapshot(source, label, restricted, place(restricted));
        }
        CatalogPlaceVO place = candidate ? catalog.selectCatalogPlaceById(command.placeId()) : null;
        if (candidate && !available(place, command.placeId())) throw new ServiceException("目录地点不可用", 422);
        var next = new Binding(previous == null ? UUID.randomUUID().toString() : previous.bindingId(),
                source.submissionId(), source.sceneId(), source.digest(), command.expectedRevision() + 1, command.mode(),
                command.placeId(), stamp(place), command.observation(), command.accessibleAlternative(),
                command.opensAt(), command.closesAt(), null, null, command.requestId().toString(), hash,
                closed.isEmpty() ? null : String.join(",", closed));
        // One conditional write. A changed place or new submission never inherits a prior verification.
        try {
            int rows = previous == null ? mapper.insert(owner, next) : mapper.rebind(owner, next, previous.revision());
            if (rows != 1) throw conflict();
        } catch (DuplicateKeyException raced) {
            throw conflict();
        }
        if (command.survey() != null) surveys.submit(owner, next, command.survey(), place.getCityCode());
        return snapshot(source, label, next, place);
    }

    public QueuePage queue(Long reviewer, Long beforeId) {
        return queue(reviewer, beforeId, false);
    }

    public QueuePage queue(Long reviewer, Long beforeId, boolean recheck) {
        actor(reviewer);
        if (beforeId != null && beforeId <= 0) throw invalid();
        var rows = mapper.queue(beforeId, 21);
        long now = clock.millis();
        var items = new ArrayList<QueueItem>();
        for (var row : rows.stream().limit(20).toList()) {
            boolean expired = "reviewed".equals(row.mode()) &&
                    (row.validUntil() == null || row.validUntil() <= now || !catalogCurrent(row.placeId(), row.placeStamp()));
            var state = surveys.status(row.bindingId(), row.revision(),
                    expired ? "archiveOnly" : row.mode(), row.validUntil()).state();
            if ("reviewed".equals(row.mode()) && "RECHECK".equals(state)) expired = true;
            if (recheck && !expired && !"RECHECK".equals(state)) continue;
            items.add(new QueueItem(row.id(), row.bindingId(), row.revision(),
                    expired ? "archiveOnly" : row.mode(), row.validUntil(), state));
        }
        return new QueuePage(List.copyOf(items), rows.size() > 20 ? Long.toString(rows.get(19).id()) : null);
    }

    public Detail detail(Long reviewer, UUID bindingId) {
        actor(reviewer);
        if (bindingId == null) throw invalid();
        Source source = mapper.reviewSource(bindingId.toString());
        String label = landmark(source);
        Binding binding = current(source);
        if (binding == null || !binding.bindingId().equals(bindingId.toString())) throw missing();
        var place = place(binding);
        return new Detail(label, place == null ? null : place.getName(), place == null ? null : place.getAddress(),
                matches(binding, place), snapshot(source, label, binding, place));
    }

    @Transactional(rollbackFor = Exception.class)
    public Snapshot review(Long reviewer, Review command) {
        actor(reviewer);
        if (command == null || command.bindingId() == null || command.requestId() == null
                || command.expectedRevision() == null || command.expectedRevision() <= 0 || !text(command.basis(), 500)
                || (command.feedback() != null && !text(command.feedback(), 500))) throw invalid();
        Source source = mapper.reviewSource(command.bindingId().toString());
        String label = landmark(source);
        Binding previous = current(source);
        if (previous == null || !previous.bindingId().equals(command.bindingId().toString())) throw missing();
        String hash = fingerprint(reviewer, "reviewer", command);
        var place = place(previous);
        if (replay(previous, command.requestId(), command.expectedRevision(), hash)) {
            return snapshot(source, label, previous, place);
        }
        if (!List.of("candidate", "reviewed").contains(previous.mode())) throw conflict();
        long now = clock.millis();
        if ("reviewed".equals(command.mode())) {
            if (indoor(label) || !matches(previous, place) || !window(previous.opensAt(), previous.closesAt())) {
                throw new ServiceException("站点已变化，请作者重新绑定", 409);
            }
            if (command.validUntil() == null || command.validUntil() <= now) throw invalid();
        } else if (!"suspended".equals(command.mode()) || command.validUntil() != null || command.feedback() == null) {
            throw invalid();
        }
        var evidence = surveys.check(reviewer, previous, command);
        var next = new Binding(previous.bindingId(), source.submissionId(), source.sceneId(), source.digest(),
                previous.revision() + 1, command.mode(), previous.placeId(), previous.placeStamp(), previous.observation(),
                previous.accessibleAlternative(), previous.opensAt(), previous.closesAt(), command.validUntil(),
                command.feedback(), command.requestId().toString(), hash, previous.closedDates());
        if (mapper.review(reviewer, next, previous.revision(), command.basis(), now) != 1) throw conflict();
        surveys.archive(next, evidence);
        return snapshot(source, label, next, place);
    }

    private Source source(Long owner, UUID submission, UUID project, int version, UUID scene) {
        actor(owner);
        if (submission == null || project == null || version <= 0 || scene == null) throw invalid();
        return mapper.approved(owner, submission.toString(), project.toString(), version, scene.toString());
    }

    private JsonNode verifiedScenes(Source source) {
        if (source == null) throw missing();
        String document = source.document();
        if (document == null || !CanonicalDigest.sha256Hex(document).equals(source.digest())
                || !preview.inspect(document.getBytes(StandardCharsets.UTF_8)).playable()) throw conflict();
        try {
            return JSON.readTree(document).path("story").path("scenes");
        } catch (JsonProcessingException invalidCopy) {
            throw conflict();
        }
    }

    private static boolean isSite(JsonNode scene) {
        return "field".equals(scene.path("game").asText()) && "site".equals(scene.path("items").asText());
    }

    private String landmark(Source source) {
        for (var scene : verifiedScenes(source)) {
            if (source.sceneId().equalsIgnoreCase(scene.path("id").asText()) && isSite(scene)) {
                return scene.path("clueA").asText().strip();
            }
        }
        throw missing();
    }

    private Binding current(Source source) {
        Binding binding = mapper.current(source.submissionId(), source.sceneId());
        if (binding != null && !source.digest().equals(binding.digest())) throw conflict();
        return binding;
    }

    private CatalogPlaceVO place(Binding binding) {
        return binding == null || binding.placeId() == null ? null : catalog.selectCatalogPlaceById(binding.placeId());
    }

    private Snapshot snapshot(Source source, String label, Binding binding, CatalogPlaceVO place) {
        if (binding == null) return new Snapshot(source.submissionId(), source.projectId(), source.version(),
                source.sceneId(), null, 0, "archiveOnly", false, null, null, null, null, null, null, null, List.of(),
                null, "NONE", null, false);
        String mode = binding.mode();
        var now = clock.instant();
        if (indoor(label) || ("reviewed".equals(mode) && (binding.validUntil() == null
                || now.toEpochMilli() >= binding.validUntil() || !matches(binding, place)
                || !window(binding.opensAt(), binding.closesAt())))) mode = "archiveOnly";
        var evidence = surveys.status(binding.bindingId(), binding.revision(), mode, binding.validUntil());
        if ("reviewed".equals(mode) && "RECHECK".equals(evidence.state())) mode = "archiveOnly";
        var closed = dates(binding.closedDates());
        boolean open = "reviewed".equals(mode) && openAt(now, binding.opensAt(), binding.closesAt(), closed);
        return new Snapshot(source.submissionId(), source.projectId(), source.version(), source.sceneId(),
                binding.bindingId(), binding.revision(), mode, open, binding.placeId(), binding.observation(),
                binding.accessibleAlternative(), binding.opensAt(), binding.closesAt(), binding.validUntil(), binding.feedback(), closed,
                evidence.survey(), evidence.state(), evidence.checkedAt(), evidence.available());
    }

    private static boolean indoor(String label) {
        var value = Normalizer.normalize(label, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT)
                .replaceAll("[\\p{Z}\\p{Cc}\\p{Cf}]", "");
        return value.isBlank() || INDOOR.matcher(value).find();
    }

    private static boolean available(CatalogPlaceVO place, Long expectedId) {
        if (place == null || expectedId == null || !expectedId.equals(place.getPoiId())
                || !text(place.getName(), 128) || indoor(place.getName()) || place.getAddress() == null
                || place.getAddress().isBlank() || place.getCityCode() == null || place.getLat() == null
                || place.getLng() == null || place.getTags() == null || !Integer.valueOf(80).equals(place.getRadiusM())) {
            return false;
        }
        // Match scripts/roam-catalog-import.js. Only poi precision (80 m), not street/start/approx (150 m).
        // Bounds are a rejection filter, not proof of a safe entrance or a coordinate-system conversion.
        double lat = place.getLat().doubleValue(), lng = place.getLng().doubleValue();
        boolean inCity = switch (place.getCityCode()) {
            case "SH" -> lat >= 30.6 && lat <= 31.9 && lng >= 120.8 && lng <= 122;
            case "BJ" -> lat >= 39.3 && lat <= 40.6 && lng >= 115.6 && lng <= 117.5;
            case "HZ" -> lat >= 29.7 && lat <= 30.8 && lng >= 119.6 && lng <= 120.8;
            case "CD" -> lat >= 30.2 && lat <= 31 && lng >= 103.4 && lng <= 104.8;
            case "XA" -> lat >= 33.8 && lat <= 34.8 && lng >= 108.3 && lng <= 109.8;
            case "CQ" -> lat >= 29.1 && lat <= 30.2 && lng >= 105.9 && lng <= 107.2;
            case "SZ" -> lat >= 22.4 && lat <= 22.9 && lng >= 113.7 && lng <= 114.7;
            case "GZ" -> lat >= 22.7 && lat <= 23.7 && lng >= 112.9 && lng <= 114.1;
            case "WH" -> lat >= 30 && lat <= 31.1 && lng >= 113.8 && lng <= 115.1;
            case "HK" -> lat >= 22.1 && lat <= 22.6 && lng >= 113.8 && lng <= 114.5;
            case "XM" -> lat >= 24.3 && lat <= 24.9 && lng >= 117.8 && lng <= 118.5;
            default -> false;
        };
        if (!inCity) return false;
        try {
            var tags = JSON.readTree(place.getTags());
            if (tags == null || !tags.isArray()) return false;
            boolean catalog = false;
            for (var tag : tags) {
                if (!tag.isTextual()) continue;
                if (tag.asText().matches("(?i)roam:(event|activity|notice|announcement)(:.*)?")) return false;
                if (tag.asText().matches("roam:seed:v1:[a-z0-9-]{1,60}")) catalog = true;
            }
            return catalog;
        } catch (JsonProcessingException invalidTags) {
            return false;
        }
    }

    private boolean catalogCurrent(Long id, String expected) {
        if (id == null) return false;
        var current = catalog.selectCatalogPlaceById(id);
        return available(current, id) && stamp(current).equals(expected);
    }

    private static boolean matches(Binding binding, CatalogPlaceVO place) {
        return available(place, binding.placeId()) && stamp(place).equals(binding.placeStamp());
    }

    private static String stamp(CatalogPlaceVO place) {
        return place == null ? null : CanonicalDigest.sha256Hex(CanonicalDigest.join(place.getPoiId().toString(),
                place.getName(), place.getCityCode(), place.getAddress(), String.valueOf(place.getLat()), String.valueOf(place.getLng())));
    }

    static boolean text(String value, int max) {
        if (value == null || value.isBlank() || value.codePointCount(0, value.length()) > max
                || value.codePoints().anyMatch(Character::isISOControl)) return false;
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        return !SEARCH_INVALID_CHAR.matcher(normalized).find()
                && !StudioPreviewService.unsafe(normalized)
                && !normalized.matches(".*(://|www\\.|[<>@]|1[3-9][0-9]{9}|[0-9]{17}[0-9x]"
                        + "|https?:|(?:经度|纬度|经纬度|latitude|longitude|lng|lat|gps)\\s*[:=]"
                        + "|[0-9]{1,3}\\.[0-9]{3,}\\s*[,、 ]\\s*-?[0-9]{1,3}\\.[0-9]{3,}).*");
    }

    private static List<String> dates(String csv) {
        return csv == null || csv.isEmpty() ? List.of() : List.of(csv.split(","));
    }

    private static TreeSet<String> validateDates(List<String> dates) {
        var result = new TreeSet<String>();
        if (dates == null) return result;
        if (dates.size() > 366) throw invalid();
        for (String date : dates) {
            if (date == null || !date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") || !result.add(date)) throw invalid();
            try {
                if (LocalDate.parse(date).getYear() < 1) throw invalid();
            } catch (DateTimeParseException invalidDate) {
                throw invalid();
            }
        }
        return result;
    }

    // A cached signed site projection must never authorize a later opening window.
    static long visitDeadline(Instant now, String end, List<String> closed, long validUntil) {
        var local = now.atZone(ZONE);
        var today = local.toLocalDate();
        var close = today.atTime(LocalTime.parse(end)).atZone(ZONE);
        if (!close.isAfter(local)) {
            var tomorrow = today.plusDays(1);
            close = closed.contains(tomorrow.toString()) ? tomorrow.atStartOfDay(ZONE) : close.plusDays(1);
        }
        return Math.min(close.toInstant().toEpochMilli(), validUntil);
    }

    private static boolean openAt(Instant now, String start, String end, List<String> closed) {
        LocalDate day = LocalDate.ofInstant(now, ZONE);
        if (!window(start, end) || closed.contains(day.toString())) return false;
        String time = LocalTime.ofInstant(now, ZONE).withSecond(0).withNano(0).toString();
        boolean afterStart = time.compareTo(start) >= 0;
        boolean beforeEnd = time.compareTo(end) < 0;
        if (start.compareTo(end) < 0) return afterStart && beforeEnd;
        // An overnight window cannot start on a closed day or carry into a closed date.
        return afterStart || (beforeEnd && !closed.contains(day.minusDays(1).toString()));
    }

    private static boolean window(String start, String end) {
        return start != null && end != null && TIME.matcher(start).matches() && TIME.matcher(end).matches()
                && !start.equals(end);
    }

    private static String fingerprint(long actor, String role, Object command) {
        try {
            return CanonicalDigest.sha256Hex(CanonicalDigest.join(role, Long.toString(actor), JSON.writeValueAsString(command)));
        } catch (JsonProcessingException invalidCommand) {
            throw invalid();
        }
    }

    private static boolean replay(Binding current, UUID request, int expected, String hash) {
        if (current != null && current.requestId().equals(request.toString())) {
            if (!Objects.equals(hash, current.requestHash())) throw conflict();
            return true;
        }
        if ((current == null ? 0 : current.revision()) != expected || expected == Integer.MAX_VALUE) throw conflict();
        return false;
    }

    private static void actor(Long actor) {
        if (actor == null || actor <= 0) throw new ServiceException("请先登录", 401);
    }

    private static ServiceException invalid() { return new ServiceException("请检查站点资料和开放时段", 400); }
    private static ServiceException missing() { return new ServiceException("已审场景不可用", 404); }
    private static ServiceException conflict() { return new ServiceException("站点版本已变化，请刷新", 409); }
}
