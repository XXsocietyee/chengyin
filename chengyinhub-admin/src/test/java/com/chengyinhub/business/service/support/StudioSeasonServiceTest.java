package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.domain.PlayTeam;
import com.chengyinhub.business.mapper.PlayTeamMapper;
import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioReleaseRunMapper;
import com.chengyinhub.business.mapper.StudioSeasonMapper;
import com.chengyinhub.business.service.support.StudioSeasonService.*;
import com.chengyinhub.common.exception.ServiceException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.data.redis.core.StringRedisTemplate;

class StudioSeasonServiceTest {
    private static final long START = Instant.parse("2026-12-20T16:00:00Z").toEpochMilli();
    private static final long WEEK = 604800000L;
    private final StudioSeasonMapper seasons = mock(StudioSeasonMapper.class);
    private final StudioSeasonWitness verified = mock(StudioSeasonWitness.class);
    private final StudioSeasonService service = new StudioSeasonService(seasons,verified,mock(StudioPublisherMapper.class));
    private final StudioMemoryService.Read read = new StudioMemoryService.Read(21L,UUID.randomUUID(),2);
    private final UUID scene = UUID.randomUUID();
    private final StudioDirectoryMapper.Row work = new StudioDirectoryMapper.Row(1,id(),9,2,id(),id(),
            "a".repeat(64),1,3,5,100,"CN","fixture",6,7,true,"fixture",2);
    private final StudioSeasonMapper.Site site = new StudioSeasonMapper.Site(1,scene.toString(),88,2,START+WEEK);

    @Test void mondayShanghaiAndStaleWeeksAreServerBound() {
        assertEquals(START-WEEK, StudioSeasonService.week(START-1));
        assertEquals(START, StudioSeasonService.week(START));
        assertEquals(START, StudioSeasonService.week(START+WEEK-1));
        assertEquals(START+WEEK, StudioSeasonService.week(START+WEEK));
        when(verified.edition(7L,read,true)).thenReturn(work);
        when(seasons.nowMillis()).thenReturn(START);
        fails(409,() -> service.claim(7L,claim(START-WEEK)));
        fails(409,() -> service.claim(7L,claim(START+WEEK)));
        when(seasons.eligible(anyString(),anyString(),anyString(),anyLong(),anyLong(),eq(scene.toString())))
                .thenReturn(List.of(site));
        when(verified.label(work,site)).thenReturn("公开地标");
        when(seasons.nowMillis()).thenReturn(START+WEEK-1,START+WEEK);
        fails(409,() -> service.claim(7L,claim(START)));
        verify(seasons).reserve(any());
        verify(seasons,never()).recordClaim(any(),anyLong());
    }

    @Test void rejectedInputsAreNotLookupsAndAuthorTextIsNotAnAppeal() {
        fails(401,() -> service.claim(null,claim(START)));
        fails(401,() -> service.status(0L,read));
        fails(400,() -> service.appeal(7L,new Appeal(UUID.randomUUID(),"自由文本",UUID.randomUUID())));
        fails(400,() -> service.decide(2L,new Decision(UUID.randomUUID(),"TRANSFER",UUID.randomUUID())));
        fails(403,() -> service.queue(null,null));
        verifyNoInteractions(seasons,verified);
    }

    @Test void noClaimFromAnotherRoomOrSceneIsReturnedAndNoClosedSiteIsOffered() {
        when(verified.edition(7L,read,false)).thenReturn(work);
        when(seasons.nowMillis()).thenReturn(START);
        when(seasons.eligible(read.roomId().toString(),work.submissionId(),work.digest(),START,START+WEEK,null))
                .thenReturn(List.of(site));
        assertTrue(service.status(7L,read).sites().isEmpty());
        when(verified.label(work,site)).thenReturn("公开地标");
        var old = mock(StudioSeasonMapper.Row.class);
        when(old.roomId()).thenReturn(id(),read.roomId().toString());
        when(old.sceneId()).thenReturn(id());
        when(seasons.atPlace(7L,88,START)).thenReturn(old);
        assertTrue(service.status(7L,read).sites().isEmpty());
        assertTrue(service.status(7L,read).sites().isEmpty());
    }

