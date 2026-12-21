package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.util.ReflectionTestUtils.setField;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImConversationMember;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.domain.PlayTeamMember;
import com.chengyinhub.business.mapper.*;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.ISensitiveContentLibrary;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.impl.ImServiceImpl;
import com.chengyinhub.business.service.support.StudioCrewPhraseService.Decision;
import com.chengyinhub.business.service.support.StudioCrewPhraseService.Suggest;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.web.controller.api.ApiStudioCrewPhraseController;
import java.sql.Statement;
import java.util.HashMap;
import java.util.List;
import java.util.UUID;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletResponse;

/** Real phrase SQL. Crew and reviewer identity are isolated from the real login and IM HTTP tests. */
class StudioCrewPhraseServiceTest {
    private static final long AUTHOR = 17L, OTHER = 19L, TEAM = 301L, CHAT = 411L, REVIEWER = 913L;
    private static final String TEXT = "我看见了一枚船锚。";
    private static final String HASH = CanonicalDigest.sha256Hex(TEXT);
    private final StudioPublisherMapper accounts = mock(StudioPublisherMapper.class);
    private final StudioCrewService crews = mock(StudioCrewService.class);
    private final ISensitiveContentLibrary library = mock(ISensitiveContentLibrary.class);
    private StudioCrewPhraseService service;
    private SqlSession session;
    private Statement sql;

