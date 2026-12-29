# Bat

VPS monitoring monorepo: Rust probe (`probe/`), CF Worker API+SPA (`packages/worker/`), Vite UI (`packages/ui/`), shared (`packages/shared/`), `@nocoo/bat` CLI (`packages/cli/`).
Docs: [README](README.md) · [Docs](docs/README.md) · [Arch](docs/02-architecture.md) · [Testing](docs/07-testing.md) · [Dev](docs/21-development.md) · [Connect](docs/22-connect.md) · [Env](docs/23-local-environments.md) · [Workstations](docs/24-workstations.md) · [Retrospective](Retrospective.md)

## Commands & Pitfalls

- Toolchain: Bun 1.5.0 native (`bun check` / `bun lint` / `bun fmt` / `bun test` / `bun build --library`, configured via `bunfig.toml`, no Turbo/Biome/Vitest/pnpm), Node 22+ (CLI), stable Rust, nightly `cargo-llvm-cov`, Chromium (`packages/ui`).
- Bindings (`packages/worker/cloudflare.config.ts`): D1 `bat-db` (`89d4d080-3f18-4a40-a118-9f97c5cce2ae`), optional `BAT_KV`, Connect DO; secrets in `packages/worker/.dev.vars`, `packages/ui/.env.local`.
- Cloudflare CLI (`cf@1.0.0`): in `packages/worker/`, run `cf workers types --mode production`, `cf build --mode production` (Build Output v1 in `.cloudflare/output`), `cf deploy --prebuilt --dry-run --mode production`, `cf dev --mode runtime -- --host 127.0.0.1 --port 0` (via `bun run dev`), and `cf d1 migrations apply 89d4d080-3f18-4a40-a118-9f97c5cce2ae --dir packages/worker/migrations`.
- Dev: `bun run dev` (`bat.dev.hexly.ai`, `:7025` Demo; `--mode e2e` for E2E); stop launcher before `bun run demo:reset`.
- Run `bun run build` before L2–L4 so Worker assets exist; unset `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CF_API_TOKEN`.
- Checks & cov: `bun run check` (`fmt --check` + `lint --max-warnings=0` + `typecheck`); `bun run test:unit:coverage`; `cargo {test,clippy --locked --all-features -- -D warnings,fmt --check} --manifest-path probe/Cargo.toml`.
- L2/L3/P1: `bun run --cwd packages/worker test:e2e`, `bun run test:environments`, `bun scripts/quality/{runtime-kv,probe-integration,verify-package}.mjs`.
- E2E & musl: `bun run test:e2e:pw` (`:smoke`), `bun run capture:environments`; `probe/Dockerfile.build` uses `apple/container` (`--dns <ip>`).

## Invariants

- Single Worker: `bat.hexly.ai` uses CF Access; `bat-ingest.worker.hexly.ai` uses `BAT_WRITE_KEY`/`BAT_READ_KEY`. For `/api/live`, follow `system1-live` (short-circuited in `packages/worker/src/entry.ts`).
- Gateway `7025` boots Demo from `scripts/environments/fixtures/recorded.json`; test fixtures stay synthetic; only Prod uses Access.
- Apply prod D1 migrations before code via copy/rename (no destructive drop); E2E auto-discovers numbered migrations.
- `BAT_KV` is optional cache (falls back to D1); Connect uses DO + versioned keys—never log URLs, headers, or bodies.
- Keep MVVM boundaries and thin routes; `gate:routes` and `gate:pages` are structural checks, not assertion quality.
- Root `package.json` is version source (`scripts/release.ts` syncs snapshots); never run laptop `bun run deploy`/`cf deploy` (only `--dry-run`).
- `@nocoo/bat` (`packages/cli`, `bat`, Node 22+): `npm install` never registers tasks or collects data; creds in `~/.config/bat/workstation/`.
- Workstations are not hosts: enroll via Access + one-use PKCE; `batw_` keys only discover authorized targets, submit own reports, self-revoke.
- Connect workstation grants are explicit and read-only; connectivity reads require authorization on both workstation and target server.
- Workstation schedules run a 10-min user-session probe; tests use temp stores and fake executors, never real tasks or home ACL changes.
- Worker tests reject remote bindings/prod creds, init `_test_marker(env=test)`, check ownership before reset, and redirect Worker logs.
- Releases run `bun run release` (`gh` auth + green CI on exact commit); verify GitHub Release separately; probe upgrades are manual.
- CD ([pipeline.yml](.github/workflows/pipeline.yml)) migrates D1 (UUID `89d4d080-3f18-4a40-a118-9f97c5cce2ae`) + deploys `b1-cf-output` (`packages/worker/.cloudflare/output`) via `cf@1.0.0` on `main`; `probe-release.yml` handles R2 uploads via `cf r2 objects put`.
- R2 retention keeps 3 newest `X.Y.Z` dirs + `latest/` under `zhe/apps/bat/` via serialized `prune-probe-releases.py` (see Dev doc).

## Quality Exceptions

Follows `system1-quality` ([quality-slots.yml](.github/workflows/quality-slots.yml), `quality / Z1: Gate` required on `main`).

- All 12 slots enforced (`N/A`: none); TS L1 uses `bun test` + `base-ci` `lcov_gate.ts` (>=90% lines/functions, no `BRF/BRH` branch records in Bun LCOV; Views and 9 pure-type/const/re-export files excluded: `shared/src/{connect,identity,metrics,tier2}.ts`, `ui/src/lib/{access,version}.ts`, `worker/src/repos/{connect-products,connect,workstations}.ts`); Rust `cargo-llvm-cov` omits branches (80% line/fn/region).
- `bun lint` gaps vs Biome: no CSS/HTML rules (`css/*`, `html/*`), no `performance/noDelete` rule (only `eslint/no-delete-var`), and no `security/noSecrets` rule (covered by G1 `gitleaks`).
- Native scheduler acceptance and probe upgrades are `manual`. Hooks (`.githooks/` via `git config core.hooksPath .githooks`) stay check-only.

## Resources & Isolation

| Lane  | Endpoint / State                                              | Boundary                                                                |
| ----- | ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Dev   | `:7025` (`bat.dev.hexly.ai`), `.cloudflare/environments/demo` | Persistent Demo; explicit Prod only; no tests                           |
| L2–L4 | Ephemeral ports, `.cloudflare/environments/e2e-<uuid>`        | Fresh D1/KV/DO; serial; no L3/L4 overlap; `.cloudflare/` state isolated |
| Prod  | `bat.hexly.ai` · `bat-ingest.worker.hexly.ai`                 | Read-only unless deployment is authorized                               |
