package com.tecnocampus.LS2.protube_back;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.tecnocampus.LS2.protube_back.model.*;
import com.tecnocampus.LS2.protube_back.persistance.UserRepository;
import com.tecnocampus.LS2.protube_back.persistance.VideoRepository;
import com.tecnocampus.LS2.protube_back.persistance.CategoryRepository;
import com.tecnocampus.LS2.protube_back.services.media.LocalMediaStorage;
import com.tecnocampus.LS2.protube_back.services.media.OciMediaClientService;
import com.tecnocampus.LS2.protube_back.services.media.MediaReconciler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.DateTimeException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.UUID;
import java.util.HashSet;
import java.util.Set;
import java.util.HashMap;
import java.util.Map;

@Component
public class InitialDataLoader implements ApplicationRunner {
    private static final Logger LOG = LoggerFactory.getLogger(InitialDataLoader.class);
    private final VideoRepository videos;
    private final UserRepository users;
    private final CategoryRepository categories;
    private final ObjectMapper mapper;
    private final LocalMediaStorage local;
    private final OciMediaClientService oci;
    private final MediaReconciler reconciler;

    public InitialDataLoader(VideoRepository videos, UserRepository users, ObjectMapper mapper,
                             LocalMediaStorage local,
                             OciMediaClientService oci, MediaReconciler reconciler, CategoryRepository categories) {
        this.videos = videos;
        this.users = users;
        this.mapper = mapper;
        this.local = local;
        this.oci = oci;
        this.reconciler = reconciler;
        this.categories = categories;
    }

    // Spring invokes this method once at startup, after the schema is ready.
    // There is no dev/prod restriction: the selected datasource determines the DB.
    @Override
    @Transactional
    public void run(ApplicationArguments args) throws IOException {
        for (CategoryCode code : CategoryCode.values()) {
            if (!categories.existsById(code)) categories.save(new Category(code));
        }
        categories.flush();
        if (!local.hasCatalog()) {
            LOG.info("Initial catalog not imported: original/upload directories are not configured");
            reconciler.reconcile(videos.findAll(), Set.of());
            return;
        }
        if (!oci.isConfigured()) LOG.warn("OCI catalog publication skipped: service key is not configured");
        int inserted = 0, existing = 0, skipped = 0;
        Set<UUID> verifiedOci = new HashSet<>();
        Map<String, Integer> catalogSubscribers = new HashMap<>();
        try (var files = Files.list(local.storeDirectory())) {
            for (Path json : files.filter(path -> path.toString().endsWith(".json")).sorted().toList()) {
                Video candidate;
                try {
                    CatalogVideo entry = readVideo(json);
                    candidate = entry.video();
                    if (entry.subscribers() != null) {
                        // Several videos may contain snapshots of the same catalog channel.
                        catalogSubscribers.merge(candidate.getChannel().getGoogleSubject(), entry.subscribers(), Math::max);
                    }
                } catch (IOException | IllegalArgumentException | DateTimeException error) {
                    LOG.warn("Skipping initial triplet {}: {}", json.getFileName(), error.getMessage());
                    skipped++;
                    continue;
                }

                Video stored = videos.findById(candidate.getId()).orElse(null);
                // Do not publish or reactivate removed catalog entries.
                if (stored != null && stored.getStatus() != VideoStatus.ACTIVE) {
                    existing++;
                    continue;
                }
                Video video = stored != null ? stored : candidate;
                String stem = json.getFileName().toString().replaceFirst("\\.json$", "");
                Path mp4 = json.resolveSibling(stem + ".mp4");
                Path webp = json.resolveSibling(stem + ".webp");
                try {
                    // Existing videos may have an owner-edited thumbnail; keep it on restart.
                    local.publishCatalog(video.getId(), mp4, webp, stored != null);
                    video.setLocalAvailable(true);
                } catch (IOException | RuntimeException error) {
                    video.setLocalAvailable(false);
                    LOG.warn("LOCAL publication failed for {} ({})", video.getId(), error.getClass().getSimpleName());
                }
                if (oci.isConfigured()) {
                    try {
                        oci.publishCatalog(video.getId(), mp4, webp);
                        video.setOciAvailable(true);
                        verifiedOci.add(video.getId());
                    } catch (RuntimeException error) {
                        // Preserve previous knowledge on network/auth errors. The
                        // reconciler clears the flag only after a confirmed 404/409.
                        LOG.warn("OCI publication failed for {} ({}); continuing catalog import",
                                video.getId(), error.getClass().getSimpleName());
                    }
                }
                if (stored != null) {
                    existing++;
                    continue;
                }
                User channel = candidate.getChannel();
                User storedChannel = users.findUserByGoogleSubject(channel.getGoogleSubject());
                candidate.setChannel(storedChannel != null ? storedChannel : users.save(channel));
                // Video's existing JPA cascade also inserts its imported comments.
                videos.save(candidate);
                inserted++;
            }
        }
        // Sync even when all videos already exist. Missing/hidden metadata must not reset a known count.
        catalogSubscribers.forEach((subject, subscribers) -> {
            User channel = users.findUserByGoogleSubject(subject);
            if (channel != null && !subscribers.equals(channel.getSubscribers())) {
                channel.setSubscribers(subscribers);
                users.save(channel);
            }
        });
        LOG.info("Initial catalog: {} inserted, {} existing, {} skipped", inserted, existing, skipped);
        reconciler.reconcile(videos.findAll(), verifiedOci);
    }

