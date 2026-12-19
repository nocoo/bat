#!/usr/bin/env bash
set -euo pipefail

mode="${1:-all}"
case "$mode" in
	--ts) run_ts=1; run_rust=0 ;;
	--rust) run_ts=0; run_rust=1 ;;
	all) run_ts=1; run_rust=1 ;;
	*)
		echo "usage: check-coverage.sh [--ts|--rust|all]" >&2
		exit 2
		;;
esac

ts_threshold="${TS_THRESHOLD:-90}"
rust_threshold="${RUST_THRESHOLD:-80}"
failed=0

run_ts_suite() {
	local pkg="$1"
	local label="$2"
	local pkg_dir="packages/${pkg}"
	local output
	rm -rf "${pkg_dir}/coverage"
	if ! output=$(cd "$pkg_dir" && bun test --coverage --coverage-reporter=text --coverage-reporter=lcov --coverage-dir=coverage src 2>&1); then
		echo "✘ ${label}: unit tests failed"
		echo "$output"
		return 1
	fi
	if [ ! -f "${pkg_dir}/coverage/lcov.info" ]; then
		echo "✘ ${label}: missing ${pkg_dir}/coverage/lcov.info" >&2
		echo "$output"
		return 1
	fi
	echo "✔ ${label}: unit tests passed"
}

merge_and_check_ts_lcov() {
	mkdir -p coverage
	bun -e '
		import { existsSync, readFileSync, writeFileSync } from "node:fs";
		const threshold = Number(process.argv[1]);
		const pkgs = ["shared", "cli", "ui", "worker"];
		const out: string[] = [];
		let lf = 0, lh = 0, fnf = 0, fnh = 0;
		for (const pkg of pkgs) {
			const file = `packages/${pkg}/coverage/lcov.info`;
			if (!existsSync(file)) throw new Error(`missing ${file}`);
			const text = readFileSync(file, "utf8");
			let keep = false;
			for (const raw of text.split(/\r?\n/)) {
				if (raw.startsWith("SF:")) {
					const sf = raw.slice(3).trim().replace(/^\.\//, "");
					keep = !sf.startsWith("../") && !sf.startsWith("/");
					if (keep) out.push(`SF:packages/${pkg}/${sf}`);
					continue;
				}
				if (!keep) continue;
				if (raw.startsWith("LF:")) lf += Number(raw.slice(3)) || 0;
				else if (raw.startsWith("LH:")) lh += Number(raw.slice(3)) || 0;
				else if (raw.startsWith("FNF:")) fnf += Number(raw.slice(4)) || 0;
				else if (raw.startsWith("FNH:")) fnh += Number(raw.slice(4)) || 0;
				if (raw.length > 0) out.push(raw);
			}
		}
		writeFileSync("coverage/lcov.info", `${out.join("\n")}\n`, "utf8");
		const linesPct = lf === 0 ? 0 : (lh / lf) * 100;
		const funcsPct = fnf === 0 ? 0 : (fnh / fnf) * 100;
		console.log(`TS aggregate LCOV: lines ${linesPct.toFixed(2)}% (${lh}/${lf}), functions ${funcsPct.toFixed(2)}% (${fnh}/${fnf})`);
		if (lf === 0 || linesPct < threshold || fnf === 0 || funcsPct < threshold) {
			console.error(`✘ TS aggregate coverage below ${threshold}%`);
			process.exit(1);
		}
		console.log(`✔ TS aggregate coverage >= ${threshold}%`);
	' "$ts_threshold"
}

check_rust_coverage() {
	if ! command -v cargo-llvm-cov >/dev/null 2>&1; then
		echo "cargo-llvm-cov is required; install it before running Rust coverage" >&2
		return 1
	fi
	if ! rustup run nightly rustc --version >/dev/null 2>&1; then
		echo "nightly Rust with llvm-tools-preview is required; stable is not accepted" >&2
		return 1
	fi
	local output
	if ! output=$(cargo +nightly llvm-cov \
		--locked \
		--fail-under-lines "$rust_threshold" \
		--fail-under-functions "$rust_threshold" \
		--fail-under-regions "$rust_threshold" \
		--manifest-path probe/Cargo.toml 2>&1); then
		printf '%s\n' "$output" | tail -20
		echo "✘ probe: line/function/region coverage below ${rust_threshold}% or tests failed"
		return 1
	fi
	printf '%s\n' "$output" | tail -4
	echo "✔ probe: line/function/region coverage ≥ ${rust_threshold}%"
}

if [ "$run_ts" = 1 ]; then
	run_ts_suite shared "@bat/shared" || failed=1
	ts_logs=$(mktemp -d "${TMPDIR:-/tmp}/bat-ts-cov-XXXXXX")
	run_ts_suite worker "@bat/worker" >"$ts_logs/worker.log" 2>&1 &
	pid_worker=$!
	(
		run_ts_suite ui "@bat/ui" || exit 1
		run_ts_suite cli "@nocoo/bat" || exit 1
	) >"$ts_logs/ui-cli.log" 2>&1 &
	pid_ui_cli=$!
	wait "$pid_worker" || failed=1
	wait "$pid_ui_cli" || failed=1
	cat "$ts_logs/worker.log" "$ts_logs/ui-cli.log"
	rm -rf "$ts_logs"
	if [ "$failed" = 0 ]; then
		merge_and_check_ts_lcov || failed=1
	fi
fi

if [ "$run_rust" = 1 ]; then
	check_rust_coverage || failed=1
fi

exit "$failed"
