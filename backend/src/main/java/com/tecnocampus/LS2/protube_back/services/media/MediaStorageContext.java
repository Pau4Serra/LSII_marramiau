package com.tecnocampus.LS2.protube_back.services.media;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import java.util.Locale;
import java.util.UUID;

@Service
public class MediaStorageContext implements MediaStorageStrategy {
    private final MediaStorageStrategy strategy;

    public MediaStorageContext(LocalMediaStorage local, OciMediaClientService oci,
                               @Value("${pro_tube.media.mode:local}") String mode) {
        strategy = switch (mode.strip().toLowerCase(Locale.ROOT)) {
            case "local" -> local;
            case "oci" -> oci;
            default -> throw new IllegalArgumentException("Unknown media storage mode: " + mode);
        };
    }

    @Override
    public UploadResponse upload(UUID id, MultipartFile file, MultipartFile thumbnail) {
        return strategy.upload(id, file, thumbnail);
    }
}
