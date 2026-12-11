-- The original moment of existing likes is unknown; keep it NULL rather than
-- assigning the migration date. New likes receive their timestamp on creation.
ALTER TABLE video_like ADD COLUMN created_at TIMESTAMP(6) WITH TIME ZONE;

CREATE INDEX idx_video_like_user_created ON video_like (user_id, created_at DESC, video_id DESC);
