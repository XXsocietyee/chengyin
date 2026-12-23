package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.loginpassword.mapper.MemberLoginPasswordMapper;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.ICmsSupportTicketService;
import com.chengyinhub.business.service.ai.PhotoCheckIntentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.chengyinhub.business.domain.ImDmRequest;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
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
 *
 * <p>聊天记录几步(群置顶、群设置、消息修改记录、私信消息请求)另有开关 chengyin.deregistration.chat-records.enabled
 * (默认关)与 .count-only(默认开,只数不改,日志只有行数)。修改记录的原文归消息发送者(im_message.sender_id),
 * 不归改它或撤回它的人;消息上有未结举报时原文先留着,由 chatRevisionRetentionTask 到期再清。见 ops/chat-change-records.md。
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
    @Autowired private ImGroupExtrasMapper imGroupExtrasMapper;
    @Autowired private ImDmRequestMapper imDmRequestMapper;
    @Autowired private ImMessageMapper imMessageMapper;
    @Autowired private ImConversationMemberMapper imConversationMemberMapper;
    @Autowired private AccountMediaErasureService mediaErasure;

    @Value("${chengyin.deregistration.chat-records.enabled:false}")
    boolean chatRecordsEnabled;
    @Value("${chengyin.deregistration.chat-records.count-only:true}")
    boolean chatRecordsCountOnly = true;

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
        // ---- 聊天记录(自己的开关,默认关;开了也先只计数) ----
        // 群置顶与群设置留给群,只去掉操作人
        s.add(chat("pins", m -> imGroupExtrasMapper.selectPinIdsByMember(m).size(),
                m -> inBatches(imGroupExtrasMapper.selectPinIdsByMember(m),
                        ids -> imGroupExtrasMapper.clearPinnedByIds(ids, m)), "im_message_pin"));
        s.add(chat("group_settings", m -> imGroupExtrasMapper.selectSettingIdsByMember(m).size(),
                m -> inBatches(imGroupExtrasMapper.selectSettingIdsByMember(m),
                        ids -> imGroupExtrasMapper.clearSettingUpdateByIds(ids, m)), "im_group_setting"));
        // 本人发出的消息的修改记录:原文马上清(撤回图片的文件先排队),行留到 180 天;被举报的先留着
        s.add(chat("sent_revision_text", this::countSentRevisionText, this::clearSentRevisionText,
                "im_message_revision", "im_message", "audit_task"));
        // 本人当操作人的修改记录(含以管理员身份撤回别人的消息):只去掉操作人,别人的原文照常到期
        s.add(chat("revision_actor", m -> imGroupExtrasMapper.selectActorRevisionIds(m).size(),
                m -> inBatches(imGroupExtrasMapper.selectActorRevisionIds(m),
                        ids -> imGroupExtrasMapper.clearActorByIds(ids, m)), "im_message_revision"));
        // 本人发起、还没处理的消息请求:按已拒绝收尾,收件人的会话列表里不再出现,那一条请求消息不留字
        s.add(chat("requests_sent_pending", m -> imDmRequestMapper.selectPendingRequestedBy(m).size(),
                this::closePendingRequests, "im_dm_request", "im_message", "im_conversation_member"));
        // 本人收到的消息请求:删行;对方还在等的会话从他的列表里收起(注销账号本身已不能再收消息)
        s.add(chat("requests_received", m -> imDmRequestMapper.selectReceivedBy(m).size(),
                this::removeReceivedRequests, "im_dm_request", "im_conversation_member"));
        return s;
    }

    /** 聊天记录几步:开关关着什么都不做;只计数时只读、只记行数。 */
    private Step chat(String part, ToIntFunction<Long> count, LongConsumer write, String... tables) {
        return new Step(memberId -> {
            if (!chatRecordsEnabled) return;
            if (chatRecordsCountOnly) {
                log.info("注销聊天记录 只计数 part={} rows={}", part, count.applyAsInt(memberId));
                return;
            }
            write.accept(memberId);
        }, tables);
    }

    private int countSentRevisionText(long memberId) {
        Date reviewedSince = ChatRevisionRetentionService.reviewedSince(new Date());
        int held = imGroupExtrasMapper.countSentTextHeldByReport(reviewedSince, memberId);
        if (held > 0) log.info("注销聊天记录 只计数 part=sent_revision_text_open_report rows={}", held);
        return imGroupExtrasMapper.selectSentTextRows(reviewedSince, memberId).size();
    }

    private void clearSentRevisionText(long memberId) {
        Date reviewedSince = ChatRevisionRetentionService.reviewedSince(new Date());
        List<Map<String, Object>> rows = imGroupExtrasMapper.selectSentTextRows(reviewedSince, memberId);
        for (int from = 0; from < rows.size(); from += ID_BATCH) {
            List<Map<String, Object>> batch = rows.subList(from, Math.min(from + ID_BATCH, rows.size()));
            // 同一事务里先排文件再清原文;没有删除队列表就不清,否则文件地址永久丢失
            if (!mediaErasure.collectChatRevisionMedia(batch)) return;
            List<Long> ids = new ArrayList<>(batch.size());
            for (Map<String, Object> row : batch) ids.add(((Number) row.get("id")).longValue());
            imGroupExtrasMapper.clearTextByIds(reviewedSince, ids, null);
        }
    }

    private void closePendingRequests(long memberId) {
        List<ImDmRequest> pending = imDmRequestMapper.selectPendingRequestedBy(memberId);
        if (pending.isEmpty()) return;
        List<Long> ids = new ArrayList<>();
        List<Long> messages = new ArrayList<>();
        for (ImDmRequest request : pending) {
            ids.add(request.getId());
            if (request.getFirstMessageId() != null) messages.add(request.getFirstMessageId());
            // 与收件人自己拒绝时一样收起会话(ImSendPolicyServiceImpl.decline)
            imConversationMemberMapper.markDeleted(request.getConversationId(), request.getRecipientId());
        }
        inBatches(messages, batch -> imMessageMapper.clearRequestMessageText(batch, memberId));
        Date now = new Date();
        inBatches(ids, batch -> imDmRequestMapper.declineForDeletedRequester(batch, memberId, now));
    }

    private void removeReceivedRequests(long memberId) {
        List<ImDmRequest> received = imDmRequestMapper.selectReceivedBy(memberId);
        if (received.isEmpty()) return;
        List<Long> ids = new ArrayList<>();
        for (ImDmRequest request : received) {
            ids.add(request.getId());
            if (!ImDmRequest.STATUS_ACCEPTED.equals(request.getStatus())) {
                // 没被接受过的会话:请求行删了也不能变成普通会话,从发起人的列表里收起
                imConversationMemberMapper.markDeleted(request.getConversationId(), request.getRequesterId());
            }
        }
        inBatches(ids, batch -> imDmRequestMapper.deleteReceivedByIds(batch, memberId));
    }

    private static void inBatches(List<Long> all, ToIntFunction<List<Long>> action) {
        for (int from = 0; from < all.size(); from += ID_BATCH) {
            action.applyAsInt(all.subList(from, Math.min(from + ID_BATCH, all.size())));
        }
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
