ALTER TABLE video ADD COLUMN view_tracking_started_at TIMESTAMP(6) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE video_view (
    id UUID PRIMARY KEY,
    video_id UUID NOT NULL REFERENCES video (id),
    user_id UUID REFERENCES users (id) ON DELETE SET NULL,
    viewed_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    playback_id UUID NOT NULL,
    CONSTRAINT uk_video_view_playback UNIQUE (video_id, playback_id)
);

CREATE INDEX idx_video_view_video_date ON video_view (video_id, viewed_at);
CREATE INDEX idx_video_view_user_video_date ON video_view (user_id, video_id, viewed_at DESC);
