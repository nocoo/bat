-- Slim D1 storage and eliminate write amplification:
-- 1. Mirror latest scalar snapshot + disk_json onto hosts (avoids metrics_raw
--    scans for host list/detail/monitoring and drops historical disk_json).
-- 2. Rebuild metrics_raw as PRIMARY KEY (host_id, ts) WITHOUT ROWID with scalar
--    net/disk_io and only dashboard-consumed columns (keeps last 26h of rows).
-- 3. Rebuild metrics_hourly as PRIMARY KEY (host_id, hour_ts) WITHOUT ROWID
--    without disk_json, disk_io_json, ext_json, or unused Tier-3 columns.
-- 4. Convert tier2_snapshots to latest-only 1-row-per-host PRIMARY KEY (host_id).
-- 5. Lift workstation_reports.payload onto workstations and drop the column.

-- Phase 1: add latest snapshot columns on hosts and backfill from metrics_raw.
ALTER TABLE hosts ADD COLUMN latest_disk_json TEXT;
ALTER TABLE hosts ADD COLUMN latest_uptime_seconds INTEGER;
ALTER TABLE hosts ADD COLUMN latest_cpu_usage_pct REAL;
ALTER TABLE hosts ADD COLUMN latest_mem_used_pct REAL;
ALTER TABLE hosts ADD COLUMN latest_cpu_load1 REAL;
ALTER TABLE hosts ADD COLUMN latest_swap_used_pct REAL;
ALTER TABLE hosts ADD COLUMN latest_net_rx_bytes REAL;
ALTER TABLE hosts ADD COLUMN latest_net_tx_bytes REAL;

UPDATE hosts
SET latest_disk_json = (
      SELECT mr.disk_json FROM metrics_raw mr
      WHERE mr.host_id = hosts.host_id ORDER BY mr.ts DESC LIMIT 1
    ),
    latest_uptime_seconds = (
      SELECT mr.uptime_seconds FROM metrics_raw mr
      WHERE mr.host_id = hosts.host_id ORDER BY mr.ts DESC LIMIT 1
    ),
    latest_cpu_usage_pct = (
      SELECT mr.cpu_usage_pct FROM metrics_raw mr
      WHERE mr.host_id = hosts.host_id ORDER BY mr.ts DESC LIMIT 1
    ),
    latest_mem_used_pct = (
      SELECT mr.mem_used_pct FROM metrics_raw mr
      WHERE mr.host_id = hosts.host_id ORDER BY mr.ts DESC LIMIT 1
    ),
    latest_cpu_load1 = (
      SELECT mr.cpu_load1 FROM metrics_raw mr
      WHERE mr.host_id = hosts.host_id ORDER BY mr.ts DESC LIMIT 1
    ),
    latest_swap_used_pct = (
      SELECT mr.swap_used_pct FROM metrics_raw mr
      WHERE mr.host_id = hosts.host_id ORDER BY mr.ts DESC LIMIT 1
    ),
    latest_net_rx_bytes = (
      SELECT COALESCE(SUM(COALESCE(json_extract(j.value, '$.rx_bytes_rate'), json_extract(j.value, '$.rx_bytes'), 0)), 0)
      FROM (
        SELECT mr.net_json FROM metrics_raw mr
        WHERE mr.host_id = hosts.host_id ORDER BY mr.ts DESC LIMIT 1
      ) latest,
      json_each(CASE WHEN json_valid(latest.net_json) THEN latest.net_json ELSE '[]' END) j
      WHERE COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT IN ('lo', 'docker0')
        AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'br-%'
        AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'veth%'
    ),
    latest_net_tx_bytes = (
      SELECT COALESCE(SUM(COALESCE(json_extract(j.value, '$.tx_bytes_rate'), json_extract(j.value, '$.tx_bytes'), 0)), 0)
      FROM (
        SELECT mr.net_json FROM metrics_raw mr
        WHERE mr.host_id = hosts.host_id ORDER BY mr.ts DESC LIMIT 1
      ) latest,
      json_each(CASE WHEN json_valid(latest.net_json) THEN latest.net_json ELSE '[]' END) j
      WHERE COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT IN ('lo', 'docker0')
        AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'br-%'
        AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'veth%'
    )
