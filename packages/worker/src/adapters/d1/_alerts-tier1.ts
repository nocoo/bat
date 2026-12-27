// D1 persistence for tier-1 / tier-3 / signal-expansion alerts.
// Pure rule evaluator lives in `domain/alerts/evaluate.ts`; this module
// owns reading current alert state, planning the diff, and writing the
// reconciliation batch. Re-exports `evaluateRules` so the existing
// services-era unit tests can keep importing from one place.

import type { MetricsPayload } from "@bat/shared";

import { evaluateRules } from "../../domain/alerts/evaluate.js";
import type { AlertEvalResult } from "../../domain/alerts/types.js";
import type {
	AlertPendingSnapshotRow,
	AlertStateSnapshotRow,
	PreloadedAlertState,
} from "../../repos/types.js";

export type { AlertEvalResult };
export { evaluateRules };

function planAlertWrites(
	hostId: string,
	results: AlertEvalResult[],
	currentStates: Map<string, AlertStateSnapshotRow>,
	currentPending: Map<string, AlertPendingSnapshotRow>,
	now: number,
	db: D1Database,
): D1PreparedStatement[] {
	const writes: D1PreparedStatement[] = [];

	const upsertState = (r: AlertEvalResult, triggeredAt: number) =>
		db
			.prepare(
				`INSERT INTO alert_states (host_id, rule_id, severity, value, triggered_at, message)
VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT(host_id, rule_id) DO UPDATE SET
  severity = excluded.severity,
  value = excluded.value,
  message = excluded.message`,
			)
			.bind(hostId, r.ruleId, r.severity, r.value, triggeredAt, r.message);

	for (const result of results) {
		const state = currentStates.get(result.ruleId);
		const pending = currentPending.get(result.ruleId);

		if (result.durationSeconds === 0) {
			if (result.fired) {
				const stateChanged =
					!state ||
					state.severity !== result.severity ||
					state.value !== result.value ||
					state.message !== result.message;
				if (stateChanged) {
					writes.push(upsertState(result, state ? state.triggered_at : now));
				}
			} else if (state) {
				writes.push(
					db
						.prepare("DELETE FROM alert_states WHERE host_id = ? AND rule_id = ?")
						.bind(hostId, result.ruleId),
				);
			}
			continue;
		}

		if (result.fired) {
			if (pending) {
				const elapsed = now - pending.first_seen;
				if (elapsed >= result.durationSeconds) {
					const stateChanged =
						!state ||
						state.severity !== result.severity ||
						state.value !== result.value ||
						state.message !== result.message;
					if (stateChanged) {
						writes.push(upsertState(result, state ? state.triggered_at : now));
					}
				}
			} else {
				writes.push(
					db
						.prepare(
							`INSERT INTO alert_pending (host_id, rule_id, first_seen, last_value)
VALUES (?, ?, ?, ?)`,
						)
						.bind(hostId, result.ruleId, now, result.value),
				);
			}
		} else {
			if (pending) {
				writes.push(
					db
						.prepare("DELETE FROM alert_pending WHERE host_id = ? AND rule_id = ?")
						.bind(hostId, result.ruleId),
				);
			}
			if (state) {
				writes.push(
					db
						.prepare("DELETE FROM alert_states WHERE host_id = ? AND rule_id = ?")
						.bind(hostId, result.ruleId),
				);
			}
		}
	}

	return writes;
}

/**
 * Evaluate alerts and reconcile `alert_states` / `alert_pending`.
 * When `preloaded` is passed (from `ingestActiveHost`), skips D1 reads so
 * healthy ingests complete with zero extra round-trips and zero KV ops.
 */
export async function evaluateAlerts(
	db: D1Database,
	hostId: string,
	payload: MetricsPayload,
	now: number,
	preloaded?: PreloadedAlertState,
): Promise<void> {
	const results = evaluateRules(payload);

	let stateRows: AlertStateSnapshotRow[];
	let pendingRows: AlertPendingSnapshotRow[];
	if (preloaded) {
		stateRows = preloaded.states;
		pendingRows = preloaded.pending;
	} else {
		const [statesRes, pendingRes] = await db.batch([
			db
				.prepare(
					"SELECT rule_id, severity, value, message, triggered_at FROM alert_states WHERE host_id = ?",
				)
				.bind(hostId),
			db.prepare("SELECT rule_id, first_seen FROM alert_pending WHERE host_id = ?").bind(hostId),
		]);
		stateRows = (statesRes?.results ?? []) as AlertStateSnapshotRow[];
		pendingRows = (pendingRes?.results ?? []) as AlertPendingSnapshotRow[];
	}

	const currentStates = new Map(stateRows.map((r) => [r.rule_id, r]));
	const currentPending = new Map(pendingRows.map((r) => [r.rule_id, r]));

	const writes = planAlertWrites(hostId, results, currentStates, currentPending, now, db);
	if (writes.length === 0) {
		return;
	}

	await db.batch(writes);
}
