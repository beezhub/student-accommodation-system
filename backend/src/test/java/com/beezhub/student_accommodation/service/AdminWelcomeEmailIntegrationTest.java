package com.beezhub.student_accommodation.service;

import com.beezhub.student_accommodation.AbstractIntegrationTest;
import com.beezhub.student_accommodation.model.dto.CreateUserRequest;
import com.beezhub.student_accommodation.model.entity.AppUser;
import com.beezhub.student_accommodation.model.entity.Tenant;
import com.beezhub.student_accommodation.model.enums.UserRole;
import com.beezhub.student_accommodation.repository.AppUserRepository;
import com.beezhub.student_accommodation.repository.TenantRepository;
import com.beezhub.student_accommodation.service.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * GH-419: an admin account added to a company, or created with one, is welcomed once that
 * commits, through the after-commit listener on the notification executor, and a rolled-back
 * assignment sends nothing.
 */
@DisplayName("Admin welcome email on assignment to a company (integration)")
class AdminWelcomeEmailIntegrationTest extends AbstractIntegrationTest {

    private static final LocalDateTime LOCKED_UNTIL_ASSIGNED = LocalDateTime.of(9999, 12, 31, 23, 59, 59);
    private static final String WELCOME_ROWS = "SELECT notification_status, template_data::text FROM notification "
            + "WHERE user_id = ? AND template_data->>'templateName' = 'admin-welcome'";

    @Autowired JdbcTemplate jdbc;
    @Autowired TransactionTemplate transactionTemplate;
    @Autowired TenantRepository tenantRepository;
    @Autowired AppUserRepository appUserRepository;
    @Autowired UnassignedAdminService unassignedAdminService;
    @Autowired UserManagementService userManagementService;

    private Tenant company;
    private AppUser admin;
    private Long createdAdminId;

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(TenantContext.PLATFORM_TENANT_ID);
        try {
            company = tenantRepository.save(Tenant.builder()
                    .name("Welcome Co " + System.nanoTime()).isActive(true).build());
            // As user management leaves a company admin created without a company (#413).
            admin = appUserRepository.save(AppUser.builder()
                    .email("welcome." + System.nanoTime() + "@test.com")
                    .firstName("Ada")
                    .lastName("Admin")
                    .userPassword("$2a$10$hashed")
                    .userRole(UserRole.TENANT_ADMIN)
                    .tenantId(TenantContext.PLATFORM_TENANT_ID)
                    .emailVerified(true)
                    .mustChangePassword(true)
                    .accountLockedUntil(LOCKED_UNTIL_ASSIGNED)
                    .build());
        } finally {
            TenantContext.clear();
        }
    }

    @AfterEach
    void tearDown() throws InterruptedException {
        // The welcome is written by an async listener after commit.
        Thread.sleep(1500);
        TenantContext.clear();
        for (Long userId : createdAdminId == null ? List.of(admin.getId()) : List.of(admin.getId(), createdAdminId)) {
            jdbc.update("DELETE FROM notification WHERE user_id = ?", userId);
            jdbc.update("DELETE FROM user_notifications WHERE user_id = ?", userId);
            jdbc.update("DELETE FROM app_user WHERE id = ?", userId);
        }
        jdbc.update("DELETE FROM activity_logs WHERE tenant_id = ?", company.getId());
        jdbc.update("DELETE FROM tenant WHERE id = ?", company.getId());
    }

    @Test
    @DisplayName("Adding an admin to a company sends one welcome after the commit")
    void assignTenant_committed_sendsOneWelcome() throws InterruptedException {
        unassignedAdminService.assignTenant(admin.getId(), company.getId());

        Map<String, Object> row = awaitSent();
        assertThat((String) row.get("template_data"))
                .contains(company.getName())
                .contains("/login")
                .doesNotContain("$2a$10$hashed");
        assertThat(jdbc.queryForList(WELCOME_ROWS, admin.getId())).hasSize(1);
    }

    @Test
    @DisplayName("A rolled-back assignment sends no welcome")
    void assignTenant_rolledBack_sendsNothing() throws InterruptedException {
        transactionTemplate.executeWithoutResult(tx -> {
            unassignedAdminService.assignTenant(admin.getId(), company.getId());
            tx.setRollbackOnly();
        });

        // Long enough for an after-commit listener to have run, had one been triggered.
        Thread.sleep(2000);
        assertThat(jdbc.queryForList(WELCOME_ROWS, admin.getId())).isEmpty();
        assertThat(jdbc.queryForObject("SELECT tenant_id FROM app_user WHERE id = ?", Long.class, admin.getId()))
                .isEqualTo(TenantContext.PLATFORM_TENANT_ID);
    }

    @Test
    @DisplayName("Creating a company admin with its company sends one welcome after the commit")
    void createUser_tenantAdminWithCompany_sendsOneWelcome() throws InterruptedException {
        CreateUserRequest request = new CreateUserRequest();
        request.setEmail("created." + System.nanoTime() + "@test.com");
        request.setPassword("Password123!");
        request.setFirstName("Cara");
        request.setLastName("Created");
        request.setUserRole("TENANT_ADMIN");
        request.setTenantId(company.getId());

        TenantContext.setTenantId(TenantContext.PLATFORM_TENANT_ID);
        try {
            userManagementService.createUser(request);
        } finally {
            TenantContext.clear();
        }
        createdAdminId = jdbc.queryForObject(
                "SELECT id FROM app_user WHERE email = ?", Long.class, request.getEmail());

        Map<String, Object> row = awaitSent(createdAdminId);
        assertThat((String) row.get("template_data")).contains(company.getName()).contains("/login");
        assertThat(jdbc.queryForList(WELCOME_ROWS, createdAdminId)).hasSize(1);
    }

    private Map<String, Object> awaitSent() throws InterruptedException {
        return awaitSent(admin.getId());
    }

    private Map<String, Object> awaitSent(Long userId) throws InterruptedException {
        for (int i = 0; i < 100; i++) {
            List<Map<String, Object>> rows = jdbc.queryForList(WELCOME_ROWS, userId);
            if (!rows.isEmpty() && "SENT".equals(rows.get(0).get("notification_status"))) {
                return rows.get(0);
            }
            Thread.sleep(100);
        }
        throw new AssertionError("no welcome sent for user " + userId);
    }
}