WHERE EXISTS (
  SELECT 1 FROM metrics_raw mr WHERE mr.host_id = hosts.host_id
);

-- Phase 2: rebuild metrics_raw as slim WITHOUT ROWID table (retaining last 26h).
CREATE TABLE metrics_raw_new (
  host_id            TEXT    NOT NULL,
  ts                 INTEGER NOT NULL,
  cpu_load1          REAL,
  cpu_load5          REAL,
  cpu_load15         REAL,
  cpu_usage_pct      REAL,
  cpu_iowait         REAL,
  cpu_steal          REAL,
  cpu_count          INTEGER,
  mem_total          INTEGER,
  mem_available      INTEGER,
  mem_used_pct       REAL,
  swap_total         INTEGER,
  swap_used          INTEGER,
  swap_used_pct      REAL,
  net_rx_bytes       REAL,
  net_tx_bytes       REAL,
  net_rx_errors      INTEGER,
  net_tx_errors      INTEGER,
  uptime_seconds     INTEGER,
  psi_cpu_some_avg60 REAL,
  psi_mem_some_avg60 REAL,
  psi_io_some_avg60  REAL,
  disk_read_iops     REAL,
  disk_write_iops    REAL,
  disk_io_util_pct   REAL,
  tcp_established    INTEGER,
  tcp_time_wait      INTEGER,
  tcp_orphan         INTEGER,
  PRIMARY KEY (host_id, ts),
  FOREIGN KEY (host_id) REFERENCES hosts(host_id)
) WITHOUT ROWID;

