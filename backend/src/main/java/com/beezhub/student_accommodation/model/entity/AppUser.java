package com.beezhub.student_accommodation.model.entity;

import com.beezhub.student_accommodation.model.enums.UserRole;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "app_user")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@org.hibernate.annotations.Filter(name = "tenantFilter", condition = "tenant_id = :tenantId")
@EntityListeners(com.beezhub.student_accommodation.model.listener.TenantListener.class)
public class AppUser implements TenantAware {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false, name = "user_password")
    private String userPassword;

    @Column(nullable = false, name = "user_role")
    @Enumerated(EnumType.STRING)
    private UserRole userRole;

    @Column(nullable = false, name = "first_name")
    private String firstName;

    @Column(nullable = false, name = "last_name")
    private String lastName;

    @Column(nullable = false, name = "email_verified")
    @Builder.Default
    private Boolean emailVerified = false;

    @Column(nullable = false, name = "must_change_password")
    @Builder.Default
    private Boolean mustChangePassword = false;

    @Column(nullable = false, name = "is_anonymized")
    @Builder.Default
    private Boolean isAnonymized = false;

    @Column(name = "account_locked_until")
    private LocalDateTime accountLockedUntil;

    /** Last successful sign-in; null if none since it was first recorded (#584). */
    @Column(name = "last_login_at")
    private LocalDateTime lastLoginAt;

    @Column(name = "failed_login_attempts")
    @Builder.Default
    private Integer failedLoginAttempts = 0;

    @Column(nullable = false, updatable = false, name = "created_at")
    private LocalDateTime createdAt;

    @Column(nullable = false, name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "tenant_id")
    private Long tenantId;

    /** When the privacy policy was accepted at signup; null for older and admin-created accounts (#559). */
    @Column(name = "privacy_policy_accepted_at")
    private LocalDateTime privacyPolicyAcceptedAt;

    /** Which policy was accepted: {@code PrivacyPolicy.VERSION} at the time (#559). */
    @Column(name = "privacy_policy_version", length = 20)
    private String privacyPolicyVersion;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
        this.updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }


}
