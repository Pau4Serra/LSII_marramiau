package com.tecnocampus.LS2.protube_back.services.media;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import java.util.UUID;

import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class OciMediaClientServiceTest {
    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final OciMediaClientService service = new OciMediaClientService(builder, "https://example.com", "test-service-key-12345678901234567890");
    private final UUID id = UUID.randomUUID();
    private final MockMultipartFile file = new MockMultipartFile("file", "video.mp4", "video/mp4", new byte[] {1});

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
}