INSERT INTO metrics_raw_new (
  host_id, ts,
  cpu_load1, cpu_load5, cpu_load15, cpu_usage_pct, cpu_iowait, cpu_steal, cpu_count,
  mem_total, mem_available, mem_used_pct,
  swap_total, swap_used, swap_used_pct,
  net_rx_bytes, net_tx_bytes, net_rx_errors, net_tx_errors,
  uptime_seconds,
  psi_cpu_some_avg60, psi_mem_some_avg60, psi_io_some_avg60,
  disk_read_iops, disk_write_iops, disk_io_util_pct,
  tcp_established, tcp_time_wait, tcp_orphan
)
SELECT
  mr.host_id, mr.ts,
  mr.cpu_load1, mr.cpu_load5, mr.cpu_load15, mr.cpu_usage_pct, mr.cpu_iowait, mr.cpu_steal, mr.cpu_count,
  mr.mem_total, mr.mem_available, mr.mem_used_pct,
  mr.swap_total, mr.swap_used, mr.swap_used_pct,
  CASE WHEN mr.net_json IS NOT NULL AND json_valid(mr.net_json) THEN (
    SELECT COALESCE(SUM(COALESCE(json_extract(j.value, '$.rx_bytes_rate'), json_extract(j.value, '$.rx_bytes'), 0)), 0)
    FROM json_each(mr.net_json) j
    WHERE COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT IN ('lo', 'docker0')
      AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'br-%'
      AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'veth%'
  ) ELSE NULL END,
  CASE WHEN mr.net_json IS NOT NULL AND json_valid(mr.net_json) THEN (
    SELECT COALESCE(SUM(COALESCE(json_extract(j.value, '$.tx_bytes_rate'), json_extract(j.value, '$.tx_bytes'), 0)), 0)
    FROM json_each(mr.net_json) j
    WHERE COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT IN ('lo', 'docker0')
      AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'br-%'
      AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'veth%'
  ) ELSE NULL END,
  CASE WHEN mr.net_json IS NOT NULL AND json_valid(mr.net_json) THEN (
    SELECT COALESCE(SUM(COALESCE(json_extract(j.value, '$.rx_errors'), 0)), 0)
    FROM json_each(mr.net_json) j
    WHERE COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT IN ('lo', 'docker0')
      AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'br-%'
      AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'veth%'
  ) ELSE NULL END,
  CASE WHEN mr.net_json IS NOT NULL AND json_valid(mr.net_json) THEN (
    SELECT COALESCE(SUM(COALESCE(json_extract(j.value, '$.tx_errors'), 0)), 0)
    FROM json_each(mr.net_json) j
    WHERE COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT IN ('lo', 'docker0')
      AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'br-%'
      AND COALESCE(json_extract(j.value, '$.iface'), json_extract(j.value, '$.interface'), '') NOT LIKE 'veth%'
  ) ELSE NULL END,
  mr.uptime_seconds,
  mr.psi_cpu_some_avg60, mr.psi_mem_some_avg60, mr.psi_io_some_avg60,
  CASE WHEN mr.disk_io_json IS NOT NULL AND json_valid(mr.disk_io_json) AND json_array_length(mr.disk_io_json) > 0 THEN (
    SELECT SUM(COALESCE(json_extract(j.value, '$.read_iops'), 0)) FROM json_each(mr.disk_io_json) j
  ) ELSE NULL END,
  CASE WHEN mr.disk_io_json IS NOT NULL AND json_valid(mr.disk_io_json) AND json_array_length(mr.disk_io_json) > 0 THEN (
    SELECT SUM(COALESCE(json_extract(j.value, '$.write_iops'), 0)) FROM json_each(mr.disk_io_json) j
  ) ELSE NULL END,
  CASE WHEN mr.disk_io_json IS NOT NULL AND json_valid(mr.disk_io_json) AND json_array_length(mr.disk_io_json) > 0 THEN (
    SELECT MAX(COALESCE(json_extract(j.value, '$.io_util_pct'), 0)) FROM json_each(mr.disk_io_json) j
  ) ELSE NULL END,
  mr.tcp_established, mr.tcp_time_wait, mr.tcp_orphan
FROM metrics_raw mr
WHERE mr.ts >= (SELECT MAX(ts) - 26 * 3600 FROM metrics_raw);

DROP TABLE metrics_raw;
ALTER TABLE metrics_raw_new RENAME TO metrics_raw;

CREATE TRIGGER deleted_host_metrics BEFORE INSERT ON metrics_raw
WHEN EXISTS (SELECT 1 FROM deleted_hosts WHERE host_id = NEW.host_id) BEGIN
  SELECT RAISE(ABORT, 'host_deleted');
END;

DELETE FROM sqlite_sequence WHERE name = 'metrics_raw';

-- Phase 3: rebuild metrics_hourly as slim WITHOUT ROWID table.
CREATE TABLE metrics_hourly_new (
  host_id                TEXT    NOT NULL,
  hour_ts                INTEGER NOT NULL,
  sample_count           INTEGER NOT NULL,
  cpu_usage_avg          REAL,
  cpu_usage_max          REAL,
  cpu_iowait_avg         REAL,
  cpu_steal_avg          REAL,
  cpu_load1_avg          REAL,
  cpu_load5_avg          REAL,
  cpu_load15_avg         REAL,
  mem_total              INTEGER,
  mem_available_min      INTEGER,
  mem_used_pct_avg       REAL,
  mem_used_pct_max       REAL,
  swap_total             INTEGER,
  swap_used_max          INTEGER,
  swap_used_pct_avg      REAL,
  swap_used_pct_max      REAL,
  uptime_min             INTEGER,
  net_rx_bytes_avg       REAL,
  net_rx_bytes_max       REAL,
  net_tx_bytes_avg       REAL,
  net_tx_bytes_max       REAL,
  net_rx_errors          INTEGER,
  net_tx_errors          INTEGER,
  psi_cpu_some_avg60_avg REAL,
  psi_mem_some_avg60_avg REAL,
  psi_io_some_avg60_avg  REAL,
  disk_read_iops_avg     REAL,
  disk_write_iops_avg    REAL,
  disk_io_util_pct_avg   REAL,
  disk_io_util_pct_max   REAL,
  tcp_established_avg    REAL,
  tcp_time_wait_avg      REAL,
  tcp_orphan_avg         REAL,
  PRIMARY KEY (host_id, hour_ts),
  FOREIGN KEY (host_id) REFERENCES hosts(host_id)
) WITHOUT ROWID;

