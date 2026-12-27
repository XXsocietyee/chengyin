package com.chengyinhub.business.domain.vo;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.JourneyRules;
import com.chengyinhub.business.service.support.JourneyDifficulty;
import com.chengyinhub.common.constant.ProductType;
import com.chengyinhub.system.domain.SysCategory;
import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.util.Date;
import java.util.List;
import java.util.Map;

/** 公开主题列表白名单，不包含审核、分账与运营治理字段。 */
public class PublicTopicListVO {
    private static final Map<String, String> CITY_CODE_NAMES = Map.ofEntries(
            Map.entry("110000", "北京"), Map.entry("110100", "北京"),
            Map.entry("120000", "天津"), Map.entry("120100", "天津"),
            Map.entry("310000", "上海"), Map.entry("310100", "上海"),
            Map.entry("500000", "重庆"), Map.entry("500100", "重庆"),
            Map.entry("440100", "广州"), Map.entry("440300", "深圳"),
            Map.entry("440600", "佛山"), Map.entry("441900", "东莞"),
            Map.entry("330100", "杭州"), Map.entry("330200", "宁波"),
            Map.entry("320100", "南京"), Map.entry("320200", "无锡"),
            Map.entry("320500", "苏州"), Map.entry("510100", "成都"),
            Map.entry("420100", "武汉"), Map.entry("610100", "西安"),
            Map.entry("350100", "福州"), Map.entry("350200", "厦门"),
            Map.entry("430100", "长沙"), Map.entry("370100", "济南"),
            Map.entry("370200", "青岛"), Map.entry("210100", "沈阳"),
            Map.entry("210200", "大连"), Map.entry("410100", "郑州"),
            Map.entry("340100", "合肥"), Map.entry("530100", "昆明"),
            Map.entry("230100", "哈尔滨"), Map.entry("220100", "长春"),
            Map.entry("130100", "石家庄"), Map.entry("140100", "太原"),
            Map.entry("360100", "南昌"), Map.entry("450100", "南宁"),
            Map.entry("520100", "贵阳"), Map.entry("460100", "海口"),
            Map.entry("460200", "三亚"), Map.entry("620100", "兰州"),
            Map.entry("650100", "乌鲁木齐"), Map.entry("810000", "香港"),
            Map.entry("820000", "澳门")
    );

    /**
     * QA-223:城市名的拉丁搜索键 {名, 全拼, 首字母},类加载时算一次(四十来个名字,微秒级)。
     * 按名字排序只为结果稳定;这份名单只喂 SQL 的 address_name 条件,不决定列表顺序。
     */
    private static final List<String[]> CITY_SEARCH_KEYS = CITY_CODE_NAMES.values().stream()
            .distinct().sorted()
            .map(name -> {
                String[] keys = com.chengyinhub.common.utils.PinyinUtils.toSearchKeys(name);
                return new String[]{name, keys[0], keys[1]};
            })
            .collect(java.util.stream.Collectors.toUnmodifiableList());

    /**
     * 拉丁关键词(已经过 PinyinUtils.latinQuery 规范化)命中的中文城市名:「shanghai」「sh」→ [上海]。
     * 规则同 PinyinUtils.matchesLatin;城市没有库里的英文名,常见英文写法就是全拼。
     */
    public static List<String> cityNamesMatchingLatin(String latinQuery) {
        if (latinQuery == null || latinQuery.isEmpty()) return java.util.Collections.emptyList();
        List<String> out = new java.util.ArrayList<>();
        for (String[] city : CITY_SEARCH_KEYS) {
            if (com.chengyinhub.common.utils.PinyinUtils.matchesLatin(latinQuery, city[1], city[2], null)) out.add(city[0]);
        }
        return out;
    }

    private Boolean inviteWindowOpen;
    public Boolean getInviteWindowOpen() { return inviteWindowOpen; }
    private Long id;
    private Long memberId;
    private Long clubId;
    /** 1 = 仅俱乐部成员可见(clubMemberOnlyGate 只把这种行给成员自己);其余一律 0,不为 null。App 据此不把它放进系统搜索。 */
    private Integer clubMemberOnly = 0;
    private Long topicType;
    private Integer productType;
    private String name;
    private String subtitle;
    private String description;
    private Long totalTime;
    private BigDecimal totalMileage;
    private Long locationCount;
    private String addressName;
    private Long templateCount;
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss") private Date startDate;
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss") private Date endDate;
    private String imgUrl;
    private String imgArr;
    private String categoryIds;
    private Integer isLike;
    private Integer isFollowTheUser;
    private Long viewCount;
    private Double rating;
    private Integer ratingTotal;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Double averageRating;
    private BigDecimal minAmout;
    private Integer isRecommend;
    private String publishMode;
    /** 1=Beta试玩期(pro主题过审先进Beta,作者转正归0) */
    private Integer betaFlag;
    private String audioUrl;
    private Integer audioDuration;
    private Integer selfPlay;
    private BigDecimal selfPlayPrice;
    private Integer selfPlayQuota;
    private Integer lifecycle;
    private List<SysCategory> sysCategoryList;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String cityCode;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String cityName;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String difficulty;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String tier;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Boolean soloPlayable;

