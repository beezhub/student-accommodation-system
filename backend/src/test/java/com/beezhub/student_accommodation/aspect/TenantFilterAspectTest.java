package com.beezhub.student_accommodation.aspect;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.beezhub.student_accommodation.config.TenantFilterConfig;
import com.beezhub.student_accommodation.model.entity.TenantAware;
import com.beezhub.student_accommodation.service.tenant.TenantContext;
import jakarta.persistence.EntityManager;
import org.hibernate.Filter;
import org.hibernate.Session;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.slf4j.LoggerFactory;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.lang.reflect.Proxy;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * GH-124: the filter is only effective when enabled on the transactional session. Outside a
 * transaction the shared EntityManager proxy hands back a throwaway session, so the call silently
 * did nothing and the caller read every tenant's rows.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class TenantFilterAspectTest {

    private static final long TENANT = 7L;

    @Mock
    private EntityManager entityManager;
    @Mock
    private Session session;
    @Mock
    private Filter filter;

    private final TenantFilterAspect aspect = new TenantFilterAspect();

    private void givenEntityManager() {
        ReflectionTestUtils.setField(aspect, "entityManager", entityManager);
        when(entityManager.unwrap(Session.class)).thenReturn(session);
        when(session.enableFilter("tenantFilter")).thenReturn(filter);
        when(filter.setParameter("tenantId", TENANT)).thenReturn(filter);
    }

    @AfterEach
    void reset() {
        aspectLogger().detachAndStopAllAppenders();
        TenantContext.clear();
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    @Test
    void insideATransaction_filterIsEnabledForTheTenant() {
        givenEntityManager();
        TenantContext.setTenantId(TENANT);
        TransactionSynchronizationManager.setActualTransactionActive(true);

        aspect.enableTenantFilter();

        verify(session).enableFilter("tenantFilter");
        verify(filter).setParameter("tenantId", TENANT);
    }

    @Test
    void withoutATransaction_theThrowawaySessionIsNeverTouched() {
        ReflectionTestUtils.setField(aspect, "entityManager", entityManager);
        TenantContext.setTenantId(TENANT);
        TransactionSynchronizationManager.setActualTransactionActive(false);

        aspect.enableTenantFilter();

        // Enabling the filter here would look like it worked while filtering nothing.
        verifyNoInteractions(entityManager);
    }

    /**
     * A session can outlive a tenant switch: the batch job's after-commit refill runs every tenant
     * group in one session. WaitingListQueueIntegrationTest proves the outcome on a real database.
     */
    @Test
    void enableTenantFilter_filterAlreadyEnabled_movesItToTheTenantInContext() {
        givenEntityManager();
        when(session.getEnabledFilter("tenantFilter")).thenReturn(filter);
        TenantContext.setTenantId(TENANT);
        TransactionSynchronizationManager.setActualTransactionActive(true);

        aspect.enableTenantFilter();

        verify(filter).setParameter("tenantId", TENANT);
    }

    @Test
    void platformTenantAndNoTenant_areNotFiltered() {
        ReflectionTestUtils.setField(aspect, "entityManager", entityManager);
        TransactionSynchronizationManager.setActualTransactionActive(true);

        TenantContext.setTenantId(TenantContext.PLATFORM_TENANT_ID);
        aspect.enableTenantFilter();

        TenantContext.clear();
        aspect.enableTenantFilter();

        verifyNoInteractions(entityManager);
    }

    /** A controller or a facade has no transaction yet, which is normal (GH-594). */
    @Test
    void enableTenantFilter_noTransaction_logsNoWarning() {
        ListAppender<ILoggingEvent> logs = captureLogs();
        ReflectionTestUtils.setField(aspect, "entityManager", entityManager);
        TenantContext.setTenantId(TENANT);

        aspect.enableTenantFilter();

        assertThat(warnings(logs)).isEmpty();
    }

    /**
     * Through a real proxy, so the pointcut is checked too. The read runs in the repository's own
     * transaction, where the filter was never enabled, and sees every tenant's rows.
     */
    @Test
    void warnOnReadWithoutTransaction_tenantScopedReadNoTransaction_logsMethodAndCaller() {
        ListAppender<ILoggingEvent> logs = captureLogs();
        TenantContext.setTenantId(TENANT);

        advised(TenantRowRepository.class).findByName("x");

        assertThat(warnings(logs)).singleElement().asString()
                .contains("action=tenantFilterNotApplied")
                .contains("tenantId=" + TENANT)
                .contains("method=TenantRowRepository.findByName")
                .contains("caller=TenantFilterAspectTest."
                        + "warnOnReadWithoutTransaction_tenantScopedReadNoTransaction_logsMethodAndCaller");
    }

    @Test
    void warnOnReadWithoutTransaction_insideTransaction_logsNoWarning() {
        ListAppender<ILoggingEvent> logs = captureLogs();
        TenantContext.setTenantId(TENANT);
        TransactionSynchronizationManager.setActualTransactionActive(true);

        advised(TenantRowRepository.class).findByName("x");

        assertThat(warnings(logs)).isEmpty();
    }

    @Test
    void warnOnReadWithoutTransaction_platformOrNoTenant_logsNoWarning() {
        ListAppender<ILoggingEvent> logs = captureLogs();
        TenantRowRepository repository = advised(TenantRowRepository.class);

        repository.findByName("x");
        TenantContext.setTenantId(TenantContext.PLATFORM_TENANT_ID);
        repository.findByName("x");

        assertThat(warnings(logs)).isEmpty();
    }

    /** A count leaks other tenants' numbers just as a list leaks their rows. */
    @Test
    void warnOnReadWithoutTransaction_countNoTransaction_logsWarning() {
        ListAppender<ILoggingEvent> logs = captureLogs();
        TenantContext.setTenantId(TENANT);

        advised(TenantRowRepository.class).countByName("x");

        assertThat(warnings(logs)).singleElement().asString().contains("method=TenantRowRepository.countByName");
    }

    /**
     * A query that names its tenant, a write, or a read of one row (an admin looking up their own
     * account by email, a load by id) does not depend on the filter.
     */
    @Test
    void warnOnReadWithoutTransaction_readNotRelyingOnFilter_logsNoWarning() {
        ListAppender<ILoggingEvent> logs = captureLogs();
        TenantContext.setTenantId(TENANT);
        TenantRowRepository repository = advised(TenantRowRepository.class);

        repository.findByNameForTenant(TENANT, "x");
        repository.findByTenantIdAndName(TENANT, "x");
        repository.findById(1L);
        repository.existsById(1L);
        repository.findByEmail("admin@test.com");
        repository.findFirstByName("x");
        repository.save(new TenantRow());
        repository.deleteByName("x");

        assertThat(warnings(logs)).isEmpty();
    }

    @Test
    void warnOnReadWithoutTransaction_entityNotTenantAware_logsNoWarning() {
        ListAppender<ILoggingEvent> logs = captureLogs();
        TenantContext.setTenantId(TENANT);

        advised(PlatformRowRepository.class).findByName("x");

        assertThat(warnings(logs)).isEmpty();
    }

    /**
     * The two advices previously both defaulted to LOWEST_PRECEDENCE, leaving their order
     * undefined. This pins the relationship that makes the aspect run inside the transaction.
     */
    @Test
    void transactionAdviceIsOutermostAndTheAspectRunsInsideIt() {
        EnableTransactionManagement tx =
                TenantFilterConfig.class.getAnnotation(EnableTransactionManagement.class);
        Order aspectOrder = TenantFilterAspect.class.getAnnotation(Order.class);

        assertThat(tx).as("transaction management order must be pinned").isNotNull();
        assertThat(tx.order()).isEqualTo(Ordered.HIGHEST_PRECEDENCE);
        assertThat(aspectOrder).isNotNull();
        assertThat(aspectOrder.value())
                .as("the aspect must be less precedent than the transaction advisor, so it runs inside it")
                .isGreaterThan(tx.order());
    }

    /** A repository proxy like Spring Data's, advised by the aspect. */
    private <T> T advised(Class<T> repositoryType) {
        Object target = Proxy.newProxyInstance(repositoryType.getClassLoader(), new Class<?>[] {repositoryType},
                (proxy, method, args) -> {
                    Class<?> type = method.getReturnType();
                    if (type == long.class) {
                        return 0L;
                    }
                    if (type == boolean.class) {
                        return false;
                    }
                    return type == Optional.class ? Optional.empty() : null;
                });
        AspectJProxyFactory factory = new AspectJProxyFactory(target);
        factory.addAspect(aspect);
        return factory.getProxy();
    }

    private ListAppender<ILoggingEvent> captureLogs() {
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        aspectLogger().addAppender(appender);
        return appender;
    }

    private static Logger aspectLogger() {
        return (Logger) LoggerFactory.getLogger(TenantFilterAspect.class);
    }

    private static List<String> warnings(ListAppender<ILoggingEvent> appender) {
        return appender.list.stream()
                .filter(event -> event.getLevel() == Level.WARN)
                .map(ILoggingEvent::getFormattedMessage)
                .toList();
    }

    static class TenantRow implements TenantAware {
        private Long tenantId;

        @Override
        public void setTenantId(Long tenantId) {
            this.tenantId = tenantId;
        }

        @Override
        public Long getTenantId() {
            return tenantId;
        }
    }

    static class PlatformRow {
    }

    interface TenantRowRepository extends Repository<TenantRow, Long> {
        List<TenantRow> findByName(String name);

        List<TenantRow> findByNameForTenant(@Param("tenantId") Long tenant, @Param("name") String name);

        List<TenantRow> findByTenantIdAndName(Long tenantId, String name);

        Optional<TenantRow> findById(Long id);

        boolean existsById(Long id);

        Optional<TenantRow> findByEmail(String email);

        TenantRow findFirstByName(String name);

        long countByName(String name);

        TenantRow save(TenantRow row);

        void deleteByName(String name);
    }

    interface PlatformRowRepository extends Repository<PlatformRow, Long> {
        List<PlatformRow> findByName(String name);
    }
}
