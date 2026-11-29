ALTER TABLE video ADD COLUMN local_available BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE video ADD COLUMN oci_available BOOLEAN NOT NULL DEFAULT FALSE;

-- Preserve previously completed UUID uploads. Numbered originals remain false
-- until InitialDataLoader has copied/verified their pair in uploads/{uuid}/.
UPDATE video SET local_available = COALESCE(
    (video_url = '/media/' || id || '/video.mp4'
     OR video_url ~ ('^https?://(localhost|127[.]0[.]0[.]1)(:[0-9]+)?/media/' || id || '/video[.]mp4$'))
    AND (thumbnail = '/media/' || id || '/thumbnail.webp'
     OR thumbnail ~ ('^https?://(localhost|127[.]0[.]0[.]1)(:[0-9]+)?/media/' || id || '/thumbnail[.]webp$')), FALSE);

UPDATE video SET oci_available = COALESCE(
    video_url = 'https://marramiau-protube.duckdns.org/media/' || id || '/video.mp4'
    AND thumbnail = 'https://marramiau-protube.duckdns.org/media/' || id || '/thumbnail.webp', FALSE);

-- Never silently discard legacy locations that cannot be represented by the
-- canonical UUID layout or recovered from the numbered original catalog.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM video WHERE video_url IS NOT NULL AND NOT (local_available OR oci_available OR (
            video_url ~ '^(https?://(localhost|127[.]0[.]0[.]1)(:[0-9]+)?)?/media/[0-9]+[.]mp4$'
            AND thumbnail = left(video_url, length(video_url) - 4) || '.webp'
        ))
    ) THEN
        RAISE EXCEPTION 'Unknown legacy media URLs: review video locations before applying V6';
    END IF;
END $$;

ALTER TABLE video DROP COLUMN video_url;
ALTER TABLE video DROP COLUMN thumbnail;
