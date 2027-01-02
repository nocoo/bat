// @bat/shared — per-host billing derivation (CNY).
//
// A host carries three manual inputs: the amount paid for the current period,
// the date of that payment and the next payment / expiry date. Everything the
// dashboard shows (period length, daily cost, renewal countdown) is derived
// from those three, so the Worker and the UI can never disagree.
//
// Dates are calendar dates (`YYYY-MM-DD`), not instants. They are parsed as
// UTC midnight, so a countdown never shifts with the reader's time zone and a
// period is always a whole number of days.

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** The billing inputs a host stores, all three set or all three null. */
export interface BillingFields {
	/** Amount paid for the current period, in yuan. */
	cost_amount_cny: number | null;
	/** Last payment date (`YYYY-MM-DD`). */
	paid_at: string | null;
	/** Next payment / expiry date (`YYYY-MM-DD`). */
	renews_at: string | null;
}

/**
 * The contract inputs a host stores next to its billing. Unlike the billing
 * trio they are independent: each one is set or null on its own, so a host
 * can carry a price but no bandwidth, or a quota without a reset day.
 */
export interface ContractFields {
	/** Port bandwidth as entered, in Mbps. */
	bandwidth_mbps: number | null;
	/** Monthly traffic allowance, in GB. */
	traffic_quota_gb: number | null;
	/** Calendar day of month the traffic counter resets (1–31). */
	traffic_reset_day: number | null;
}

/**
 * Parse a `YYYY-MM-DD` calendar date into UTC midnight.
 * Returns null for anything that is not a real calendar day
 * (`2026-02-30`, `2026-13-01`, `20260101`, …).
 */
export function parseCalendarDate(value: string | null | undefined): number | null {
	if (typeof value !== "string") return null;
	const match = CALENDAR_DATE.exec(value);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	if (month < 1 || month > 12 || day < 1 || day > 31) return null;
	const timestamp = Date.UTC(year, month - 1, day);
	const date = new Date(timestamp);
	// Years below 100 are mapped into the 1900s by Date.UTC — restore them.
	if (year >= 0 && year < 100) date.setUTCFullYear(year);
	if (
		date.getUTCFullYear() !== year ||
		date.getUTCMonth() !== month - 1 ||
		date.getUTCDate() !== day
	) {
		return null;
	}
	return date.getTime();
}

/**
 * Whole calendar days between the payment date and the renewal date.
 * Null when either date is missing or when the renewal precedes the payment.
 * The same day yields 0 — a zero-length period, not a usable one.
 */
export function billingPeriodDays(
	paidAt: string | null | undefined,
	renewsAt: string | null | undefined,
): number | null {
	const paid = parseCalendarDate(paidAt);
	const renews = parseCalendarDate(renewsAt);
	if (paid === null || renews === null) return null;
	const days = (renews - paid) / MS_PER_DAY;
	if (days < 0) return null;
	return days;
}

/**
 * Amount per day for the current period.
 * Null when the amount is missing or the period is not positive.
 * The raw quotient is returned — rounding happens at the display edge.
 */
export function dailyCostCny(
	amount: number | null | undefined,
	paidAt: string | null | undefined,
	renewsAt: string | null | undefined,
): number | null {
	if (typeof amount !== "number" || !Number.isFinite(amount)) return null;
	const days = billingPeriodDays(paidAt, renewsAt);
	if (days === null || days <= 0) return null;
	return amount / days;
}

/**
 * Whole calendar days from `today` to the renewal date.
 * Negative when the renewal is overdue, 0 on the day itself.
 */
export function daysUntilRenewal(
	renewsAt: string | null | undefined,
	today: string | null | undefined,
): number | null {
	const renews = parseCalendarDate(renewsAt);
	const day = parseCalendarDate(today);
	if (renews === null || day === null) return null;
	return (renews - day) / MS_PER_DAY;
}

/** How urgent a renewal is — drives the destructive / warning / muted colours. */
export type RenewalTone = "muted" | "warning" | "overdue";

/** A renewal inside a week is a warning; an overdue one is destructive. */
export function renewalTone(days: number | null): RenewalTone {
	if (days === null) return "muted";
	if (days < 0) return "overdue";
	if (days <= 7) return "warning";
	return "muted";
}

/** Countdown for the detail card: `Renews in 112 days`, `Due today`,
 *  `Overdue by 3 days`. */
