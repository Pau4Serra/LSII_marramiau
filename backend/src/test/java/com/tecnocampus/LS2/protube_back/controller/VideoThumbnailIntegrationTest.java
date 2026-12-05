package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.model.*;
import com.tecnocampus.LS2.protube_back.persistance.*;
import com.tecnocampus.LS2.protube_back.services.media.LocalMediaStorage;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.nio.file.*;
import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "pro_tube.media.mode=local")
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Transactional
class VideoThumbnailIntegrationTest {
    @TempDir static Path root;
    @MockBean ClientRegistrationRepository registrations;
    @Autowired MockMvc mvc;
    @Autowired VideoRepository videos;
    @Autowired UserRepository users;
    @Autowired LocalMediaStorage storage;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) throws Exception {
        Files.createDirectories(root.resolve("catalog"));
        registry.add("pro_tube.store.dir", () -> root.resolve("catalog").toString());
        registry.add("pro_tube.store.upload-dir", () -> root.resolve("uploads").toString());
    }

    private MockMultipartFile thumbnail(byte... bytes) {
        return new MockMultipartFile("thumbnail", "new.webp", "image/webp", bytes);
    }

    private Video video() {
        var owner = users.saveAndFlush(new User("thumbnail-owner-" + UUID.randomUUID(),
                UUID.randomUUID() + "@example.com", "Channel", null, null, false));
        var video = new Video();
        video.setChannel(owner);
        video.setTitle("Original title");
        video.setDescription("Original description");
        video.setDuration(60);
        video.setUploadDate(Instant.now());
        video.setStatus(VideoStatus.ACTIVE);
        video.setLocalAvailable(true);
        video.setViewCount(42L);
        storage.upload(video.getId(), new MockMultipartFile("file", "video.mp4", "video/mp4", new byte[]{1, 2}), thumbnail((byte) 3));
        return videos.saveAndFlush(video);
    }

    @Test
    void ownerReplacesThumbnailAndPublicMediaReturnsNewBytesWithoutChangingTheVideo() throws Exception {
        var video = video();
        String path = "/api/videos/" + video.getId();
        var session = session(video.getChannel().getGoogleSubject());
        mvc.perform(multipart(HttpMethod.PATCH, path + "/thumbnail").file(thumbnail((byte) 8, (byte) 9)).session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(video.getId().toString()))
                .andExpect(jsonPath("$.title").value("Original title"))
                .andExpect(jsonPath("$.description").value("Original description"))
                .andExpect(jsonPath("$.viewsCount").value(42))
                .andExpect(jsonPath("$.thumbnail").value("http://localhost:8080/media/" + video.getId() + "/thumbnail.webp"));
        mvc.perform(get("/media/" + video.getId() + "/thumbnail.webp"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(content().bytes(new byte[]{8, 9}));
        mvc.perform(get("/media/" + video.getId() + "/video.mp4"))
                .andExpect(status().isOk()).andExpect(content().bytes(new byte[]{1, 2}));
        mvc.perform(get(path)).andExpect(status().isOk())
                .andExpect(jsonPath("$.duration").value(60))
                .andExpect(jsonPath("$.viewsCount").value(42));
    }

    @Test
    void enforcesAuthenticationOwnershipAndMultipartValidationWithoutChangingTheOldImage() throws Exception {
        var video = video();
        String path = "/api/videos/" + video.getId() + "/thumbnail";
        var owner = session(video.getChannel().getGoogleSubject());
        mvc.perform(multipart(HttpMethod.PATCH, path).file(thumbnail((byte) 8)))
                .andExpect(status().is3xxRedirection());
        mvc.perform(multipart(HttpMethod.PATCH, path).file(thumbnail((byte) 8)).session(session("other")))
                .andExpect(status().isForbidden());
        mvc.perform(multipart(HttpMethod.PATCH, path).session(owner)).andExpect(status().isBadRequest());
        mvc.perform(multipart(HttpMethod.PATCH, path).file(thumbnail()).session(owner)).andExpect(status().isBadRequest());
        mvc.perform(multipart(HttpMethod.PATCH, path)
                        .file(new MockMultipartFile("thumbnail", "wrong.png", "image/png", new byte[]{8})).session(owner))
                .andExpect(status().isUnsupportedMediaType());
        mvc.perform(patch(path).contentType(MediaType.APPLICATION_JSON).content("{}").session(owner))
                .andExpect(status().isUnsupportedMediaType());
        mvc.perform(multipart(HttpMethod.PATCH, "/api/videos/" + UUID.randomUUID() + "/thumbnail")
                        .file(thumbnail((byte) 8)).session(owner)).andExpect(status().isNotFound());
        for (VideoStatus status : List.of(VideoStatus.REMOVED, VideoStatus.PENDING)) {
            video.setStatus(status);
            videos.flush();
            mvc.perform(multipart(HttpMethod.PATCH, path).file(thumbnail((byte) 8)).session(owner))
                    .andExpect(status().isNotFound());
        }
        assertArrayEquals(new byte[]{3}, Files.readAllBytes(root.resolve("uploads/" + video.getId() + "/thumbnail.webp")));
    }

    private MockHttpSession session(String subject) {
        var user = mock(OidcUser.class);
        when(user.getSubject()).thenReturn(subject);
        var session = new MockHttpSession();
        session.setAttribute(SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(
                UsernamePasswordAuthenticationToken.authenticated(user, null, List.of())));
        return session;
    }
}
