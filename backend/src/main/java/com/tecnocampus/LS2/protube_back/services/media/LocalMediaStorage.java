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
    private final boolean enabled;

    public LocalMediaStorage(@Value("${pro_tube.store.dir:}") String store,
                             @Value("${pro_tube.store.upload-dir:}") String uploads,
                             @Value("${pro_tube.media.local-base-url}") String baseUrl,
                             @Value("${pro_tube.media.mode:local}") String mode) {
        this.baseUrl = baseUrl;
        enabled = mode.strip().equalsIgnoreCase("local");
        if (!enabled && store.isBlank() && uploads.isBlank()) {
            storeDirectory = null;
            uploadDirectory = null;
            return;
        }
        if (store.isBlank() || uploads.isBlank()) {
            throw new IllegalArgumentException("Catalog requires ENV_PROTUBE_STORE_DIR and ENV_PROTUBE_UPLOAD_DIR");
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

    public boolean isEnabled() { return enabled && hasCatalog(); }
    public boolean hasCatalog() { return storeDirectory != null; }
    public Path storeDirectory() { return storeDirectory; }
    public Path uploadDirectory() { return uploadDirectory; }

    @Override
    public synchronized UploadResponse upload(UUID id, MultipartFile file, MultipartFile thumbnail) {
        if (!isEnabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "LOCAL storage is not enabled");
        }
        return store(id, staging -> {
            file.transferTo(staging.resolve("video.mp4"));
            thumbnail.transferTo(staging.resolve("thumbnail.webp"));
        });
    }

    // Idempotent catalog copy. Originals are never renamed, moved or overwritten.
    public synchronized void publishCatalog(UUID id, Path file, Path thumbnail) throws IOException {
        publishCatalog(id, file, thumbnail, false);
    }

    public synchronized void publishCatalog(UUID id, Path file, Path thumbnail, boolean existingVideo) throws IOException {
        if (!hasCatalog()) throw new IllegalStateException("Catalog directories are not configured");
        Path destination = uploadDirectory.resolve(id.toString());
        if (Files.exists(destination, LinkOption.NOFOLLOW_LINKS)) {
            if (!Files.isDirectory(destination, LinkOption.NOFOLLOW_LINKS)
                    || !sameFile(file, destination.resolve("video.mp4"))
                    || !(existingVideo ? complete(destination.resolve("thumbnail.webp"))
                                       : sameFile(thumbnail, destination.resolve("thumbnail.webp")))) {
                throw new IOException("Existing UUID folder contains an incomplete, unsafe or different pair: " + id);
            }
            return;
        }
        store(id, staging -> {
            Files.copy(file, staging.resolve("video.mp4"));
            Files.copy(thumbnail, staging.resolve("thumbnail.webp"));
        });
    }

    private boolean sameFile(Path source, Path target) throws IOException {
        return complete(target)
                && Files.mismatch(source, target) == -1;
    }

    private boolean complete(Path target) throws IOException {
        return Files.isRegularFile(target, LinkOption.NOFOLLOW_LINKS) && Files.size(target) > 0;
    }

    @Override
    public synchronized UploadResponse updateThumbnail(UUID id, MultipartFile thumbnail) {
        if (!isEnabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "LOCAL storage is not enabled");
        }
        Path destination = uploadDirectory.resolve(id.toString());
        try {
            if (!Files.isDirectory(destination, LinkOption.NOFOLLOW_LINKS)
                    || !complete(destination.resolve("video.mp4"))
                    || !complete(destination.resolve("thumbnail.webp"))) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Local video media not found");
            }
            // Write next to the target, then replace atomically: readers see a complete image.
            Path staging = Files.createTempFile(destination, ".thumbnail-", ".webp");
            try {
                thumbnail.transferTo(staging);
                Files.move(staging, destination.resolve("thumbnail.webp"),
                        StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(staging);
            }
        } catch (IOException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Cannot update local thumbnail", error);
        }
        return urls(id);
    }

    @FunctionalInterface
    private interface PairWriter { void write(Path directory) throws IOException; }

    private UploadResponse store(UUID id, PairWriter writer) {
        Path root = uploadDirectory;
        Path destination = root.resolve(id.toString());
        if (Files.exists(destination, LinkOption.NOFOLLOW_LINKS)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Video already exists");
        }
        try {
            Files.createDirectories(root);
            // Publish the folder only after both files have been copied.
            Path staging = Files.createTempDirectory(root, ".upload-");
            try {
                writer.write(staging);
                Files.move(staging, destination, StandardCopyOption.ATOMIC_MOVE);
            } finally {
                Files.deleteIfExists(staging.resolve("video.mp4"));
                Files.deleteIfExists(staging.resolve("thumbnail.webp"));
                Files.deleteIfExists(staging);
            }
        } catch (IOException error) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Cannot store local media", error);
        }
        return urls(id);
    }

    @Override
    public UploadResponse urls(UUID id) {
        String url = baseUrl.replaceAll("/+$", "") + "/media/" + id;
        return new UploadResponse(id, url + "/video.mp4", url + "/thumbnail.webp");
    }
}