export function renewalCountdownLabel(days: number | null): string | null {
	if (days === null) return null;
	if (days < 0) {
		const late = -days;
		return `Overdue by ${late} ${late === 1 ? "day" : "days"}`;
	}
	if (days === 0) return "Due today";
	return `Renews in ${days} ${days === 1 ? "day" : "days"}`;
}

/** Countdown badge for the host list: `112d left`, `due today`, `3d overdue`. */
export function renewalBadgeLabel(days: number | null): string | null {
	if (days === null) return null;
	if (days < 0) return `${-days}d overdue`;
	if (days === 0) return "due today";
	return `${days}d left`;
}

/** Days in an average year — the bridge from a daily rate to a monthly one. */
export const DAYS_PER_YEAR = 365.25;

/** Monthly equivalent of a daily rate: `daily × 365.25 / 12`. */
export function monthlyEquivalentCny(dailyCny: number): number {
	return (dailyCny * DAYS_PER_YEAR) / 12;
}

/** A number with at most two decimal places. */
function hasAtMostTwoDecimals(value: number): boolean {
	const scaled = value * 100;
	return Math.abs(scaled - Math.round(scaled)) < 1e-9;
}

export type BillingValidation =
	{ ok: true; value: BillingFields & ContractFields } | { ok: false; error: string };

const BILLING_KEYS = ["cost_amount_cny", "paid_at", "renews_at"] as const;
const CONTRACT_KEYS = ["bandwidth_mbps", "traffic_quota_gb", "traffic_reset_day"] as const;
const ALL_CONTRACT_KEYS = [...BILLING_KEYS, ...CONTRACT_KEYS] as const;
type ContractKey = (typeof CONTRACT_KEYS)[number];

/** Upper bound of the two counter fields: one million Mbps / GB. */
const CONTRACT_COUNT_MAX = 1_000_000;

export const EMPTY_HOST_CONTRACT: BillingFields & ContractFields = {
	cost_amount_cny: null,
	paid_at: null,
	renews_at: null,
	bandwidth_mbps: null,
	traffic_quota_gb: null,
	traffic_reset_day: null,
};

/** Project the six contract/billing fields from any host row or DTO. */
export function extractHostContract(
	fields: Partial<BillingFields & ContractFields>,
): BillingFields & ContractFields {
	return {
		cost_amount_cny: fields.cost_amount_cny ?? null,
		paid_at: fields.paid_at ?? null,
		renews_at: fields.renews_at ?? null,
		bandwidth_mbps: fields.bandwidth_mbps ?? null,
		traffic_quota_gb: fields.traffic_quota_gb ?? null,
		traffic_reset_day: fields.traffic_reset_day ?? null,
	};
}

function validateBillingTriple(
	amount: unknown,
	paidAt: unknown,
	renewsAt: unknown,
): BillingFields | string {
	const nullCount = [amount, paidAt, renewsAt].filter((value) => value === null).length;
	if (nullCount === BILLING_KEYS.length) {
		return { cost_amount_cny: null, paid_at: null, renews_at: null };
	}
	if (nullCount > 0) {
		return "cost_amount_cny, paid_at and renews_at must all be set or all be null";
	}
	if (
		typeof amount !== "number" ||
		!Number.isFinite(amount) ||
		amount < 0 ||
		!hasAtMostTwoDecimals(amount)
	) {
		return "cost_amount_cny must be a non-negative number with at most two decimals";
	}
	if (typeof paidAt !== "string" || parseCalendarDate(paidAt) === null) {
		return "paid_at must be a YYYY-MM-DD calendar date";
	}
	if (typeof renewsAt !== "string" || parseCalendarDate(renewsAt) === null) {
		return "renews_at must be a YYYY-MM-DD calendar date";
	}
	if (renewsAt <= paidAt) {
		return "renews_at must be after paid_at";
	}
	return { cost_amount_cny: amount, paid_at: paidAt, renews_at: renewsAt };
}

function findUnknownContractKey(record: Record<string, unknown>): string | null {
	const allowed = new Set<string>(ALL_CONTRACT_KEYS);
	for (const key of Object.keys(record)) {
		if (!allowed.has(key)) return key;
	}
	return null;
}

