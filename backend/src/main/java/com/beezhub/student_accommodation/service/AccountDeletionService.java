package com.beezhub.student_accommodation.service;

import com.beezhub.student_accommodation.model.entity.AppUser;
import com.beezhub.student_accommodation.model.entity.Room;
import com.beezhub.student_accommodation.model.entity.RoomAllocation;
import com.beezhub.student_accommodation.repository.ActivityLogRepository;
import com.beezhub.student_accommodation.repository.AppUserRepository;
import com.beezhub.student_accommodation.repository.ApplicationRepository;
import com.beezhub.student_accommodation.repository.DocumentRepository;
import com.beezhub.student_accommodation.repository.EmailVerificationTokenRepository;
import com.beezhub.student_accommodation.repository.PasswordResetTokenRepository;
import com.beezhub.student_accommodation.repository.RoomAllocationRepository;
import com.beezhub.student_accommodation.repository.StudentRepository;
import com.beezhub.student_accommodation.repository.UserNotificationRepository;
import com.beezhub.student_accommodation.repository.WaitingListRepository;
import com.beezhub.student_accommodation.service.allocation.RoomOccupancyManager;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Deletes an account and everything stored against it.
 *
 * <p>Two callers: a student's own "Delete Account" ({@code AuthService.deleteAccount}), which first
 * checks their password, and {@code InactiveAccountRetentionJob}, which deletes student accounts
 * nobody has signed in to for years (#584). Both must delete the same things, so the steps live here
 * once. Uploaded files are not touched directly: removing the document rows leaves the objects for
 * {@code OrphanFileCleanupJob}.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AccountDeletionService {

    private final AppUserRepository userRepository;
    private final StudentRepository studentRepository;
    private final ApplicationRepository applicationRepository;
    private final DocumentRepository documentRepository;
    private final RoomAllocationRepository roomAllocationRepository;
    private final RoomOccupancyManager roomOccupancyManager;
    private final WaitingListRepository waitingListRepository;
    private final UserNotificationRepository userNotificationRepository;
    private final ActivityLogRepository activityLogRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final EmailVerificationTokenRepository emailVerificationTokenRepository;

    /** Deletes the account and its data; joins the caller's transaction. */
    @Transactional
    public void delete(AppUser user) {
        studentRepository.findByAppUser_Id(user.getId()).ifPresent(student -> {
            log.info("action=deleteStudentData studentId={}", student.getId());

            // The rooms they occupied have to be recomputed afterwards: this is a hard delete of
            // OFFERED, ACCEPTED and ACTIVE rows, and without a sync the room keeps the departed
            // student in its occupancy for ever. A capacity-one room lands on FULL, which the
            // scoring strategies exclude, so it can never receive another allocation and nothing
            // later triggers a recount (GH-136).
            List<Room> affectedRooms = roomAllocationRepository.findByStudent_Id(student.getId()).stream()
                    .map(RoomAllocation::getRoom)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toMap(Room::getId, room -> room, (a, b) -> a))
                    .values().stream().toList();

            roomAllocationRepository.deleteByStudent(student);
            roomAllocationRepository.flush();
            affectedRooms.forEach(roomOccupancyManager::syncOccupancy);

            waitingListRepository.deleteByStudent(student);
            applicationRepository.deleteByStudent(student);
            documentRepository.deleteByStudent(student);
            studentRepository.delete(student);
        });

        userNotificationRepository.deleteByUser(user);
        activityLogRepository.deleteByUser(user);
        passwordResetTokenRepository.deleteByUser(user);
        emailVerificationTokenRepository.deleteByUser(user);
        userRepository.delete(user);

        log.info("action=accountDeleted userId={}", user.getId());
    }
}