INSERT INTO metrics_hourly_new (
  host_id, hour_ts, sample_count,
  cpu_usage_avg, cpu_usage_max, cpu_iowait_avg, cpu_steal_avg,
  cpu_load1_avg, cpu_load5_avg, cpu_load15_avg,
  mem_total, mem_available_min, mem_used_pct_avg, mem_used_pct_max,
  swap_total, swap_used_max, swap_used_pct_avg, swap_used_pct_max,
  uptime_min,
  net_rx_bytes_avg, net_rx_bytes_max, net_tx_bytes_avg, net_tx_bytes_max,
  net_rx_errors, net_tx_errors,
  psi_cpu_some_avg60_avg, psi_mem_some_avg60_avg, psi_io_some_avg60_avg,
  disk_read_iops_avg, disk_write_iops_avg, disk_io_util_pct_avg, disk_io_util_pct_max,
  tcp_established_avg, tcp_time_wait_avg, tcp_orphan_avg
)
SELECT
  mh.host_id, mh.hour_ts, mh.sample_count,
  mh.cpu_usage_avg, mh.cpu_usage_max, mh.cpu_iowait_avg, mh.cpu_steal_avg,
  mh.cpu_load1_avg, mh.cpu_load5_avg, mh.cpu_load15_avg,
  mh.mem_total, mh.mem_available_min, mh.mem_used_pct_avg, mh.mem_used_pct_max,
  mh.swap_total, mh.swap_used_max, mh.swap_used_pct_avg, mh.swap_used_pct_max,
  mh.uptime_min,
  mh.net_rx_bytes_avg, mh.net_rx_bytes_max, mh.net_tx_bytes_avg, mh.net_tx_bytes_max,
  mh.net_rx_errors, mh.net_tx_errors,
  mh.psi_cpu_some_avg60_avg, mh.psi_mem_some_avg60_avg, mh.psi_io_some_avg60_avg,
  CASE WHEN mh.disk_io_json IS NOT NULL AND json_valid(mh.disk_io_json) AND json_array_length(mh.disk_io_json) > 0 THEN (
    SELECT SUM(COALESCE(json_extract(j.value, '$.read_iops_avg'), 0)) FROM json_each(mh.disk_io_json) j
  ) ELSE NULL END,
  CASE WHEN mh.disk_io_json IS NOT NULL AND json_valid(mh.disk_io_json) AND json_array_length(mh.disk_io_json) > 0 THEN (
    SELECT SUM(COALESCE(json_extract(j.value, '$.write_iops_avg'), 0)) FROM json_each(mh.disk_io_json) j
  ) ELSE NULL END,
  CASE WHEN mh.disk_io_json IS NOT NULL AND json_valid(mh.disk_io_json) AND json_array_length(mh.disk_io_json) > 0 THEN (
    SELECT MAX(COALESCE(json_extract(j.value, '$.io_util_pct_avg'), 0)) FROM json_each(mh.disk_io_json) j
  ) ELSE NULL END,
  CASE WHEN mh.disk_io_json IS NOT NULL AND json_valid(mh.disk_io_json) AND json_array_length(mh.disk_io_json) > 0 THEN (
    SELECT MAX(COALESCE(json_extract(j.value, '$.io_util_pct_max'), 0)) FROM json_each(mh.disk_io_json) j
  ) ELSE NULL END,
  mh.tcp_established_avg, mh.tcp_time_wait_avg, mh.tcp_orphan_avg