/**
 * Validate the body of `PATCH /api/hosts/:id/billing`.
 *
 * The three billing fields are all-or-nothing: either every one of them is
 * null (billing cleared) or every one of them carries a value. Amounts are
 * finite, non-negative and carry at most two decimals; dates are real
 * calendar days and the renewal date falls strictly after the payment date.
 *
 * The three contract fields are optional and independent: a missing key
 * means null, and each present value must be a positive integer up to one
 * million (the reset day only up to 31). The route replaces the whole
 * contract, so a body without contract keys clears whatever was stored.
 */
export function validateBillingInput(body: unknown): BillingValidation {
	if (typeof body !== "object" || body === null || Array.isArray(body)) {
		return { ok: false, error: "Request body must be a JSON object" };
	}
	const record = body as Record<string, unknown>;
	for (const key of BILLING_KEYS) {
		if (!(key in record)) {
			return { ok: false, error: `${key} is required` };
		}
	}
	const contract = validateContractFields(record);
	if (typeof contract === "string") {
		return { ok: false, error: contract };
	}
	const billing = validateBillingTriple(record.cost_amount_cny, record.paid_at, record.renews_at);
	if (typeof billing === "string") {
		return { ok: false, error: billing };
	}
	return { ok: true, value: { ...contract, ...billing } };
}

/**
 * Validate full contract replacement (`PUT /api/hosts/:id/contract`).
 *
 * Omitting all three billing keys clears billing (all null); providing only
 * some of them is rejected. Unknown keys are rejected.
 */
export function validateContractReplace(body: unknown): BillingValidation {
	if (typeof body !== "object" || body === null || Array.isArray(body)) {
		return { ok: false, error: "Request body must be a JSON object" };
	}
	const record = body as Record<string, unknown>;
	const unknown = findUnknownContractKey(record);
	if (unknown !== null) {
		return { ok: false, error: `Unknown contract field: ${unknown}` };
	}
	const presentBilling = BILLING_KEYS.filter((key) => key in record);
	if (presentBilling.length > 0 && presentBilling.length < BILLING_KEYS.length) {
		return {
			ok: false,
			error: "cost_amount_cny, paid_at and renews_at must all be set or all be null",
		};
	}
	const billing =
		presentBilling.length === 0
			? { cost_amount_cny: null, paid_at: null, renews_at: null }
			: validateBillingTriple(record.cost_amount_cny, record.paid_at, record.renews_at);
	if (typeof billing === "string") {
		return { ok: false, error: billing };
	}
	const contract = validateContractFields(record);
	if (typeof contract === "string") {
		return { ok: false, error: contract };
	}
	return { ok: true, value: { ...contract, ...billing } };
}

/**
 * Validate partial contract update (`PATCH /api/hosts/:id/contract`).
 *
 * Merges present keys onto `current`, preserving omitted fields. Rejects
 * empty objects and unknown keys.
 */
export function validateContractPatch(
	body: unknown,
	current: BillingFields & ContractFields,
): BillingValidation {
	if (typeof body !== "object" || body === null || Array.isArray(body)) {
		return { ok: false, error: "Request body must be a JSON object" };
	}
	const record = body as Record<string, unknown>;
	if (Object.keys(record).length === 0) {
		return { ok: false, error: "At least one contract field is required" };
	}
	const unknown = findUnknownContractKey(record);
	if (unknown !== null) {
		return { ok: false, error: `Unknown contract field: ${unknown}` };
	}
	const touchesBilling = BILLING_KEYS.some((key) => key in record);
	const billing = touchesBilling
		? validateBillingTriple(
				"cost_amount_cny" in record ? record.cost_amount_cny : current.cost_amount_cny,
				"paid_at" in record ? record.paid_at : current.paid_at,
				"renews_at" in record ? record.renews_at : current.renews_at,
			)
		: {
				cost_amount_cny: current.cost_amount_cny,
				paid_at: current.paid_at,
				renews_at: current.renews_at,
			};
	if (typeof billing === "string") {
		return { ok: false, error: billing };
	}
	const bandwidth =
		"bandwidth_mbps" in record
			? validateContractCount(record, "bandwidth_mbps", CONTRACT_COUNT_MAX)
			: current.bandwidth_mbps;
	if (typeof bandwidth === "string") return { ok: false, error: bandwidth };
	const quota =
		"traffic_quota_gb" in record
			? validateContractCount(record, "traffic_quota_gb", CONTRACT_COUNT_MAX)
			: current.traffic_quota_gb;
	if (typeof quota === "string") return { ok: false, error: quota };
	const resetDay =
		"traffic_reset_day" in record
			? validateContractCount(record, "traffic_reset_day", 31)
			: current.traffic_reset_day;
	if (typeof resetDay === "string") return { ok: false, error: resetDay };
	return {
		ok: true,
		value: {
			...billing,
			bandwidth_mbps: bandwidth,
			traffic_quota_gb: quota,
			traffic_reset_day: resetDay,
		},
	};
}

