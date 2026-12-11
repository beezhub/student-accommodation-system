package com.beezhub.student_accommodation.aspect;

import com.beezhub.student_accommodation.model.entity.TenantAware;
import com.beezhub.student_accommodation.service.tenant.TenantContext;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.JoinPoint;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Before;
import org.aspectj.lang.reflect.MethodSignature;
import org.hibernate.Session;
import org.springframework.core.Ordered;
import org.springframework.core.ResolvableType;
import org.springframework.core.annotation.Order;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.ClassUtils;

import java.lang.reflect.Method;
import java.lang.reflect.Parameter;
import java.util.Optional;
import java.util.Set;

/**
 * AOP aspect that enables the Hibernate {@code tenantFilter} at the start of every
 * {@code @Transactional} method execution.
 *
 * <p>This replaces the {@link com.beezhub.student_accommodation.config.TenantFilterConfig}
 * interceptor-based approach, which does not work when OSIV is disabled
 * ({@code spring.jpa.open-in-view=false}).  Without OSIV the interceptor's
 * {@code EntityManager} is a short-lived, throwaway instance, not the same session
 * used by Spring Data JPA repository calls inside service methods.
 *
 * <p>By running at {@link Ordered#LOWEST_PRECEDENCE} this advice executes <em>inside</em>
 * Spring's {@code @Transactional} proxy, where the thread-bound {@code EntityManager}
 * already points to the active transactional session.  Enabling the filter here therefore
 * applies it to every query executed within that transaction.
 *
 * <p>The filter is intentionally skipped when:
 * <ul>
 *   <li>{@link TenantContext#getTenantId()} is {@code null}: public / unauthenticated requests.</li>
 *   <li>The tenant ID equals {@link TenantContext#PLATFORM_TENANT_ID} ({@code 0}): student
 *       (platform-level) users whose data access is scoped by ownership, not by tenant.</li>
 * </ul>
 *
 * <p>A repository read with a tenant in context and no transaction runs in the repository's own
 * transaction, where the filter was never enabled, so it sees every tenant's rows. Such a read of
 * many rows or of a count, and nothing else, logs {@code action=tenantFilterNotApplied} (GH-594). A controller, or a facade
 * that passes the call on to a {@code @Transactional} service, has no transaction yet, which is
 * normal, so neither is warned about.
 */
@Slf4j
@Aspect
@Component
@Order(Ordered.LOWEST_PRECEDENCE)
public class TenantFilterAspect {

    private static final String TENANT_FILTER_NAME = "tenantFilter";
    private static final String TENANT_ID_PARAM    = "tenantId";
    private static final String BASE_PACKAGE       = "com.beezhub.student_accommodation.";

    /** Loads by key: the filter never applies to them, TenantOwnershipGuard checks them instead. */
    private static final Set<String> LOADS_BY_KEY =
            Set.of("findById", "getReferenceById", "getById", "getOne", "existsById");

    @PersistenceContext
    private EntityManager entityManager;

    @Before("@annotation(org.springframework.transaction.annotation.Transactional) || " +
            "@within(org.springframework.transaction.annotation.Transactional)  || " +
            "@annotation(jakarta.transaction.Transactional)                     || " +
            "@within(jakarta.transaction.Transactional)                         || " +
            "execution(* com.beezhub.student_accommodation.service..*(..))      || " +
            "execution(* com.beezhub.student_accommodation.controller..*(..))")
    public void enableTenantFilter() {
        Long tenantId = TenantContext.getTenantId();
        if (tenantId == null || TenantContext.PLATFORM_TENANT_ID.equals(tenantId)) {
            return;
        }

        // Without an active transaction the shared EntityManager proxy hands back a throwaway
        // session, so enabling the filter on it would do nothing (GH-124). That is normal on a
        // controller or a facade. A read that really runs without one is reported by
        // warnOnReadWithoutTransaction (GH-594).
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            return;
        }

