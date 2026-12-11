package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.UserResponseDTO;
import com.tecnocampus.LS2.protube_back.model.dto.RequestDTO.UpdateUserRequestDTO;
import com.tecnocampus.LS2.protube_back.services.UserService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserControllerTest {

    @InjectMocks
    UserController userController;

    @Mock
    UserService userService;

    @Mock
    OidcUser principal;

    @Test
    void updateAndChangeDarkModeDelegateToService() {
        UUID id = UUID.randomUUID();
        var request = new UpdateUserRequestDTO("Name", "Last", "My channel");
        var response = new UserResponseDTO(id, "subject", "email", "Name", "Last", "My channel", 0, "picture", true);
        when(principal.getSubject()).thenReturn("subject");
        when(userService.update(id, request, "subject")).thenReturn(response);

        assertEquals(response, userController.updateUser(id, request, principal));
        userController.changeDarkMode(id, principal);

        verify(userService).changeDarkMode(id, "subject");
    }

    @Test
    void forwardsMissingPrincipalForServiceAuthorizationInsteadOfTrustingThePathId() {
        UUID id = UUID.randomUUID();
        var request = new UpdateUserRequestDTO("Name", null, null);
        userController.updateUser(id, request, null);
        userController.changeDarkMode(id, null);
        verify(userService).update(id, request, null);
        verify(userService).changeDarkMode(id, null);
    }
}
