package com.chengyinhub.web.job;

import com.chengyinhub.business.appleauth.AppleTokenService;
import com.chengyinhub.business.service.IAccountDeregistrationService;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

import java.util.Date;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AccountDeregistrationJobTest {

    @Test
    void jobExecutesDueDeregistrationsThenRevokesAppleTokens() {
        IAccountDeregistrationService service = mock(IAccountDeregistrationService.class);
        AppleTokenService apple = mock(AppleTokenService.class);
        AccountDeregistrationJob job = new AccountDeregistrationJob(service, apple);

        job.executeDueDeregistrations();

        InOrder order = inOrder(service, apple);
        order.verify(service).executeDue(any(Date.class));
        order.verify(apple).revokeDue(any(Date.class));
    }

    @Test
    void appleRevokeFailureNeverEscapesTheJob() {
        IAccountDeregistrationService service = mock(IAccountDeregistrationService.class);
        AppleTokenService apple = mock(AppleTokenService.class);
        when(apple.revokeDue(any(Date.class))).thenThrow(new IllegalStateException("apple down"));
        AccountDeregistrationJob job = new AccountDeregistrationJob(service, apple);

        job.executeDueDeregistrations();

        verify(service).executeDue(any(Date.class));
    }

    @Test
    void revokeStepStillRunsWhenDeregistrationBatchThrows() {
        IAccountDeregistrationService service = mock(IAccountDeregistrationService.class);
        AppleTokenService apple = mock(AppleTokenService.class);
        when(service.executeDue(any(Date.class))).thenThrow(new IllegalStateException("db"));
        AccountDeregistrationJob job = new AccountDeregistrationJob(service, apple);

        assertThrows(IllegalStateException.class, job::executeDueDeregistrations);

        verify(apple).revokeDue(any(Date.class));
    }

    @Test
    void relationFollowUpRunsLastAndItsFailureNeverEscapes() {
        IAccountDeregistrationService service = mock(IAccountDeregistrationService.class);
        AppleTokenService apple = mock(AppleTokenService.class);
        when(service.finishRelations(any(Date.class))).thenThrow(new IllegalStateException("db"));
        AccountDeregistrationJob job = new AccountDeregistrationJob(service, apple);

        job.executeDueDeregistrations();

        InOrder order = inOrder(service, apple);
        order.verify(service).executeDue(any(Date.class));
        order.verify(apple).revokeDue(any(Date.class));
        order.verify(service).finishRelations(any(Date.class));
    }
}