        try {
            // Set on every call, not only when the filter is off. The batch job changes tenant per
            // group, and in an after-commit refill all groups share one session, so a filter left on
            // the first tenant offered that tenant's rooms to the next tenant's students.
            Session session = entityManager.unwrap(Session.class);
            session.enableFilter(TENANT_FILTER_NAME).setParameter(TENANT_ID_PARAM, tenantId);
            log.debug("Tenant filter enabled via AOP: tenantId={}", tenantId);
        } catch (Exception e) {
            log.warn("Could not enable tenant filter: {}", e.getMessage());
        }
    }

    /**
     * Warns when a tenant-scoped repository read starts with a tenant in context and no transaction.
     * Spring Data keeps its own transaction advice inside the repository proxy, so this check sees
     * the caller's state. See {@link #reliesOnFilter} for the reads it covers.
     */
    @Before("target(org.springframework.data.repository.Repository)")
    public void warnOnReadWithoutTransaction(JoinPoint joinPoint) {
        Long tenantId = TenantContext.getTenantId();
        if (tenantId == null || TenantContext.PLATFORM_TENANT_ID.equals(tenantId)
                || TransactionSynchronizationManager.isActualTransactionActive()) {
            return;
        }
        Method method = ((MethodSignature) joinPoint.getSignature()).getMethod();
        Class<?> repository = repositoryInterface(joinPoint.getTarget());
        Class<?> domainType = repository == null ? null : domainType(repository);
        if (domainType == null || !TenantAware.class.isAssignableFrom(domainType)
                || !reliesOnFilter(method, domainType)) {
            return;
        }
        log.warn("action=tenantFilterNotApplied reason=noActiveTransaction tenantId={} method={}.{} caller={}",
                tenantId, repository.getSimpleName(), method.getName(), caller());
    }

    private static Class<?> repositoryInterface(Object target) {
        if (target == null) {
            return null;
        }
        for (Class<?> type : ClassUtils.getAllInterfacesForClassAsSet(target.getClass())) {
            if (Repository.class.isAssignableFrom(type) && type.getName().startsWith(BASE_PACKAGE)) {
                return type;
            }
        }
        return null;
    }

    private static Class<?> domainType(Class<?> repository) {
        return ResolvableType.forClass(repository).as(Repository.class).resolveGeneric(0);
    }

    /**
     * Whether only the tenant filter keeps this read inside the tenant. Writes do not read through
     * it. A read of one row, by id or by a unique value such as an admin's own email, is checked by
     * the ownership guards instead, as {@code findById} is never filtered. That leaves reads of
     * many rows and aggregates (lists, pages, counts), unless the query names its tenant.
     */
    private static boolean reliesOnFilter(Method method, Class<?> domainType) {
        String name = method.getName();
        if (LOADS_BY_KEY.contains(name) || name.startsWith("save") || name.startsWith("delete")
                || name.startsWith("flush") || method.isAnnotationPresent(Modifying.class)) {
            return false;
        }
        Class<?> returnType = method.getReturnType();
        if (returnType == Optional.class || (returnType != Object.class && domainType.isAssignableFrom(returnType))) {
            return false;
        }
        for (Parameter parameter : method.getParameters()) {
            Param param = parameter.getAnnotation(Param.class);
            if (TENANT_ID_PARAM.equals(parameter.getName())
                    || (param != null && TENANT_ID_PARAM.equals(param.value()))) {
                return false;
            }
        }
        return true;
    }

    /**
     * The application method that made the read, so the warning leads to the code to change. Skips
     * this aspect and proxy classes (CGLIB {@code $$}, JDK {@code $Proxy}).
     */
    private static String caller() {
        String aspect = TenantFilterAspect.class.getName();
        return StackWalker.getInstance().walk(frames -> frames
                .map(frame -> new String[] {frame.getClassName(), frame.getMethodName()})
                .filter(frame -> frame[0].startsWith(BASE_PACKAGE) && !frame[0].equals(aspect))
                .filter(frame -> !frame[0].contains("$$") && !frame[0].contains(".$Proxy"))
                .findFirst()
                .map(frame -> frame[0].substring(frame[0].lastIndexOf('.') + 1) + "." + frame[1])
                .orElse("unknown"));
    }
}
