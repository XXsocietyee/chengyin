package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubMember;
import com.chengyinhub.business.domain.ClubPost;
import com.chengyinhub.business.mapper.ClubMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.ClubPostMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import com.chengyinhub.common.exception.ServiceException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 发动态与解散共用 club 行锁，并在锁内复核活跃成员身份。 */
class ClubPostServiceImplLifecycleTest {

    private static final Long CLUB_ID = 73L;
    private static final Long MEMBER_ID = 42L;

    private ClubPostServiceImpl service;
    private ClubMapper clubMapper;
    private ClubMemberMapper clubMemberMapper;
    private ClubPostMapper clubPostMapper;

    @BeforeEach
    void setUp() {
        service = new ClubPostServiceImpl();
        clubMapper = mock(ClubMapper.class);
        clubMemberMapper = mock(ClubMemberMapper.class);
        clubPostMapper = mock(ClubPostMapper.class);
        ReflectionTestUtils.setField(service, "clubMapper", clubMapper);
        ReflectionTestUtils.setField(service, "clubMemberMapper", clubMemberMapper);
        ReflectionTestUtils.setField(service, "clubPostMapper", clubPostMapper);
    }

    @Test
    void interactionReadDelegatesToExistingPostRowLock() {
        ClubPost post = post();
        when(clubPostMapper.selectClubPostByIdForUpdate(81L)).thenReturn(post);

        assertEquals(post, service.selectClubPostByIdForUpdate(81L));

        verify(clubPostMapper).selectClubPostByIdForUpdate(81L);
        verify(clubPostMapper, never()).selectClubPostById(any());
    }

    @Test
    void dissolvedClubIsRejectedBeforeMembershipReadOrInsert() {
        when(clubMapper.selectClubByIdForUpdate(CLUB_ID)).thenReturn(null);

        IllegalStateException error = assertThrows(IllegalStateException.class,
                () -> service.insertClubPostInActiveClub(post(), MEMBER_ID));

        assertEquals("俱乐部不存在或已解散", error.getMessage());
        verify(clubMemberMapper, never()).selectByClubAndMember(any(), any());
        verify(clubPostMapper, never()).insertClubPost(any());
    }

    @Test
    void activeOwnerLocksClubBeforeInsertWithoutMemberRow() {
        Club club = new Club();
        club.setId(CLUB_ID);
        club.setMemberId(MEMBER_ID);
        when(clubMapper.selectClubByIdForUpdate(CLUB_ID)).thenReturn(club);
        when(clubPostMapper.insertClubPost(any())).thenReturn(1);
        ClubPost post = post();

        assertEquals(1, service.insertClubPostInActiveClub(post, MEMBER_ID));

        org.mockito.InOrder order = inOrder(clubMapper, clubPostMapper);
        order.verify(clubMapper).selectClubByIdForUpdate(CLUB_ID);
        order.verify(clubPostMapper).insertClubPost(post);
        verify(clubMemberMapper, never()).selectByClubAndMember(any(), any());
        assertNotNull(post.getCreateTime());
    }

    @Test
    void outsiderIsRejectedByActiveMembershipGateBeforeInsert() {
        Club club = new Club();
        club.setId(CLUB_ID);
        club.setMemberId(99L);
        when(clubMapper.selectClubByIdForUpdate(CLUB_ID)).thenReturn(club);
        when(clubMemberMapper.selectByClubAndMember(CLUB_ID, MEMBER_ID)).thenReturn(null);

        IllegalStateException error = assertThrows(IllegalStateException.class,
                () -> service.insertClubPostInActiveClub(post(), MEMBER_ID));

        assertEquals("加入俱乐部后才能发动态", error.getMessage());
        verify(clubPostMapper, never()).insertClubPost(any());
    }

