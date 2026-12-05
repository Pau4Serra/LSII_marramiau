package com.tecnocampus.LS2.protube_back.services.media;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import java.util.Locale;
import java.util.UUID;

@Service
public class MediaStorageContext implements MediaStorageStrategy {
    private final MediaStorageStrategy strategy;
    private final boolean localMode;

    public MediaStorageContext(LocalMediaStorage local, OciMediaClientService oci,
                               @Value("${pro_tube.media.mode:local}") String mode) {
        strategy = switch (mode.strip().toLowerCase(Locale.ROOT)) {
            case "local" -> local;
            case "oci" -> oci;
            default -> throw new IllegalArgumentException("Unknown media storage mode: " + mode);
        };
        localMode = strategy == local;
    }

    @Override
    public UploadResponse upload(UUID id, MultipartFile file, MultipartFile thumbnail) {
        return strategy.upload(id, file, thumbnail);
    }

    public boolean isLocal() { return localMode; }

    @Override
    public UploadResponse updateThumbnail(UUID id, MultipartFile thumbnail) {
        return strategy.updateThumbnail(id, thumbnail);
    }

    @Override
    public UploadResponse urls(UUID id) { return strategy.urls(id); }
}