    /**
     * 内容主体类型:PLATFORM / CLUB / MEMBER。
     * ⚠️ 无生效 CONTENT 槽时为 null(存量主题的正常状态),前端必须渲染中性态,<b>不得默认成官方</b>。
     * 只出类型与公开名,不出 entityId —— 主体识别不退化成裸 ID 展示。
     */
    private String contentPublisherType;

    /** 内容主体公开显示名;无槽时为 null,不回退到收款账号。 */
    private String contentPublisherName;

    /**
     * 已发布路线冻结的当地时区(IANA);未声明时不下发,端上不猜。时间字段仍是中国时间文本,
     * 时区已知时同一时刻另给 …Utc(ISO-8601,…Z);未知时这三个键都不出现。
     */
    private String timezone;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public String getTimezone() { return timezone; }
    public void setTimezone(String timezone) { this.timezone = timezone; }
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public String getStartAtUtc() { return timezone == null ? null : com.chengyinhub.business.service.support.ClubEventZone.isoUtc(startDate); }
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public String getEndAtUtc() { return timezone == null ? null : com.chengyinhub.business.service.support.ClubEventZone.isoUtc(endDate); }

    public static PublicTopicListVO from(CmsTopic source) {
        PublicTopicListVO out = new PublicTopicListVO();
        if (source != null) {
            out.inviteWindowOpen = source.getInviteWindowOpen();
            out.id = source.getId(); out.memberId = source.getMemberId(); out.clubId = source.getClubId();
            out.clubMemberOnly = Integer.valueOf(1).equals(source.getClubMemberOnly()) ? 1 : 0;
            out.topicType = source.getTopicType(); out.productType = source.getProductType(); out.name = source.getName();
            out.subtitle = source.getSubtitle(); out.description = source.getDescription(); out.totalTime = source.getTotalTime();
            out.totalMileage = source.getTotalMileage(); out.locationCount = source.getLocationCount(); out.addressName = source.getAddressName();
            out.templateCount = source.getTemplateCount(); out.startDate = source.getStartDate(); out.endDate = source.getEndDate();
            out.imgUrl = source.getImgUrl(); out.imgArr = source.getImgArr(); out.categoryIds = source.getCategoryIds();
            out.isLike = source.getIsLike(); out.isFollowTheUser = source.getIsFollowTheUser(); out.viewCount = source.getViewCount();
            out.rating = source.getRating(); out.ratingTotal = source.getRatingTotal(); out.minAmout = source.getMinAmout();
            out.averageRating = source.getAverageRating() != null ? source.getAverageRating() : source.getRating();
            out.isRecommend = source.getIsRecommend(); out.publishMode = source.getPublishMode(); out.audioUrl = source.getAudioUrl();
            out.betaFlag = source.getBetaFlag();
            out.audioDuration = source.getAudioDuration(); out.selfPlay = source.getSelfPlay(); out.selfPlayPrice = source.getSelfPlayPrice();
            out.selfPlayQuota = source.getSelfPlayQuota(); out.lifecycle = source.getLifecycle(); out.sysCategoryList = source.getSysCategoryList();
            out.contentPublisherType = source.getContentPublisherType();
            out.contentPublisherName = source.getContentPublisherName();
            out.cityCode = trimToNull(source.getCityCode());
            out.cityName = trimToNull(source.getCityName()) != null
                    ? source.getCityName().trim() : resolveCityName(out.cityCode);
            out.soloPlayable = source.getSoloPlayable() != null
                    ? source.getSoloPlayable()
                    : (source.getSelfPlay() != null ? Boolean.valueOf(Integer.valueOf(1).equals(source.getSelfPlay())) : null);
            String[] tierPair = resolveTierAndDifficulty(source);
            out.tier = tierPair[0];
            out.difficulty = tierPair[1];
        }
        return out;
    }