    private record CatalogVideo(Video video, Integer subscribers) {}

    private CatalogVideo readVideo(Path json) throws IOException {
        String filename = json.getFileName().toString();
        String stem = filename.substring(0, filename.length() - ".json".length());
        if (!stem.matches("[0-9]+")) {
            throw new IllegalArgumentException("Expected a numbered videoGrabber filename");
        }
        Path mp4 = json.resolveSibling(stem + ".mp4");
        Path webp = json.resolveSibling(stem + ".webp");
        for (Path file : new Path[]{json, mp4, webp}) {
            if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) || Files.size(file) == 0) {
                throw new IllegalArgumentException("Missing, empty or unsafe file: " + file.getFileName());
            }
        }
        JsonNode data = mapper.readTree(json.toFile());
        if (data == null || !data.isObject() || !data.path("meta").isObject()) {
            throw new IllegalArgumentException("Expected JSON metadata with a meta object");
        }
        JsonNode meta = data.get("meta");
        Video video = new Video();
        video.setTitle(text(data, "title", 255));
        double duration = data.path("duration").asDouble(Double.NaN);
        long seconds = Math.round(duration);
        if (!Double.isFinite(duration) || seconds < 1 || seconds > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Invalid duration");
        }
        video.setDuration((int) seconds);
        video.setDescription(meta.path("description").asText(""));
        video.setUploadDate(timestamp(data));
        video.setViewCount(counter(meta, "view_count", Long.MAX_VALUE));
        video.setLikeCount((int) counter(meta, "like_count", Integer.MAX_VALUE));
        video.setStatus(VideoStatus.ACTIVE);
        var categories = new ArrayList<String>();
        for (JsonNode category : array(meta, "categories")) {
            if (!category.isTextual()) throw new IllegalArgumentException("Invalid category");
            categories.add(category.asText());
        }
        video.setCategories(Category.fromMetadataList(categories));
        for (JsonNode tag : array(meta, "tags")) {
            if (!tag.isTextual() || tag.asText().isBlank() || tag.asText().strip().length() > 100) {
                throw new IllegalArgumentException("Invalid tag");
            }
            video.getTags().add(new Tag(tag.asText().strip()));
        }

        String channelName = text(meta, "channel", 255);
        String channelId = UUID.nameUUIDFromBytes(channelName.getBytes(StandardCharsets.UTF_8)).toString();
        Integer subscribers = meta.path("channel_follower_count").isMissingNode()
                || meta.path("channel_follower_count").isNull() ? null
                : (int) counter(meta, "channel_follower_count", Integer.MAX_VALUE);
        video.setChannel(new User("catalog-channel:" + channelId, channelId + "@catalog.invalid",
                channelName, null, channelName, subscribers, null, false));
        for (JsonNode entry : array(meta, "comments")) {
            Comment comment = new Comment();
            comment.setContent(text(entry, "text", Integer.MAX_VALUE));
            comment.setAuthorDisplayName(text(entry, "author", 255));
            comment.setCreatedAt(timestamp(entry));
            comment.setImportedLikeCount(counter(entry, "like_count", Long.MAX_VALUE));
            comment.setVideo(video);
            video.getComments().add(comment);
        }
        video.setId(mediaId(mp4, webp));
        return new CatalogVideo(video, subscribers);
    }

    private static String text(JsonNode node, String field, int maxLength) {
        JsonNode value = node.path(field);
        if (!value.isTextual() || value.asText().isBlank() || value.asText().length() > maxLength) {
            throw new IllegalArgumentException("Invalid or missing " + field);
        }
        return value.asText();
    }

    private static JsonNode array(JsonNode node, String field) {
        JsonNode value = node.path(field);
        if (value.isMissingNode() || value.isNull()) return JsonNodeFactory.instance.arrayNode();
        if (!value.isArray()) throw new IllegalArgumentException("Expected array: " + field);
        return value;
    }

    private static long counter(JsonNode node, String field, long max) {
        JsonNode value = node.path(field);
        if (value.isMissingNode() || value.isNull()) return 0;
        if (!value.isIntegralNumber() || !value.canConvertToLong() || value.asLong() < 0 || value.asLong() > max) {
            throw new IllegalArgumentException("Invalid counter: " + field);
        }
        return value.asLong();
    }

    private static Instant timestamp(JsonNode node) {
        JsonNode value = node.path("timestamp");
        if (!value.isIntegralNumber() || !value.canConvertToLong()) {
            throw new IllegalArgumentException("Invalid or missing timestamp");
        }
        return Instant.ofEpochSecond(value.asLong());
    }

    // Stable identity of the pair: independent of filename, path, dates and JSON edits.
    static UUID mediaId(Path mp4, Path webp) throws IOException {
        try {
            MessageDigest pair = MessageDigest.getInstance("SHA-256");
            pair.update("protube:catalog:v1".getBytes(StandardCharsets.UTF_8));
            byte[] buffer = new byte[64 * 1024];
            for (Path file : new Path[]{mp4, webp}) {
                MessageDigest hash = MessageDigest.getInstance("SHA-256");
                try (var input = Files.newInputStream(file)) {
                    int length;
                    while ((length = input.read(buffer)) != -1) hash.update(buffer, 0, length);
                }
                pair.update(hash.digest());
            }
            return UUID.nameUUIDFromBytes(pair.digest());
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException("SHA-256 is required by the Java runtime", error);
        }
    }
}