    @Test
    void activeMemberIsRecheckedAfterLockThenInserted() {
        Club club = new Club();
        club.setId(CLUB_ID);
        club.setMemberId(99L);
        ClubMember membership = new ClubMember();
        membership.setClubId(CLUB_ID);
        membership.setMemberId(MEMBER_ID);
        when(clubMapper.selectClubByIdForUpdate(CLUB_ID)).thenReturn(club);
        when(clubMemberMapper.selectByClubAndMember(CLUB_ID, MEMBER_ID)).thenReturn(membership);
        when(clubPostMapper.insertClubPost(any())).thenReturn(1);
        ClubPost post = post();

        assertEquals(1, service.insertClubPostInActiveClub(post, MEMBER_ID));

        org.mockito.InOrder order = inOrder(clubMapper, clubMemberMapper, clubPostMapper);
        order.verify(clubMapper).selectClubByIdForUpdate(CLUB_ID);
        order.verify(clubMemberMapper).selectByClubAndMember(CLUB_ID, MEMBER_ID);
        order.verify(clubPostMapper).insertClubPost(post);
    }

    @Test
    void contentAtThreeHundredCharactersStillPublishes() {
        Club club = new Club();
        club.setId(CLUB_ID);
        club.setMemberId(MEMBER_ID);
        when(clubMapper.selectClubByIdForUpdate(CLUB_ID)).thenReturn(club);
        when(clubPostMapper.insertClubPost(any())).thenReturn(1);
        ClubPost post = post();
        post.setContent(new String(new char[300]).replace('\0', '文'));
        assertEquals(1, service.insertClubPostInActiveClub(post, MEMBER_ID));
    }

    /** routes16 B21:详情下发的 postMaxLength 与发帖闸同一个数,客户端发帖框按它限长(不再显示 /8000)。 */
    @Test
    void clubDetailAdvertisesTheSameBodyLimitTheServerEnforces() {
        assertEquals(300, com.chengyinhub.business.service.IClubPostService.CONTENT_MAX_CHARS);
        Club club = new Club();
        club.setId(CLUB_ID);
        assertEquals(com.chengyinhub.business.service.IClubPostService.CONTENT_MAX_CHARS,
                com.chengyinhub.business.domain.vo.PublicClubVO.from(club).getPostMaxLength());
        club.setMemberId(MEMBER_ID);
        when(clubMapper.selectClubByIdForUpdate(CLUB_ID)).thenReturn(club);
        ClubPost post = post();
        post.setContent(new String(new char[301]).replace('\0', '文'));
        ServiceException tooLong = assertThrows(ServiceException.class, () -> service.insertClubPostInActiveClub(post, MEMBER_ID));
        assertEquals("动态正文不能超过300字", tooLong.getMessage());
    }

    /** routes16 cloud-2 F5:290 个汉字 + 10 个表情 = 300 字(UTF-16 是 310),按字算能发;301 字照旧拒。 */
    @Test
    void bodyLimitCountsCharactersNotUtf16Units() {
        Club club = new Club();
        club.setId(CLUB_ID);
        club.setMemberId(MEMBER_ID);
        when(clubMapper.selectClubByIdForUpdate(CLUB_ID)).thenReturn(club);
        when(clubPostMapper.insertClubPost(any())).thenReturn(1);
        String body = "文".repeat(290) + "\uD83D\uDE00".repeat(10);
        assertEquals(310, body.length());
        ClubPost post = post();
        post.setContent(body);
        assertEquals(1, service.insertClubPostInActiveClub(post, MEMBER_ID));

        ClubPost over = post();
        over.setContent(body + "文");
        assertThrows(ServiceException.class, () -> service.insertClubPostInActiveClub(over, MEMBER_ID));
    }

    @ParameterizedTest
    @ValueSource(strings = {"content", "images", "blank"})
    void bothCreatePathsRejectInvalidContentBeforePersistence(String invalid) {
        Club club = new Club();
        club.setId(CLUB_ID);
        club.setMemberId(MEMBER_ID);
        when(clubMapper.selectClubByIdForUpdate(CLUB_ID)).thenReturn(club);
        ClubPost post = post();
        if ("content".equals(invalid)) post.setContent(new String(new char[301]).replace('\0', '文'));
        if ("images".equals(invalid)) post.setImages(new String(new char[2001]).replace('\0', 'a'));
        if ("blank".equals(invalid)) { post.setContent("  "); post.setImages("  "); }

        assertThrows(ServiceException.class, () -> service.insertClubPost(post));
        assertThrows(ServiceException.class, () -> service.insertClubPostInActiveClub(post, MEMBER_ID));
        verify(clubPostMapper, never()).insertClubPost(any());
    }

