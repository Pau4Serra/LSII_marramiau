ALTER TABLE users
    ADD COLUMN subscribers INTEGER NOT NULL DEFAULT 0;

ALTER TABLE users
    ADD CONSTRAINT chk_users_subscribers_non_negative CHECK (subscribers >= 0);

ALTER TABLE users ADD COLUMN channel_name VARCHAR(255);

UPDATE users
SET channel_name = LEFT(COALESCE(NULLIF(TRIM(CONCAT(COALESCE(name, ''), ' ', COALESCE(lastname, ''))), ''), 'ProTube user'), 255);

ALTER TABLE users ALTER COLUMN channel_name SET NOT NULL;
