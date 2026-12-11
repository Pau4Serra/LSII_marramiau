package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.User;
import com.tecnocampus.LS2.protube_back.model.Video;
import com.tecnocampus.LS2.protube_back.model.VideoStatus;
import com.tecnocampus.LS2.protube_back.persistance.UserRepository;
import com.tecnocampus.LS2.protube_back.persistance.VideoRepository;
import com.tecnocampus.LS2.protube_back.services.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "pro_tube.media.mode=oci",
        "pro_tube.media.base-url=https://media.example.test"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Transactional
class UserChannelIntegrationTest {
    @MockBean ClientRegistrationRepository registrations;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired VideoRepository videos;
    @Autowired UserService service;

    @Test
    void returnsChannelAndSubscribersInPrivateAndPublicProfilesWithoutLeakingPersonalData() throws Exception {
        var user = user();
        mvc.perform(get("/api/users/me").session(session(user)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Personal"))
                .andExpect(jsonPath("$.lastname").value("Name"))
                .andExpect(jsonPath("$.channelName").value("Public channel"))
                .andExpect(jsonPath("$.subscribers").value(42));
        mvc.perform(get("/api/users/" + user.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.channelName").value("Public channel"))
                .andExpect(jsonPath("$.subscribers").value(42))
                .andExpect(jsonPath("$.name").doesNotExist())
                .andExpect(jsonPath("$.lastname").doesNotExist())
                .andExpect(jsonPath("$.email").doesNotExist())
                .andExpect(jsonPath("$.googleSubject").doesNotExist());
    }

    @Test
    void editsChannelIndependentlyAndDoesNotAcceptSubscriberCountsFromTheClient() throws Exception {
        var user = user();
        mvc.perform(patch("/api/users/" + user.getId()).session(session(user))
                        .contentType("application/json")
                        .content("""
                                {"name":"New","lastname":"Surname","channelName":" New channel ","subscribers":999}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.channelName").value("New channel"))
                .andExpect(jsonPath("$.subscribers").value(42));
        for (String invalid : List.of(" ", "x".repeat(256))) {
            mvc.perform(patch("/api/users/" + user.getId()).session(session(user))
                            .contentType("application/json").content("{\"channelName\":\"" + invalid + "\"}"))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(patch("/api/users/" + user.getId()).session(session(user))
                        .contentType("application/json").content("{\"name\":\"Legacy client\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.channelName").value("New channel"));
    }

    @Test
    void newGoogleUsersStartAtZeroAndLaterLoginsPreserveTheirChannelAndSubscribers() {
        String subject = "google-" + UUID.randomUUID();
        service.findOrCreateFromGoogle(subject, "google@example.com", "Ada", "Lovelace", null, false);
        users.flush();
        var user = users.findUserByGoogleSubject(subject);
        assertEquals("Ada Lovelace", user.getChannelName());
        assertEquals(0, user.getSubscribers());
        user.setChannelName("Ada's channel");
        user.setSubscribers(15);
        service.findOrCreateFromGoogle(subject, "google@example.com", "Google", "Name", null, false);
        users.flush();
        assertEquals("Ada's channel", service.getMe(subject).channelName());
        assertEquals(15, service.getMe(subject).subscribers());
    }

    @Test
    void listsOnlyAvailableActiveVideosForTheRequestedUuidUsingChannelName() throws Exception {
        var owner = user();
        video(owner, VideoStatus.ACTIVE, true);
        video(owner, VideoStatus.REMOVED, true);
        video(owner, VideoStatus.ACTIVE, false);
        video(user(), VideoStatus.ACTIVE, true);
        mvc.perform(get("/api/users/" + owner.getId() + "/videos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].channelName").value("Public channel"))
                .andExpect(jsonPath("$[0].channelId").value(owner.getId().toString()));
        var emptyChannel = user();
        mvc.perform(get("/api/users/" + emptyChannel.getId() + "/videos"))
                .andExpect(status().isOk()).andExpect(content().json("[]"));
    }


    @Test
    void publicEndpointsRejectUnknownAndMalformedIdsWithoutRequiringSession() throws Exception {
        for (String suffix : List.of("", "/videos")) {
            mvc.perform(get("/api/users/" + UUID.randomUUID() + suffix))
                    .andExpect(status().isNotFound());
            mvc.perform(get("/api/users/not-a-uuid" + suffix))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void publicMatchersDoNotOpenMeOrAnyOfItsPrivateSubroutes() throws Exception {
        for (String suffix : List.of("", "/videos", "/history", "/liked-videos", "/video-analytics",
                "/video-analytics/" + UUID.randomUUID() + "/views",
                "/video-analytics/" + UUID.randomUUID() + "/likes")) {
            mvc.perform(get("/api/users/me" + suffix))
                    .andExpect(status().is3xxRedirection());
        }
    }

    @Test
    void forbidsEditingOtherProfilesAndThemesWithoutExposingPrivateDataOrChangingState() throws Exception {
        var owner = user();
        var attacker = user();
        var request = mvc.perform(patch("/api/users/" + owner.getId()).session(session(attacker))
                        .contentType("application/json").content("""
                                {"name":"Attacker","lastname":"Changed","channelName":"Hijacked","googleSubject":"%s"}
                                """.formatted(owner.getGoogleSubject())))
                .andExpect(status().isForbidden()).andReturn();
        assertFalse(request.getResponse().getContentAsString().contains(owner.getEmail()));
        assertFalse(request.getResponse().getContentAsString().contains(owner.getGoogleSubject()));
        mvc.perform(patch("/api/users/" + owner.getId() + "/darkMode").session(session(attacker)))
                .andExpect(status().isForbidden());
        users.flush();
        var stored = users.findById(owner.getId()).orElseThrow();
        assertEquals("Personal", stored.getName());
        assertEquals("Name", stored.getLastname());
        assertEquals("Public channel", stored.getChannelName());
        assertEquals(42, stored.getSubscribers());
        assertFalse(stored.isDark_mode());
    }

    @Test
    void allowsOwnerThemeChangesAndRequiresAuthenticationForBothPatchRoutes() throws Exception {
        var owner = user();
        mvc.perform(patch("/api/users/" + owner.getId() + "/darkMode").session(session(owner)))
                .andExpect(status().isOk());
        assertTrue(users.findById(owner.getId()).orElseThrow().isDark_mode());
        mvc.perform(patch("/api/users/" + owner.getId()).contentType("application/json")
                        .content("{\"channelName\":\"Changed\"}"))
                .andExpect(status().is3xxRedirection());
        mvc.perform(patch("/api/users/" + owner.getId() + "/darkMode"))
                .andExpect(status().is3xxRedirection());
    }

    @Test
    void unknownPatchTargetsReturnNotFoundInsteadOfInternalErrors() throws Exception {
        var caller = user();
        mvc.perform(patch("/api/users/" + UUID.randomUUID()).session(session(caller))
                        .contentType("application/json").content("{\"channelName\":\"Changed\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(patch("/api/users/" + UUID.randomUUID() + "/darkMode").session(session(caller)))
                .andExpect(status().isNotFound());
    }

    private User user() {
        return users.saveAndFlush(new User("channel-" + UUID.randomUUID(), "user@example.com", "Personal", "Name",
                "Public channel", 42, "https://example.test/avatar.png", false));
    }

    private void video(User owner, VideoStatus status, boolean available) {
        var video = new Video();
        video.setChannel(owner);
        video.setTitle("Video");
        video.setDuration(10);
        video.setUploadDate(Instant.now());
        video.setStatus(status);
        video.setOciAvailable(available);
        videos.saveAndFlush(video);
    }

    private MockHttpSession session(User user) {
        var principal = mock(OidcUser.class);
        when(principal.getSubject()).thenReturn(user.getGoogleSubject());
        var session = new MockHttpSession();
        session.setAttribute(SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(
                new UsernamePasswordAuthenticationToken(principal, "unused", List.of())));
        return session;
    }
}
