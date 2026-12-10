package com.beezhub.student_accommodation.model.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class CreateUserRequest {
    @NotBlank(message = "First name is required")
    private String firstName;

    @NotBlank(message = "Last name is required")
    private String lastName;

    @NotBlank(message = "Email is required")
    @Email(message = "Invalid email format")
    private String email;

    @NotBlank(message = "Password is required")
    @com.beezhub.student_accommodation.validation.StrongPassword
    private String password;

    @NotBlank(message = "Role is required")
    private String userRole; // PLATFORM_ADMIN, PLATFORM_STAFF or TENANT_ADMIN (UserManagementService)

    private Long tenantId; // Optional tenant assignment
}
