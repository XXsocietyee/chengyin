package com.chengyinhub.web.service.play;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;

import static org.junit.jupiter.api.Assertions.assertTrue;

/** review-1221 backend #12:冻结到达策略坏了只拦开局那一次;已开局的各站不再每站都「本局到达策略不可用」。 */
class ArrivalPolicyStartGateContractTest {

    @Test
    void invalidArrivalPolicyOnlyRejectsInsideTheStartGate() throws Exception {
        String src = new String(Files.readAllBytes(Paths.get(
                "src/main/java/com/chengyinhub/web/service/play/PlayBasicCommandApplication.java")), StandardCharsets.UTF_8);
        int parse = src.indexOf("arrivalPolicy=ArrivalPolicy.fromStation(frozenStation);");
        int gate = src.indexOf("if (hasNodeCoord && !(freeCollectStore && stationGameProof) && !runStarted && !deskStart) {");
        int reject = src.indexOf("本局到达策略不可用，暂时无法打卡");
        assertTrue(parse > 0 && gate > parse, "策略解析必须在开局闸之前");
        assertTrue(reject > gate, "坏策略的拒绝只能出现在开局闸里");
        String catchBlock = src.substring(parse, src.indexOf('\n', src.indexOf("catch (IllegalArgumentException invalidPolicy)", parse)));
        assertTrue(!catchBlock.contains("return "), "解析失败不能当场拒绝整次到达");
        assertTrue(src.substring(gate, gate + 400).contains("if (arrivalPolicy == null)"), "开局闸里先判策略可用");
    }
}
