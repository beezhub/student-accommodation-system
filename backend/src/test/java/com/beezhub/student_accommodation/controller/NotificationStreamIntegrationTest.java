package com.beezhub.student_accommodation.controller;

import com.beezhub.student_accommodation.AbstractIntegrationTest;
import com.beezhub.student_accommodation.model.entity.AppUser;
import com.beezhub.student_accommodation.model.enums.UserRole;
import com.beezhub.student_accommodation.repository.AppUserRepository;
import com.beezhub.student_accommodation.security.jwt.JwtUtil;
import com.beezhub.student_accommodation.security.user.AppUserDetails;
import com.beezhub.student_accommodation.service.notification.SseService;
import com.beezhub.student_accommodation.service.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Ending a stream makes Tomcat dispatch the request through the security filters a second time,
 * without the login. That was refused after the response had started, so every stream logged errors
 * and counted as a 500 (GH-587). Only a real server makes that second dispatch, not MockMvc.
 */
@ExtendWith(OutputCaptureExtension.class)
class NotificationStreamIntegrationTest extends AbstractIntegrationTest {

    @LocalServerPort int port;
    @Autowired AppUserRepository appUserRepository;
    @Autowired JwtUtil jwtUtil;
    @Autowired SseService sseService;

    private final HttpClient client = HttpClient.newHttpClient();
    private AppUser student;

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(TenantContext.PLATFORM_TENANT_ID);
        student = appUserRepository.save(AppUser.builder()
                .email("stream." + System.nanoTime() + "@test.com")
                .firstName("Stream")
                .lastName("Student")
                .userPassword("$2a$10$hashed")
                .userRole(UserRole.STUDENT)
                .tenantId(TenantContext.PLATFORM_TENANT_ID)
                .emailVerified(true)
                .mustChangePassword(false)
                .build());
        TenantContext.clear();
    }

    @AfterEach
    void tearDown() {
        TenantContext.setTenantId(TenantContext.PLATFORM_TENANT_ID);
        appUserRepository.deleteById(student.getId());
        TenantContext.clear();
    }

    private HttpRequest.Builder streamRequest() {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/notifications/stream"))
                .timeout(Duration.ofSeconds(30));
    }

    @Test
    void subscribe_streamCompletes_endsWithoutAccessDenied(CapturedOutput output) throws Exception {
        String token = jwtUtil.generateToken(new AppUserDetails(
                student.getEmail(), "", UserRole.STUDENT.name(), TenantContext.PLATFORM_TENANT_ID));

        HttpResponse<InputStream> response = client.send(
                streamRequest().header("Authorization", "Bearer " + token).build(),
                HttpResponse.BodyHandlers.ofInputStream());
        assertThat(response.statusCode()).isEqualTo(200);

        try (BufferedReader body = new BufferedReader(
                new InputStreamReader(response.body(), StandardCharsets.UTF_8))) {
            assertThat(body.readLine()).isEqualTo("event:connected");

            emitter().complete();

            // Reads to the end of the response, which the server sends after the second dispatch.
            assertThat(body.lines()).contains("data:connected");
        }
        assertThat(output).doesNotContain("AuthorizationDeniedException");
    }

    @Test
    void subscribe_withoutToken_isRefused() throws Exception {
        HttpResponse<String> response = client.send(
                streamRequest().build(), HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isIn(401, 403);
    }

    private SseEmitter emitter() {
        @SuppressWarnings("unchecked")
        Map<Long, SseEmitter> emitters =
                (Map<Long, SseEmitter>) ReflectionTestUtils.getField(sseService, "emitters");
        assertThat(emitters).containsKey(student.getId());
        return emitters.get(student.getId());
    }
}
