package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.loginpassword.mapper.MemberLoginPasswordMapper;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.ICmsSupportTicketService;
import com.chengyinhub.business.service.ai.PhotoCheckIntentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.LongConsumer;
import java.util.function.LongFunction;
import java.util.function.ToIntFunction;

/**
 * 注销时清理会员与「地点 / 坐标 / 到访时刻 / 设备」之间的关联。只由 {@link AccountDeregistrationServiceImpl} 在
 * 单账号事务内调用,任一步失败整个账号回滚。
 *
 * <p>三种处置:① 只属于本人的整行删除;② 队伍成绩、到场统计、结算与退款取证要用的行保留,只清坐标/照片/文字;
 * ③ 资金流水不在此处理。每一步都可重复执行。
 *
 * <p>与 {@link RoamLocationRetentionService} / {@link RoamOrphanLocationRetentionService} 的分工:那两个作业按 30 天
 * 保留期清所有会员的漫游位置,并留下防重复领奖的指纹;这里只针对已注销的一个会员立即整行删除,不留指纹。
 * 两边先锁同一行 ums_member,互不交叉。
 *
 * <p>表不存在 = 没有数据可清,跳过该步(与 OrientMapper.alternativeTableExists 同一做法)。列缺失、超时等其他错误照常
 * 抛出,由注销流程转 FAILED 并告警,不当成已清理。
 */
@Component
public class AccountFootprintEraser {
    private static final Logger log = LoggerFactory.getLogger(AccountFootprintEraser.class);
    private static final int ID_BATCH = 500;

    @Autowired private AccountDeregistrationMapper deregistrationMapper;
    @Autowired private MemberVisitedPoiMapper visitedPoiMapper;
    @Autowired private RoamMapper roamMapper;
    @Autowired private RoamStampMapper stampMapper;
    @Autowired private RoamSessionRecordMapper sessionRecordMapper;
    @Autowired private RoamShareSnapshotMapper shareSnapshotMapper;
    @Autowired private RoamBadgeDeliveryMapper badgeDeliveryMapper;
    @Autowired private RoamHangoutMapper hangoutMapper;
    @Autowired private PlayerBadgeMapper playerBadgeMapper;
    @Autowired private TrackDraftMapper trackDraftMapper;
    @Autowired private TmsBrowseRecordMapper browseRecordMapper;
    @Autowired private BizEventLogMapper eventLogMapper;
    @Autowired private PlayArriveGuardLogMapper arriveGuardLogMapper;
    @Autowired private PlayAttemptLogMapper attemptLogMapper;
    @Autowired private PlayerRunSessionMapper runSessionMapper;
    @Autowired private PlayNoteMapper playNoteMapper;
    @Autowired private PlayRunFeedbackMapper runFeedbackMapper;
    @Autowired private PlayerObjectCardMapper objectCardMapper;
    @Autowired private PlayerTopicTagMapper topicTagMapper;
    @Autowired private MemberInterestProfileMapper interestProfileMapper;
    @Autowired private RecommendationScoreDailyMapper recommendationScoreDailyMapper;
    @Autowired private ContentDraftMapper contentDraftMapper;
    @Autowired private PhotoCheckIntentService photoCheckIntentService;
    @Autowired private MemberCollectibleMapper collectibleMapper;
    @Autowired private PlayerNodeProgressMapper nodeProgressMapper;
    @Autowired private TopicRouteSessionMapper routeSessionMapper;
    @Autowired private CircleExploreMapper circleExploreMapper;
    @Autowired private UmsCreativeSquareMapper creativeSquareMapper;
    @Autowired private MerchantCrmAppMapper merchantCrmMapper;
    @Autowired private RegistrationSeatInvitationMapper seatInvitationMapper;
    @Autowired private ICmsSupportTicketService supportTicketService;
    @Autowired private FundActionPreflightMapper fundPreflightMapper;
    @Autowired private PlayerGrowthMapper playerGrowthMapper;
    @Autowired private OfficialEventV2Mapper officialEventMapper;
    @Autowired private OrientMapper orientMapper;
    @Autowired private GameSessionRuntimeMapper gameSessionMapper;
    @Autowired private CmsRegistrationScanMapper registrationScanMapper;
    @Autowired private NpcChatWriteService npcChatWriteService;
    @Autowired private AiGenerationLogMapper aiGenerationLogMapper;
    @Autowired private MemberLoginPasswordMapper loginPasswordMapper;
    @Autowired private ClubEventRsvpMapper clubEventMapper;
    @Autowired private ClubCalendarFeedMapper clubCalendarMapper;
    @Autowired private ClubLeadMapper clubLeadMapper;
    @Autowired private PlayPresenceMapper playPresenceMapper;
    @Autowired private PlayInviteMapper playInviteMapper;
    @Autowired private PlayCrewMapper playCrewMapper;
    @Autowired private ClubBadgeRequestReceiptMapper clubBadgeReceiptMapper;

