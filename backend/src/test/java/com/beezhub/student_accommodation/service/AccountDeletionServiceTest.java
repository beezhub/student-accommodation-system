package com.beezhub.student_accommodation.service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.beezhub.student_accommodation.model.entity.AppUser;
import com.beezhub.student_accommodation.model.entity.Room;
import com.beezhub.student_accommodation.model.entity.RoomAllocation;
import com.beezhub.student_accommodation.model.entity.Student;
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
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * #584: "Delete Account" and the inactive-account job delete through this, so it must remove
 * everything stored against the account and leave the rooms' occupancy right.
 */
@ExtendWith(MockitoExtension.class)
class AccountDeletionServiceTest {

    @Mock private AppUserRepository userRepository;
    @Mock private StudentRepository studentRepository;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private DocumentRepository documentRepository;
    @Mock private RoomAllocationRepository roomAllocationRepository;
    @Mock private RoomOccupancyManager roomOccupancyManager;
    @Mock private WaitingListRepository waitingListRepository;
    @Mock private UserNotificationRepository userNotificationRepository;
    @Mock private ActivityLogRepository activityLogRepository;
    @Mock private PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock private EmailVerificationTokenRepository emailVerificationTokenRepository;

    @InjectMocks private AccountDeletionService service;

    @Test
    void delete_student_removesEverythingAndResyncsTheirRooms() {
        AppUser user = AppUser.builder().id(1L).build();
        Student student = new Student();
        student.setId(10L);
        Room room = new Room();
        room.setId(100L);
        RoomAllocation allocation = new RoomAllocation();
        allocation.setRoom(room);
        when(studentRepository.findByAppUser_Id(1L)).thenReturn(Optional.of(student));
        when(roomAllocationRepository.findByStudent_Id(10L)).thenReturn(List.of(allocation, allocation));

        service.delete(user);

        InOrder allocations = inOrder(roomAllocationRepository, roomOccupancyManager);
        allocations.verify(roomAllocationRepository).deleteByStudent(student);
        allocations.verify(roomAllocationRepository).flush();
        allocations.verify(roomOccupancyManager).syncOccupancy(room);
        verify(waitingListRepository).deleteByStudent(student);
        verify(applicationRepository).deleteByStudent(student);
        verify(documentRepository).deleteByStudent(student);
        verify(studentRepository).delete(student);
        verifyAccountRowsDeleted(user);
    }

    @Test
    void delete_accountWithNoStudentRecord_removesTheAccountRowsOnly() {
        AppUser user = AppUser.builder().id(2L).build();
        when(studentRepository.findByAppUser_Id(2L)).thenReturn(Optional.empty());

        service.delete(user);

        verify(roomAllocationRepository, never()).deleteByStudent(any());
        verify(applicationRepository, never()).deleteByStudent(any());
        verifyAccountRowsDeleted(user);
    }

    private void verifyAccountRowsDeleted(AppUser user) {
        verify(userNotificationRepository).deleteByUser(user);
        verify(activityLogRepository).deleteByUser(user);
        verify(passwordResetTokenRepository).deleteByUser(user);
        verify(emailVerificationTokenRepository).deleteByUser(user);
        verify(userRepository).delete(user);
    }
}
