package com.beezhub.student_accommodation.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.beezhub.student_accommodation.AbstractJpaTest;
import com.beezhub.student_accommodation.model.entity.AppUser;
import com.beezhub.student_accommodation.model.entity.Application;
import com.beezhub.student_accommodation.model.entity.Building;
import com.beezhub.student_accommodation.model.entity.Room;
import com.beezhub.student_accommodation.model.entity.RoomAllocation;
import com.beezhub.student_accommodation.model.entity.Student;
import com.beezhub.student_accommodation.model.entity.Tenant;
import com.beezhub.student_accommodation.model.enums.AllocationStatus;
import com.beezhub.student_accommodation.model.enums.ApplicationStatus;
import com.beezhub.student_accommodation.model.enums.UserRole;
import com.beezhub.student_accommodation.service.document.DocumentRetentionJob;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Date;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;

/**
 * #584: the privacy policy says a student account nobody has signed in to for 5 years is deleted.
 * These assert which accounts {@code findInactiveIds} returns, against a real PostgreSQL.
 */
class InactiveAccountQueryTest extends AbstractJpaTest {

    private static final LocalDateTime NOW = LocalDateTime.of(2031, 12, 1, 4, 0);
    private static final LocalDateTime CUTOFF = NOW.minusYears(5);
    private static final LocalDateTime LONG_AGO = CUTOFF.minusMonths(6);
    private static final LocalDateTime RECENTLY = CUTOFF.plusMonths(1);

    @Autowired private AppUserRepository appUserRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private RoomAllocationRepository roomAllocationRepository;
    @Autowired private TenantRepository tenantRepository;
    @Autowired private BuildingRepository buildingRepository;
    @Autowired private RoomRepository roomRepository;

    @PersistenceContext private EntityManager entityManager;

    private Long tenant;
    private int uniqueSuffix;

    @BeforeEach
    void setUp() {
        // Flyway is off here, so the tenant table is empty and PostgreSQL enforces the foreign key.
        Tenant company = new Tenant();
        company.setName("Company A");
        tenant = tenantRepository.saveAndFlush(company).getId();
    }

    @Test
    void aStudentWhoLastSignedInBeforeTheCutoffIsInactive() {
        AppUser user = student(LONG_AGO.minusYears(1), LONG_AGO);

        assertThat(inactive()).containsExactly(user.getId());
    }

    @Test
    void aStudentWhoSignedInSinceTheCutoffIsKept() {
        student(LONG_AGO, RECENTLY);

        assertThat(inactive()).isEmpty();
    }

    @Test
    void aStudentWhoNeverSignedInCountsFromCreation() {
        AppUser old = student(LONG_AGO, null);
        student(RECENTLY, null);

        assertThat(inactive()).containsExactly(old.getId());
    }

    @Test
    void anApplicationInProgressKeepsTheAccount() {
        AppUser user = student(LONG_AGO, LONG_AGO);
        applicationFor(user, ApplicationStatus.PENDING);

        assertThat(inactive()).isEmpty();
    }

    @Test
    void aClosedApplicationDoesNotKeepTheAccount() {
        AppUser user = student(LONG_AGO, LONG_AGO);
        applicationFor(user, ApplicationStatus.REJECTED);

        assertThat(inactive()).containsExactly(user.getId());
    }

    @Test
    void aHeldBedKeepsTheAccount() {
        AppUser user = student(LONG_AGO, LONG_AGO);
        allocationFor(user, AllocationStatus.ACTIVE);

        assertThat(inactive()).isEmpty();
    }

    @Test
    void aFinishedTenancyDoesNotKeepTheAccount() {
        AppUser user = student(LONG_AGO, LONG_AGO);
        allocationFor(user, AllocationStatus.COMPLETED);

        assertThat(inactive()).containsExactly(user.getId());
    }

    @Test
    void onlyTheRoleAskedForIsReturned() {
        AppUser admin = user(UserRole.PLATFORM_ADMIN, LONG_AGO, LONG_AGO);

        assertThat(inactive()).isEmpty();
        assertThat(appUserRepository.findInactiveIds(UserRole.PLATFORM_ADMIN, CUTOFF,
                DocumentRetentionJob.IN_USE_APPLICATION_STATUSES,
                DocumentRetentionJob.HELD_ALLOCATION_STATUSES, PageRequest.of(0, 10)))
                .containsExactly(admin.getId());
    }

    private List<Long> inactive() {
        entityManager.clear();
        return appUserRepository.findInactiveIds(UserRole.STUDENT, CUTOFF,
                DocumentRetentionJob.IN_USE_APPLICATION_STATUSES,
                DocumentRetentionJob.HELD_ALLOCATION_STATUSES, PageRequest.of(0, 10));
    }

    private AppUser student(LocalDateTime createdAt, LocalDateTime lastLoginAt) {
        AppUser user = user(UserRole.STUDENT, createdAt, lastLoginAt);
        Student student = new Student();
        student.setAppUser(user);
        student.setRegistrationDate(new Date());
        studentRepository.saveAndFlush(student);
        return user;
    }

    private AppUser user(UserRole role, LocalDateTime createdAt, LocalDateTime lastLoginAt) {
        AppUser user = new AppUser();
        user.setEmail("inactive-" + (++uniqueSuffix) + "@test.local");
        user.setUserPassword("not-a-real-password");
        user.setFirstName("Inactive");
        user.setLastName("Test");
        user.setUserRole(role);
        user.setLastLoginAt(lastLoginAt);
        user = appUserRepository.saveAndFlush(user);
        // @PrePersist stamps created_at with the wall clock, so the age under test is set in SQL.
        entityManager.createNativeQuery("UPDATE app_user SET created_at = :value WHERE id = :id")
                .setParameter("value", createdAt)
                .setParameter("id", user.getId())
                .executeUpdate();
        return user;
    }

    private Student studentOf(AppUser user) {
        return studentRepository.findByAppUser_Id(user.getId()).orElseThrow();
    }

    private void applicationFor(AppUser user, ApplicationStatus status) {
        applicationRepository.saveAndFlush(Application.builder()
                .applicationCode("APP-" + (++uniqueSuffix))
                .applicationDate(LocalDate.from(LONG_AGO))
                .status(status)
                .student(studentOf(user))
                .tenantId(tenant)
                .build());
    }

    private void allocationFor(AppUser user, AllocationStatus status) {
        Building building = new Building();
        building.setName("Inactive Test " + (++uniqueSuffix));
        building.setAddress("1 Test Street");
        building.setTenantId(tenant);
        building = buildingRepository.saveAndFlush(building);

        Room room = new Room();
        room.setBuilding(building);
        room.setRoomNumber("R" + uniqueSuffix);
        room.setCapacity(1);
        room.setCurrentOccupancy(0);
        room.setStatus("AVAILABLE");
        room.setTenantId(tenant);
        room = roomRepository.saveAndFlush(room);

        RoomAllocation allocation = new RoomAllocation();
        allocation.setRoom(room);
        allocation.setStudent(studentOf(user));
        allocation.setTenantId(tenant);
        allocation.setStatus(status);
        allocation.setAllocationDate(LONG_AGO);
        roomAllocationRepository.saveAndFlush(allocation);
    }
}