    @Test void historyIsPrivateAcrossWeeksWithStableCursorAndNoLiveRoomDependency() {
        fails(401,() -> service.history(null,new Page(null)));
        fails(400,() -> service.history(7L,null));
        verifyNoInteractions(seasons);
        var rows = java.util.stream.IntStream.range(0,21).mapToObj(i ->
                new StudioSeasonMapper.Row(id(),7L,id(),"private",id(),id(),START-i*WEEK,START-i*WEEK+7,
                        i == 0,9L,13L,14L,i == 20 ? "ORDER" : null,null,i == 20 ? "DISMISSED" : null,
                        null,null)).toList();
        var cursor = UUID.fromString(rows.get(19).claimId());
        when(seasons.history(7L,null)).thenReturn(rows);
        when(seasons.cursor(7L,cursor.toString())).thenReturn(81L);
        when(seasons.history(7L,81L)).thenReturn(rows.subList(20,21));
        var first = service.history(7L,new Page(null));
        assertEquals(20,first.items().size());
        assertEquals(cursor.toString(),first.items().getLast().claimId());
        assertTrue(first.hasMore());
        var last = service.history(7L,new Page(cursor));
        assertFalse(last.hasMore());
        assertEquals(1,last.items().size());
        var old = last.items().getFirst();
        assertEquals(rows.get(20).claimId(),old.claimId());
        assertEquals(START-19*WEEK,old.expiresAt());
        assertEquals(old.seasonStart()+7,old.claimedAt());
        assertEquals("DISMISSED",old.appealStatus());
        assertEquals("ORDER",old.reason());
        when(seasons.cursor(8L,cursor.toString())).thenReturn(null, 0L);
        fails(404,() -> service.history(8L,new Page(cursor)));
        fails(404,() -> service.history(8L,new Page(cursor)));
        verify(seasons,never()).history(eq(8L),any());
        verifyNoInteractions(verified);
    }

    @Test void signedCompletionRequiresPersonalParticipationAndCurrentLockedEdition() {
        var teams = mock(PlayTeamMapper.class);
        var channel = mock(StudioChannelService.class);
        var runs = mock(StudioReleaseRunMapper.class);
        var redis = mock(StringRedisTemplate.class);
        var proof = new StudioMemoryService(teams,channel,runs,redis);
        var works = mock(StudioDirectoryMapper.class);
        var directory = mock(StudioDirectoryService.class);
        var reviews = mock(StudioPublicReviewService.class);
        var sites = mock(StudioSiteBindingService.class);
        var witness = new StudioSeasonWitness(proof,works,directory,reviews,sites);
        var room = mock(StudioChannelService.View.class);
        when(teams.selectPlayTeamByIdForUpdate(21L)).thenReturn(new PlayTeam());
        when(channel.state(7L,21L)).thenReturn(room);
        when(room.roomId()).thenReturn(read.roomId().toString());
        when(room.revision()).thenReturn(2);
        when(room.releaseId()).thenReturn(work.editionId());
        when(room.publication()).thenReturn(new StudioChannelService.Reference(work.workId(),2,6,7,null));
        fails(409,() -> witness.edition(7L,read,true));
        when(room.stationPack()).thenReturn(new StudioStationCompiler.Pack(new byte[]{1},new byte[]{2}));
        when(runs.publishedRelease(read.roomId().toString(),work.workId(),2,work.editionId())).thenReturn(work.submissionId());
        fails(409,() -> witness.edition(7L,read,true));
        when(room.finished()).thenReturn(true);
        when(room.recap()).thenReturn(new StudioChannelService.Recap(1,List.of(),List.of()));
        fails(409,() -> witness.edition(7L,read,true));
        when(room.lastAnswerRequestId()).thenReturn(id());
        when(runs.completedStages(work.submissionId(),read.roomId().toString())).thenReturn(
                List.of(new StudioReleaseRunMapper.MemoryStage("partners","")),
                List.of(new StudioReleaseRunMapper.MemoryStage("field","site")));
        fails(409,() -> witness.edition(7L,read,true));
        verifyNoInteractions(works);
        when(works.current(work.workId(),false)).thenReturn(work);
        fails(404,() -> witness.edition(7L,read,true));
        when(directory.visible(work)).thenReturn(true);
        when(reviews.requireApprovedForUpdate(9L,UUID.fromString(work.submissionId()),work.digest(),3)).thenReturn(5L);
        fails(404,() -> witness.edition(7L,read,true));
        when(works.current(work.workId(),true)).thenReturn(work);
        assertEquals(work,witness.edition(7L,read,true));
        when(sites.visitInstructions(work.submissionId(),site.sceneId(),work.digest())).thenReturn(
                new StudioSiteBindingService.PublicVisit("旧地标","地址",1,"观察","替代"),
                new StudioSiteBindingService.PublicVisit("新地标","地址",2,"观察","替代"));
        assertNull(witness.label(work,site));
        assertEquals("新地标",witness.label(work,site));
        verifyNoInteractions(redis);
    }

    private Claim claim(long start) {
        return new Claim(read.teamId(),read.roomId(),read.revision(),scene,2,start,UUID.randomUUID());
    }
    private static String id() { return UUID.randomUUID().toString(); }
    private static void fails(int code, Executable call) {
        assertEquals(code,assertThrows(ServiceException.class,call).getCode());
    }
}
