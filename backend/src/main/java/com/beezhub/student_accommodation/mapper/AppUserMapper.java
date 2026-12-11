package com.beezhub.student_accommodation.mapper;


import com.beezhub.student_accommodation.model.dto.CreateUserRequest;
import com.beezhub.student_accommodation.model.dto.SignupRequest;
import com.beezhub.student_accommodation.model.dto.UserData;
import com.beezhub.student_accommodation.model.entity.AppUser;
import com.beezhub.student_accommodation.model.enums.UserRole;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;


@Mapper(componentModel = "spring")
public interface AppUserMapper {
    // Public signup - always creates STUDENT accounts
    @Mapping(target = "id", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "userPassword", source = "password")
    @Mapping(target = "firstName", source = "signupRequest.firstName")
    @Mapping(target = "lastName", source = "signupRequest.lastName")
    @Mapping(target = "email", source = "signupRequest.email")
    @Mapping(target = "userRole", constant = "STUDENT")
    @Mapping(target = "emailVerified", constant = "false")
    @Mapping(target = "mustChangePassword", constant = "false")
    @Mapping(target = "lastLoginAt", ignore = true)
    @Mapping(target = "accountLockedUntil", ignore = true)
    @Mapping(target = "failedLoginAttempts", ignore = true)
    @Mapping(target = "privacyPolicyAcceptedAt", ignore = true)
    @Mapping(target = "privacyPolicyVersion", ignore = true)
    AppUser toEntity(SignupRequest signupRequest, String password);

    // Admin-created users: every role except STUDENT (UserManagementService.validateAdminCreatableRole).
    // The person gets a password someone else typed, so the first sign-in forces a change (#413).
    @Mapping(target = "id", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "userPassword", source = "password")
    @Mapping(target = "firstName", source = "request.firstName")
    @Mapping(target = "lastName", source = "request.lastName")
    @Mapping(target = "email", source = "request.email")
    @Mapping(target = "userRole", expression = "java(mapAdminRole(request.getUserRole()))")
    @Mapping(target = "emailVerified", constant = "true")
    @Mapping(target = "mustChangePassword", constant = "true")
    @Mapping(target = "lastLoginAt", ignore = true)
    @Mapping(target = "accountLockedUntil", ignore = true)
    @Mapping(target = "failedLoginAttempts", ignore = true)
    @Mapping(target = "privacyPolicyAcceptedAt", ignore = true)
    @Mapping(target = "privacyPolicyVersion", ignore = true)
    AppUser toEntityFromAdminRequest(CreateUserRequest request, String password);

    @Mapping(target = "accountLockedUntil", source = "accountLockedUntil")
    @Mapping(target = "failedLoginAttempts", source = "failedLoginAttempts")
    UserData toUserData(AppUser appUser);

    default UserRole mapRole(String role) {
        return UserRole.enumRoleOf(role);
    }

    // Students sign up themselves, and ADMIN is deprecated. UserManagementService refuses
    // BUILDING_STAFF before this is reached (#414).
    default UserRole mapAdminRole(String role) {
        UserRole userRole = UserRole.enumRoleOf(role);
        if (userRole == UserRole.STUDENT || userRole == UserRole.ADMIN) {
            throw new IllegalArgumentException("Students and the deprecated ADMIN role cannot be created through this endpoint");
        }
        return userRole;
    }
}
