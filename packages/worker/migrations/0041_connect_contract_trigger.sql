-- Bump Connect server configuration revision whenever billing/contract fields change.
CREATE TRIGGER connect_host_contract AFTER UPDATE OF cost_amount_cny, paid_at, renews_at, bandwidth_mbps, traffic_quota_gb, traffic_reset_day ON hosts BEGIN
  UPDATE connect_server_versions SET revision = revision + 1 WHERE server_id = NEW.host_id;
END;

INSERT INTO _migrations(name) VALUES ('0041_connect_contract_trigger') ON CONFLICT(name) DO NOTHING;
