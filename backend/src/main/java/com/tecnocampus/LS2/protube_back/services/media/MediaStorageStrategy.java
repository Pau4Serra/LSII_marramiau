package com.tecnocampus.LS2.protube_back.services.media;

import org.springframework.web.multipart.MultipartFile;
import java.util.UUID;

public interface MediaStorageStrategy {
    record UploadResponse(UUID id, String videoUrl, String thumbnailUrl) {}

    UploadResponse upload(UUID id, MultipartFile file, MultipartFile thumbnail);
    UploadResponse updateThumbnail(UUID id, MultipartFile thumbnail);
    UploadResponse urls(UUID id);
}