    @BeforeEach void setup() throws Exception {
        var source = new UnpooledDataSource("org.h2.Driver",
                "jdbc:h2:mem:phrases_" + System.nanoTime() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE", "sa", "");
        var config = new Configuration(new Environment("test", new JdbcTransactionFactory(), source));
        for (var type : List.of(StudioPublisherMapper.class, StudioCrewPhraseMapper.class)) {
            String resource = "mapper/business/" + type.getSimpleName() + ".xml";
            try (var stream = Resources.getResourceAsStream(resource)) {
                new XMLMapperBuilder(stream, config, resource, config.getSqlFragments()).parse();
            }
        }
        session = new SqlSessionFactoryBuilder().build(config).openSession(true);
        sql = session.getConnection().createStatement();
        sql.execute("""
            create table studio_crew_phrase(id bigint auto_increment primary key, phrase_id varchar(36) unique,
                owner_id bigint not null, content varchar(40) not null, digest varchar(64) not null,
                status varchar(12) default 'PENDING', submit_request varchar(36),
                unique(owner_id,submit_request), unique(owner_id,digest))
            """);
        sql.execute("""
            create table studio_crew_phrase_audit(phrase_id varchar(36), owner_id bigint,
                digest varchar(64), reviewer_id bigint, request_id varchar(36), decision varchar(12), reason varchar(160),
                unique(reviewer_id, request_id), unique(phrase_id, decision))
            """);
        service = new StudioCrewPhraseService(session.getMapper(StudioCrewPhraseMapper.class), accounts, crews, library);
        when(accounts.member(eq(AUTHOR), anyBoolean())).thenReturn(AUTHOR);
        when(accounts.member(eq(OTHER), anyBoolean())).thenReturn(OTHER);
        when(library.currentVersion()).thenReturn("loaded");
        for (long person : List.of(AUTHOR, OTHER))
            when(crews.status(person, TEAM)).thenReturn(new StudioCrewService.View(TEAM, CHAT, false, 2, null, 9000));
    }

    @AfterEach void close() throws Exception {
        if (sql != null) sql.close();
        if (session != null) session.close();
    }

    private static void denied(int code, Executable call) {
        assertEquals(code, assertThrows(ServiceException.class, call).getCode());
    }

    private String submit() {
        return service.suggest(AUTHOR, new Suggest(TEXT, UUID.randomUUID())).items().get(6).id();
    }

    private Decision decision(String id, String status) {
        return new Decision(UUID.fromString(id), HASH, status, "已核对内容", UUID.randomUUID());
    }

    @Test void ownTextRequiresIndependentApprovalAndAnIntactAuditBeforeEverySend() throws Exception {
        var request = new Suggest(TEXT, UUID.randomUUID());
        var page = service.suggest(AUTHOR, request);
        var phrase = page.items().get(6);
        assertEquals("PENDING", phrase.status());
        assertEquals(page, service.suggest(AUTHOR, request));
        denied(409, () -> service.suggest(AUTHOR, new Suggest("换一条线索", request.requestId())));
        assertEquals(6, service.list(OTHER).items().size());
        denied(404, () -> service.resolve(AUTHOR, TEAM, CHAT, phrase.id()));
        var approve = decision(phrase.id(), "APPROVED");
        denied(403, () -> service.decide(REVIEWER, approve));
        when(accounts.independent(AUTHOR, REVIEWER)).thenReturn(REVIEWER);
        assertEquals("APPROVED", service.decide(REVIEWER, approve).status());
        assertEquals("APPROVED", service.decide(REVIEWER, approve).status());
        assertEquals(TEXT, service.resolve(AUTHOR, TEAM, CHAT, phrase.id()));
        denied(404, () -> service.resolve(OTHER, TEAM, CHAT, phrase.id()));
        denied(404, () -> service.resolve(AUTHOR, TEAM, CHAT + 1, phrase.id()));
        denied(409, () -> service.decide(REVIEWER, new Decision(approve.phraseId(), HASH, "REJECTED",
                "撤销", approve.requestId())));
        assertEquals("REJECTED", service.decide(REVIEWER, decision(phrase.id(), "REJECTED")).status());
        denied(404, () -> service.resolve(AUTHOR, TEAM, CHAT, phrase.id()));
        denied(409, () -> service.decide(REVIEWER, decision(phrase.id(), "APPROVED")));
        try (var rows = sql.executeQuery("select count(*) from studio_crew_phrase_audit")) {
            assertTrue(rows.next());
            assertEquals(2, rows.getInt(1));
        }
    }

    @Test void changingTheStatusAloneOrTheTextAfterReviewGivesNoAuthority() throws Exception {
        String id = submit();
        sql.executeUpdate("update studio_crew_phrase set status='APPROVED'");
        denied(404, () -> service.resolve(AUTHOR, TEAM, CHAT, id));
        sql.executeUpdate("update studio_crew_phrase set status='PENDING'");
        when(accounts.independent(AUTHOR, REVIEWER)).thenReturn(REVIEWER);
        service.decide(REVIEWER, decision(id, "APPROVED"));
        sql.executeUpdate("update studio_crew_phrase set content='篡改后的句子'");
        denied(404, () -> service.resolve(AUTHOR, TEAM, CHAT, id));
    }

    @Test void rejectedTextDoesNotConsumeTheTwelveUsableSlots() {
        when(accounts.independent(AUTHOR, REVIEWER)).thenReturn(REVIEWER);
        service.decide(REVIEWER, decision(submit(), "REJECTED"));
        for (int i = 0; i < 12; i++) service.suggest(AUTHOR, new Suggest("核对线索" + i, UUID.randomUUID()));
        denied(409, () -> service.suggest(AUTHOR, new Suggest("新线索", UUID.randomUUID())));
        assertEquals(19, service.list(AUTHOR).items().size());
    }

    @Test void unavailableLibraryOrNewSensitiveHitFailsClosedForTheActualText() {
        denied(401, () -> service.list(null));
        denied(400, () -> service.suggest(AUTHOR, new Suggest("电话 13800000000", UUID.randomUUID())));
        denied(400, () -> service.suggest(AUTHOR, new Suggest("城市".repeat(21), UUID.randomUUID())));
        denied(400, () -> service.resolve(AUTHOR, TEAM, CHAT, "compare-clues "));
        assertEquals("我们先对照两条线索。", service.resolve(AUTHOR, TEAM, CHAT, "compare-clues"));
        when(library.blockingCategory(anyString(), eq("TEXT_CHECK"), isNull())).thenReturn("BLOCK");
        denied(400, () -> service.resolve(AUTHOR, TEAM, CHAT, "compare-clues"));
        denied(400, this::submit);
        when(library.currentVersion()).thenReturn(null);
        denied(503, () -> service.resolve(AUTHOR, TEAM, CHAT, "compare-clues"));
    }

    @Test void sendAcceptsOnlyExactCommandsAndNeverForwardsClientTextOrAReviewOverride() {
        var im = mock(IImService.class);
        var api = new ApiStudioCrewPhraseController(service, im) {
            @Override public Long getAppUserId() { return AUTHOR; }
        };
        var input = new HashMap<String, Object>();
        var request = UUID.randomUUID();
        input.put("teamId", TEAM);
        input.put("conversationId", CHAT);
        input.put("phraseId", "compare-clues");
        input.put("requestId", request.toString());
        var response = new MockHttpServletResponse();
        for (String field : List.of("content", "text", "approved", "checkStatus", "skipReview", "memberId")) {
            input.put(field, "unexpected");
            assertEquals(400, api.send(input, response).get("code"));
            input.remove(field);
        }
        input.put("teamId", 301.5);
        assertEquals(400, api.send(input, response).get("code"));
        verifyNoInteractions(im);
        input.put("teamId", 301);
        when(im.sendStudioCrewPhrase(AUTHOR, TEAM, CHAT, "compare-clues", request)).thenReturn(21L);
        assertEquals(java.util.Map.of("messageId", 21L), api.send(input, response).get("data"));
        assertEquals("private, no-store", response.getHeader("Cache-Control"));
    }

    @Test void realImPathChecksLockedGroupAndBansAndReusesOneMessageAndUnread() {
        var im = new ImServiceImpl();
        var send = UUID.randomUUID();
        denied(403, () -> im.sendStudioCrewPhrase(AUTHOR, TEAM, CHAT, "compare-clues", send));
        var conversations = mock(ImConversationMapper.class);
        var members = mock(ImConversationMemberMapper.class);
        var blocks = mock(ImBlockMapper.class);
        var messages = mock(ImMessageMapper.class);
        var teams = mock(PlayTeamMapper.class);
        var wx = mock(IWxContentSecurityService.class);
        setField(im, "studioCrews", crews);
        setField(im, "studioCrewPhrases", service);
        setField(im, "conversationMapper", conversations);
        setField(im, "memberMapper", members);
        setField(im, "blockMapper", blocks);
        setField(im, "messageMapper", messages);
        setField(im, "playTeamMapper", teams);
        setField(im, "wxContentSecurityService", wx);
        var crew = new PlayTeam();
        crew.setOwnerType(90);
        crew.setStatus(PlayTeam.STATUS_RECRUITING);
        when(teams.selectPlayTeamByIdForUpdate(TEAM)).thenReturn(crew);
        when(teams.selectActiveMember(TEAM, AUTHOR)).thenReturn(new PlayTeamMember());
        when(crews.permits(crew, AUTHOR)).thenReturn(true);
        var conv = new ImConversation();
        conv.setId(CHAT);
        conv.setType(ImConversation.TYPE_GROUP);
        conv.setStatus(0);
        conv.setBizKey("team_" + TEAM);
        when(conversations.selectImConversationById(CHAT)).thenReturn(conv);
        when(conversations.selectImConversationByIdForUpdate(CHAT)).thenReturn(conv);
        var sender = new ImConversationMember();
        sender.setMemberId(AUTHOR);
        sender.setDeleted(0);
        var receiver = new ImConversationMember();
        receiver.setMemberId(OTHER);
        when(members.selectByConvAndMember(CHAT, AUTHOR)).thenReturn(sender);
        when(members.selectByConvAndMemberForUpdate(CHAT, AUTHOR)).thenReturn(sender);
        when(members.selectByConversation(CHAT)).thenReturn(List.of(sender, receiver));
        when(messages.insertImMessage(any())).thenAnswer(call -> { ((ImMessage)call.getArgument(0)).setId(45L); return 1; });
        assertEquals(45L, im.sendStudioCrewPhrase(AUTHOR, TEAM, CHAT, "compare-clues", send));
        var captured = ArgumentCaptor.forClass(ImMessage.class);
        verify(messages).insertImMessage(captured.capture());
        var sent = captured.getValue();
        assertEquals("我们先对照两条线索。", sent.getContent());
        assertEquals("crew_" + send, sent.getClientMessageId());
        when(messages.selectByClientMessageIdForUpdate(CHAT, AUTHOR, "crew_" + send)).thenReturn(sent);
        assertEquals(45L, im.sendStudioCrewPhrase(AUTHOR, TEAM, CHAT, "compare-clues", send));
        denied(409, () -> im.sendStudioCrewPhrase(AUTHOR, TEAM, CHAT, "need-hint", send));
        sender.setDeleted(1);
        denied(403, () -> im.sendStudioCrewPhrase(AUTHOR, TEAM, CHAT, "compare-clues", send));
        sender.setDeleted(0);
        var otherChannel = new ImConversation();
        otherChannel.setType(ImConversation.TYPE_GROUP);
        otherChannel.setBizKey("team_999");
        otherChannel.setStatus(0);
        when(conversations.selectImConversationByIdForUpdate(CHAT)).thenReturn(otherChannel);
        denied(403, () -> im.sendStudioCrewPhrase(AUTHOR, TEAM, CHAT, "compare-clues", send));
        when(conversations.selectImConversationByIdForUpdate(CHAT)).thenReturn(conv);
        when(crews.permits(crew, AUTHOR)).thenReturn(false);
        denied(403, () -> im.sendStudioCrewPhrase(AUTHOR, TEAM, CHAT, "compare-clues", send));
        when(crews.permits(crew, AUTHOR)).thenReturn(true);
        when(blocks.existsBetween(0L, AUTHOR)).thenReturn(1);
        assertThrows(ServiceException.class, () -> im.sendStudioCrewPhrase(AUTHOR, TEAM, CHAT, "compare-clues", send));
        verifyNoInteractions(wx);
        when(blocks.existsBetween(0L, AUTHOR)).thenReturn(0);
        when(wx.checkText("我们先对照两条线索。", null)).thenReturn("无法核验");
        assertThrows(ServiceException.class, () -> im.send(AUTHOR, CHAT, null, ImMessage.MSG_TEXT, "我们先对照两条线索。", null));
        verify(wx).checkText("我们先对照两条线索。", null);
        verify(messages).insertImMessage(any());
        verify(members).addUnreadForActiveMember(CHAT, OTHER, 1);
    }
}
