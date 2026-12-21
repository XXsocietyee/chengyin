package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.mapper.StudioAdaptationMapper;
import com.chengyinhub.business.mapper.StudioAdaptationMapper.*;
import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioSubmissionMapper;
import com.chengyinhub.business.service.support.StudioAdaptationService.*;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;

class StudioAdaptationServiceTest {
    private final StudioAdaptationMapper ledger = mock(StudioAdaptationMapper.class);
    private final StudioAdaptationOrigin origin = new StudioAdaptationOrigin(ledger);
    private final StudioDirectoryMapper works = mock(StudioDirectoryMapper.class);
    private final StudioDirectoryService directory = mock(StudioDirectoryService.class);
    private final StudioPublicReviewService reviews = mock(StudioPublicReviewService.class);
    private final StudioSubmissionMapper scripts = mock(StudioSubmissionMapper.class);
    private final StudioAdaptationService service = new StudioAdaptationService(ledger,origin,works,
            directory,reviews,scripts,new StudioPreviewService());
    private final UUID work = UUID.randomUUID(), project = UUID.randomUUID(), submission = UUID.randomUUID();
    private final String document = story();
    private final String digest = CanonicalDigest.sha256Hex(document);
    private final Source source = new Source(work.toString(),2,3,11,project.toString(),submission.toString(),digest,4,5);
    private final StudioDirectoryMapper.Row row = new StudioDirectoryMapper.Row(1,work.toString(),11,2,id(),
            submission.toString(),digest,3,4,5,100,"CN-310000","private",6,7,true,"private",4);
    private final Status query = new Status(work,2,"CN-310000");
    private final Adopt command = new Adopt(work,2,query.region(),1,UUID.randomUUID());
    private final Change enable = new Change(work,2,submission,digest,0,true,UUID.randomUUID());

    private void visible() {
        when(ledger.source(work.toString(),2,false)).thenReturn(source);
        when(works.current(work.toString(),false)).thenReturn(row);
        when(works.current(work.toString(),true)).thenReturn(row);
        when(reviews.requireApprovedForUpdate(11,submission,digest,4)).thenReturn(5L);
        when(directory.visible(row)).thenReturn(true);
        when(scripts.lockOwner(11)).thenReturn(11L);
        when(scripts.layoutSource(11,submission.toString())).thenReturn(new StudioSubmissionMapper.LayoutSource(document,digest));
    }

    private void license() {
        when(ledger.latest(work.toString(),2)).thenReturn(new Event(11,id(),"hash","ALLOW",
                work.toString(),2,3,1,null,null,null));
    }

    @Test void copiesRoutingKeysAndEchoPositionsNeverStoryAnswersSceneIdsOrAssetReceipts() throws Exception {
        visible();
        license();
        when(ledger.append(eq(source),any())).thenReturn(1);
        Copy copy = service.adopt(12,command);
        assertEquals(new Credit(work,2,3),copy.source());
        assertEquals(command.requestId(),copy.requestId());
        assertNotEquals(project,copy.projectId());
        assertEquals("stardust",copy.style());
        assertEquals(List.of("both/fork.directed","first/field.clip","second/quiz","both/scratch/echo@1"),copy.layout());
        var json = new ObjectMapper();
        String wire = json.writeValueAsString(copy);
        assertFalse(wire.contains("密封") || wire.contains("音频") || wire.contains("ab".repeat(32)));
        assertFalse(wire.contains(project.toString()) || wire.contains(submission.toString()) || wire.contains(digest));
        for (var node : json.readTree(document).path("story").path("scenes"))
            assertFalse(wire.contains(node.path("id").textValue()));
        var captured = ArgumentCaptor.forClass(Event.class);
        verify(ledger).append(eq(source),captured.capture());
        assertEquals(copy.layout(),captured.getValue().layout().lines().toList());
        when(ledger.prior(12,command.requestId().toString())).thenReturn(captured.getValue());
        when(works.current(work.toString(),false)).thenReturn(null);
        assertEquals(copy,service.adopt(12,command));
        fails(409,() -> service.adopt(12,new Adopt(work,2,query.region(),3,command.requestId())));
    }

