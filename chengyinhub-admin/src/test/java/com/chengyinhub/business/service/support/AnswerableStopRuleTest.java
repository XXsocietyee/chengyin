package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.vo.PublicationProblem;
import com.chengyinhub.business.exception.TopicPublicationContentException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** QA-407:发布时「谁都答不出来」的问答站判据,逐条规则一例。 */
class AnswerableStopRuleTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String PICK = "「老邮局」是选择题，请至少填两个选项并选出正确答案";

    @Test void choiceStopWithoutAnyChoiceIsRefused() {
        assertEquals(PICK, refusal(choice("A", null, null, null, null)));
    }

    @Test void choiceStopWithOneChoiceIsRefused() {
        assertEquals(PICK, refusal(choice("A", "邮筒", null, null, null)));
    }

    @Test void choiceStopWithoutCorrectAnswerIsRefused() {
        assertEquals(PICK, refusal(choice(null, "邮筒", "信封", null, null)));
        assertEquals(PICK, refusal(choice("  ", "邮筒", "信封", null, null)));
    }

    @Test void correctAnswerOutsideAToDIsRefused() {
        assertEquals(PICK, refusal(choice("E", "邮筒", "信封", "邮票", "包裹")));
        assertEquals(PICK, refusal(choice("邮筒", "邮筒", "信封", null, null)), "正确答案是选项编码,不是选项文字");
        assertEquals(PICK, refusal(choice("AB", "邮筒", "信封", null, null)));
    }

    @Test void correctAnswerPointingToAnEmptyChoiceIsRefused() {
        assertEquals(PICK, refusal(choice("C", "邮筒", "信封", "   ", null)));
        assertEquals(PICK, refusal(choice("D", "邮筒", "信封", "邮票", null)));
    }

    @Test void identicalChoicesAfterTrimmingAreRefused() {
        assertEquals("「老邮局」是选择题，选项不能重复", refusal(choice("A", "邮筒", " 邮筒 ", null, null)));
    }

    /** 评审 2:文字相同、图或音不同的选项是真题(「哪张图……」),文字与媒体都相同才算重复。 */
    @Test void sameTextWithDifferentMediaIsARealQuestion() {
        ObjectNode pictures = choice("B", "这张", "这张", null, null);
        ((ObjectNode) pictures.path("templatePresentation")).put("questionOptionMediaJson",
                "{\"A\":{\"img\":\"media-asset:1\"},\"B\":{\"img\":\"media-asset:2\"}}");
        assertNull(refusal(pictures));
        ObjectNode sounds = choice("A", "听", "听", null, null);
        ((ObjectNode) sounds.path("templatePresentation")).put("questionOptionMediaJson",
                "{\"A\":{\"audio\":\"media-asset:3\"},\"B\":{\"audio\":\"media-asset:4\"}}");
        assertNull(refusal(sounds));
    }

    @Test void sameTextAndSameMediaIsStillADuplicate() {
        ObjectNode same = choice("A", "这张", "这张", null, null);
        ((ObjectNode) same.path("templatePresentation")).put("questionOptionMediaJson",
                "{\"A\":{\"img\":\"media-asset:1\"},\"B\":{\"img\":\"media-asset:1\"}}");
        assertEquals("「老邮局」是选择题，选项不能重复", refusal(same));
    }

    /** 评审 3:题面可以只有图或只有音(旧版/后台建的站),选项文字仍必填。 */
    @Test void questionWithOnlyAPictureOrASoundIsAnswerable() {
        for (String field : new String[]{"questionImg", "questionAudio"}) {
            ObjectNode answer = choice("A", "邮筒", "信封", null, null);
            ((ObjectNode) answer.path("templatePresentation")).put("questionName", "").put(field, "media-asset:9");
            assertNull(refusal(answer), field);
        }
        ObjectNode pictureOnlyChoices = choice("A", null, null, null, null);
        ((ObjectNode) pictureOnlyChoices.path("templatePresentation")).put("questionOptionMediaJson",
                "{\"A\":{\"img\":\"media-asset:1\"},\"B\":{\"img\":\"media-asset:2\"}}");
        assertEquals(PICK, refusal(pictureOnlyChoices), "选项只有图没有文字:两个编辑器都要求文字");
    }

    @Test void lowerCaseOrPaddedCorrectAnswerIsAcceptedLikeTheAnswerRoute() {
        // PlayBasicCommandApplication.answer:correctAnswer.trim().equalsIgnoreCase(ans)
        assertNull(refusal(choice("b", "邮筒", "信封", null, null)));
        assertNull(refusal(choice(" c ", "邮筒", null, "邮票", null)), "选项不必连续填,正确答案指向非空即可");
    }

    @Test void choiceStopWithoutQuestionTextIsRefused() {
        ObjectNode answer = choice("A", "邮筒", "信封", null, null);
        ((ObjectNode) answer.path("templatePresentation")).put("questionName", " ");
        assertEquals("「老邮局」是选择题，请填写题目", refusal(answer));
    }

    @Test void typedAnswerStopWithoutAnswerIsRefused() {
        ObjectNode answer = JSON.createObjectNode().put("validationMethod", 1);
        assertEquals("「老邮局」是填空题，请填写正确答案", refusal(answer));
        answer.put("questionAnswer", "  ");
        assertEquals("「老邮局」是填空题，请填写正确答案", refusal(answer));
    }

    @Test void validStopsPass() {
        assertNull(refusal(choice("A", "邮筒", "信封", null, null)));
        assertNull(refusal(choice("D", "邮筒", "信封", "邮票", "包裹")));
        assertNull(refusal(JSON.createObjectNode().put("validationMethod", 1).put("questionAnswer", "1908")));
    }

    @Test void otherMethodsAndStopsWithoutTemplateAreNotQuestions() {
        for (int method : new int[]{0, 2, 4, 5, 6})
            assertNull(refusal(JSON.createObjectNode().put("validationMethod", method)), "method " + method);
        assertNull(refusal(JSON.createObjectNode()), "没有绑定模板的站冻结成空对象");
        assertNull(AnswerableStopRule.refusal("老邮局", 1L, null));
    }

    /** 测试数据里的第二种形状:基础题全空、题目全在特殊玩法 qa 段。普通路线上 qa 只是前置闸,答题口过不去。 */
    @Test void stopWhoseQuestionLivesOnlyInTheSpecialGameIsRefusedOnOrdinaryRoutes() throws Exception {
        ObjectNode frozen = route(JSON.createObjectNode().put("validationMethod", 3));
        frozen.with("nodeConfigs").set("31", JSON.readTree("{\"qa\":{\"enabled\":true,\"mode\":\"PICK\","
                + "\"question\":\"邮局哪年建成?\",\"options\":[\"1908\",\"1921\"],\"answer\":\"1908\",\"maxTries\":0}}"));
        List<PublicationProblem> problems = AnswerableStopRule.problems(frozen);
        assertEquals(1, problems.size());
        assertEquals("「老邮局」的题目只写在高级玩法里，请重新打开这一站保存一次再发布", problems.get(0).getMessage());
        assertTrue(problems.get(0).getMessage().length() <= 60);
        // 高级玩法没开或不是问答:仍按普通选择题提示
        frozen.with("nodeConfigs").set("31", JSON.readTree("{\"qa\":{\"enabled\":false,\"mode\":\"PICK\"}}"));
        assertEquals("「老邮局」是选择题，请填写题目", AnswerableStopRule.problems(frozen).get(0).getMessage());
    }

    @Test void approvalScopeRefusesOnlyTheStopsBeingApproved() {
        ObjectNode frozen = route(choice("A", null, null, null, null));
        ((com.fasterxml.jackson.databind.node.ArrayNode) frozen.path("routeStations")).addObject().put("nodeId", 32).put("nodeName", "钟楼");
        frozen.with("nodeAnswers").set("32", choice("A", "钟", "鼓", null, null));
        List<PublicationProblem> tolerated = AnswerableStopRule.assertApprovedStopsAnswerable(
                frozen.toString(), java.util.Collections.singleton(32L));
        assertEquals(1, tolerated.size(), "别人的旧站只交回调用方记日志");
        assertEquals(Long.valueOf(31L), tolerated.get(0).getNodeId());
        TopicPublicationContentException.InvalidArgument refused = assertThrows(
                TopicPublicationContentException.InvalidArgument.class,
                () -> AnswerableStopRule.assertApprovedStopsAnswerable(frozen.toString(), java.util.Collections.singleton(31L)));
        assertEquals(PICK, refused.getMessage());
    }

    /** 通用任务路线:普通答题口本来就拒绝,站点按任务结算判定(validateGameplayRuntime 负责),不在此列。 */
    @Test void genericTaskRoutesFollowTheirOwnTaskSettlementRule() throws Exception {
        ObjectNode frozen = route(JSON.createObjectNode().put("validationMethod", 3));
        frozen.with("themeConfig").set("gameplayRuntime", JSON.readTree("{\"quests\":[{\"questKey\":\"q1\",\"nodeId\":31}]}"));
        assertTrue(AnswerableStopRule.problems(frozen).isEmpty());
    }

    @Test void refusalNamesTheStopAndStaysInsideTheMiniProgramSixtyCharacterGate() throws Exception {
        String longName = "这是一个特别特别特别特别特别特别特别长的站点名字";
        String message = AnswerableStopRule.refusal(longName, 31L, choice("A", null, null, null, null));
        assertTrue(message.length() <= 60, message);
        assertTrue(message.startsWith("「这是一个特别特别特别特别特别特别…」"), message);
        assertEquals("节点 31是选择题，请至少填两个选项并选出正确答案",
                AnswerableStopRule.refusal(" ", 31L, choice("A", null, null, null, null)));
        assertEquals(com.chengyinhub.common.utils.UserSafeMessage.of(message), message, "不含开发者用语,原句可给用户看");
    }

    @Test void publicationRefusalUsesThePublicationContentErrorWithOneIssuePerStop() throws Exception {
        ObjectNode frozen = route(choice("A", null, null, null, null));
        ((com.fasterxml.jackson.databind.node.ArrayNode) frozen.path("routeStations")).addObject().put("nodeId", 32).put("nodeName", "钟楼");
        frozen.with("nodeAnswers").set("32", JSON.createObjectNode().put("validationMethod", 1));
        TopicPublicationContentException.InvalidArgument refused = assertThrows(
                TopicPublicationContentException.InvalidArgument.class,
                () -> AnswerableStopRule.assertAnswerable(frozen.toString()));
        assertEquals(PICK, refused.getMessage());
        List<PublicationProblem> issues = TopicPublicationContentException.dataOf(refused).getIssues();
        assertEquals(2, issues.size());
        assertEquals(Long.valueOf(31L), issues.get(0).getNodeId());
        assertEquals(AnswerableStopRule.CODE, issues.get(0).getCode());
        assertEquals("「钟楼」是填空题，请填写正确答案", issues.get(1).getMessage());
        assertDoesNotThrow(() -> AnswerableStopRule.assertAnswerable(route(choice("A", "邮筒", "信封", null, null)).toString()));
        assertDoesNotThrow(() -> AnswerableStopRule.assertAnswerable((String) null));
    }

    private static String refusal(JsonNode answer) {
        return AnswerableStopRule.refusal("老邮局", 31L, answer);
    }

    static ObjectNode choice(String correct, String a, String b, String c, String d) {
        ObjectNode answer = JSON.createObjectNode().put("validationMethod", 3);
        if (correct != null) answer.put("correctAnswer", correct);
        if (a != null) answer.put("questionA", a);
        if (b != null) answer.put("questionB", b);
        if (c != null) answer.put("questionC", c);
        if (d != null) answer.put("questionD", d);
        answer.putObject("templatePresentation").put("questionName", "邮局门口的是什么?");
        return answer;
    }

    private static ObjectNode route(JsonNode answer) {
        ObjectNode frozen = JSON.createObjectNode();
        frozen.putArray("routeStations").addObject().put("nodeId", 31).put("nodeName", "老邮局");
        frozen.putObject("nodeAnswers").set("31", answer);
        return frozen;
    }
}
