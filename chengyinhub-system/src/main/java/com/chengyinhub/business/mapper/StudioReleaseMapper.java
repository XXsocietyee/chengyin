package com.chengyinhub.business.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioReleaseMapper {
    record Entry(long id, String submissionId, String title, int version, String digest, int revision,
                 boolean listed, long runs, long completed) {}
    record Stage(int scene, long entered, long passed) {}
    List<Stage> journey(@Param("owner") long owner, @Param("submission") String submission);
    record Batch(int scenes, long rooms, long completed) {}
    Batch batch(@Param("owner") long owner, @Param("submission") String submission,
                @Param("start") long start, @Param("end") long end);
    record Metrics(int scene, long entered, long passed, long judged, long wrong, long timed, long slow,
                   long reporting, long exits, long helped, long deep) {}
    List<Metrics> stages(@Param("owner") long owner, @Param("submission") String submission,
                       @Param("start") long start, @Param("end") long end);
    record Approved(String document, String digest) {}
    record Pointer(String inviteId, String submissionId, int version, int revision, boolean listed, String reason) {}
    record Switch(String submissionId, int revision, String reason) {}

    List<Entry> mine(@Param("owner") long owner, @Param("before") Long before);
    Entry info(@Param("owner") long owner, @Param("submission") String submission);
    int change(@Param("owner") long owner, @Param("submission") String submission,
               @Param("revision") int revision, @Param("listed") boolean listed);
    Approved listedForUpdate(@Param("submission") String submission);
    Pointer pointer(@Param("owner") long owner, @Param("submission") String submission);
    void lockProject(@Param("owner") long owner, @Param("submission") String submission, @Param("invite") String invite);
    Switch priorSwitch(@Param("owner") long owner, @Param("request") String request);
    int recordSwitch(@Param("owner") long owner, @Param("invite") String invite,
                     @Param("action") Switch action, @Param("request") String request);
    int advance(@Param("owner") long owner, @Param("invite") String invite, @Param("revision") int revision);
    String invitedForUpdate(@Param("invite") String invite);
}
