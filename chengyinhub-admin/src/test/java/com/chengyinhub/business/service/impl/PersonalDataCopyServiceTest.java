package com.chengyinhub.business.service.impl;

import com.chengyinhub.business.domain.MemberDataCopyRequest;
import com.chengyinhub.business.mapper.MemberDataCopyRequestMapper;
import com.chengyinhub.business.mapper.PersonalDataCopyMapper;
import com.chengyinhub.business.service.IPersonalDataCopyService;
import com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog.Treatment;
import com.chengyinhub.business.service.privacy.PersonalDataCopyException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 数据副本服务：下载只认本人、7 天、次数；副本只含白名单列、分页、超限停止。 */
class PersonalDataCopyServiceTest {
    private static final Instant NOW = Instant.parse("2026-12-22T10:00:00Z");

    private final MemberDataCopyRequestMapper requests = mock(MemberDataCopyRequestMapper.class);
    private final PersonalDataCopyMapper copy = mock(PersonalDataCopyMapper.class);
    private final PersonalDataCopyServiceImpl service = new PersonalDataCopyServiceImpl(requests, copy,
            mock(org.springframework.transaction.PlatformTransactionManager.class));
    private static final String SESSION = "session-token-1";

    PersonalDataCopyServiceTest() {
        ReflectionTestUtils.setField(service, "clock", Clock.fixed(NOW, ZoneId.of("Asia/Shanghai")));
    }

