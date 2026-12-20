package com.chengyinhub.business.domain.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.Date;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * routes16 P1:俱乐部/创作者「保存草稿」POST /v2/create 因 tickets[0].price @NotNull(价格不能为空)被拒。
 * 主题票经 @ConvertGroup 换成 TopicTicketChecks 组:票价可空(发布闸在服务端),已填值的合法性照旧;活动票仍走 Default。
 * 与 @Validated @RequestBody 同一套 Default 组校验(Hibernate Validator Reference 5.5 Group conversion)。
 */
class TopicDraftTicketValidationTest {
    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void init() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void close() {
        factory.close();
    }

    private static ActivityTicketRequest ticket(BigDecimal price) {
        ActivityTicketRequest t = new ActivityTicketRequest();
        t.setName("早鸟票");
        t.setPrice(price);
        t.setStartTime(new Date(1_800_000_000_000L));
        t.setEndTime(new Date(1_800_003_600_000L));
        t.setTotalStock(20);
        return t;
    }

    private static TopicCreateDTO topicWith(ActivityTicketRequest t) {
        TopicCreateDTO dto = new TopicCreateDTO();
        dto.setSaveDraft(1);
        dto.setTickets(Collections.singletonList(t));
        return dto;
    }

    private static Set<String> paths(Set<? extends ConstraintViolation<?>> violations) {
        return violations.stream().map(v -> v.getPropertyPath().toString()).collect(Collectors.toSet());
    }

    @Test
    void topicTicketWithoutPriceYetPassesRequestValidation() {
        Set<ConstraintViolation<TopicCreateDTO>> violations = validator.validate(topicWith(ticket(null)));
        assertTrue(violations.isEmpty(), "草稿票价没填不该在请求校验就被拒: " + paths(violations));
    }

    @Test
    void topicTicketWithANegativePriceIsStillRejected() {
        Set<ConstraintViolation<TopicCreateDTO>> violations = validator.validate(topicWith(ticket(new BigDecimal("-1"))));
        assertEquals(Collections.singleton("tickets[0].price"), paths(violations), "已填的坏值照旧拒");
    }

    @Test
    void topicTicketKeepsItsOtherFieldChecks() {
        ActivityTicketRequest t = ticket(null);
        t.setName(" ");
        t.setEndTime(new Date(1_799_999_000_000L));
        Set<String> rejected = paths(validator.validate(topicWith(t)));
        assertTrue(rejected.contains("tickets[0].name"), rejected.toString());
        assertTrue(rejected.contains("tickets[0].ticketTimeWindowValid"), rejected.toString());
    }

    @Test
    void activityTicketStillRequiresAPrice() {
        Set<ConstraintViolation<ActivityTicketRequest>> violations = validator.validate(ticket(null));
        assertEquals(Collections.singleton("price"), paths(violations), "活动票(Default 组)票价照旧必填");
        assertEquals("价格不能为空", violations.iterator().next().getMessage());
    }
}
