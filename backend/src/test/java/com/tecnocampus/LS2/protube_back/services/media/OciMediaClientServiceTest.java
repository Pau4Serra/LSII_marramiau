package com.tecnocampus.LS2.protube_back.services.media;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import java.util.UUID;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;

import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

class OciMediaClientServiceTest {
    @TempDir Path directory;
    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final OciMediaClientService service = new OciMediaClientService(builder.build(), "https://example.com", "test-service-key-12345678901234567890");
    private final UUID id = UUID.randomUUID();
    private final MockMultipartFile file = new MockMultipartFile("file", "video.mp4", "video/mp4", new byte[] {1});

    private String response() {
        return "{\"id\":\"" + id + "\",\"videoUrl\":\"https://example.com/media/" + id
                + "/video.mp4\",\"thumbnailUrl\":\"https://example.com/media/" + id + "/thumbnail.webp\"}";
    }

    @Test
    void existingCatalogPairIsVerifiedWithoutUploadingAgain() {
        server.expect(requestTo("https://example.com/api/videos/" + id))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("X-API-Key", "test-service-key-12345678901234567890"))
                .andRespond(withSuccess(response(), MediaType.APPLICATION_JSON));
        service.publishCatalog(id, directory.resolve("not-read.mp4"), directory.resolve("not-read.webp"));
        assertEquals("https://example.com/media/" + id + "/video.mp4", service.urls(id).videoUrl());
        assertEquals("https://example.com/media/" + id + "/thumbnail.webp", service.urls(id).thumbnailUrl());
        server.verify();
    }

    @Test
    void missingCatalogPairIsUploadedWithTheSuppliedUuid() throws Exception {
        Path mp4 = Files.write(directory.resolve("0.mp4"), new byte[]{1});
        Path webp = Files.write(directory.resolve("0.webp"), new byte[]{2});
        server.expect(requestTo("https://example.com/api/videos/" + id))
                .andExpect(method(HttpMethod.GET)).andRespond(withStatus(HttpStatus.NOT_FOUND));
        server.expect(requestTo("https://example.com/api/videos/" + id))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("filename=\"0.mp4\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("filename=\"0.webp\"")))
                .andRespond(withSuccess(response(), MediaType.APPLICATION_JSON));
        service.publishCatalog(id, mp4, webp);
        server.verify();
    }

    @Test
    void incompleteOrUnauthorizedRemotePairIsNeverOverwritten() {
        for (HttpStatus status : new HttpStatus[]{HttpStatus.CONFLICT, HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN}) {
            server.reset();
            server.expect(requestTo("https://example.com/api/videos/" + id)).andRespond(withStatus(status));
            assertThrows(HttpClientErrorException.class, () ->
                    service.publishCatalog(id, directory.resolve("0.mp4"), directory.resolve("0.webp")));
            server.verify();
        }
    }

    @Test
    void concurrentPublicationMustBeConfirmedWithAnotherLookup() throws Exception {
        Path mp4 = Files.write(directory.resolve("0.mp4"), new byte[]{1});
        Path webp = Files.write(directory.resolve("0.webp"), new byte[]{2});
        server.expect(requestTo("https://example.com/api/videos/" + id)).andRespond(withStatus(HttpStatus.NOT_FOUND));
        server.expect(requestTo("https://example.com/api/videos/" + id)).andRespond(withStatus(HttpStatus.CONFLICT));
        server.expect(requestTo("https://example.com/api/videos/" + id)).andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(response(), MediaType.APPLICATION_JSON));
        service.publishCatalog(id, mp4, webp);
        server.verify();
    }

    @Test
    void missingKeyFailsBeforeSendingAnythingToOci() {
        var unconfigured = new OciMediaClientService(builder.build(), "https://example.com/", "");
        assertEquals(false, unconfigured.isConfigured());
        assertThrows(org.springframework.web.server.ResponseStatusException.class, () ->
                unconfigured.publishCatalog(id, directory.resolve("0.mp4"), directory.resolve("0.webp")));
        assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> unconfigured.upload(id, file, file));
        server.verify();
    }

    @Test
    void uploadsBothFilesWithTheSpringUuidAndServiceKey() {
        server.expect(requestTo("https://example.com/api/videos/" + id))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-API-Key", "test-service-key-12345678901234567890"))
                .andExpect(headerDoesNotExist(HttpHeaders.AUTHORIZATION))
                .andExpect(header(HttpHeaders.CONTENT_TYPE, startsWith(MediaType.MULTIPART_FORM_DATA_VALUE)))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("name=\"thumbnail\"")))
                .andRespond(withSuccess("{\"id\":\"" + id + "\",\"videoUrl\":\"https://example.com/video.mp4\",\"thumbnailUrl\":\"https://example.com/thumbnail.webp\"}",
                        MediaType.APPLICATION_JSON));
        assertEquals(new MediaStorageStrategy.UploadResponse(id, "https://example.com/video.mp4", "https://example.com/thumbnail.webp"),
                service.upload(id, file, file));
        server.verify();
    }

    @Test
    void rejectsAnUploadResponseWithoutAUsableUrl() {
        server.expect(requestTo("https://example.com/api/videos/" + id))
                .andRespond(withSuccess("{\"id\":\"" + id + "\",\"videoUrl\":\" \"}", MediaType.APPLICATION_JSON));
        assertThrows(IllegalStateException.class, () -> service.upload(id, file, file));
        server.verify();
    }

    @Test
    void replacesOnlyTheRemoteThumbnailWithTheServiceKey() {
        var thumbnail = new MockMultipartFile("thumbnail", "new.webp", "image/webp", new byte[]{8, 9});
        server.expect(requestTo("https://example.com/api/videos/" + id + "/thumbnail"))
                .andExpect(method(HttpMethod.PATCH))
                .andExpect(header("X-API-Key", "test-service-key-12345678901234567890"))
                .andExpect(headerDoesNotExist(HttpHeaders.AUTHORIZATION))
                .andExpect(header(HttpHeaders.CONTENT_TYPE, startsWith(MediaType.MULTIPART_FORM_DATA_VALUE)))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("name=\"thumbnail\"")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Content-Type: image/webp")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("name=\"file\""))))
                .andRespond(withSuccess(response(), MediaType.APPLICATION_JSON));
        assertEquals(service.urls(id), service.updateThumbnail(id, thumbnail));
        server.verify();
    }

    @Test
    void thumbnailReplacementRequiresAConfiguredKeyAndValidRemoteResponse() {
        var unconfigured = new OciMediaClientService(builder.build(), "https://example.com", "");
        assertEquals(503, assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> unconfigured.updateThumbnail(id, file)).getStatusCode().value());
        server.expect(requestTo("https://example.com/api/videos/" + id + "/thumbnail"))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        assertEquals(502, assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.updateThumbnail(id, file)).getStatusCode().value());
        server.verify();
    }

    @Test
    void remoteThumbnailFailuresReturnBadGateway() {
        server.expect(requestTo("https://example.com/api/videos/" + id + "/thumbnail"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));
        assertEquals(502, assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.updateThumbnail(id, file)).getStatusCode().value());
        server.verify();
    }
}