FROM metrics_hourly mh;

DROP TABLE metrics_hourly;
ALTER TABLE metrics_hourly_new RENAME TO metrics_hourly;

-- Phase 4: convert tier2_snapshots to latest-only 1-row-per-host.
CREATE TABLE tier2_snapshots_new (
  host_id        TEXT    PRIMARY KEY,
  ts             INTEGER NOT NULL,
  ports_json     TEXT,
  systemd_json   TEXT,
  security_json  TEXT,
  docker_json    TEXT,
  disk_deep_json TEXT,
  software_json  TEXT,
  websites_json  TEXT,
  FOREIGN KEY (host_id) REFERENCES hosts(host_id)
);

INSERT INTO tier2_snapshots_new (
  host_id, ts, ports_json, systemd_json, security_json,
  docker_json, disk_deep_json, software_json, websites_json
)
SELECT
  t.host_id,
  t.ts,
  t.ports_json,
  t.systemd_json,
  t.security_json,
  t.docker_json,
  COALESCE(t.disk_deep_json, (
    SELECT t2.disk_deep_json FROM tier2_snapshots t2
    WHERE t2.host_id = t.host_id AND t2.disk_deep_json IS NOT NULL
    ORDER BY t2.ts DESC LIMIT 1
  )),
  t.software_json,
  t.websites_json
FROM tier2_snapshots t
WHERE t.id = (
  SELECT t3.id FROM tier2_snapshots t3
  WHERE t3.host_id = t.host_id
  ORDER BY t3.ts DESC, t3.id DESC
  LIMIT 1
);

DROP TABLE tier2_snapshots;
ALTER TABLE tier2_snapshots_new RENAME TO tier2_snapshots;

CREATE TRIGGER deleted_host_tier2 BEFORE INSERT ON tier2_snapshots
WHEN EXISTS (SELECT 1 FROM deleted_hosts WHERE host_id = NEW.host_id) BEGIN
  SELECT RAISE(ABORT, 'host_deleted');
END;

DELETE FROM sqlite_sequence WHERE name = 'tier2_snapshots';

-- Phase 5: lift workstation_reports.payload onto workstations and drop column.
ALTER TABLE workstations ADD COLUMN latest_payload TEXT;
ALTER TABLE workstations ADD COLUMN latest_report_received_at INTEGER;
ALTER TABLE workstations ADD COLUMN latest_report_finished_at INTEGER;
ALTER TABLE workstations ADD COLUMN latest_report_id TEXT;

UPDATE workstations
SET latest_payload = (
      SELECT r.payload FROM workstation_reports r
      WHERE r.workstation_id = workstations.id
      ORDER BY r.finished_at DESC, r.received_at DESC, r.report_id DESC LIMIT 1
    ),
    latest_report_received_at = (
      SELECT r.received_at FROM workstation_reports r
      WHERE r.workstation_id = workstations.id
      ORDER BY r.finished_at DESC, r.received_at DESC, r.report_id DESC LIMIT 1
    ),
    latest_report_finished_at = (
      SELECT r.finished_at FROM workstation_reports r
      WHERE r.workstation_id = workstations.id
      ORDER BY r.finished_at DESC, r.received_at DESC, r.report_id DESC LIMIT 1
    ),
    latest_report_id = (
      SELECT r.report_id FROM workstation_reports r
      WHERE r.workstation_id = workstations.id
      ORDER BY r.finished_at DESC, r.received_at DESC, r.report_id DESC LIMIT 1
    )
WHERE EXISTS (
  SELECT 1 FROM workstation_reports r WHERE r.workstation_id = workstations.id
);

ALTER TABLE workstation_reports DROP COLUMN payload;

INSERT INTO _migrations(name) VALUES ('0039_slim_storage') ON CONFLICT(name) DO NOTHING;