/** Validate one optional contract counter: null (or missing), or a whole
 *  number inside `[1, max]` — never zero, never fractional. */
function validateContractCount(
	record: Record<string, unknown>,
	key: ContractKey,
	max: number,
): number | null | string {
	if (!(key in record) || record[key] === null) return null;
	const value = record[key];
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return `${key} must be a whole number`;
	}
	if (!Number.isInteger(value)) {
		return `${key} must be a whole number, not a fraction`;
	}
	if (value < 1 || value > max) {
		return `${key} must be between 1 and ${max}`;
	}
	return value;
}

/**
 * Validate the three independent contract fields. A missing key reads as
 * null; every present value must be a positive integer (the reset day inside
 * 1–31, the counters up to one million).
 */
function validateContractFields(record: Record<string, unknown>): ContractFields | string {
	const bandwidth = validateContractCount(record, "bandwidth_mbps", CONTRACT_COUNT_MAX);
	if (typeof bandwidth === "string") return bandwidth;
	const quota = validateContractCount(record, "traffic_quota_gb", CONTRACT_COUNT_MAX);
	if (typeof quota === "string") return quota;
	const resetDay = validateContractCount(record, "traffic_reset_day", 31);
	if (typeof resetDay === "string") return resetDay;
	return {
		bandwidth_mbps: bandwidth,
		traffic_quota_gb: quota,
		traffic_reset_day: resetDay,
	};
}

/**
 * Bandwidth as the reader expects it: below one gigabit the Mbps figure
 * stands (`500 Mbps`); from 1000 up it becomes gigabits with a single
 * decimal at most and no trailing `.0` (`1 Gbps`, `2.5 Gbps`).
 */
export function formatBandwidthMbps(mbps: number | null | undefined): string | null {
	if (mbps === null || mbps === undefined || !Number.isFinite(mbps)) return null;
	if (mbps < 1000) return `${mbps} Mbps`;
	const gbps = mbps / 1000;
	if (Number.isInteger(gbps)) return `${gbps} Gbps`;
	return `${Math.round(gbps * 10) / 10} Gbps`;
}

/** The monthly traffic allowance exactly as entered: `500 GB`, `1000 GB`. */
export function formatTrafficQuotaGb(gb: number | null | undefined): string | null {
	if (gb === null || gb === undefined || !Number.isFinite(gb)) return null;
	return `${gb} GB`;
}

/** The day of month as an English ordinal: `1st`, `2nd`, `3rd`, `21st`. */
export function ordinalDayOfMonth(day: number | null | undefined): string | null {
	if (day === null || day === undefined || !Number.isInteger(day)) return null;
	const tens = day % 100;
	if (tens >= 11 && tens <= 13) return `${day}th`;
	switch (day % 10) {
		case 1:
			return `${day}st`;
		case 2:
			return `${day}nd`;
		case 3:
			return `${day}rd`;
		default:
			return `${day}th`;
	}
}

/**
 * The day the traffic counter resets, compactly: `1st`. Cells that have
 * room use the sentence form instead.
 */
export function formatResetDayCompact(day: number | null | undefined): string | null {
	return ordinalDayOfMonth(day);
}

/** The reset day as a sentence, for tooltips and detail rows:
 *  `resets on the 1st`. */
export function formatResetDayLong(day: number | null | undefined): string | null {
	const ordinal = ordinalDayOfMonth(day);
	return ordinal === null ? null : `resets on the ${ordinal}`;
}

/** The monthly traffic allowance with its period: `500 GB/mo`. */
export function formatMonthlyTrafficGb(gb: number | null | undefined): string | null {
	const quota = formatTrafficQuotaGb(gb);
	return quota === null ? null : `${quota}/mo`;
}
