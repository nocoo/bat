-- Add deterministic indexed hid column for O(1) opaque host ID lookup without KV or table scans.
ALTER TABLE hosts ADD COLUMN hid TEXT;
CREATE INDEX IF NOT EXISTS idx_hosts_hid ON hosts(hid);

INSERT INTO _migrations(name) VALUES ('0040_host_hid_index') ON CONFLICT(name) DO NOTHING;
