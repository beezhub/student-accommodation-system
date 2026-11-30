package com.beezhub.student_accommodation.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.beezhub.student_accommodation.config.TransactionTemplateConfig;
import com.beezhub.student_accommodation.model.entity.AppUser;
import com.beezhub.student_accommodation.model.enums.UserRole;
import com.beezhub.student_accommodation.repository.AppUserRepository;
import com.beezhub.student_accommodation.service.document.DocumentRetentionJob;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.function.Consumer;
import java.util.stream.LongStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.support.PropertySourcesPlaceholderConfigurer;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * #584: student accounts with no sign-in for 5 years are deleted. {@code InactiveAccountQueryTest}
 * covers which accounts qualify; these cover the cutoff, the dry run, batching and failures.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class InactiveAccountRetentionJobTest {

    private static final LocalDateTime NOW = LocalDateTime.of(2031, 12, 1, 4, 0);
    private static final Clock FIXED = Clock.fixed(NOW.toInstant(ZoneOffset.UTC), ZoneOffset.UTC);

    @Mock private AppUserRepository appUserRepository;
    @Mock private AccountDeletionService accountDeletionService;

    private InactiveAccountRetentionJob job(boolean dryRun) {
        return new InactiveAccountRetentionJob(appUserRepository, accountDeletionService, directTemplate(),
                Period.ofYears(5), dryRun, FIXED);
    }

    /** Two constructors: without @Autowired Spring cannot pick one and the context fails to start. */
    @Test
    void springCanBuildTheBean_actingByDefault() {
        try (AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext()) {
            context.registerBean(PropertySourcesPlaceholderConfigurer.class);
            context.registerBean(AppUserRepository.class, () -> appUserRepository);
            context.registerBean(AccountDeletionService.class, () -> accountDeletionService);
            context.registerBean(TransactionTemplateConfig.REQUIRES_NEW, TransactionTemplate.class,
                    () -> new TransactionTemplate(mock(PlatformTransactionManager.class)));
            context.register(InactiveAccountRetentionJob.class);

            context.refresh();

            assertThat(context.getBean(InactiveAccountRetentionJob.class)).isNotNull();
        }
    }

    @Test
    void asksForStudentsInactiveForFiveYears_keepingLiveApplicationsAndHeldBeds() {
        when(appUserRepository.findInactiveIds(any(), any(), any(), any(), any())).thenReturn(List.of());

        job(false).deleteInactiveAccounts();

        verify(appUserRepository).findInactiveIds(eq(UserRole.STUDENT), eq(NOW.minusYears(5)),
                eq(DocumentRetentionJob.IN_USE_APPLICATION_STATUSES),
                eq(DocumentRetentionJob.HELD_ALLOCATION_STATUSES), any());
    }

    @Test
    void deletesEachInactiveAccountThroughTheDeleteAccountPath() {
        AppUser first = user(1L);
        AppUser second = user(2L);
        when(appUserRepository.findInactiveIds(any(), any(), any(), any(), any())).thenReturn(List.of(1L, 2L));
        when(appUserRepository.findById(1L)).thenReturn(Optional.of(first));
        when(appUserRepository.findById(2L)).thenReturn(Optional.of(second));

        int deleted = job(false).deleteInactiveAccounts();

        assertThat(deleted).isEqualTo(2);
        verify(accountDeletionService).delete(first);
        verify(accountDeletionService).delete(second);
    }

    @Test
    void dryRun_reportsAndDeletesNothing() {
        when(appUserRepository.findInactiveIds(any(), any(), any(), any(), any())).thenReturn(List.of(1L, 2L));

        int wouldDelete = job(true).deleteInactiveAccounts();

        assertThat(wouldDelete).isEqualTo(2);
        verify(accountDeletionService, never()).delete(any());
        verify(appUserRepository, times(1)).findInactiveIds(any(), any(), any(), any(), any());
    }

    @Test
    void oneFailure_doesNotStopTheOthers() {
        AppUser failing = user(1L);
        AppUser fine = user(2L);
        when(appUserRepository.findInactiveIds(any(), any(), any(), any(), any())).thenReturn(List.of(1L, 2L));
        when(appUserRepository.findById(1L)).thenReturn(Optional.of(failing));
        when(appUserRepository.findById(2L)).thenReturn(Optional.of(fine));
        doThrow(new IllegalStateException("constraint")).when(accountDeletionService).delete(failing);

        int deleted = job(false).deleteInactiveAccounts();

        assertThat(deleted).isEqualTo(1);
        verify(accountDeletionService).delete(fine);
    }

    @Test
    void aFullPage_isFollowedByAnotherRound() {
        List<Long> fullPage = LongStream.rangeClosed(1, InactiveAccountRetentionJob.BATCH_SIZE).boxed().toList();
        when(appUserRepository.findInactiveIds(any(), any(), any(), any(), any()))
                .thenReturn(fullPage).thenReturn(List.of(500L)).thenReturn(List.of());
        when(appUserRepository.findById(any())).thenAnswer(i -> Optional.of(user(i.getArgument(0))));

        int deleted = job(false).deleteInactiveAccounts();

        assertThat(deleted).isEqualTo(InactiveAccountRetentionJob.BATCH_SIZE + 1);
        verify(appUserRepository, times(2)).findInactiveIds(any(), any(), any(), any(), any());
    }

    /** A page where every delete fails would come back unchanged, so the run stops instead of spinning. */
    @Test
    void aRoundThatDeletesNothing_endsTheRun() {
        List<Long> fullPage = LongStream.rangeClosed(1, InactiveAccountRetentionJob.BATCH_SIZE).boxed().toList();
        when(appUserRepository.findInactiveIds(any(), any(), any(), any(), any())).thenReturn(fullPage);
        when(appUserRepository.findById(any())).thenAnswer(i -> Optional.of(user(i.getArgument(0))));
        doThrow(new IllegalStateException("database down")).when(accountDeletionService).delete(any());

        int deleted = job(false).deleteInactiveAccounts();

        assertThat(deleted).isZero();
        verify(appUserRepository, times(1)).findInactiveIds(any(), any(), any(), any(), any());
    }

    @Test
    void eachAccountIsDeletedInItsOwnTransaction() {
        TransactionTemplate template = mock(TransactionTemplate.class);
        when(template.execute(any())).thenReturn(List.of(1L, 2L));
        when(appUserRepository.findById(any())).thenAnswer(i -> Optional.of(user(i.getArgument(0))));
        InactiveAccountRetentionJob job = new InactiveAccountRetentionJob(appUserRepository,
                accountDeletionService, template, Period.ofYears(5), false, FIXED);

        job.deleteInactiveAccounts();

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Consumer<TransactionStatus>> perAccount = ArgumentCaptor.forClass(Consumer.class);
        verify(template, times(2)).executeWithoutResult(perAccount.capture());
    }

    private static AppUser user(Long id) {
        AppUser user = new AppUser();
        user.setId(id);
        user.setUserRole(UserRole.STUDENT);
        return user;
    }

    private static TransactionTemplate directTemplate() {
        return new TransactionTemplate() {
            @Override
            public <T> T execute(TransactionCallback<T> action) {
                return action.doInTransaction(new SimpleTransactionStatus());
            }

            @Override
            public void executeWithoutResult(Consumer<TransactionStatus> action) {
                action.accept(new SimpleTransactionStatus());
            }
        };
    }
}