    @Test
    void activeClubInsertMethodOwnsTheTransaction() throws Exception {
        Method method = ClubPostServiceImpl.class.getMethod(
                "insertClubPostInActiveClub", ClubPost.class, Long.class);
        Transactional annotation = method.getAnnotation(Transactional.class);
        assertNotNull(annotation, "FOR UPDATE 与 insert 必须由同一个 service 事务包住");
        assertEquals(1, annotation.rollbackFor().length);
        assertEquals(Exception.class, annotation.rollbackFor()[0]);
    }

    /* routes16 B27(2026-12-19 模拟器):回执丢了,客户端拿同一个 requestId 重发 —— 回原帖,不发第二条;
       同一 requestId 配不同正文 = 冲突;不带 requestId 照旧每次都发。 */
    @Test
    void retryWithTheSameRequestIdReturnsTheOriginalPostInsteadOfASecondOne() {
        com.chengyinhub.business.mapper.BusinessAuditEventMapper audit =
                mock(com.chengyinhub.business.mapper.BusinessAuditEventMapper.class);
        ReflectionTestUtils.setField(service, "businessAuditEventMapper", audit);
        Club club = new Club();
        club.setId(CLUB_ID);
        club.setMemberId(MEMBER_ID);
        when(clubMapper.selectClubByIdForUpdate(CLUB_ID)).thenReturn(club);
        when(clubPostMapper.insertClubPost(any())).thenAnswer(invocation -> {
            ((ClubPost) invocation.getArgument(0)).setId(808L);
            return 1;
        });
        org.mockito.ArgumentCaptor<com.chengyinhub.business.domain.BusinessAuditEvent> receipt =
                org.mockito.ArgumentCaptor.forClass(com.chengyinhub.business.domain.BusinessAuditEvent.class);
        when(audit.insertBusinessAuditEvent(receipt.capture())).thenReturn(1);

        ClubPost first = post();
        first.setRequestId("intent-1");
        assertEquals(1, service.insertClubPostInActiveClub(first, MEMBER_ID));
        assertEquals(808L, first.getId());
        assertEquals("CLUB_POST_CREATE", receipt.getValue().getAction());
        assertEquals("intent-1", receipt.getValue().getRequestId());
        assertEquals(808L, receipt.getValue().getTargetId());

        when(audit.selectByDomainActionRequestForUpdate("CLUB", CLUB_ID, "CLUB_POST_CREATE", "intent-1"))
                .thenReturn(receipt.getValue());
        ClubPost retry = post();
        retry.setRequestId("intent-1");
        assertEquals(1, service.insertClubPostInActiveClub(retry, MEMBER_ID));
        assertEquals(808L, retry.getId(), "重放回原帖 id");
        verify(clubPostMapper, org.mockito.Mockito.times(1)).insertClubPost(any());

        ClubPost reused = post();
        reused.setRequestId("intent-1");
        reused.setContent("换了一句");
        ServiceException conflict = assertThrows(ServiceException.class,
                () -> service.insertClubPostInActiveClub(reused, MEMBER_ID));
        assertEquals(Integer.valueOf(409), conflict.getCode());
        verify(clubPostMapper, org.mockito.Mockito.times(1)).insertClubPost(any());

        ClubPost plain = post();
        assertEquals(1, service.insertClubPostInActiveClub(plain, MEMBER_ID));
        verify(clubPostMapper, org.mockito.Mockito.times(2)).insertClubPost(any());
        verify(audit, org.mockito.Mockito.times(1)).insertBusinessAuditEvent(any());
    }

    private ClubPost post() {
        ClubPost post = new ClubPost();
        post.setClubId(CLUB_ID);
        post.setAuthorMemberId(MEMBER_ID);
        post.setContent("内容");
        post.setType(0);
        return post;
    }
}
