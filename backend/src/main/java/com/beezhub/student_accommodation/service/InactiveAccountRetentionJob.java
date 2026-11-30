package com.beezhub.student_accommodation.service;

import com.beezhub.student_accommodation.config.TransactionTemplateConfig;
import com.beezhub.student_accommodation.model.enums.UserRole;
import com.beezhub.student_accommodation.repository.AppUserRepository;
import com.beezhub.student_accommodation.service.document.DocumentRetentionJob;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.Period;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Deletes student accounts nobody has signed in to for years, as the privacy policy says (#584).
 *
 * <p>"Inactive" is no sign-in since the cutoff, counting an account that never signed in from its
 * creation. A student with an application still in progress or a bed held anywhere is kept, by the
 * same statuses {@link DocumentRetentionJob} keeps their documents for. Only {@code STUDENT}
 * accounts: deleting admin and staff accounts automatically could remove the last platform admin.
 *
 * <p>Each account is deleted by {@link AccountDeletionService}, exactly as "Delete Account" deletes
 * it, in its own transaction, so one failure neither rolls back the others nor stops the run.
 *
 * <p>Unlike the document job this ships acting, not reporting: sign-ins are recorded from #584 and
 * accounts date from 2026, so nothing can qualify for years, and the policy already promises it.
 * {@code app.account-retention.dry-run=true} turns it into a report.
 */
@Service
@Slf4j
public class InactiveAccountRetentionJob {

    /** Accounts read per round. The query is re-run rather than offset, since deleted rows leave it. */
    static final int BATCH_SIZE = 100;

    /** Ceiling on rounds, so a run that stops making progress cannot spin for ever. */
    static final int MAX_BATCHES = 20;

    private final AppUserRepository appUserRepository;
    private final AccountDeletionService accountDeletionService;
    private final TransactionTemplate requiresNewTransactionTemplate;
    private final Period inactivePeriod;
    private final boolean dryRun;
    private final Clock clock;

    // Two constructors, so Spring needs to be told which one to use (as DocumentRetentionJob).
    @Autowired
    public InactiveAccountRetentionJob(
            AppUserRepository appUserRepository,
            AccountDeletionService accountDeletionService,
            @Qualifier(TransactionTemplateConfig.REQUIRES_NEW) TransactionTemplate requiresNewTransactionTemplate,
            @Value("${app.account-retention.inactive-years:5}") int inactiveYears,
            @Value("${app.account-retention.dry-run:false}") boolean dryRun) {
        // The cutoff is compared with stored timestamps, which carry the JVM's zone.
        this(appUserRepository, accountDeletionService, requiresNewTransactionTemplate,
                Period.ofYears(inactiveYears), dryRun, Clock.systemDefaultZone());
    }

    InactiveAccountRetentionJob(AppUserRepository appUserRepository,
                                AccountDeletionService accountDeletionService,
                                TransactionTemplate requiresNewTransactionTemplate,
                                Period inactivePeriod,
                                boolean dryRun,
                                Clock clock) {
        this.appUserRepository = appUserRepository;
        this.accountDeletionService = accountDeletionService;
        this.requiresNewTransactionTemplate = requiresNewTransactionTemplate;
        this.inactivePeriod = inactivePeriod;
        this.dryRun = dryRun;
        this.clock = clock;
    }

    /**
     * @return accounts deleted, or in dry-run mode the number that would have been (first batch)
     */
    public int deleteInactiveAccounts() {
        LocalDateTime cutoff = LocalDateTime.now(clock).minus(inactivePeriod);
        log.info("job=inactiveAccountRetention action=start inactive={} cutoff={} dryRun={}",
                inactivePeriod, cutoff, dryRun);

        int deleted = 0;
        for (int round = 0; round < MAX_BATCHES; round++) {
            List<Long> ids = findInactiveIds(cutoff);
            if (dryRun) {
                ids.forEach(id -> log.info("job=inactiveAccountRetention action=wouldDelete userId={}", id));
                log.warn("job=inactiveAccountRetention action=dryRun wouldDelete={}{}",
                        ids.size(), ids.size() == BATCH_SIZE ? "+" : "");
                return ids.size();
            }

            int deletedThisRound = 0;
            for (Long id : ids) {
                if (deleteOne(id)) {
                    deletedThisRound++;
                }
            }
            deleted += deletedThisRound;
            // A short page is the last one. A round that deleted nothing would only re-read the
            // same failing accounts, so it ends the run too; the next run retries them.
            if (ids.size() < BATCH_SIZE || deletedThisRound == 0) {
                log.info("job=inactiveAccountRetention action=complete deleted={}", deleted);
                return deleted;
            }
        }
        log.warn("job=inactiveAccountRetention action=batchLimitReached deleted={}", deleted);
        return deleted;
    }

    private List<Long> findInactiveIds(LocalDateTime cutoff) {
        List<Long> ids = requiresNewTransactionTemplate.execute(status -> appUserRepository.findInactiveIds(
                UserRole.STUDENT, cutoff,
                DocumentRetentionJob.IN_USE_APPLICATION_STATUSES,
                DocumentRetentionJob.HELD_ALLOCATION_STATUSES,
                PageRequest.of(0, BATCH_SIZE)));
        return ids == null ? List.of() : ids;
    }

    /** Ids only in the logs: the account's name and email are what is being deleted. */
    private boolean deleteOne(Long userId) {
        try {
            requiresNewTransactionTemplate.executeWithoutResult(status ->
                    appUserRepository.findById(userId).ifPresent(accountDeletionService::delete));
            log.info("job=inactiveAccountRetention action=deleted userId={}", userId);
            return true;
        } catch (RuntimeException e) {
            log.error("job=inactiveAccountRetention action=deleteFailed userId={}", userId, e);
            return false;
        }
    }
}
