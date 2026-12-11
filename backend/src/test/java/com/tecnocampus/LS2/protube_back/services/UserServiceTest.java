package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.User;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.UpdateUserRequestDTO;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.UserResponseDTO;
import com.tecnocampus.LS2.protube_back.persistance.UserRepository;
import com.tecnocampus.LS2.protube_back.persistance.ChannelSubscriptionRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    UserRepository userRepository;

    @Mock
    ChannelSubscriptionRepository subscriptions;

    @Test
    void getMeReturnsMappedUser() {
        UUID id = UUID.randomUUID();
        User user = new User("subject", "user@example.com", "Test", "User", "picture", false);
        user.setId(id);
        when(userRepository.findUserByGoogleSubject("subject")).thenReturn(user);

        UserResponseDTO response = new UserService(userRepository, subscriptions).getMe("subject");

        assertEquals(id, response.id());
        assertEquals("user@example.com", response.email());
        assertEquals("Test User", response.channelName());
        assertEquals(0, response.subscribers());
    }

    @Test
    void getMeRejectsMissingUser() {
        when(userRepository.findUserByGoogleSubject("missing")).thenReturn(null);
        assertThrows(NullPointerException.class,
                () -> new UserService(userRepository, subscriptions).getMe("missing"));
    }

    @Test
    void findOrCreateCreatesAndUpdatesUsers() {
        UserService service = new UserService(userRepository, subscriptions);

        service.findOrCreateFromGoogle("new", "new@example.com", "New", "User", "new-picture", false);
        verify(userRepository).save(org.mockito.ArgumentMatchers.any(User.class));
        var captured = org.mockito.ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captured.capture());
        assertEquals("New User", captured.getValue().getChannelName());
        assertEquals(0, captured.getValue().getSubscribers());

        User existing = new User("subject", "old@example.com", "Old", "Name", "old-picture", false);
        existing.setChannelName("Custom channel");
        existing.setSubscribers(42);
        when(userRepository.findUserByGoogleSubject("subject")).thenReturn(existing);
        service.findOrCreateFromGoogle("subject", "new@example.com", "New", "Name", "picture", true);

        assertEquals("new@example.com", existing.getEmail());
        assertEquals("Custom channel", existing.getChannelName());
        assertEquals(42, existing.getSubscribers());
        assertEquals("Old", existing.getName());
        verify(userRepository).save(existing);
    }

    @Test
    void updateAndDarkModeUpdateExistingUsers() {
        UUID id = UUID.randomUUID();
        User user = new User("subject", "old@example.com", "Old", "Name", "picture", false);
        when(userRepository.findById(id)).thenReturn(Optional.of(user));
        UserService service = new UserService(userRepository, subscriptions);

        var updated = service.update(id, new UpdateUserRequestDTO("New", "Lastname", "My channel"), "subject");
        assertEquals("My channel", updated.channelName());
        assertEquals(0, updated.subscribers());
        service.changeDarkMode(id, "subject");

        assertEquals("New", user.getName());
        assertEquals("Lastname", user.getLastname());
        assertEquals(true, user.isDark_mode());
        verify(userRepository, times(2)).save(user);
    }

    @Test
    void updateAndDarkModeRejectMissingUsers() {
        UUID id = UUID.randomUUID();
        when(userRepository.findById(id)).thenReturn(Optional.empty());
        UserService service = new UserService(userRepository, subscriptions);

        var updateError = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.update(id, new UpdateUserRequestDTO(null, null, null), "subject"));
        var themeError = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.changeDarkMode(id, "subject"));
        assertEquals(404, updateError.getStatusCode().value());
        assertEquals(404, themeError.getStatusCode().value());
    }

    @Test
    void rejectsOtherOwnersBeforeMutatingOrSavingUserData() {
        UUID id = UUID.randomUUID();
        var user = new User("owner", "owner@example.com", "Original", "Surname", "picture", false);
        when(userRepository.findById(id)).thenReturn(Optional.of(user));
        var service = new UserService(userRepository, subscriptions);
        var updateError = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.update(id, new UpdateUserRequestDTO("Changed", "Changed", "Changed"), "other"));
        var themeError = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.changeDarkMode(id, "other"));
        assertEquals(403, updateError.getStatusCode().value());
        assertEquals(403, themeError.getStatusCode().value());
        assertEquals("Original", user.getName());
        assertEquals("Surname", user.getLastname());
        assertEquals("Original Surname", user.getChannelName());
        assertEquals(false, user.isDark_mode());
        org.mockito.Mockito.verify(userRepository, org.mockito.Mockito.never())
                .save(org.mockito.ArgumentMatchers.any(User.class));
    }

    @Test
    void rejectsMissingIdentityBeforeLookingUpTheUser() {
        var service = new UserService(userRepository, subscriptions);
        for (String subject : new String[]{null, "", " "}) {
            var updateError = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> service.update(UUID.randomUUID(), new UpdateUserRequestDTO(null, null, null), subject));
            var themeError = assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> service.changeDarkMode(UUID.randomUUID(), subject));
            assertEquals(401, updateError.getStatusCode().value());
            assertEquals(401, themeError.getStatusCode().value());
        }
        org.mockito.Mockito.verifyNoInteractions(userRepository);
    }

}
