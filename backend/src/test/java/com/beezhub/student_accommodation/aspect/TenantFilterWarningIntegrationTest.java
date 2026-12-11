package com.beezhub.student_accommodation.aspect;

import com.beezhub.student_accommodation.AbstractIntegrationTest;
import com.beezhub.student_accommodation.model.entity.AppUser;
import com.beezhub.student_accommodation.model.entity.Tenant;
import com.beezhub.student_accommodation.model.enums.UserRole;
import com.beezhub.student_accommodation.repository.AppUserRepository;
import com.beezhub.student_accommodation.repository.BuildingRepository;
import com.beezhub.student_accommodation.repository.TenantRepository;
import com.beezhub.student_accommodation.security.jwt.JwtUtil;
import com.beezhub.student_accommodation.security.user.AppUserDetails;
import com.beezhub.student_accommodation.service.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * GH-594: {@code action=tenantFilterNotApplied} fired on every tenant admin request, from the
 * controller, before the service opened its transaction. It now fires only for a tenant-scoped
 * repository read without a transaction, on the real Spring Data proxies.
 */
@ExtendWith(OutputCaptureExtension.class)
class TenantFilterWarningIntegrationTest extends AbstractIntegrationTest {

    private static final String WARNING = "action=tenantFilterNotApplied";

    @Autowired TestRestTemplate rest;
    @Autowired AppUserRepository appUserRepository;
    @Autowired TenantRepository tenantRepository;
    @Autowired BuildingRepository buildingRepository;
    @Autowired JwtUtil jwtUtil;

    private Tenant tenant;
    private AppUser tenantAdmin;

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(TenantContext.PLATFORM_TENANT_ID);
        tenant = tenantRepository.save(Tenant.builder()
                .name("Filter Warning " + System.nanoTime())
                .isActive(true)
                .build());
        tenantAdmin = appUserRepository.save(AppUser.builder()
                .email("filter.warning." + System.nanoTime() + "@test.com")
                .firstName("Tenant")
                .lastName("Admin")
                .userPassword("$2a$10$hashed")
                .userRole(UserRole.TENANT_ADMIN)
                .tenantId(tenant.getId())
                .emailVerified(true)
                .mustChangePassword(false)
                .build());
        TenantContext.clear();
    }

    @AfterEach
    void tearDown() {
        TenantContext.setTenantId(TenantContext.PLATFORM_TENANT_ID);
        appUserRepository.deleteById(tenantAdmin.getId());
        tenantRepository.deleteById(tenant.getId());
        TenantContext.clear();
    }

    @Test
    void tenantAdminRequest_readsInsideTransaction_logsNoWarning(CapturedOutput output) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwtUtil.generateToken(new AppUserDetails(
                tenantAdmin.getEmail(), "", UserRole.TENANT_ADMIN.name(), tenant.getId())));

        for (String path : new String[] {"/api/building", "/api/admin/applications", "/api/room-allocation"}) {
            ResponseEntity<String> response =
                    rest.exchange(path, HttpMethod.GET, new HttpEntity<>(headers), String.class);
            assertThat(response.getStatusCode()).as(path).isEqualTo(HttpStatus.OK);
        }

        assertThat(output).doesNotContain(WARNING);
    }

    @Test
    void repositoryRead_tenantInContextWithoutTransaction_logsWarningWithMethod(CapturedOutput output) {
        TenantContext.setTenantId(tenant.getId());
        try {
            buildingRepository.findAll();
        } finally {
            TenantContext.clear();
        }

        assertThat(output)
                .contains(WARNING)
                .contains("method=BuildingRepository.findAll")
                .contains("caller=TenantFilterWarningIntegrationTest."
                        + "repositoryRead_tenantInContextWithoutTransaction_logsWarningWithMethod");
    }
}