    /** 必须在注销事务内调用。 */
    public void erase(Long memberId) {
        roamMapper.lockClaimOwner(memberId); // 与 30 天位置清理作业同一把锁、同一顺序:先会员,后明细
        List<Step> steps = steps();
        Set<String> wanted = new LinkedHashSet<>();
        for (Step step : steps) {
            wanted.addAll(step.tables);
        }
        Set<String> existing = new HashSet<>();
        for (String table : deregistrationMapper.selectExistingTables(wanted)) {
            existing.add(table.toLowerCase(Locale.ROOT));
        }
        for (Step step : steps) {
            if (existing.containsAll(step.tables)) {
                step.action.accept(memberId);
            } else {
                log.info("注销足迹清理:当前库没有所需表,跳过 tables={}", step.tables);
            }
        }
    }

    private List<Step> steps() {
        List<Step> s = new ArrayList<>();
        // ---- ① 只属于本人:整行删除 ----
        s.add(step(loginPasswordMapper::deleteByMember, "member_login_password"));
        s.add(step(visitedPoiMapper::eraseByMember, "member_visited_poi"));
        s.add(step(roamMapper::eraseTilesByMember, "roam_fog_tile"));
        s.add(step(roamMapper::erasePoiFoundByMember, "roam_poi_found"));
        s.add(step(roamMapper::eraseShopVisitsByMember, "roam_shop_visit"));
        s.add(step(sessionRecordMapper::eraseByMember, "roam_session_record_archive"));
        s.add(step(shareSnapshotMapper::deleteByMember, "roam_share_snapshot"));
        s.add(step(roamMapper::eraseSessionsByMember, "roam_session"));
        s.add(step(roamMapper::eraseRewardsWithoutCouponByMember, "roam_poi_reward_log"));
        s.add(step(badgeDeliveryMapper::eraseByMember, "roam_badge_delivery"));
        s.add(step(playerBadgeMapper::erasePlaceBadgesByMember, "player_badge"));
        s.add(step(stampMapper::eraseExchangesByMember, "roam_stamp_exchange"));
        s.add(step(stampMapper::eraseStampsByMember, "roam_stamp"));
        s.add(step(trackDraftMapper::eraseByMember, "track_draft"));
        s.add(step(browseRecordMapper::eraseByMember, "tms_browse_record"));
        s.add(step(eventLogMapper::eraseByMember, "biz_event_log"));
        s.add(step(arriveGuardLogMapper::eraseByMember, "play_arrive_guard_log"));
        s.add(batch(attemptLogMapper::selectIdsByMember, attemptLogMapper::eraseByIds, "play_attempt_log"));
        s.add(step(runSessionMapper::eraseByMember, "player_run_session"));
        s.add(step(nodeProgressMapper::eraseRunStartModesByMember, "play_run_start_mode"));
        s.add(step(playNoteMapper::eraseByMember, "play_note"));
        s.add(step(deregistrationMapper::deleteXmasTreeLines, "xmas_tree_line"));
        s.add(step(runFeedbackMapper::eraseByMember, "play_run_feedback"));
        s.add(step(objectCardMapper::eraseByMember, "player_object_card"));
        s.add(step(topicTagMapper::eraseByMember, "player_topic_tag"));
        s.add(step(interestProfileMapper::eraseByMember, "member_interest_profile"));
        s.add(step(recommendationScoreDailyMapper::eraseByMember, "recommendation_score_daily"));
        s.add(step(deregistrationMapper::deleteAnalyticsPreference, "member_analytics_preference")); // 使用数据开关(本人选择+时间)
        s.add(step(contentDraftMapper::eraseByOwner, "content_draft"));
        s.add(step(photoCheckIntentService::eraseByMember, "photo_check_intent"));
        s.add(step(collectibleMapper::eraseByMember, "member_collectible"));
        // 俱乐部聚会:回复、分享链接、日历订阅、本人照片墙引用(照片文件已由 AccountMediaErasureService 经 app_media_asset 排队)
        s.add(step(clubEventMapper::eraseRsvpsByMember, "club_event_rsvp"));
        s.add(step(clubEventMapper::eraseShareLinksByMember, "club_event_share_link"));
        s.add(step(clubEventMapper::erasePhotosByMember, "club_event_photo"));
        s.add(step(clubCalendarMapper::eraseFeedsByMember, "club_calendar_feed"));
        // 俱乐部徽章原操作凭证:本人发起的整行删除。别人颁给本人的那几行是发起人的凭证,只存一个会员号,保留;
        // 删掉会让发起人的回读把已颁发误关成 NOT_APPLIED。
        s.add(step(clubBadgeReceiptMapper::deleteByActor, "club_badge_request_receipt"));
        // 一起玩:本人对各游戏「是否让别人看到我」的回答(Redis 在场名单条目由注销服务另行摘除)
        s.add(step(playPresenceMapper::deleteChoicesByMember, "play_presence_choice"));
        s.add(step(playInviteMapper::deleteByMember, "play_invite")); // 本人发出与收到的一起玩邀请
        // 本人当队长的免费队的「公开」行(表里没有会员列,按 play_team.leader_member_id 找);队伍与成员行本身不动
        s.add(step(playCrewMapper::eraseLeader, "play_crew_open", "play_team"));
        s.add(batch(routeSessionMapper::selectActionIdsByMember, routeSessionMapper::eraseActionsByIds,
                "topic_route_action", "topic_route_session"));
        // 自玩进度要先查报名/席位/礼物/队伍才知道是否只属于本人;任一依据表不在就不删,只走下面的清坐标
        s.add(step(nodeProgressMapper::eraseSoloProgressByMember, "player_node_progress", "cms_registration",
                "cms_registration_seat_invitation", "gift_entitlement", "play_team", "play_team_member"));
        // ---- ② 别人的成绩 / 到场 / 结算还要用:留行,清坐标、照片和文字 ----
        s.add(step(nodeProgressMapper::scrubProgressByMember, "player_node_progress"));
        s.add(step(routeSessionMapper::scrubSessionsByMember, "topic_route_session"));
        s.add(step(orientMapper::scrubAttemptsByMember, "orient_task_attempt"));
        s.add(batch(gameSessionMapper::selectSubmissionIdsByMember, gameSessionMapper::scrubSubmissionEvidenceByIds,
                "game_task_submission"));
        s.add(batch(registrationScanMapper::selectIdsByRegistrationMember,
                registrationScanMapper::scrubPlayerEvidenceByIds, "cms_registration_scan", "cms_registration"));
        s.add(step(roamMapper::scrubCouponRewardsByMember, "roam_poi_reward_log"));
        s.add(step(officialEventMapper::scrubArrivalByMember, "event_arrival_verification"));
        s.add(batch(circleExploreMapper::selectRecordIdsByMember, circleExploreMapper::scrubRecordNotesByIds,
                "circle_explore_record"));
        s.add(step(hangoutMapper::scrubByMember, "roam_hangout"));
        s.add(step(creativeSquareMapper::scrubLocationByMember, "ums_creative_square"));
        s.add(batch(merchantCrmMapper::selectCustomerProfileIdsByMember,
                merchantCrmMapper::scrubCustomerProfilesByIds, "merchant_customer_profile"));
        s.add(step(seatInvitationMapper::scrubInviteeContact, "cms_registration_seat_invitation"));
        s.add(step(supportTicketService::scrubByMember, "cms_support_ticket"));
        s.add(step(fundPreflightMapper::scrubContextByMember, "fund_action_preflight"));
        s.add(step(playerGrowthMapper::clearLastCheckinByMember, "player_growth"));
        s.add(step(clubEventMapper::forgetPhotoHiderByMember, "club_event_photo")); // 别人的照片仍隐藏,不再记是谁
        // 俱乐部聚会到场:行保留给领队与结算,只清签到距离;distance_m 是 12-19 才加的列,旧库没有就跳过
        s.add(step(memberId -> clubLeadMapper.checkinDistanceColumnExists() > 0
                ? clubLeadMapper.clearCheckinDistanceByMember(memberId) : 0, "club_lead_checkin"));
        // ---- AI 对话:与「删除我的 AI 对话」同一组 SQL、同一顺序,加入本事务(会员锁已在上面取得)。
        //      不直接调 deleteForUser:它要求 ums_member 行存在,而账号行已不存在的注销也要清。
        s.add(step(npcChatWriteService::eraseForDeregistration, "npc_asr_intent", "npc_chat_request", "npc_chat_log"));
        // 全部场景的问答摘录;被安全检测拦下的行保留原文到 180 天到期(见 AiGenerationLogMapper.xml)
        s.add(step(aiGenerationLogMapper::clearAllBriefsByMember, "ai_generation_log"));
        return s;
    }

    private static Step step(ToIntFunction<Long> action, String... tables) {
        return new Step(memberId -> action.applyAsInt(memberId), tables);
    }

    /** 没有会员索引的表:先普通读取主键,再按主键分批改,避免锁全表。 */
    private static Step batch(LongFunction<List<Long>> ids, ToIntFunction<List<Long>> action, String... tables) {
        return new Step(memberId -> {
            List<Long> all = ids.apply(memberId);
            for (int from = 0; from < all.size(); from += ID_BATCH) {
                action.applyAsInt(all.subList(from, Math.min(from + ID_BATCH, all.size())));
            }
        }, tables);
    }

    private static final class Step {
        private final LongConsumer action;
        private final List<String> tables;

        private Step(LongConsumer action, String... tables) {
            this.action = action;
            this.tables = Arrays.asList(tables);
        }
    }
}