    @Test void anonymousStaleOutOfRegionClosedOrTamperedSourcesCannotBeInstalled() {
        fails(401,() -> service.adopt(0,command));
        fails(400,() -> service.adopt(12,new Adopt(work,2,"invalid",1,UUID.randomUUID())));
        verifyNoInteractions(ledger);
        visible();
        assertFalse(service.status(12,query).enabled());
        fails(409,() -> service.adopt(12,command));
        license();
        assertTrue(service.status(12,query).mayAdopt());
        assertFalse(service.status(11,query).mayAdopt());
        fails(404,() -> service.adopt(11,command));
        fails(404,() -> service.status(12,new Status(work,2,"CN")));
        fails(404,() -> service.change(12,enable));
        fails(409,() -> service.adopt(12,new Adopt(work,2,query.region(),2,UUID.randomUUID())));
        when(scripts.layoutSource(11,submission.toString())).thenReturn(new StudioSubmissionMapper.LayoutSource(document+" ",digest));
        fails(409,() -> service.adopt(12,command));
        when(works.current(work.toString(),true)).thenReturn(null);
        fails(409,() -> service.adopt(12,command));
        when(reviews.requireApprovedForUpdate(11,submission,digest,4)).thenReturn(6L);
        fails(409,() -> service.adopt(12,command));
        when(directory.visible(row)).thenReturn(false);
        fails(404,() -> service.status(12,query));
        verify(ledger,never()).append(any(),any());
    }

    @Test void derivativeCreditSurvivesRevisionsButCannotGrantAnotherLicenseOrBeBorrowed() {
        visible();
        UUID original = UUID.randomUUID();
        Credit credit = new Credit(original,4,1);
        when(ledger.origin(project.toString())).thenReturn(new Attribution(11,original.toString(),4,1));
        when(ledger.project(11,submission.toString())).thenReturn(project.toString());
        assertEquals(credit,origin.requireSubmission(11,submission));
        assertEquals(new Origin(project,credit),service.origin(11,new Lookup(project)));
        fails(404,() -> service.origin(12,new Lookup(project)));
        fails(404,() -> origin.requireSubmission(12,submission));
        assertNull(origin.requireProject(11,UUID.randomUUID()));
        assertEquals(credit,service.status(12,query).source());
        fails(409,() -> service.change(11,enable));
        license();
        assertFalse(service.status(12,query).mayAdopt());
        fails(409,() -> service.adopt(12,command));
        verify(ledger,never()).append(any(),any());
    }

    static String story() {
        var json = new ObjectMapper();
        var doc = json.createObjectNode().put("format","chein.studio/2");
        var scenes = doc.putObject("story").put("style","stardust").put("title","密封标题").putArray("scenes");
        String fork = id();
        for (String game : List.of("fork","field","quiz","scratch")) {
            var scene = scenes.addObject().put("id",id()).put("game",game).put("route","both")
                    .put("prompt","密封题面").put("hint","密封提示").put("payoff","密封后果")
                    .put("items","密封口令").put("clueA","").put("clueB","");
            switch (game) {
                case "fork" -> scene.put("id",fork).put("items","密封甲\n密封乙").put("clueA","studio.directed.v1");
                case "field" -> scene.put("route","first").put("items","clip")
                        .put("clueA","audio:1:0:"+"ab".repeat(32)).put("clueB","音频文本");
                case "quiz" -> scene.put("route","second").put("items","密封答案\n备选");
                case "scratch" -> scene.putObject("echo").put("source",fork).put("first","密封信").put("second","密封纸");
            }
        }
        return doc.toString();
    }

    private static String id() { return UUID.randomUUID().toString(); }
    private static void fails(int code, Executable call) {
        assertEquals(code,assertThrows(ServiceException.class,call).getCode());
    }
}
