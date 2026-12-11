-- users.subscribers remains the imported baseline; local subscriptions are counted separately.
CREATE TABLE channel_subscription (
    id UUID PRIMARY KEY,
    subscriber_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_channel_subscription UNIQUE (subscriber_id, channel_id),
    CONSTRAINT chk_channel_subscription_not_self CHECK (subscriber_id <> channel_id)
);

CREATE INDEX idx_channel_subscription_channel ON channel_subscription (channel_id);
CREATE INDEX idx_channel_subscription_subscriber_date
    ON channel_subscription (subscriber_id, created_at DESC, id DESC);
