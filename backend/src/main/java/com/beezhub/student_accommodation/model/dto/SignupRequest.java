package com.beezhub.student_accommodation.model.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class SignupRequest {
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

    /** The signup form's privacy policy tick. Required: an account cannot exist without it (#559). */
    @AssertTrue(message = "You must accept the Privacy Policy")
    private boolean acceptedPrivacyPolicy;
}
