package com.tecnocampus.LS2.protube_back.services.media;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.util.UUID;
import java.nio.file.Path;
import org.springframework.core.io.Resource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import java.net.http.HttpClient;
import java.time.Duration;

@Component
public class OciMediaClientService implements MediaStorageStrategy {

    private final RestClient client;
    private final String apiKey;
    private final String baseUrl;

    @Autowired
    public OciMediaClientService(
            RestClient.Builder builder,
            @Value("${pro_tube.media.base-url}") String baseUrl,
            @Value("${pro_tube.media.api-key:}") String apiKey) {

        this(timedClient(builder), baseUrl, apiKey);
    }

    OciMediaClientService(RestClient client, String baseUrl, String apiKey) {
        this.client = client.mutate().baseUrl(baseUrl).build();
        this.apiKey = apiKey;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
    }

    private static RestClient timedClient(RestClient.Builder builder) {
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofMinutes(2));
        return builder.requestFactory(factory).build();
    }

    @Override
    public UploadResponse upload(
            UUID id,
            MultipartFile file,
            MultipartFile thumbnail) {
        return uploadResources(id, file.getResource(), thumbnail.getResource());
    }

    public boolean isConfigured() { return apiKey.length() >= 32; }

    public void publishCatalog(UUID id, Path file, Path thumbnail) {
        try {
            verify(id);
            return;
        } catch (HttpClientErrorException.NotFound missing) {
            // Only a confirmed 404 allows publication. Never overwrite a 409 pair.
        }
        try {
            uploadResources(id, new FileSystemResource(file), new FileSystemResource(thumbnail));
        } catch (HttpClientErrorException.Conflict concurrentPublication) {
            // Another backend may have completed the same publication meanwhile.
            verify(id);
        }
    }

    public void verify(UUID id) {
        requireKey();
        validate(id, client.get().uri("/api/videos/{id}", id)
                .header("X-API-Key", apiKey).retrieve().body(UploadResponse.class));
    }

    private void requireKey() {
        if (apiKey.length() < 32) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Configure ENV_PROTUBE_MEDIA_API_KEY");
        }
    }

    private UploadResponse uploadResources(UUID id, Resource file, Resource thumbnail) {
        requireKey();

        HttpHeaders fileHeaders = new HttpHeaders();
        fileHeaders.setContentType(MediaType.valueOf("video/mp4"));

        MultiValueMap<String, Object> body =
                new LinkedMultiValueMap<>();

        body.add("file", new HttpEntity<>(
                file, fileHeaders));
        HttpHeaders thumbnailHeaders = new HttpHeaders();
        thumbnailHeaders.setContentType(MediaType.parseMediaType("image/webp"));
        body.add("thumbnail", new HttpEntity<>(thumbnail, thumbnailHeaders));

        UploadResponse response = client.post()
                .uri("/api/videos/{id}", id)
                .header("X-API-Key", apiKey)
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(body)
                .retrieve()
                .body(UploadResponse.class);

        return validate(id, response);
    }

    @Override
    public UploadResponse updateThumbnail(UUID id, MultipartFile thumbnail) {
        requireKey();
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType("image/webp"));
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("thumbnail", new HttpEntity<>(thumbnail.getResource(), headers));
        try {
            return validate(id, client.patch().uri("/api/videos/{id}/thumbnail", id)
                    .header("X-API-Key", apiKey)
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(body).retrieve().body(UploadResponse.class));
        } catch (org.springframework.web.client.RestClientException | IllegalStateException error) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Cannot update OCI thumbnail", error);
        }
    }

    private UploadResponse validate(UUID id, UploadResponse response) {
        if (response == null ||
                !id.equals(response.id()) ||
                response.videoUrl() == null || response.videoUrl().isBlank() ||
                response.thumbnailUrl() == null || response.thumbnailUrl().isBlank()) {
            throw new IllegalStateException(
                    "Invalid response from OCI");
        }

        return response;
    }

    @Override
    public UploadResponse urls(UUID id) {
        String prefix = baseUrl + "/media/" + id;
        return new UploadResponse(id, prefix + "/video.mp4", prefix + "/thumbnail.webp");
    }
}
