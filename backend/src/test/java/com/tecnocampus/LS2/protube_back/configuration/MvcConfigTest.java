package com.tecnocampus.LS2.protube_back.configuration;

import com.tecnocampus.LS2.protube_back.security.GoogleLoginSuccessHandler;
import com.tecnocampus.LS2.protube_back.security.SecurityConfig;
import com.tecnocampus.LS2.protube_back.services.media.LocalMediaStorage;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringJUnitWebConfig(MvcConfigTest.TestConfig.class)
@ActiveProfiles("dev")
class MvcConfigTest {
    @TempDir
    static Path directory;

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private Filter springSecurityFilterChain;

    private MockMvc mvc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        try {
            Files.createDirectories(directory.resolve("catalog with spaces"));
            Files.createDirectories(directory.resolve("uploads"));
        } catch (java.io.IOException error) {
            throw new IllegalStateException(error);
        }
        registry.add("pro_tube.store.dir", () -> directory.resolve("catalog with spaces").toString());
        registry.add("pro_tube.store.upload-dir", () -> directory.resolve("uploads").toString());
        registry.add("pro_tube.media.local-base-url", () -> "http://localhost:8080");
    }

    @BeforeEach
    void setUp() throws Exception {
        Path catalog = Files.createDirectories(directory.resolve("catalog with spaces"));
        Files.write(catalog.resolve("sample.mp4"), new byte[]{0, 1, 2, 3, 4, 5});
        Files.write(catalog.resolve("sample.webp"), new byte[]{6, 7, 8});
        Files.writeString(catalog.resolve("sample.json"), "{\"private\":true}");
        Files.write(directory.resolve("outside.mp4"), new byte[]{9});
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(springSecurityFilterChain).build();
    }

    @Test
    void allowsAnonymousLogoRequestsThroughSecurity() throws Exception {
        // This MVC slice has no bundled frontend: 404 means security allowed the
        // request through, rather than redirecting the image to Google login.
        mvc.perform(get("/protube-logo-no-bg.png"))
                .andExpect(status().isNotFound());
        mvc.perform(head("/protube-logo-no-bg.png"))
                .andExpect(status().isNotFound());
    }

    @Test
    void servesReactDocumentationWithoutLogin() throws Exception {
        mvc.perform(get("/docs"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/index.html"));
        mvc.perform(get("/docs/"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/index.html"));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/videos/266104db-e3f7-3000-bfee-11a9e6b0712d",
            "/profile",
            "/upload",
            "/subscriptions",
            "/channels/266104db-e3f7-3000-bfee-11a9e6b0712d"
    })
    void servesReactRoutesWithoutLogin(String path) throws Exception {
        mvc.perform(get(path))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/index.html"));
        mvc.perform(head(path))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/index.html"));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/videos/266104db-e3f7-3000-bfee-11a9e6b0712d",
            "/profile",
            "/upload",
            "/subscriptions",
            "/channels/266104db-e3f7-3000-bfee-11a9e6b0712d"
    })
    void servesReactRoutesWithLogin(String path) throws Exception {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(
                new UsernamePasswordAuthenticationToken("viewer", "", java.util.List.of())));
        mvc.perform(get(path).session(session))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/index.html"));
        mvc.perform(head(path).session(session))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/index.html"));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/api/videos/266104db-e3f7-3000-bfee-11a9e6b0712d",
            "/assets/missing.js",
            "/media/missing.mp4"
    })
    void doesNotForwardApiOrMissingResourcesToReact(String path) throws Exception {
        mvc.perform(get(path))
                .andExpect(status().isNotFound())
                .andExpect(forwardedUrl(null));
    }

    @Test
    void keepsPrivateApiAndNonNavigationRequestsProtected() throws Exception {
        mvc.perform(get("/api/users/me/videos"))
                .andExpect(status().is3xxRedirection());
        mvc.perform(post("/videos/266104db-e3f7-3000-bfee-11a9e6b0712d"))
                .andExpect(status().is3xxRedirection());
    }

    @Test
    void doesNotRegisterLocalStorageWhenDisabled() {
        ResourceHandlerRegistry registry = mock(ResourceHandlerRegistry.class);
        new MvcConfig(mock(LocalMediaStorage.class)).addResourceHandlers(registry);
        verifyNoInteractions(registry);
    }

    @Test
    void doesNotRegisterLocalStorageInOciMode() {
        ResourceHandlerRegistry registry = mock(ResourceHandlerRegistry.class);
        new MvcConfig(new LocalMediaStorage("", "", "http://localhost:8080", "oci")).addResourceHandlers(registry);
        verifyNoInteractions(registry);
    }

    @Test
    void servesUuidPairsButNotStagingOrMetadata() throws Exception {
        String id = java.util.UUID.randomUUID().toString();
        Path catalog = directory.resolve("uploads");
        Path pair = Files.createDirectory(catalog.resolve(id));
        Files.write(pair.resolve("video.mp4"), new byte[]{0, 1, 2});
        Files.write(pair.resolve("thumbnail.webp"), new byte[]{3});
        Files.writeString(pair.resolve("metadata.json"), "private");
        Files.createDirectories(catalog.resolve(".upload-test"));
        Files.write(catalog.resolve(".upload-test/video.mp4"), new byte[]{4});
        mvc.perform(get("/media/" + id + "/video.mp4").header("Range", "bytes=0-1"))
                .andExpect(status().isPartialContent());
        mvc.perform(get("/media/" + id + "/thumbnail.webp")).andExpect(status().isOk());
        mvc.perform(get("/media/" + id + "/metadata.json")).andExpect(status().isNotFound());
        mvc.perform(get("/media/.upload-test/video.mp4")).andExpect(status().isNotFound());
        // The same UUID structure in the original store must not be exposed.
        String originalId = java.util.UUID.randomUUID().toString();
        Path originalPair = Files.createDirectory(directory.resolve("catalog with spaces").resolve(originalId));
        Files.write(originalPair.resolve("video.mp4"), new byte[]{5});
        mvc.perform(get("/media/" + originalId + "/video.mp4")).andExpect(status().isNotFound());
        Files.write(catalog.resolve("not-an-upload.mp4"), new byte[]{6});
        mvc.perform(get("/media/not-an-upload.mp4")).andExpect(status().isNotFound());
    }

    @Test
    void servesVideoWithoutLogin() throws Exception {
        mvc.perform(get("/media/sample.mp4"))
                .andExpect(status().isOk())
                .andExpect(content().contentType("video/mp4"))
                .andExpect(header().string("Accept-Ranges", "bytes"))
                .andExpect(content().bytes(new byte[]{0, 1, 2, 3, 4, 5}));
    }

    @Test
    void supportsSeekingAndCors() throws Exception {
        mvc.perform(get("/media/sample.mp4").header("Range", "bytes=2-4")
                        .header("Origin", "http://localhost:5173"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Content-Range", "bytes 2-4/6"))
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                .andExpect(content().bytes(new byte[]{2, 3, 4}));
    }

    @Test
    void servesThumbnailAndHeadWithoutLogin() throws Exception {
        mvc.perform(get("/media/sample.webp"))
                .andExpect(status().isOk())
                .andExpect(content().bytes(new byte[]{6, 7, 8}));
        mvc.perform(head("/media/sample.mp4"))
                .andExpect(status().isOk())
                .andExpect(header().longValue("Content-Length", 6))
                .andExpect(content().string(""));
    }

    @Test
    void doesNotExposeMetadataOrFilesOutsideCatalog() throws Exception {
        mvc.perform(get("/media/sample.json")).andExpect(status().isNotFound());
        mvc.perform(get("/media/../outside.mp4")).andExpect(status().isBadRequest());
        mvc.perform(get("/media/missing.mp4")).andExpect(status().isNotFound());
    }

    @Test
    void supportsPreflight() throws Exception {
        mvc.perform(options("/media/sample.mp4")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "Range"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
    }

    @Configuration
    @EnableWebMvc
    @Import({MvcConfig.class, SecurityConfig.class, LocalMediaStorage.class})
    static class TestConfig {
        @Bean
        ClientRegistrationRepository clientRegistrationRepository() {
            return mock(ClientRegistrationRepository.class);
        }

        @Bean
        GoogleLoginSuccessHandler googleLoginSuccessHandler() {
            return mock(GoogleLoginSuccessHandler.class);
        }
    }
}
