package com.beezhub.student_accommodation.repository;

import com.beezhub.student_accommodation.model.entity.AppUser;
import com.beezhub.student_accommodation.model.enums.UserRole;
import com.beezhub.student_accommodation.model.enums.AllocationStatus;
import com.beezhub.student_accommodation.model.enums.ApplicationStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;

import java.util.List;
import java.util.Optional;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    /**
     * Ids of accounts in {@code role} with no sign-in since {@code cutoff}, oldest id first (#584).
     * An account that has never signed in counts from its creation. Kept back: anyone with an
     * application still in progress or a bed held, anywhere.
     *
     * <p>No tenant scoping: it runs on a scheduler thread, where no tenant is in context and the
     * filter is off, and the exclusions must see every company's rows.
     */
    @Query("""
            SELECT u.id FROM AppUser u
            WHERE u.userRole = :role
              AND COALESCE(u.lastLoginAt, u.createdAt) < :cutoff
              AND NOT EXISTS (
                    SELECT 1 FROM Application live
                    WHERE live.student.appUser.id = u.id AND live.status IN :inUseStatuses)
              AND NOT EXISTS (
                    SELECT 1 FROM RoomAllocation held
                    WHERE held.student.appUser.id = u.id AND held.status IN :heldStatuses)
            ORDER BY u.id
            """)
    List<Long> findInactiveIds(
            @Param("role") UserRole role,
            @Param("cutoff") LocalDateTime cutoff,
            @Param("inUseStatuses") Collection<ApplicationStatus> inUseStatuses,
            @Param("heldStatuses") Collection<AllocationStatus> heldStatuses,
            Pageable pageable);
    Optional<AppUser> findByEmail(String email);

    List<AppUser> findByUserRole(UserRole role);

    /** Paged variant; the admin user list is unbounded otherwise (GH-157). */
    org.springframework.data.domain.Page<AppUser> findByUserRole(
            UserRole role, org.springframework.data.domain.Pageable pageable);

    long countByUserRole(UserRole role);

    List<AppUser> findByTenantIdAndUserRole(Long tenantId, UserRole role);

    /**
     * Admin accounts sitting on a given tenant with any of the listed roles.
     *
     * <p>Used to find accounts stranded on the platform tenant: tenant 0 disables the Hibernate
     * tenant filter, so a TENANT_ADMIN or BUILDING_STAFF stamped 0 reads every company's data
     * (GH-212).
     */
    List<AppUser> findByTenantIdAndUserRoleIn(Long tenantId, java.util.Collection<UserRole> roles);

    boolean existsByEmail(String email);
}