    @Test
    void anotherMembersRequestNumberIsNotFoundAndNothingIsConsumed() {
        // 编号属于 2002；1001 拿着它来下载：mapper 带 member_id 查不到。
        when(requests.selectByRequestNo(2002L, "abc")).thenReturn(row(7L, 2002L, 0, 7));
        PersonalDataCopyException e = assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(1001L, "abc", SESSION));
        assertEquals("DATA_COPY_NOT_FOUND", e.getErrorCode());
        verify(requests).selectByRequestNo(1001L, "abc");
        verify(requests, never()).consumeDownload(anyLong(), anyLong(), any(), any());
    }

    @Test
    void expiredAndUsedUpAreRefusedWithoutConsumingADownloadAndABigAccountIsNotRefused() {
        when(requests.selectByRequestNo(1001L, "old")).thenReturn(row(1L, 1001L, 0, -1));
        assertEquals("DATA_COPY_EXPIRED", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(1001L, "old", SESSION)).getErrorCode());
        when(requests.selectByRequestNo(1001L, "used")).thenReturn(row(2L, 1001L, 3, 5));
        assertEquals("DATA_COPY_DOWNLOAD_LIMIT", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(1001L, "used", SESSION)).getErrorCode());
        verify(requests, never()).consumeDownload(anyLong(), anyLong(), any(), any());
        // 行数多不再拒绝下载:文件到上限时停下并列出其余部分(见 rowLimit… / sizeLimit…)。
        when(requests.selectByRequestNo(1001L, "big")).thenReturn(row(3L, 1001L, 0, 5));
        when(copy.countMessagesSent(1001L)).thenReturn(PersonalDataCopyServiceImpl.MAX_ROWS + 1);
        when(requests.consumeDownload(eq(3L), eq(1001L), any(), any())).thenReturn(1);
        assertEquals(3L, service.openDownload(1001L, "big", SESSION));
    }

    @Test
    void validDownloadIsConsumedAtomicallyForTheSameMemberOnly() {
        when(requests.selectByRequestNo(1001L, "ok")).thenReturn(row(4L, 1001L, 1, 5));
        when(requests.consumeDownload(eq(4L), eq(1001L), eq(PersonalDataCopyServiceImpl.sessionHash(SESSION)), any())).thenReturn(1);
        service.openDownload(1001L, "ok", SESSION);
        verify(requests).consumeDownload(eq(4L), eq(1001L), eq(PersonalDataCopyServiceImpl.sessionHash(SESSION)), any());

        when(requests.selectByRequestNo(1001L, "race")).thenReturn(row(5L, 1001L, 2, 5));
        when(requests.consumeDownload(eq(5L), eq(1001L), any(), any())).thenReturn(0); // 并发的另一次先用掉了最后一次
        assertEquals("DATA_COPY_DOWNLOAD_LIMIT", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(1001L, "race", SESSION)).getErrorCode());
    }

    @Test
    void requestIsValidForSevenDaysWithThreeDownloadsAndLimitedPerMonth() {
        IPersonalDataCopyService.Status status = service.request(1001L, "client-req-1", SESSION, "SMS");
        assertEquals("READY", status.state());
        assertEquals(Date.from(NOW.plusSeconds(7L * 24 * 3600)), status.expiresAt());
        assertEquals(3, status.downloadsLeft());
        assertEquals(32, status.requestNo().length());

        when(requests.countRequestedSince(eq(1001L), any())).thenReturn(3);
        assertEquals("DATA_COPY_REQUEST_LIMIT", assertThrows(PersonalDataCopyException.class,
                () -> service.request(1001L, "client-req-2", SESSION, "SMS")).getErrorCode());
    }

    @Test
    void anUnusedValidRequestIsReturnedAgainAndBoundToTheNewSessionInsteadOfASecondOne() {
        MemberDataCopyRequest unused = row(11L, 1001L, 0, 5);
        unused.setProofSessionHash(PersonalDataCopyServiceImpl.sessionHash("old-session"));
        when(requests.selectUnusedValid(eq(1001L), any())).thenReturn(unused);
        when(requests.countRequestedSince(eq(1001L), any())).thenReturn(3); // 满了也不影响:没有新建
        IPersonalDataCopyService.Status status = service.request(1001L, "client-req-3", SESSION, "SMS");
        assertEquals("n11", status.requestNo());
        assertTrue(status.downloadableHere(), "改绑到这次确认的会话");
        verify(requests).rebindProofSession(11L, 1001L, PersonalDataCopyServiceImpl.sessionHash(SESSION), "SMS");
        verify(requests, never()).insert(any());
        verify(requests, never()).countRequestedSince(anyLong(), any());
    }

    @Test
    void copyHasOnlyAllowListedColumnsMaskedSignInAndPagesThroughBigSections() throws Exception {
        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("id", 1001L);
        profile.put("nickname", "本人昵称");
        profile.put("password", "should-never-appear"); // mapper 意外多带了一列：副本也不能写出来
        when(copy.selectProfile(1001L)).thenReturn(List.of(profile));
        Map<String, Object> signIn = new LinkedHashMap<>();
        signIn.put("phone", "13812345678");
        signIn.put("wx_open_id", "o-wechat-openid-abcd");
        signIn.put("apple_id", null);
        when(copy.selectSignInMethods(1001L)).thenReturn(List.of(signIn));
        when(copy.selectConversationLabel(9L)).thenReturn("其他用户 / another member");
        List<Map<String, Object>> page1 = new ArrayList<>();
        for (long i = 1; i <= PersonalDataCopyServiceImpl.PAGE_SIZE; i++) page1.add(message(i));
        when(copy.selectMessagesSent(1001L, 0L, PersonalDataCopyServiceImpl.PAGE_SIZE)).thenReturn(page1);
        when(copy.selectMessagesSent(1001L, (long) PersonalDataCopyServiceImpl.PAGE_SIZE,
                PersonalDataCopyServiceImpl.PAGE_SIZE)).thenReturn(List.of(message(9999L)));

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        service.writeCopy(1001L, out);
        String text = out.toString(StandardCharsets.UTF_8);
        JsonNode root = new ObjectMapper().readTree(text);

        assertEquals("chengyin.personal-data-copy.v1", root.get("format").asText());
        assertTrue(root.get("complete").asBoolean());
        assertFalse(text.contains("should-never-appear"));
        assertFalse(text.contains("o-wechat-openid"), "第三方 id 不得整串写出");
        assertEquals("本人昵称", root.at("/sections/profile/rows/0/nickname").asText());
        assertEquals("13812345678", root.at("/sections/signInMethods/rows/0/value").asText(), "本人手机号完整给出");
        assertEquals("****abcd", root.at("/sections/signInMethods/rows/1/value").asText());
        assertFalse(root.at("/sections/signInMethods/rows/4/linked").asBoolean(), "apple 未绑定");
        assertEquals(PersonalDataCopyServiceImpl.PAGE_SIZE + 1, root.at("/sections/messagesSent/rows").size());
        assertFalse(root.at("/sections/messagesSent/rows/0").has("receiver_id"), "收件人 id 不在白名单里");
        assertFalse(root.at("/sections/messagesSent/rows/0").has("conversation_id"), "会话 id 不写");
        assertEquals("其他用户 / another member", root.at("/sections/messagesSent/rows/0/conversation").asText());
        verify(copy, org.mockito.Mockito.times(1)).selectConversationLabel(9L); // 同一会话只查一次
        assertEquals(PersonalDataCopyServiceImpl.SAFETY_NOTICE, root.get("notice").asText());
        assertTrue(root.get("maskedValues").asText().contains("Full value on request"));
        assertEquals(38, root.get("sections").size(), "37 个表段 + 当前登录会话");
        assertTrue(root.get("lastPart").asBoolean(), "一次下完的文件也是最后一部分");
    }

    @Test
    void sizeLimitStopsCleanlyWithAReadableFile() throws Exception {
        ReflectionTestUtils.setField(service, "maxBytes", 2_000L);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (long i = 1; i <= 50; i++) rows.add(message(i));
        when(copy.selectMessagesSent(eq(1001L), anyLong(), anyInt())).thenReturn(rows);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        service.writeCopy(1001L, out);
        JsonNode root = new ObjectMapper().readTree(out.toByteArray());
        assertFalse(root.get("complete").asBoolean());
        assertEquals("messagesSent", root.get("stoppedAtSection").asText());
        int written = root.at("/sections/messagesSent/rows").size();
        assertTrue(written < 50);
        assertTrue(root.at("/sections/messagesSent/partial").asBoolean());
        assertMissingListsEverythingFrom("messagesSent", root);
        assertEquals("messagesSent", root.at("/continueFrom/section").asText());
        assertEquals(written, root.at("/continueFrom/afterId").asLong(), "从最后写出的那一行之后续下");
        assertTrue(root.get("howToGetTheRest").asText().contains("continueFrom"));
        assertFalse(root.at("/sections").has("activeSignIns"), "没写到的段不出现,只在清单里");
    }

    @Test
    void rowLimitStopsTheFileAndTheNextPartContinuesAfterTheLastRow() throws Exception {
        ReflectionTestUtils.setField(service, "maxRows", 3L);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (long i = 1; i <= 5; i++) rows.add(message(i));
        when(copy.selectMessagesSent(1001L, 0L, PersonalDataCopyServiceImpl.PAGE_SIZE)).thenReturn(rows);
        when(copy.selectMessagesSent(1001L, 3L, PersonalDataCopyServiceImpl.PAGE_SIZE)).thenReturn(rows.subList(3, 5));
        when(copy.countMessagesSent(1001L)).thenReturn(5L);
        ByteArrayOutputStream first = new ByteArrayOutputStream();
        service.writeCopy(1001L, first);
        JsonNode one = new ObjectMapper().readTree(first.toByteArray());
        assertFalse(one.get("complete").asBoolean());
        assertEquals(3, one.at("/sections/messagesSent/rows").size());
        assertEquals(3, one.at("/continueFrom/afterId").asLong());
        assertEquals(5, one.at("/missingSections/0/rows").asLong(), "清单里带该段总行数");
        assertMissingListsEverythingFrom("messagesSent", one);

        ByteArrayOutputStream second = new ByteArrayOutputStream();
        service.writeCopy(1001L, second, "messagesSent", 3L);
        JsonNode two = new ObjectMapper().readTree(second.toByteArray());
        assertEquals(2, two.at("/sections/messagesSent/rows").size());
        assertEquals(4, two.at("/sections/messagesSent/rows/0/id").asLong());
        assertFalse(two.at("/sections").has("profile"), "前面的段在第一份里");
        assertEquals("messagesSent", two.at("/continuedFrom/section").asText());
        assertFalse(two.get("complete").asBoolean(), "续下的一份单独看不是全部");
        assertFalse(two.has("missingSections"), "续下的这一份写到了结尾");
        assertTrue(two.get("lastPart").asBoolean(), "续下的最后一份明说是最后一部分");
        assertFalse(one.get("lastPart").asBoolean());
        assertTrue(two.at("/sections").has("activeSignIns"));
        assertEquals("DATA_COPY_CONTINUE_INVALID", assertThrows(PersonalDataCopyException.class,
                () -> service.writeCopy(1001L, new ByteArrayOutputStream(), "profile", 0L)).getErrorCode());
    }

    /** 清单 = 停下的那一段 + 它后面的每一段 + 当前登录会话,一个不少。 */
    private static void assertMissingListsEverythingFrom(String stopped, JsonNode root) {
        List<String> expected = new ArrayList<>();
        boolean from = false;
        for (com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog.Section section
                : com.chengyinhub.business.service.privacy.PersonalDataCopyCatalog.sections()) {
            if (section.key().equals(stopped)) from = true;
            if (from) expected.add(section.key());
        }
        expected.add("activeSignIns");
        List<String> listed = new ArrayList<>();
        for (JsonNode missing : root.get("missingSections")) listed.add(missing.get("section").asText());
        assertEquals(expected, listed);
    }

    @Test
    void pagePathsAndPathsInsideJsonLoseEverythingAfterTheQuestionMarkOrHash() {
        assertEquals("/pages/topic/detail", PersonalDataCopyServiceImpl.present(Treatment.PATH_ONLY,
                "/pages/topic/detail?inviteCode=INV-SECRET&memberId=2002"));
        assertEquals("pages/share/index", PersonalDataCopyServiceImpl.present(Treatment.PATH_ONLY, "pages/share/index#token=abc"));
        assertEquals("/pages/me", PersonalDataCopyServiceImpl.present(Treatment.PATH_ONLY, "/pages/me"));
        String json = (String) PersonalDataCopyServiceImpl.present(Treatment.JSON_PATHS,
                "{\"channel\":\"wechat\",\"target\":\"/pages/club/join?code=JOIN-SECRET\","
                        + "\"link\":\"https://example.invalid/s?t=SHARE-TOKEN#x\",\"list\":[\"/a?b=1\",\"plain?text\"]}");
        assertFalse(json.contains("SECRET") || json.contains("SHARE-TOKEN") || json.contains("b=1"), json);
        assertTrue(json.contains("\"/pages/club/join\"") && json.contains("\"https://example.invalid/s\""), json);
        assertTrue(json.contains("plain?text"), "不像路径的文字原样保留:" + json);
        assertEquals("wechat", PersonalDataCopyServiceImpl.present(Treatment.JSON_PATHS, "wechat"));
    }

    @Test
    void theWrittenCopyCarriesNoQueryStringButTheStoredRowIsUntouched() throws Exception {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("id", 1L);
        event.put("event_name", "content_view");
        event.put("page_path", "/pages/topic/detail?inviteCode=INV-SECRET&fromMember=2002");
        event.put("properties_json", "{\"target\":\"/pages/club/join?code=JOIN-SECRET\"}");
        when(copy.selectUsageEvents(1001L, 0L, PersonalDataCopyServiceImpl.PAGE_SIZE)).thenReturn(List.of(event));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        service.writeCopy(1001L, out);
        String text = out.toString(StandardCharsets.UTF_8);
        assertFalse(text.contains("INV-SECRET") || text.contains("JOIN-SECRET") || text.contains("2002"), text);
        JsonNode root = new ObjectMapper().readTree(text);
        assertEquals("/pages/topic/detail", root.at("/sections/usageEvents/rows/0/page_path").asText());
        assertEquals("/pages/topic/detail?inviteCode=INV-SECRET&fromMember=2002", event.get("page_path"), "读出的行本身不改");
    }

    @Test
    void activeSignInsCarryOnlyTimeAddressAndDeviceNeverTheToken() throws Exception {
        com.chengyinhub.business.service.IAppSessionRegistryService sessions =
                mock(com.chengyinhub.business.service.IAppSessionRegistryService.class);
        Map<String, Object> session = new LinkedHashMap<>();
        session.put("loginTime", Date.from(NOW.minusSeconds(600)));
        session.put("ipaddr", "198.51.100.7");
        session.put("loginLocation", "上海");
        session.put("browser", "Safari");
        session.put("os", "iOS");
        session.put("token", "SESSION-TOKEN-MUST-NOT-LEAK");
        when(sessions.describeActiveSessions(1001L)).thenReturn(List.of(session));
        ReflectionTestUtils.setField(service, "sessionRegistry", sessions);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        service.writeCopy(1001L, out);
        String text = out.toString(StandardCharsets.UTF_8);
        JsonNode rows = new ObjectMapper().readTree(text).at("/sections/activeSignIns/rows");
        assertEquals(1, rows.size());
        assertEquals("198.51.100.7", rows.get(0).get("ipaddr").asText());
        assertEquals("Safari", rows.get(0).get("browser").asText());
        assertFalse(text.contains("SESSION-TOKEN-MUST-NOT-LEAK"), "令牌不得写进副本");

        when(sessions.describeActiveSessions(1001L)).thenThrow(new IllegalStateException("redis down"));
        ByteArrayOutputStream again = new ByteArrayOutputStream();
        service.writeCopy(1001L, again);
        JsonNode down = new ObjectMapper().readTree(again.toByteArray()).at("/sections/activeSignIns");
        assertTrue(down.get("unavailable").asBoolean(), "读不到会话时明说,不装作没有");
        assertEquals(0, down.get("rows").size());
    }

    @Test
    void withdrawalNamePhoneAndBankAreDecryptedForTheMemberAndTheCardShowsOnlyFourDigits() throws Exception {
        com.chengyinhub.business.security.WithdrawalPiiProtector pii = new com.chengyinhub.business.security.WithdrawalPiiProtector(
                java.util.Base64.getEncoder().encodeToString(new byte[32]));
        ReflectionTestUtils.setField(service, "withdrawalPii", pii);
        Map<String, Object> migrated = new LinkedHashMap<>();
        migrated.put("id", 1L);
        migrated.put("realname", pii.encrypt("张三"));
        migrated.put("bank_name", pii.encrypt("某某银行"));
        migrated.put("mobilephone", pii.encrypt("13812345678"));
        migrated.put("bank_account", pii.encrypt("6222020200001234567"));
        Map<String, Object> legacy = new LinkedHashMap<>();
        legacy.put("id", 2L);
        legacy.put("realname", "李四");
        legacy.put("bank_account", "6222020200007654321");
        Map<String, Object> broken = new LinkedHashMap<>();
        broken.put("id", 3L);
        broken.put("realname", "v1:not-a-real-cipher");
        when(copy.selectWithdrawals(1001L, 0L, PersonalDataCopyServiceImpl.PAGE_SIZE)).thenReturn(List.of(migrated, legacy, broken));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        service.writeCopy(1001L, out);
        String text = out.toString(StandardCharsets.UTF_8);
        JsonNode rows = new ObjectMapper().readTree(text).at("/sections/withdrawals/rows");
        assertEquals("张三", rows.get(0).get("realname").asText());
        assertEquals("某某银行", rows.get(0).get("bank_name").asText());
        assertEquals("13812345678", rows.get(0).get("mobilephone").asText());
        assertEquals("****4567", rows.get(0).get("bank_account").asText());
        assertEquals("李四", rows.get(1).get("realname").asText(), "迁移前的老行是明文");
        assertEquals("****4321", rows.get(1).get("bank_account").asText());
        assertTrue(rows.get(2).get("realname").isNull());
        assertTrue(rows.get(2).get("realname_unreadable").asBoolean(), "解不开时明说,不写密文");
        assertFalse(text.contains("v1:") || text.contains("0200001234567") || text.contains("0200007654321"), text);
    }

    @Test
    void jsonColumnsKeepOnlyListedKeysSoAnythingElseTheWriterAddsStaysOut() {
        java.util.List<String> finish = List.of("totalXp", "zone", "medal");
        String result = PersonalDataCopyServiceImpl.jsonKeysOnly("{\"totalXp\":12,\"zone\":\"上海\",\"medal\":null,"
                + "\"badgeDelivery\":{\"memberId\":2002,\"state\":\"FOREIGN-STATE\"},\"shopMedal\":{\"x\":\"FOREIGN-SHOP\"},"
                + "\"settlementShare\":\"FOREIGN-SHARE\"}", finish);
        assertEquals("{\"totalXp\":12,\"zone\":\"上海\",\"medal\":null}", result);
        String waypoints = PersonalDataCopyServiceImpl.jsonKeysOnly("[{\"name\":\"停靠点\",\"lng\":121.4,\"lat\":31.2,"
                + "\"photo\":\"/u/p.jpg?sign=FOREIGN-SIGN\",\"friendMemberId\":2002,\"note\":{\"nested\":\"FOREIGN-NOTE\"}}]",
                List.of("[].name", "[].lng", "[].lat", "[].photo", "[].note"));
        assertEquals("[{\"name\":\"停靠点\",\"lng\":121.4,\"lat\":31.2,\"photo\":\"/u/p.jpg\"}]", waypoints,
                "没点名的键、嵌套对象、签名查询串都不写");
        String snapshot = PersonalDataCopyServiceImpl.jsonKeysOnly("{\"productName\":\"套票\",\"costPrice\":\"FOREIGN-COST\","
                + "\"items\":[{\"topicId\":9,\"topicTitle\":\"主题\",\"settlement\":\"FOREIGN-SETTLE\"}]}",
                List.of("productName", "items[].topicId", "items[].topicTitle"));
        assertEquals("{\"productName\":\"套票\",\"items\":[{\"topicId\":9,\"topicTitle\":\"主题\"}]}", snapshot);
        assertEquals(null, PersonalDataCopyServiceImpl.jsonKeysOnly("not json FOREIGN", finish), "不是 JSON 就不写原文");
        assertEquals(null, PersonalDataCopyServiceImpl.jsonKeysOnly("[1,2]", finish), "形状不符就不写原文");
    }

    @Test
    void walksAndTracksAreReadTwentyRowsAtATime() throws Exception {
        List<Map<String, Object>> first = new ArrayList<>();
        for (long i = 1; i <= PersonalDataCopyServiceImpl.SMALL_PAGE_SIZE; i++) first.add(Map.of("id", i, "track_json", "[]"));
        when(copy.selectWalks(1001L, 0L, 20)).thenReturn(first);
        when(copy.selectWalks(1001L, 20L, 20)).thenReturn(List.of(Map.of("id", 21L)));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        assertEquals(20, PersonalDataCopyServiceImpl.SMALL_PAGE_SIZE);
        org.junit.jupiter.api.Assertions.assertDoesNotThrow(() -> service.writeCopy(1001L, out));
        verify(copy).selectWalks(1001L, 0L, 20);
        verify(copy).selectWalks(1001L, 20L, 20);
        verify(copy, never()).selectWalks(anyLong(), anyLong(), eq(PersonalDataCopyServiceImpl.PAGE_SIZE));
        verify(copy).selectTracks(1001L, 0L, 20);
        verify(copy).selectMessagesSent(1001L, 0L, PersonalDataCopyServiceImpl.PAGE_SIZE);
    }

    @Test
    void masking() {
        assertEquals("****wxyz", PersonalDataCopyServiceImpl.present(Treatment.MASK_TAIL4, "4200001234wxyz"));
        assertEquals("****", PersonalDataCopyServiceImpl.present(Treatment.MASK_TAIL4, "abcd"));
        assertEquals("plain", PersonalDataCopyServiceImpl.present(Treatment.PLAIN, "plain"));
    }

    private static Map<String, Object> message(long id) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", id);
        row.put("conversation_id", 9L);
        row.put("content", "我写的第 " + id + " 条");
        row.put("receiver_id", 2002L);
        return row;
    }

    private static MemberDataCopyRequest row(long id, long member, int downloads, int expiresInDays) {
        MemberDataCopyRequest row = new MemberDataCopyRequest();
        row.setId(id);
        row.setMemberId(member);
        row.setRequestNo("n" + id);
        row.setRequestedAt(Date.from(NOW.minusSeconds(3600)));
        row.setExpiresAt(Date.from(NOW.plusSeconds(expiresInDays * 24L * 3600)));
        row.setMaxDownloads(3);
        row.setDownloadCount(downloads);
        row.setProofSessionHash(PersonalDataCopyServiceImpl.sessionHash(SESSION));
        return row;
    }

    @Test
    void onlyTheSessionThatGaveTheProofCanDownload() {
        when(requests.selectByRequestNo(1001L, "mine")).thenReturn(row(8L, 1001L, 0, 5));
        PersonalDataCopyException other = assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(1001L, "mine", "another-session"));
        assertEquals("DATA_COPY_OTHER_SESSION", other.getErrorCode());
        assertEquals("DATA_COPY_OTHER_SESSION", assertThrows(PersonalDataCopyException.class,
                () -> service.openDownload(1001L, "mine", null)).getErrorCode());
        verify(requests, never()).consumeDownload(anyLong(), anyLong(), any(), any());

        when(requests.selectLatest(1001L)).thenReturn(row(8L, 1001L, 0, 5));
        assertTrue(service.status(1001L, SESSION).downloadableHere());
        assertFalse(service.status(1001L, "another-session").downloadableHere());
    }

    @Test
    void theRequestRecordsOnlyAHashOfTheSessionAndLocksTheMemberBeforeCounting() {
        org.mockito.ArgumentCaptor<MemberDataCopyRequest> saved = org.mockito.ArgumentCaptor.forClass(MemberDataCopyRequest.class);
        service.request(1001L, "client-req-9", SESSION, "SMS");
        org.mockito.InOrder order = org.mockito.Mockito.inOrder(requests);
        order.verify(requests).lockMember(1001L);
        order.verify(requests).countRequestedSince(eq(1001L), any());
        order.verify(requests).insert(saved.capture());
        assertEquals(64, saved.getValue().getProofSessionHash().length());
        assertFalse(saved.getValue().getProofSessionHash().contains(SESSION));
        assertEquals("DATA_COPY_LOGIN_REQUIRED", assertThrows(PersonalDataCopyException.class,
                () -> service.request(1001L, "client-req-10", " ", "SMS")).getErrorCode());
    }
}
