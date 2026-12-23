package com.chengyinhub.web.job;

import com.chengyinhub.business.appleauth.AppleTokenService;
import com.chengyinhub.business.service.IAccountDeregistrationService;
import com.chengyinhub.business.service.impl.AccountPublicContentEraser;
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
        AccountDeregistrationJob job = new AccountDeregistrationJob(service, apple, mock(AccountPublicContentEraser.class));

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
        AccountDeregistrationJob job = new AccountDeregistrationJob(service, apple, mock(AccountPublicContentEraser.class));

        job.executeDueDeregistrations();

        verify(service).executeDue(any(Date.class));
    }

    @Test
    void revokeStepStillRunsWhenDeregistrationBatchThrows() {
        IAccountDeregistrationService service = mock(IAccountDeregistrationService.class);
        AppleTokenService apple = mock(AppleTokenService.class);
        when(service.executeDue(any(Date.class))).thenThrow(new IllegalStateException("db"));
        AccountDeregistrationJob job = new AccountDeregistrationJob(service, apple, mock(AccountPublicContentEraser.class));

        assertThrows(IllegalStateException.class, job::executeDueDeregistrations);

        verify(apple).revokeDue(any(Date.class));
    }

    @Test
    void heldPublicContentIsReleasedAfterTheBatchAndItsFailureNeverEscapes() {
        IAccountDeregistrationService service = mock(IAccountDeregistrationService.class);
        AppleTokenService apple = mock(AppleTokenService.class);
        AccountPublicContentEraser content = mock(AccountPublicContentEraser.class);
        when(content.releaseHeld(any(Date.class))).thenThrow(new IllegalStateException("db"));
        AccountDeregistrationJob job = new AccountDeregistrationJob(service, apple, content);

        job.executeDueDeregistrations();

        InOrder order = inOrder(service, apple, content);
        order.verify(service).executeDue(any(Date.class));
        order.verify(apple).revokeDue(any(Date.class));
        order.verify(content).releaseHeld(any(Date.class));
    }
}