    /** 地图给的城市名(带不带「市」都行) → 市级 adcode；名单里没有就是 null，不猜测。 */
    public static String cityCodeOf(String cityName) {
        if (cityName == null) return null;
        String name = cityName.trim().replaceFirst("(特别行政区|市)$", "");
        return CITY_CODE_NAMES.entrySet().stream().filter(city -> city.getValue().equals(name))
                .map(Map.Entry::getKey).max(String::compareTo).orElse(null);
    }

    /** 作者选的城市：没传就是不改(null)，不在名单里的拒掉。 */
    public static String requireCityCode(String cityCode) {
        String code = trimToNull(cityCode);
        if (code != null && !CITY_CODE_NAMES.containsKey(code)) throw new IllegalArgumentException("请重新选一个城市");
        return code;
    }

    /** 6 位城市 adcode → 中文城市名；未标注或未知编码返回 null，不猜测。 */
    public static String resolveCityName(String cityCode) {
        String code = trimToNull(cityCode);
        if (code == null) return null;
        String exact = CITY_CODE_NAMES.get(code);
        if (exact != null) return exact;
        if (code.length() == 6 && code.chars().allMatch(Character::isDigit)) {
            String municipality = CITY_CODE_NAMES.get(code.substring(0, 4) + "00");
            if (municipality != null) return municipality;
            String province = CITY_CODE_NAMES.get(code.substring(0, 2) + "0000");
            if (province != null) return province;
        }
        return null;
    }

    /**
     * 首页发现档位(light / movie / hardcore)与难度(easy / medium / hard)推导。
     * 返回 [tier, difficulty]；若主题无任何显式或结构化信号则返回 [null, null]。
     */
    public static String[] resolveTierAndDifficulty(CmsTopic source) {
        if (source == null) return new String[]{null, null};
        String explicitTier = normalizeTier(source.getTier());
        String explicitDiff = normalizeDifficulty(source.getDifficulty());
        if (explicitTier != null || explicitDiff != null) {
            if (explicitTier == null) explicitTier = tierFromDifficulty(explicitDiff);
            if (explicitDiff == null) explicitDiff = difficultyFromTier(explicitTier);
            return new String[]{explicitTier, explicitDiff};
        }
        if (source.getJourneyRulesJson() != null && !source.getJourneyRulesJson().trim().isEmpty()) {
            try {
                JourneyRules rules = JourneyRules.parse(source.getJourneyRulesJson());
                if (rules != null && JourneyDifficulty.of(rules.getDifficulty()) != null) {
                    String resolved = rules.getDifficulty();
                    if (JourneyDifficulty.EASY.equals(resolved)) return new String[]{"light", "easy"};
                    if (JourneyDifficulty.HARD.equals(resolved)) return new String[]{"hardcore", "hard"};
                    return new String[]{"movie", "medium"};
                }
            } catch (RuntimeException ignored) {
                // 规则 JSON 不可读时继续按副标题与结构信号推导
            }
        }
        String subtitle = trimToNull(source.getSubtitle());
        if (subtitle != null) {
            if (subtitle.contains("★★★") || subtitle.contains("深度") || subtitle.contains("硬核") || subtitle.contains("推理")) {
                return new String[]{"hardcore", "hard"};
            }
            if (subtitle.contains("★★") || subtitle.contains("电影") || subtitle.contains("剧情")) {
                return new String[]{"movie", "medium"};
            }
            if (subtitle.contains("★") || subtitle.contains("轻松") || subtitle.contains("漫游")) {
                return new String[]{"light", "easy"};
            }
        }
        if (Integer.valueOf(ProductType.FREE_EXPLORE).equals(source.getProductType())) {
            return new String[]{"light", "easy"};
        }
        boolean hasBranchOrStory = "BRANCH_GRAPH".equalsIgnoreCase(trimToNull(source.getRouteMode()))
                || (source.getJourneyStoryJson() != null && source.getJourneyStoryJson().contains("\"ending\""));
        long totalTime = source.getTotalTime() == null ? 0L : source.getTotalTime();
        long locations = source.getLocationCount() == null ? 0L : source.getLocationCount();
        if (hasBranchOrStory) {
            return (totalTime >= 7200L || locations >= 6L)
                    ? new String[]{"hardcore", "hard"} : new String[]{"movie", "medium"};
        }
        if (totalTime > 0L || locations > 0L) {
            if (totalTime >= 7200L || locations >= 7L) return new String[]{"hardcore", "hard"};
            if (totalTime >= 3600L || locations >= 4L) return new String[]{"movie", "medium"};
            return new String[]{"light", "easy"};
        }
        if (Integer.valueOf(ProductType.ORIENTEERING).equals(source.getProductType())) {
            return new String[]{"movie", "medium"};
        }
        return new String[]{null, null};
    }

