package com.chengyinhub.business.service.support;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.chengyinhub.business.it.ItSchema;
import com.chengyinhub.business.it.MybatisItDatabase;
import com.chengyinhub.business.mapper.StudioDirectoryMapper;
import com.chengyinhub.business.mapper.StudioPublisherMapper;
import com.chengyinhub.business.mapper.StudioSeasonMapper;
import com.chengyinhub.business.service.support.StudioSeasonService.*;
import com.chengyinhub.common.exception.ServiceException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.function.Executable;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Isolated SQL fixtures for edition, site, completion and identity joins. The signed Redis game and
 * opening hours are a separate boundary. This test proves neither physical arrival nor an HTTP login.
 */
@EnabledIfEnvironmentVariable(named = "CHENGYIN_MYBATIS_IT_HOST", matches = "127[.]0[.]0[.]1|localhost")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class StudioSeasonMySqlIT {
    private JdbcTemplate db;
    private TransactionTemplate tx;
    private StudioSeasonMapper seasons;
    private StudioPublisherMapper accounts;

    @BeforeAll void setup() throws Exception {
        var source = new DriverManagerDataSource(MybatisItDatabase.url("studio_season_" + id().substring(0,8)),
                MybatisItDatabase.user(), MybatisItDatabase.password());
        try (var connection = source.getConnection()) {
            ItSchema.applyMigrations(connection, "sql/migration_studio_submission.sql",
                    "sql/migration_studio_release_stage.sql", "sql/migration_studio_site_binding.sql",
                    "sql/migration_studio_season.sql");
        }
        db = new JdbcTemplate(source);
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        var factory = new SqlSessionFactoryBean();
        factory.setDataSource(source);
        factory.setMapperLocations(new ClassPathResource("mapper/business/StudioPublisherMapper.xml"),
                new ClassPathResource("mapper/business/StudioSeasonMapper.xml"));
        var sql = new SqlSessionTemplate(factory.getObject());
        seasons = sql.getMapper(StudioSeasonMapper.class);
        accounts = sql.getMapper(StudioPublisherMapper.class);
        db.execute("create table roam_poi(id bigint primary key, type int, status int, merchant_id bigint, "
                + "template_id bigint, application_type varchar(32), tags varchar(128))");
        db.execute("create table ums_member(id bigint primary key, phone varchar(20))");
        db.execute("create table sys_user(user_id bigint primary key, phonenumber varchar(20), status char(1), del_flag char(1))");
        db.execute("create table ums_member_identity(member_id bigint, id_card_hash char(64))");
        db.execute("create table official_event_operator_authorization(active_sys_user_id bigint, status varchar(16), member_id bigint)");
        db.update("insert into sys_user values(990,concat('13',lpad(990,9,'0')),'0','0')");
        for (long place : List.of(31L,32L))
            db.update("insert into roam_poi(id,type,status,tags) values(?,1,1,?)",place,"[\"roam:seed:v1:fixture\"]");
    }

    @Test void tenTransactionsOneSeatAndIndependentReviewPreservesTheOrder() throws Exception {
        var witness = mock(StudioSeasonWitness.class);
        var requests = new ArrayList<Claim>();
        for (long member = 1; member <= 10; member++) requests.add(fixture(witness, member, 31));
        when(witness.label(any(),any())).thenReturn("测试地标");
        when(witness.open(any(),any())).thenReturn(true);
        var service = new StudioSeasonService(seasons,witness,accounts);
        var barrier = new CyclicBarrier(10);
        Set<Long> connections = ConcurrentHashMap.newKeySet();
        List<Future<Receipt>> results = new ArrayList<>();
        var pool = Executors.newFixedThreadPool(10);
        var receipts = new ArrayList<Receipt>();
        try {
            for (int i = 0; i < requests.size(); i++) {
                long member = i + 1;
                Claim request = requests.get(i);
                results.add(pool.submit(() -> tx.execute(transaction -> {
                    connections.add(db.queryForObject("select connection_id()", Long.class));
                    try {
                        barrier.await(15,TimeUnit.SECONDS);
                    } catch (Exception e) {
                        throw new AssertionError(e);
                    }
                    return service.claim(member,request);
                })));
            }
            for (var future : results) receipts.add(future.get(40,TimeUnit.SECONDS));
        } finally {
            pool.shutdownNow();
        }
        assertEquals(10,connections.size());
        assertEquals(1,receipts.stream().filter(Receipt::won).count());
        assertEquals(10,receipts.stream().map(Receipt::claimId).distinct().count());
        assertEquals(10,db.queryForObject("select count(*) from studio_season_claim where place_id=31",Integer.class));
        var first = receipts.stream().filter(Receipt::won).findFirst().orElseThrow();
        assertEquals(first.claimId(),db.queryForObject("select first_claim from studio_season_seat where place_id=31",String.class));
        var restarted = new StudioSeasonService(seasons,witness,accounts);
        for (int i=0; i<10; i++) {
            var request = requests.get(i);
            long member = i+1;
            assertEquals(receipts.get(i),tx.execute(s -> restarted.claim(member,request)));
            assertEquals(receipts.get(i),restarted.receipt(member,new Lookup(request.requestId())));
        }

        int index = first.equals(receipts.getFirst()) ? 1 : 0;
        long appellant = index + 1, winner = receipts.indexOf(first) + 1;
        Claim request = requests.get(index);
        var complaint = new Appeal(UUID.fromString(receipts.get(index).claimId()),"ORDER",UUID.randomUUID());
        fails(404,() -> restarted.receipt(winner,new Lookup(request.requestId())));
        fails(404,() -> tx.execute(s -> restarted.appeal(winner,complaint)));
        var pending = tx.execute(s -> restarted.appeal(appellant,complaint));
        assertEquals("PENDING",pending.appealStatus());
        assertEquals(pending,tx.execute(s -> restarted.appeal(appellant,complaint)));
        var verdict = new Decision(complaint.claimId(),"UPHELD",UUID.randomUUID());
        db.update("insert into official_event_operator_authorization values(990,'ACTIVE',?)",winner);
        assertTrue(restarted.queue(990L,null).items().isEmpty());
        fails(403,() -> tx.execute(s -> restarted.decide(990L,verdict)));
        db.update("update official_event_operator_authorization set status='INACTIVE' where active_sys_user_id=990");
        var queue = restarted.queue(990L,null);
        assertEquals(1,queue.items().size());
        var ticket = queue.items().getFirst();
        assertFalse(ticket.won());
        assertEquals(pending.claimedAt(),ticket.claimedAt());
        assertTrue(pending.seasonStart() <= pending.claimedAt() && pending.claimedAt() < pending.expiresAt());
        assertEquals(pending.claimId(),ticket.claimId());
        assertTrue(ticket.firstAt() <= ticket.claimedAt() && ticket.claimedAt() <= ticket.appealedAt());
        assertTrue(restarted.queue(990L,ticket.id()).items().isEmpty());
        var decided = tx.execute(s -> restarted.decide(990L,verdict));
        assertEquals(decided,tx.execute(s -> restarted.decide(990L,verdict)));
        fails(409,() -> tx.execute(s -> restarted.decide(990L,new Decision(complaint.claimId(),"DISMISSED",verdict.requestId()))));
        assertTrue(restarted.queue(990L,null).items().isEmpty());
        var reviewed = restarted.receipt(appellant,new Lookup(request.requestId()));
        assertEquals("UPHELD",reviewed.appealStatus());
        assertEquals(new History(List.of(reviewed),false),restarted.history(appellant,new Page(null)));
        assertEquals(new History(List.of(),false),restarted.history(appellant,new Page(complaint.claimId())));
        fails(404,() -> restarted.history(winner,new Page(complaint.claimId())));
        fails(404,() -> restarted.history(appellant,new Page(UUID.randomUUID())));
        assertFalse(reviewed.won());
        assertEquals(first,restarted.receipt(winner,new Lookup(UUID.fromString(first.requestId()))));
    }

    @Test void onlyPassedReviewedOpenSitesAndNoStrandedSeatOnFailure() {
        var witness = mock(StudioSeasonWitness.class);
        var request = fixture(witness,20,32);
        when(witness.label(any(),any())).thenReturn("测试地标");
        var service = new StudioSeasonService(seasons,witness,accounts);
        var read = new StudioMemoryService.Read(request.teamId(),request.roomId(),request.revision());
        String room = request.roomId().toString();
        assertEquals(1,service.status(20L,read).sites().size());
        db.update("update studio_release_stage set passed=0 where room_id=?",room);
        assertTrue(service.status(20L,read).sites().isEmpty());
        fails(409,() -> tx.execute(s -> service.claim(20L,request)));
        db.update("update studio_release_stage set passed=1 where room_id=?",room);
        db.update("update studio_site_binding set mode='suspended' where place_id=32");
        fails(409,() -> tx.execute(s -> service.claim(20L,request)));
        db.update("update studio_site_binding set mode='reviewed' where place_id=32");
        db.update("update studio_release_run set started_at=from_unixtime(?/1000.0) where room_id=?",request.seasonStart()-1,room);
        assertTrue(service.status(20L,read).sites().isEmpty());
        db.update("update studio_release_run set started_at=completed_at where room_id=?",room);
        // The site closes while waiting for the place lock. Both writes must roll back.
        when(witness.open(any(),any())).thenReturn(false,true);
        fails(409,() -> tx.execute(s -> service.claim(20L,request)));
        assertEquals(0,db.queryForObject("select count(*) from studio_season_seat where place_id=32",Integer.class));
        var first = tx.execute(s -> service.claim(20L,request));
        assertTrue(first.won());
        assertEquals(first,service.status(20L,read).sites().getFirst().receipt());
        fails(409,() -> tx.execute(s -> service.claim(20L,new Claim(request.teamId(),request.roomId(),request.revision(),
                request.sceneId(),request.bindingRevision(),request.seasonStart(),UUID.randomUUID()))));
        fails(409,() -> tx.execute(s -> service.claim(20L,new Claim(request.teamId(),request.roomId(),request.revision(),
                request.sceneId(),request.bindingRevision()+1,request.seasonStart(),request.requestId()))));
        db.update("update roam_poi set merchant_id=1 where id=32");
        assertTrue(service.status(20L,read).sites().isEmpty());
        db.update("update roam_poi set merchant_id=null,status=0 where id=32");
        assertTrue(service.status(20L,read).sites().isEmpty());
        assertEquals(first,tx.execute(s -> service.claim(20L,request)));
    }

    private Claim fixture(StudioSeasonWitness witness, long member, long place) {
        var scene = UUID.randomUUID();
        var room = UUID.randomUUID();
        String submission = id();
        String document = """
                {"story":{"scenes":[{"id":"%s","game":"field","items":"site"}]}}
                """.formatted(scene.toString().toUpperCase(java.util.Locale.ROOT));
        String digest = CanonicalDigest.sha256Hex(document);
        long start = StudioSeasonService.week(seasons.nowMillis());
        long owner = member+100;
        for (long id : List.of(member,owner))
            db.update("insert into ums_member values(?,concat('13',lpad(?,9,'0')))",id,id);
        db.update("""
                insert into studio_submission(submission_id,owner_id,vault_id,project_id,version,document,digest,status,
                    submit_request_id,submitted_at,updated_at)
                values(?,?,?,?,1,?,?,'APPROVED',?,now(3),now(3))
                """,submission,owner,id(),id(),document,digest,id());
        db.update("""
                insert into studio_site_binding(binding_id,submission_id,scene_id,digest,revision,mode,place_id,
                    place_stamp,reviewer_id,checked_at,valid_until,basis,request_id,request_hash)
                values(?,?,?,?,4,'reviewed',?,?,901,?,?,'fixture',?,?)
                """,id(),submission,scene.toString(),digest,place,digest,start,start+604800000L,id(),digest);
        db.update("insert into studio_release_run values(?,?,now(3),now(3))",submission,room.toString());
        db.update("insert into studio_release_stage values(?,1,1)",room.toString());
        var row = new StudioDirectoryMapper.Row(member,id(),owner,2,id(),submission,digest,1,1,1,
                100,"CN","fixture",member+200,member+300,true,"fixture",1);
        var read = new StudioMemoryService.Read(member+400,room,1);
        when(witness.edition(eq(member),eq(read),anyBoolean())).thenReturn(row);
        return new Claim(read.teamId(),room,read.revision(),scene,4,start,UUID.randomUUID());
    }

    private static String id() { return UUID.randomUUID().toString(); }
    private static void fails(int code, Executable call) {
        assertEquals(code,assertThrows(ServiceException.class,call).getCode());
    }
}
