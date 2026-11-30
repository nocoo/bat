-- Add time-based indexes so hourly retention purges use index seeks instead of full table scans.
CREATE INDEX IF NOT EXISTS idx_connect_audit_created ON connect_audit(created_at);
CREATE INDEX IF NOT EXISTS idx_workstation_reports_received ON workstation_reports(received_at);

INSERT INTO _migrations(name) VALUES ('0038_retention_indexes') ON CONFLICT(name) DO NOTHING;
