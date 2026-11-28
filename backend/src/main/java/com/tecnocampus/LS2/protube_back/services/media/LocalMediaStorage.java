package com.tecnocampus.LS2.protube_back.services.media;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.LinkOption;
import java.util.UUID;

@Component
public class LocalMediaStorage implements MediaStorageStrategy {
    private final Path storeDirectory;
    private final Path uploadDirectory;
    private final String baseUrl;

    public LocalMediaStorage(@Value("${pro_tube.store.dir:}") String store,
                             @Value("${pro_tube.store.upload-dir:}") String uploads,
                             @Value("${pro_tube.media.local-base-url}") String baseUrl,
                             @Value("${pro_tube.media.mode:local}") String mode) {
        this.baseUrl = baseUrl;
        if (!mode.strip().equalsIgnoreCase("local")) {
            storeDirectory = null;
            uploadDirectory = null;
            return;
        }
        if (store.isBlank() || uploads.isBlank()) {
            throw new IllegalArgumentException("LOCAL requires ENV_PROTUBE_STORE_DIR and ENV_PROTUBE_UPLOAD_DIR");
        }
        try {
            storeDirectory = realPath(store);
            uploadDirectory = realPath(uploads);
            if (!Files.isDirectory(storeDirectory) || !Files.isReadable(storeDirectory)) {
                throw new IllegalArgumentException("ENV_PROTUBE_STORE_DIR must be an existing readable directory");
            }
            if (storeDirectory.startsWith(uploadDirectory) || uploadDirectory.startsWith(storeDirectory)
                    || containsDirectory(storeDirectory, uploadDirectory)
                    || containsDirectory(uploadDirectory, storeDirectory)) {
                throw new IllegalArgumentException("ENV_PROTUBE_STORE_DIR and ENV_PROTUBE_UPLOAD_DIR must be separate: "
                        + "neither may equal or contain the other (including symlinks and bind mounts)");
            }
            Files.createDirectories(uploadDirectory);
            if (!Files.isWritable(uploadDirectory)) {
                throw new IllegalArgumentException("ENV_PROTUBE_UPLOAD_DIR must be writable");
            }
        } catch (IOException | UncheckedIOException error) {
            throw new IllegalArgumentException("Cannot validate LOCAL directories; check both paths and permissions", error);
        }
    }

    // Resolve existing symlinks even when the final upload directory is not created yet.
    private static Path realPath(String directory) throws IOException {
        Path path = Path.of(directory).toAbsolutePath().normalize();
        Path ancestor = path;
        while (!Files.exists(ancestor, LinkOption.NOFOLLOW_LINKS)) {
            ancestor = ancestor.getParent();
        }
        return ancestor.toRealPath().resolve(ancestor.relativize(path)).normalize();
    }

    // Docker can mount nested host folders at unrelated container paths. Compare
    // filesystem identity too, without following symlinks or changing any files.
    private static boolean containsDirectory(Path root, Path other) throws IOException {
        if (!Files.isDirectory(root) || !Files.isDirectory(other)) {
            return false;
        }
        try (var directories = Files.find(root, Integer.MAX_VALUE, (path, attrs) -> attrs.isDirectory())) {
            var iterator = directories.iterator();
            while (iterator.hasNext()) {
                if (Files.isSameFile(iterator.next(), other)) {
                    return true;
                }
            }
        }
        return false;
    }

    public boolean isEnabled() { return uploadDirectory != null; }
    public Path storeDirectory() { return storeDirectory; }
    public Path uploadDirectory() { return uploadDirectory; }

    @Override
    public synchronized UploadResponse upload(UUID id, MultipartFile file, MultipartFile thumbnail) {
        if (!isEnabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "LOCAL storage is not enabled");
        }
        Path root = uploadDirectory;
        Path destination = root.resolve(id.toString());
        if (Files.exists(destination)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Video already exists");
        }
        try {
            Files.createDirectories(root);
            // Publish the folder only after both files have been copied.
            Path staging = Files.createTempDirectory(root, ".upload-");
            try {
                file.transferTo(staging.resolve("video.mp4"));
                thumbnail.transferTo(staging.resolve("thumbnail.webp"));
                Files.move(staging, destination, StandardCopyOption.ATOMIC_MOVE);
            } finally {
                Files.deleteIfExists(staging.resolve("video.mp4"));
                Files.deleteIfExists(staging.resolve("thumbnail.webp"));
                Files.deleteIfExists(staging);
            }
        } catch (IOException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Cannot store local media", error);
        }
        String url = baseUrl + "/media/" + id;
        return new UploadResponse(id, url + "/video.mp4", url + "/thumbnail.webp");
    }
}