    private static String normalizeTier(String raw) {
        String s = trimToNull(raw);
        if (s == null) return null;
        String lower = s.toLowerCase(java.util.Locale.ROOT);
        if ("1".equals(lower) || "light".equals(lower) || "easy".equals(lower) || s.contains("轻松") || s.contains("漫游")) return "light";
        if ("2".equals(lower) || "movie".equals(lower) || "medium".equals(lower) || "standard".equals(lower) || s.contains("电影") || s.contains("剧情")) return "movie";
        if ("3".equals(lower) || "hardcore".equals(lower) || "hard".equals(lower) || s.contains("深度") || s.contains("硬核") || s.contains("推理")) return "hardcore";
        return s;
    }

    private static String normalizeDifficulty(String raw) {
        String s = trimToNull(raw);
        if (s == null) return null;
        String lower = s.toLowerCase(java.util.Locale.ROOT);
        if ("1".equals(lower) || "easy".equals(lower) || "light".equals(lower) || "低".equals(s) || s.contains("轻松")) return "easy";
        if ("2".equals(lower) || "medium".equals(lower) || "standard".equals(lower) || "movie".equals(lower) || "中".equals(s) || s.contains("电影")) return "medium";
        if ("3".equals(lower) || "hard".equals(lower) || "hardcore".equals(lower) || "高".equals(s) || s.contains("深度") || s.contains("硬核")) return "hard";
        return s;
    }

    private static String tierFromDifficulty(String diff) {
        if ("easy".equals(diff)) return "light";
        if ("hard".equals(diff)) return "hardcore";
        return diff == null ? null : "movie";
    }

    private static String difficultyFromTier(String tier) {
        if ("light".equals(tier)) return "easy";
        if ("hardcore".equals(tier)) return "hard";
        return tier == null ? null : "medium";
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public Long getId() { return id; }
    public Long getMemberId() { return memberId; }
    public Long getClubId() { return clubId; }
    public Integer getClubMemberOnly() { return clubMemberOnly; }
    public Long getTopicType() { return topicType; }
    public Integer getProductType() { return productType; }
    public String getName() { return name; }
    public String getSubtitle() { return subtitle; }
    public String getDescription() { return description; }
    public Long getTotalTime() { return totalTime; }
    public BigDecimal getTotalMileage() { return totalMileage; }
    public Long getLocationCount() { return locationCount; }
    public String getAddressName() { return addressName; }
    public Long getTemplateCount() { return templateCount; }
    public Date getStartDate() { return startDate; }
    public Date getEndDate() { return endDate; }
    public String getImgUrl() { return imgUrl; }
    public String getImgArr() { return imgArr; }
    public String getCategoryIds() { return categoryIds; }
    public Integer getIsLike() { return isLike; }
    public Integer getIsFollowTheUser() { return isFollowTheUser; }
    public Long getViewCount() { return viewCount; }
    public Double getRating() { return rating; }
    public Integer getRatingTotal() { return ratingTotal; }
    public Double getAverageRating() { return averageRating; }
    public BigDecimal getMinAmout() { return minAmout; }
    public Integer getIsRecommend() { return isRecommend; }
    public String getPublishMode() { return publishMode; }
    public Integer getBetaFlag() { return betaFlag; }
    public String getAudioUrl() { return audioUrl; }
    public Integer getAudioDuration() { return audioDuration; }
    public Integer getSelfPlay() { return selfPlay; }
    public BigDecimal getSelfPlayPrice() { return selfPlayPrice; }
    public Integer getSelfPlayQuota() { return selfPlayQuota; }
    public Integer getLifecycle() { return lifecycle; }
    public List<SysCategory> getSysCategoryList() { return sysCategoryList; }
    public String getCityCode() { return cityCode; }
    public String getCityName() { return cityName; }
    public String getDifficulty() { return difficulty; }
    public String getTier() { return tier; }
    public Boolean getSoloPlayable() { return soloPlayable; }
    public String getContentPublisherType() { return contentPublisherType; }
    public String getContentPublisherName() { return contentPublisherName; }

    /** 内容语言(仅请求明确要求语言时下发):en=已译 / zh=仅中文 */
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    private String contentLang;

    public String getContentLang() { return contentLang; }

    public void setContentLang(String contentLang) { this.contentLang = contentLang; }
}
