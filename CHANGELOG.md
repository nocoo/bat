# Changelog

## v4.2.8

### Changed

- Upgrade @nocoo/basalt to ^3.10.5 and polish mobile Safari & 6-Zone compliance (#766)

## v4.2.7

### Added

- Allow re-enabling deleted host ids
- Thorough host cleanup and contract crud
- Add contract crud and deleted host types

### Changed

- Bump ws override from ^8.23.0 to ^8.23.4 (#762)
- Bump vite from 8.4.5 to 8.4.6 (#760)
- Bump @cfworker/json-schema from 4.1.9 to 4.5.0 (#759)
- Bump @vitejs/plugin-react from 6.3.1 to 6.4.0 (#756)
- Bump cf from 1.1.0 to 1.4.0 (#754)

## v4.2.6

### Changed

- Harden /api/live per system1-live

## v4.2.5

### Changed

- Bypass do for workstation reports
- Eliminate hot-path kv writes
- Migrate bare HTML controls to Basalt primitives
- Normalize basalt spacing, padding, radii, ink, and shadows
- Revert basalt anti-clipping hacks and strip CSS overrides
- Bump @nocoo/basalt to ^3.10.0
- Bump @nocoo/basalt to ^3.8.0
- Bump @playwright/test from 1.66.0 to 1.66.1 (#753)
- Bump @cloudflare/vite-plugin from 2.0.3 to 2.2.3 (#746)
- Bump vite from 8.4.2 to 8.4.5 (#745)
- Bump @cloudflare/workers-types from 5.20261203.1 to 5.20261217.1 (#733)
- Bump react-router from 8.5.4 to 8.5.5 (#747)
- Bump @cfworker/json-schema from 4.1.8 to 4.1.9 (#751)

### Fixed

- Preserve flex layout on responsive ChartFrame sparklines

## v4.2.4

### Changed

- Compact allowlist port rows and form
- Normalize host detail rail typography
- Preserve configVersion 1 in bun.lock
- Bump vulnerable dependencies for G2 gate
- Bump base-ci to v2026.29

### Fixed

- Align host detail header and tags row
- Wrap active alerts message text

## v4.2.3

### Changed

- Upgrade @nocoo/basalt to 3.7.0 and adopt structured SidebarItem

### Performance

- Collapse monitoring host query and expand TTL caching

## v4.2.2

### Changed

- Migrate better-sqlite3 to bun:sqlite
- Migrate tooling to bun 1.5 and base-ci v2026.28

## v4.2.1

### Changed

- Bump base-ci workflows to v2026.27

## v4.2.0

### Changed

- Slim D1 metrics, tier2, and workstation storage
- Add retention indexes, cap raw retention at 26h, and expand KV caching
- Upgrade @nocoo/basalt to 3.6.3
- Bump vite 8.3.8 → 8.4.0 (#715)
- Bump vitest 5.1.1 → 5.1.2 (#713)
- Bump @vitest/coverage-v8 5.1.1 → 5.1.2 (#712)
- Bump react-router 8.5.2 → 8.5.3 (#709)
- Bump hono 4.13.19 → 4.13.23 (#707)
- Bump @types/react 19.3.0 → 19.3.3 (#706)
- Bump @types/node 26.6.6 → 26.6.11 (#705)
- Bump @biomejs/biome 2.6.8 → 2.6.9 (#704)
- Bump tailwind-merge 3.7.0 → 3.7.1 (#701)
- Prune React component render tests and raise vitest thresholds to 90/85
- Enable PR concurrency cancellation and upgrade base-ci to v2026.25
- Migrate to unified pipeline.yml (base-ci v2026.24)
- Initialize _test_marker in sqlite after local D1 migrations
- Use opt-level=0 in B1 probe build for faster incremental link
- Cache B1 non-LTO build and parallelize L4 browser tasks
- Parallelize L3 integration and trim B1 release LTO
- Parallelize TS package coverage checks
- Split L1 unit tests into TS and Rust jobs
- Upgrade base-ci to v2026.20
- Migrate release workflow to base-ci v2026.19 and production env (#714)
- Pin base-ci v2026.18, reuse B1 artifacts, and trim L4 to core smoke
- Upload B1 static and shared artifacts separately for L2 runtime
- Reuse B1 assets in L2 runtime and set 80% L1 coverage floor
- Align quality-slots and release to base-ci v2026.17
- Enforce allowOnly and passWithNoTests false in TS L1 vitest configs
- Cache Rust and Playwright assets and consolidate redundant E2E specs
- Bump base-ci to v2026.16
- Upgrade @nocoo/basalt to 3.6.0
- Bump jose 6.2.17 → 6.2.18 (#700)
- Bump vitest 5.1.0 → 5.1.1 (#698)
- Bump turbo 2.11.11 → 2.11.13 (#697)
- Bump react-router 8.5.1 → 8.5.2 (#696)
- Bump @vitest/coverage-v8 5.1.0 → 5.1.1 (#695)
- Bump recharts 3.10.1 → 3.11.0 (#694)
- Bump hono 4.13.18 → 4.13.19 (#691)
- Bump lint-staged 17.6.0 → 17.6.1 (#689)
- Bump @biomejs/biome 2.6.7 → 2.6.8 (#688)
- Bump better-sqlite3 13.1.1 → 13.2.0 (#685)
- Bump @playwright/test 1.65.0 → 1.65.1 (#680)
- Bump wrangler 4.156.2 → 4.165.0 (#657)
- Normalize AGENTS.md to system1 v2 standard

### Fixed

- Set SQLite busy_timeout in verifyOwnership during wrangler teardown
- Enforce zero warnings in ui package lint
- Migrate basalt-destructive tokens and E2E assertions to danger tokens for basalt 3.6.0
- Update rust url crate for RUSTSEC-2026-0592

### Removed

- Filter virtual interfaces/overlays and drop unused payload fields

## v4.1.10

### Changed

- Upgrade @nocoo/basalt to ^3.5.1 (#699)

## v4.1.9

### Changed

- Document Apple container CLI for probe cross-compile

## v4.1.8

### Added

- Add card grid view for workstations page
- Redesign host card grid with compact telemetry layout

### Changed

- Expect six workstations in demo L3 verification
- Polish card header spacing and skeleton proportions
- Seed six varied workstations in recorded demo catalog
- Refine host card grid spacing and alert hierarchy
- Upgrade @nocoo/basalt to 3.3.6 (#687)
- Bump @nocoo/basalt to 3.3.5
- Bump @nocoo/basalt to 3.3.4 (#682)
- Bump @nocoo/basalt to 3.3.4
- Bump turbo 2.11.10 → 2.11.11 (#678)
- Bump hono 4.13.17 → 4.13.18 (#677)
- Bump better-sqlite3 13.0.3 → 13.1.1 (#676)
- Bump @biomejs/biome 2.6.6 → 2.6.7 (#675)
- Bump lucide-react 1.70.0 → 1.72.0 (#672)
- Bump jose 6.2.15 → 6.2.17 (#663)
- Bump vite 8.3.5 → 8.3.8 (#661)
- Bump @vitejs/plugin-react 6.1.2 → 6.3.0 (#652)
- Resolve ci bun version from package.json

### Fixed

- Drop bun version pin from install-state gate

## v4.1.7

### Added

- Add card grid view for workstations page
- Redesign host card grid with compact telemetry layout

### Changed

- Polish card header spacing and skeleton proportions
- Seed six varied workstations in recorded demo catalog
- Refine host card grid spacing and alert hierarchy
- Upgrade @nocoo/basalt to 3.3.6 (#687)
- Bump @nocoo/basalt to 3.3.5
- Bump @nocoo/basalt to 3.3.4 (#682)
- Bump @nocoo/basalt to 3.3.4
- Bump turbo 2.11.10 → 2.11.11 (#678)
- Bump hono 4.13.17 → 4.13.18 (#677)
- Bump better-sqlite3 13.0.3 → 13.1.1 (#676)
- Bump @biomejs/biome 2.6.6 → 2.6.7 (#675)
- Bump lucide-react 1.70.0 → 1.72.0 (#672)
- Bump jose 6.2.15 → 6.2.17 (#663)
- Bump vite 8.3.5 → 8.3.8 (#661)
- Bump @vitejs/plugin-react 6.1.2 → 6.3.0 (#652)
- Resolve ci bun version from package.json

### Fixed

- Drop bun version pin from install-state gate

## v4.1.6

### Added

- Add card grid view for workstations page
- Redesign host card grid with compact telemetry layout

### Changed

- Seed six varied workstations in recorded demo catalog
- Refine host card grid spacing and alert hierarchy
- Upgrade @nocoo/basalt to 3.3.6 (#687)
- Bump @nocoo/basalt to 3.3.5
- Bump @nocoo/basalt to 3.3.4 (#682)
- Bump @nocoo/basalt to 3.3.4
- Bump turbo 2.11.10 → 2.11.11 (#678)
- Bump hono 4.13.17 → 4.13.18 (#677)
- Bump better-sqlite3 13.0.3 → 13.1.1 (#676)
- Bump @biomejs/biome 2.6.6 → 2.6.7 (#675)
- Bump lucide-react 1.70.0 → 1.72.0 (#672)
- Bump jose 6.2.15 → 6.2.17 (#663)
- Bump vite 8.3.5 → 8.3.8 (#661)
- Bump @vitejs/plugin-react 6.1.2 → 6.3.0 (#652)
- Resolve ci bun version from package.json

### Fixed

- Drop bun version pin from install-state gate

## v4.1.5

### Changed

- Bump @nocoo/basalt to 3.3.4
- Refresh PR checks after basalt 3.3.3 rebase
- Bump @nocoo/basalt to ^3.3.3
- Revert "fix(deps): patch basalt 3.3.2 SidebarDrawer sheet padding"
- Restore SidebarDrawer padding assertions
- Cover SidebarDrawer in shell navigation e2e
- Use basalt SidebarDrawer for mobile nav
- Pin @nocoo/basalt to 3.3.2
- Record final gate and release evidence

### Fixed

- Satisfy clippy map_unwrap_or on Rust 1.100
- Patch basalt 3.3.2 SidebarDrawer sheet padding

## v4.1.4

### Changed

- Record second review findings
- Run push-range regression in L1
- Record review fixes and refreshed gate timings
- Record measured System0 gate timings
- Reuse release probe and smoke E2E
- Migrate quality contract to System0
- Align structural gate labels
- Run System0 quality slots natively
- Add System0 gate infrastructure

### Fixed

- Poll CI state after watch exits
- Refresh install-state after lockfile updates
- Read Vitest JSON summaries
- Verify reused dependencies before cloning state
- Force-kill foreground pre-commit timeouts
- Isolate L1 gate probes in a temporary clone
- Skip deleted refs before checking tools
- Lint staged workflow deletions and renames
- Scan full tag history against the pushed remote
- Bound stage processes and timeouts
- Scan with the target gitleaks config
- Install Bun for the Z1 gate
- Build shared before L1 coverage
- Lint the snapshot checkout
- Enforce conditional S3 workflow lint
- Support captures from OID snapshots
- Clean failed snapshots safely
- Snapshot package-local binaries
- Bound staged secret scans
- Ignore generated quality cache
- Cover Rust types and serialize environment suites
- Enforce declared Bun and staged secret scans

### Removed

- Remove dead snapshot scripts

## v4.1.3

### Changed

- Record second review findings
- Run push-range regression in L1
- Record review fixes and refreshed gate timings
- Record measured System0 gate timings
- Reuse release probe and smoke E2E
- Migrate quality contract to System0
- Align structural gate labels
- Run System0 quality slots natively
- Add System0 gate infrastructure

### Fixed

- Refresh install-state after lockfile updates
- Read Vitest JSON summaries
- Verify reused dependencies before cloning state
- Force-kill foreground pre-commit timeouts
- Isolate L1 gate probes in a temporary clone
- Skip deleted refs before checking tools
- Lint staged workflow deletions and renames
- Scan full tag history against the pushed remote
- Bound stage processes and timeouts
- Scan with the target gitleaks config
- Install Bun for the Z1 gate
- Build shared before L1 coverage
- Lint the snapshot checkout
- Enforce conditional S3 workflow lint
- Support captures from OID snapshots
- Clean failed snapshots safely
- Snapshot package-local binaries
- Bound staged secret scans
- Ignore generated quality cache
- Cover Rust types and serialize environment suites
- Enforce declared Bun and staged secret scans

### Removed

- Remove dead snapshot scripts

## v4.1.2

### Added

- Centre host metrics with their readings
- Move host table readings into hover
- Seed a varied demo fleet on a rebased clock

### Changed

- Align collapsed SidebarBrand assertions with basalt 3.3
- Update shell e2e for basalt 3.3 layout
- Align app shell with basalt 3.3 sidebar and header
- Upgrade @nocoo/basalt to 3.3.3
- Migrate mobile navigation to basalt SidebarDrawer
- Pin release workflows to base-ci v2026.12
- Migrate to base-ci v2026.12 quality.yml strict slots

### Fixed

- Bump rustix past RUSTSEC-2026-0486
- Size host table columns by content
- Use returned instances in launcher signal handler
- Keep sidebar nav groups open by default for / redirect
- Use className padding on mobile nav sheet like surety

## v4.1.1

### Added

- Visual disk, cost tooltip and aligned countdown bars
- Split link and billing into visual columns
- Unfold the fleet table onto one line per column
- Give the fleet table one fixed rhythm
- Merge expiry and cost into one billing column, compact the table
- Speak the renewal and the contract in English
- Carry the host contract through every view
- Store and serve the host contract fields
- Add a switchable card view to the hosts page
- Price each host in the table and total the fleet in a footer
- Add the hosts view preference store
- Seed demo tags and host descriptions
- Show machine specs on the host list
- Expose disk size and description in overview
- Add disk size and description to host overview
- Seed the demo hosts with billing states
- Show the cost card, renewal countdown and fleet cost
- Carry the priced billing inputs in the host list
- Store and serve per-host billing
- Derive billing period, daily cost and countdown

### Changed

- Format the billing key semantics
- Pin the single-line fleet table rhythm
- Record the three 503 causes
- Follow the merged billing column and the English copy
- Seed varied host contract data across the catalog
- Cover the responsive host identity cell
- Note the overview disk size and description
- Refresh the overview baseline snapshots
- Cover the host list columns and description
- Capture the billing evidence at both widths
- Format the billing inventory tables
- Record the manual billing fields and the komari subset
- Cover the cost card, the countdown and the fleet cost
- Use basalt PageHeader on workstation detail
- 侧栏折叠展开按钮回归 basalt 默认
- 侧栏导航项沿用 basalt 链接与折叠默认形态
- 侧栏导航组改用 basalt SidebarGroup 默认结构
- Pin base-ci to v2026.10
- Bump version 4.0.1 → 4.0.2
- Bump @xyflow/react 12.12.0 → 12.12.1
- Bump @playwright/test 1.64.1 → 1.65.0
- Bump @biomejs/biome 2.6.4 → 2.6.6
- Bump vitest 5.0.5 → 5.1.0 and @vitest/coverage-v8 5.0.5 → 5.1.0
- Bump tailwindcss 4.3.3 → 4.3.5 and @tailwindcss/vite 4.3.3 → 4.3.5
- Bump lucide-react 1.61.0 → 1.70.0
- Bump @cfworker/json-schema 4.1.4 → 4.1.6
- Bump hono 4.13.13 → 4.13.17
- Align SidebarFooter user with basalt catalog
- Use basalt LinkButton in AppHeader actions
- Feed AppHeader breadcrumbs from one hook
- Align sidebar header mark with basalt catalog
- Run pre-push L2/G2 under bash for husky
- Record index-snapshot pre-commit enforcement in AGENTS.md
- Add pre-commit index-snapshot probes
- Run L1 on git index snapshot

### Fixed

- Keep the fleet table specs honest after the column split
- Widen Disk for its whole qualifier and set the badge pill height
- Trade whole columns at 1024 instead of hollow cells
- Give the identity cell its lines and the edges their padding
- Own the store check and tear down on signal
- Detect store holders regardless of the lock file
- Expire dead instances on environment revalidation
- Retry an expired environment switch once
- Recover local environments from restarts and dead workers
- Isolate instance assets and own worker process group
- Say the reset day once in the contract card
- Give the identity cell back the room the description icon took
- Speak the reset day in Chinese and give the table its room back
- Let the card view stand alone, equalize and tighten its cards
- Keep the host identity whole at 1024

## v4.1.0

### Added

- Visual disk, cost tooltip and aligned countdown bars
- Split link and billing into visual columns
- Unfold the fleet table onto one line per column
- Give the fleet table one fixed rhythm
- Merge expiry and cost into one billing column, compact the table
- Speak the renewal and the contract in English
- Carry the host contract through every view
- Store and serve the host contract fields
- Add a switchable card view to the hosts page
- Price each host in the table and total the fleet in a footer
- Add the hosts view preference store
- Seed demo tags and host descriptions
- Show machine specs on the host list
- Expose disk size and description in overview
- Add disk size and description to host overview
- Seed the demo hosts with billing states
- Show the cost card, renewal countdown and fleet cost
- Carry the priced billing inputs in the host list
- Store and serve per-host billing
- Derive billing period, daily cost and countdown

### Changed

- Format the billing key semantics
- Pin the single-line fleet table rhythm
- Record the three 503 causes
- Follow the merged billing column and the English copy
- Seed varied host contract data across the catalog
- Cover the responsive host identity cell
- Note the overview disk size and description
- Refresh the overview baseline snapshots
- Cover the host list columns and description
- Capture the billing evidence at both widths
- Format the billing inventory tables
- Record the manual billing fields and the komari subset
- Cover the cost card, the countdown and the fleet cost
- Use basalt PageHeader on workstation detail
- 侧栏折叠展开按钮回归 basalt 默认
- 侧栏导航项沿用 basalt 链接与折叠默认形态
- 侧栏导航组改用 basalt SidebarGroup 默认结构
- Pin base-ci to v2026.10
- Bump version 4.0.1 → 4.0.2
- Bump @xyflow/react 12.12.0 → 12.12.1
- Bump @playwright/test 1.64.1 → 1.65.0
- Bump @biomejs/biome 2.6.4 → 2.6.6
- Bump vitest 5.0.5 → 5.1.0 and @vitest/coverage-v8 5.0.5 → 5.1.0
- Bump tailwindcss 4.3.3 → 4.3.5 and @tailwindcss/vite 4.3.3 → 4.3.5
- Bump lucide-react 1.61.0 → 1.70.0
- Bump @cfworker/json-schema 4.1.4 → 4.1.6
- Bump hono 4.13.13 → 4.13.17
- Align SidebarFooter user with basalt catalog
- Use basalt LinkButton in AppHeader actions
- Feed AppHeader breadcrumbs from one hook
- Align sidebar header mark with basalt catalog
- Run pre-push L2/G2 under bash for husky
- Record index-snapshot pre-commit enforcement in AGENTS.md
- Add pre-commit index-snapshot probes
- Run L1 on git index snapshot

### Fixed

- Widen Disk for its whole qualifier and set the badge pill height
- Trade whole columns at 1024 instead of hollow cells
- Give the identity cell its lines and the edges their padding
- Own the store check and tear down on signal
- Detect store holders regardless of the lock file
- Expire dead instances on environment revalidation
- Retry an expired environment switch once
- Recover local environments from restarts and dead workers
- Isolate instance assets and own worker process group
- Say the reset day once in the contract card
- Give the identity cell back the room the description icon took
- Speak the reset day in Chinese and give the table its room back
- Let the card view stand alone, equalize and tighten its cards
- Keep the host identity whole at 1024

## v4.0.1

### Added

- Give one demo host a second filesystem
- Group disk usage into per-device donuts
- Remove maintenance window implementation
- Remove maintenance window schema and fixtures
- Ship compact fixed IPv6 address rows
- Replace address chips with borderless rows

### Changed

- Encode the demo second-filesystem host in the verifier
- Measure every system info value row and interface edge
- Keep the doctor assets check off the network
- Carry disk device and fs type in the recorded catalog
- Correct the echo host address families

### Fixed

- Inline the synthetic interface fixture
- Centre the disk donut row
- Make the interface hierarchy explicit
- Render disk usage as per-device donuts
- Reserve the copy button width only while it is visible
- Nest interface addresses with icons
- Right-align system IP addresses

### Removed

- Remove maintenance window documentation

## v4.0.0

### Added

- Give one demo host a second filesystem
- Group disk usage into per-device donuts
- Remove maintenance window implementation
- Remove maintenance window schema and fixtures
- Ship compact fixed IPv6 address rows
- Replace address chips with borderless rows

### Changed

- Encode the demo second-filesystem host in the verifier
- Measure every system info value row and interface edge
- Keep the doctor assets check off the network
- Carry disk device and fs type in the recorded catalog
- Correct the echo host address families

### Fixed

- Centre the disk donut row
- Make the interface hierarchy explicit
- Render disk usage as per-device donuts
- Reserve the copy button width only while it is visible
- Nest interface addresses with icons
- Right-align system IP addresses

### Removed

- Remove maintenance window documentation

## v3.5.0

### Added

- Replace address rows with one chip control
- Show public address per family
- Store public address per family
- Report public address per family
- Collect interface IPv4 via getifaddrs

### Changed

- Record demo restart and migration review lessons
- Decode ifaddrs sockaddr in one helper
- Document per-family public addresses

### Fixed

- Normalize legacy public IP at read and live region
- Remove legacy public IP migration backfill
- Preserve reading values and host IPv4 width
- Harden chip layout feedback and timer
- Harden public address backfill and preference
- Separate interface literals and break at separators
- Align address labels and interface rows
- Validate identity address families
- Derive preferred address from families
- Backfill per-family public addresses
- Merge echo refreshes per family
- Bound and parallelise echo family lookups
- Never proxy or follow redirects for echo

## v3.4.2

### Added

- Probe workstations over IPv4 only

## v3.4.1

### Fixed

- Resolve ping absolutely and give cron a usable PATH

## v3.4.0

### Added

- Add `bat workstation detail` and tidy dialogs and skeletons

### Changed

- Say what the assets profile is for in doctor

## v3.3.0

### Added

- Add doctor and update

## v3.2.0

### Added

- Enroll a workstation without a browser on that machine

## v3.1.3

### Added

- Put the workstation CLI steps behind a dialog on the list page

### Removed

- Drop the retired CLI package name

## v3.1.2

### Fixed

- Build the probe manifest after the JS setup step

## v3.1.1

### Added

- Publish a machine-readable probe release manifest

### Fixed

- Keep the OpenAPI spec version out of the stale-version scan

## v3.1.0

### Added

- Mirror the real layout in every loading placeholder
- Give the fleet lists hourly trends
- Rebuild the server list and detail pages on the workstation standard
- Rebuild the workstation detail page
- Load recorded samples in local demo
- Add sanitized observation fixtures

### Changed

- Revert "chore: release v3.1.0"
- Bring the remaining pages onto the fleet page standard
- Grid-align workstation consent page

### Fixed

- Point the demo capture at the rebuilt workstation page
- Keep the fixture suite out of app code
- Give the workstation header air and stop the mobile breadcrumb overlap

## v3.0.1

### Fixed

- Gate release tags on successful ci

## v3.0.0

### Added

- Expose workstation monitoring
- Add workstation commands to bat cli
- Define workstation report contracts

### Changed

- Bump @cfworker/json-schema to 4.1.4 (#650)
- Bump jose to ^6.2.14 (#649)
- Bump @biomejs/biome to 2.6.4 (#648)
- Bump @types/node to 26.6.6 (#645)
- Bump react-router to 8.5.1 (#644)
- Bump wrangler to 4.156.2 (#642)

### Fixed

- Preserve release dependency snapshots

## v2.4.1

### Fixed

- Keep maintenance window input typed before the saved window finishes loading instead of clearing it.
- Allow isolated local runs to raise the per-principal Connect management rate budget; production keeps 60 requests per minute.
- Stabilize browser checks for the CI-hidden environment picker, mobile host card reflow and back-to-back Connect management flows.

## v2.4.0

### Fixed

- Update Tokio to 1.53.3 to fix RUSTSEC-2026-0386 without changing unrelated probe dependencies.

### Added

- Permanently delete hosts from the dashboard with two-step exact-ID confirmation and a prominent recent-upload warning.
- Atomically remove host data and related credentials, grants and bindings; block probe recreation with a persistent tombstone until explicit browser re-registration.
- Verify deletion, probe rejection, re-registration, metadata editing and responsive layouts with isolated API and browser tests.
- Show CPU and TCP state as stacked area charts, and Disk I/O as stacked read/write IOPS with a utilization line.

### Changed

- Move editable host descriptions and tag management into the detail header, including hosts without metrics.
- Compact dashboard chrome, cards, tables and forms with Basalt tokens and giraffe-inspired spacing, preserving Bat branding.
- Add migration 0030 for deletion tombstones and race-safe ingestion guards; apply it before deploying dependent Worker code.
- Compact host header controls into one band and rename network traffic labels.
- Remove the Connect marketing banner and align Connect and Retention actions with the shared page header.

## v2.3.6

### Fixed

- Preserve the dashboard shell across navigation and correct tablet/mobile sidebar geometry, selection, spacing and theme behavior.
- Keep host cards aligned within each row, prevent status labels from wrapping, and contain populated process tables on narrow screens.
- Use standard Basalt controls for sorting, forms, tags, inline editing, copying, permissions and retention settings while preserving Connect authorization and key safeguards.
- Patch Rust TLS/webpki and JavaScript dependency advisories while retaining static-musl probe packaging.

### Changed

- Upgrade Basalt to 3.2.1 and unify typography, content surfaces, headers and chart tooltips without duplicate control styling.
- Add host-detail back navigation, standard time-range segments and a full-width Connect page layout.
- Update React, React Router, Vite, Hono, Wrangler, TypeScript tooling and test dependencies to the validated lockfile versions.
- Expand browser checks for keyboard interaction, editing, tag colors, responsive layouts and credential lifecycle behavior.

## v2.3.3

### Fixed

- Persist host liveness directly in D1 on every probe ingest, removing high-frequency last-seen KV writes and per-host read overlays.
- Preserve atomic metric insertion, retry deduplication, and the 120-second offline threshold across dashboard, fleet, and monitoring routes.
- Align the deployment Wrangler version with the tested lockfile.
- Clean up owned local state after failed startup and use real Access login for explicit local production access.

### Added

- Isolated local Demo and E2E environments, guarded fixtures, environment switching, and native screenshot scenarios.

### Changed

- Upgrade Biome to 2.5.15, Vitest and coverage to 5.0.3, Turbo to 2.11.7, and Basalt to 2.2.0.
- Upgrade and clean up JavaScript and Rust dependencies, including reqwest 0.13.5 and toml 1.1.6, while preserving probe TLS and static-musl packaging.
- Pin the patched Undici 7.29.1 dependency; an Undici 8.x migration is not included.
- Document isolated development, verification, and operational lessons.

### Removed

- Obsolete autoresearch artifacts and the host last-seen KV throttle.

## v2.3.2

### Added

- Add Hexly project link and header tooltips

### Changed

- Avoid D1 history scans and restore dashboard caching
- Update wrangler
- Update lucide-react
- Update node
- Update workers-types
- Update biome
- Normalize claude handbook and quality contract
- Update @nocoo/basalt to 2.1.8
- Align release wrangler-version with lockfile
- Wire integration repositories
- Update react-router
- Update hono
- Align vitest 5.0.1
- Upgrade lucide-react to 1.46.0
- Upgrade turbo to 2.10.13
- STU-5884: chore(deps): upgrade rustls to 0.23.45
- Upgrade rustls to 0.23.45
- Bump wrangler to 4.131.2
- Upgrade workers types
- Bump @types/node to 26.5.1
- Upgrade testing-library dom to 10.4.2
- Upgrade tailwind-merge to 3.7.0
- Include lucide-react 1.45.0 upgrade
- Sync latest main
- Bump wrangler to 4.131.1
- Update @types/react-dom to 19.3.0
- Upgrade lucide-react to 1.45.0
- Upgrade happy-dom to 20.14.5
- Bump workers-types to 5.20260911.1
- Bump @biomejs/biome 2.5.12 → 2.5.13 (STU-5627)
- Upgrade React to 19.3.0
- Upgrade React packages to 19.3.0
- Upgrade @types/react to 19.3.0
- Update lint-staged to 17.5.1

### Fixed

- Align release wrangler version
- Add accessible sr-only text and fix Biome lint in toolbar
- Isolate worker e2e inspector ports
- Isolate concurrent worker e2e runs
- Upgrade lucide-react to 1.44.0

## v2.3.1

### Fixed

- Authorize keys across multiple servers
- Preserve strong connect etags at edge

## v2.3.0

### Added

- Add server-bound connect api

### Changed

- Record verified access configuration
- Isolate local http connections
- Drain http responses between checks
- Diagnose worker errors without secrets
- Audit connect access deployment
- Pin docker and rust actions
- Pin base-ci to ad43150
- Pin base-ci to verified sha
- Migrate workflows to base-ci
- Upgrade basalt to 2.1.7

### Fixed

- Preserve strong Connect ETags through CDN compression so API clients can reuse them in If-Match.
- Preserve locked dependencies during release
- Use the protected dual-domain api boundary
- Buffer queued configuration request bodies
- Retain production runtime compatibility
- Trust production url for api key auth
- Make connect route gate build independent
- Pass stable toolchain to rust action
- Add release proof permissions

### Removed

- Drop unused ci secrets inherit

## v2.2.0

### Added

- Add standardized PageHeader title and subtitle across all pages
- Add ThemeProvider, AccentProvider, and LinkProvider to App
- Adopt bat family identity

### Changed

- Add rich 32-host seed dataset and seed script for local development
- Delegate Skeleton to @nocoo/basalt SkeletonLine
- Use Basalt LayerCard in chart containers and host detail skeletons
- Use Basalt Button in Webhooks page
- Use Basalt Input in Tags page
- Use PageHeader in Webhooks, Data Retention, and Setup pages
- Wrap Card with @nocoo/basalt LayerCard
- Migrate AppShell to @nocoo/basalt AppShell, AppMain, AppHeader, ContentIsland
- Delegate Breadcrumbs to @nocoo/basalt
- Migrate Sidebar to @nocoo/basalt components
- Delegate ThemeToggle to @nocoo/basalt
- Add @nocoo/basalt 2.1.2
- Align workers types with wrangler
- Bump wrangler to 4.130.0
- Update @types/bun to 1.4.2
- Refresh bilingual project documentation
- Update @types/node to 26.5.0
- Bump wrangler to 4.129.1
- Bump hono 4.13.5 → 4.13.7 (STU-5058)
- Bump workers-types to 5.20260907.1
- Bump lucide-react to 1.42.0
- Bump workers-types to 5.20260906.1
- Upgrade lint-staged to 17.5.0
- Bump jose 6.2.11 → 6.2.12 (STU-5207)
- Bump @cloudflare/workers-types to 5.20260905.1
- Bump @playwright/test to 1.63.0
- Bump jose 6.2.10 → 6.2.11 (STU-5059)
- Upgrade @types/bun to 1.4.1
- Bump wrangler to 4.129.0
- Upgrade postcss to 8.5.28
- Upgrade lucide-react to 1.40.0
- Upgrade happy-dom to 20.14.0
- Upgrade Vitest coverage to 5.0.0
- Bump @types/react-dom to 19.2.7
- Bump workers types to 5.20260903.1
- Bump biome to 2.5.12
- Restore wrangler 4.128.0
- Bump workers types to 5.20260901.1
- Bump @types/node to 26.4.1
- Bump happy-dom to 20.12.2
- Bump lucide-react to 1.39.0
- Bump wrangler to 4.128.0
- Upgrade biome to 2.5.11
- Bump lucide-react to 1.38.0
- Bump @testing-library/react to 16.3.3
- Bump workers types to 5.20260831.1
- Embed probe unit in install steps
- Add full probe install steps
- Point wrangler config at real file
- Wrangler 37025 is worker dev
- Note e2e migrations auto-discover
- Align edge runbook with vite and cd
- Make architecture deploy cd-only
- Install probe binary not missing script
- Fix install deploy and stale counts
- Pin current docs env and coverage
- Import accidents from nested claude file
- Align readme l1 coverage triggers
- Correct ui and rust coverage facts
- Replace stale next and railway readme
- Add claude agent handbook
- Add Retrospective.md for accident routing
- Bump wrangler to 4.127.1
- Upgrade lint-staged to 17.4.1
- Bump react-router to 8.3.1
- Bump workers types to 5.20260830.1
- Bump hono 4.13.4 → 4.13.5 (STU-4507)
- Bump turbo 2.10.11 → 2.10.12 (STU-4512)
- Bump @types/node 26.3.0 → 26.4.0 (STU-4509)
- Bump happy-dom to 20.12.0
- Bump picomatch 4.0.5 → 4.0.7 (STU-4354)
- Bump lucide-react 1.33.0 → 1.34.0 (STU-4355) (#390)
- Bump @types/node 26.2.0 → 26.3.0 (STU-4357) (#389)
- Bump hono 4.13.3 → 4.13.4 (STU-4356)
- @types/react-dom 19.2.4 → 19.2.5
- Pin local worker to port 37025
- Record release coverage pitfalls
- Bump @cloudflare/workers-types 5.20260822.1 → 5.20260823.1 (STU-4231)
- Bump jose 6.2.9 → 6.2.10 (STU-4154) (#379)
- Bump @biomejs/biome 2.5.9 → 2.5.10 (STU-4156) (#378)
- Bump @cloudflare/workers-types 5.20260821.1 → 5.20260822.1 (STU-4155) (#377)
- Bump @types/bun 1.3.14 → 1.4.0 (STU-4032)
- Bump @cloudflare/workers-types 5.20260819.1 → 5.20260821.1 (STU-4033)
- Bump wrangler 4.124.0 → 4.125.0 (STU-4031)
- Bump happy-dom 20.11.2 → 20.11.6 (STU-3931)
- Bump lucide-react 1.32.0 → 1.33.0 (STU-3930)
- Bump @cloudflare/workers-types 5.20260818.1 → 5.20260819.1 (STU-3756) (#361)
- Bump hono 4.13.2 → 4.13.3 (STU-3753)
- Bump turbo 2.10.10 → 2.10.11 (STU-3751) (#359)
- Bump wrangler 4.123.0 → 4.124.0 (STU-3749) (#358)
- Bump lucide-react 1.31.0 → 1.32.0 (STU-3752)
- STU-3750: bump vitest 4.1.10 → 4.1.11 (#356)
- Bump @cloudflare/workers-types 5.20260817.1 → 5.20260818.1 (STU-3684)
- Bump turbo 2.10.9 → 2.10.10 (STU-3590) (#346)
- Bump jose 6.2.8 → 6.2.9 (STU-3642)
- Bump @cloudflare/workers-types 5.20260814.1 → 5.20260817.1 (STU-3667) (#343)
- Bump @biomejs/biome 2.5.8 → 2.5.9 (STU-3683)

### Fixed

- Use semantic purple token with WCAG contrast for maintenance status badge
- Ensure readable contrast for maintenance status badge text
- Preserve prod target and secure TLS verification default in vite proxy
- Proxy to local worker dev or target with Access fallback
- Preserve visible overflow on Card wrapper for overflowing content
- Clear skeleton inline width, constrain breadcrumbs, and allow webhook select to shrink
- Use asChild on sidebar CollapsibleTrigger and preserve overflow on AllowedPortsPanel
- Preserve caller width styling in Skeleton wrapper over Basalt SkeletonLine
- Add horizontal scrolling for migrated AlertTable and EventTable containers
- Preserve visible overflow on HostTagsPanel card for suggestions dropdown
- Keep breadcrumbs in AppShell header without generating duplicate h1 headings
- Import @nocoo/basalt/styles/tailwind and register @source in index.css
- Upgrade lucide-react to 1.43.0
- Upgrade sharp to 0.35.4
- Silence Wrangler access logs in L3
- Revert wrangler to 4.127.1
- Prevent L3 wrangler EPIPE under Playwright pipe
- Restore jose caret range ^6.2.9 (STU-3642)

### Removed

- Migrate common controls (Badge, Button, Table) to @nocoo/basalt and remove local shims
- Drop one-click install claims
- Remove conflicting nested claude handbook

## v2.1.1

### Added

- Load sidebar identity from author api

### Changed

- Bump wrangler 4.122.0 → 4.123.0 (STU-3526)
- Bump hono 4.13.1 → 4.13.2 (STU-3524)
- Bump @cloudflare/workers-types 5.20260813.1 → 5.20260814.1 (STU-3523)
- Pin nanoid ≥3.3.18 via root overrides (STU-3525) (#333)
- Bump @cloudflare/workers-types 5.20260812.1 → 5.20260813.1 (STU-3388)
- Bump swr 2.5.0 → 2.5.1 (STU-3387)
- Bump wrangler 4.121.0 → 4.122.0 (STU-3386)
- Bump wrangler 4.120.1 → 4.121.0 (STU-3299)
- Bump @cloudflare/workers-types to 5.20260812.1 (STU-3298)
- Bump @biomejs/biome 2.5.7 to 2.5.8 (STU-3297)
- Bump wrangler 4.120.1 and workers-types 5.20260811.1 (STU-3257)
- Bump workers-types to 5.20260810.1 (STU-3114)
- Bump lucide-react 1.30.0 to 1.31.0 (STU-3115)
- Bump workers-types to 5.20260809.1 (STU-3081)
- Bump hono 4.13.0 to 4.13.1 (STU-2910)
- Bump workers-types to 5.20260808.1 (STU-2913)
- Bump happy-dom to 20.11.2 (STU-2911)
- Bump @types/node 26.1.2 to 26.2.0 (STU-2912)
- Bump wrangler 4.119.0 to 4.120.0 (STU-2907)
- Bump lucide-react 1.29.0 to 1.30.0 (STU-2909)
- Bump turbo 2.10.8 to 2.10.9 (STU-2908)
- Bump postcss 8.5.25 to 8.5.26 (STU-2849)
- Bump lucide-react 1.28.0 to 1.29.0 (STU-2850)
- Bump better-sqlite3 13.0.2 to 13.0.3 (STU-2706)
- Bump wrangler to 4.119.0 (STU-2705)
- Align config schema with 2.5.7 (STU-2542)
- Bump swr 2.4.2 to 2.5.0 (STU-2544)
- Bump biome 2.5.6 to 2.5.7 (STU-2542)
- Bump workers types to 5.20260804.1 (STU-2541)
- Bump hono 4.12.34 to 4.13.0 (STU-2540)
- Bump jose 6.2.7 to 6.2.8 (STU-2539)
- Bump @types/better-sqlite3 7.6.13 → 9.6.0 (STU-2309, GH #260) (#276)
- Bump @types/react from 19.2.17 to 19.2.18
- Bump turbo 2.10.7 → 2.10.8 (STU-2306)
- Bump @cloudflare/workers-types to 5.20260801.1 (STU-2308)
- Bump @playwright/test 1.62.0 → 1.62.1 (GH #248)
- Pin jose lockfile to 6.2.7
- Bump jose from ^6.2.5 to ^6.2.7
- Bump wrangler 4.115.0 → 4.118.0 (STU-2307)
- Bump lint-staged 17.2.0 → 17.3.0 (GH #256)
- Bump lucide-react 1.27.0 → 1.28.0 (STU-2303)
- Bump @types/react-dom 19.2.3 → 19.2.4 (STU-2302) (#267)
- Bump hono 4.12.34, undici override 7.29.0 (STU-2468) (#262)
- Bump 15 upgrades (STU-2246)
- Pin postcss ≥8.5.18 via root overrides (GHSA-r28c-9q8g-f849)
- Bump 8 upgrades (STU-2141)
- Pin sharp ≥0.35.3 via root overrides (GHSA-f88m-g3jw-g9cj)
- Bump better-sqlite3 12.11.1 → 13.0.1
- Bump 7 patch upgrades (biome, postcss, react, jose, workers-types, wrangler)
- Bump recharts 3.9.2 → 3.10.0 (#209)
- Bump radix-ui 1.6.3 → 1.6.4 (#208)
- Bump 4 patch upgrades (radix-ui, react-avatar, postcss, workers-types)
- Bump lint-staged 17.0.8 → 17.1.0
- Bump hono 4.12.30 → 4.12.31
- Bump happy-dom 20.10.6 → 20.11.0
- Bump @cloudflare/workers-types 5.20260717.1 → 5.20260718.1
- Bump wrangler 4.111.0 → 4.112.0
- Bump lucide-react 1.24.0 → 1.25.0
- Bump @cloudflare/workers-types 5.20260716.1 → 5.20260717.1
- Bump tailwindcss 4.3.2 → 4.3.3
- Bump @tailwindcss/vite 4.3.2 → 4.3.3
- Bump @cloudflare/workers-types 5.20260715.1 → 5.20260716.1
- Migrate @nocoo/cli-base → @nocoo/base-cli ^0.3.0
- Bump wrangler 4.110.0 → 4.111.0
- Bump @cloudflare/workers-types 5.20260713.1 → 5.20260715.1
- Bump @biomejs/biome 2.5.3 → 2.5.4
- Bump @cloudflare/workers-types 5.20260712.1 → 5.20260713.1
- Bump postcss 8.5.18 → 8.5.19
- Bump turbo 2.10.4 → 2.10.5
- Bump postcss 8.5.17 → 8.5.18
- Bump hono 4.12.29 → 4.12.30
- Bump @cloudflare/workers-types 5.20260711.1 → 5.20260712.1
- Bump postcss 8.5.16 → 8.5.17, @cloudflare/workers-types 5.20260710.1 → 5.20260711.1
- Bump hono 4.12.28 → 4.12.29, @cloudflare/workers-types 5.20260708.1 → 5.20260710.1
- Bump wrangler 4.107.1 → 4.110.0, lucide-react 1.23.0 → 1.24.0 (#170)
- Bump typescript 6.0.3 → 7.0.2
- Bump @types/node 26.1.0 → 26.1.1
- Bump react-router 8.1.0 → 8.2.0
- Bump @cloudflare/workers-types 5.20260706.1 → 5.20260708.1
- Bump wrangler 4.107.0 → 4.107.1
- Bump @biomejs/biome 2.5.2 → 2.5.3
- Bump vitest 4.1.9 → 4.1.10
- Bump @vitest/coverage-v8 4.1.9 → 4.1.10
- Bump turbo 2.10.3 → 2.10.4
- Bump hono 4.12.27 → 4.12.28
- Bump radix-ui 1.6.1 → 1.6.2
- Bump @radix-ui/react-avatar 1.2.1 → 1.2.2
- Bump @cloudflare/workers-types 5.20260705.1 → 5.20260706.1
- Bump @cloudflare/workers-types from 5.20260704.1 to 5.20260705.1 in packages/worker
- Upgrade dependencies (batch 2026-07-05)
- Bump @cloudflare/workers-types from 4.20260702.1 to 5.20260703.1 in packages/worker
- Bump turbo from 2.10.2 to 2.10.3
- Upgrade dependencies (batch 2026-07-03)
- Add root .npmrc for supply chain security baseline
- Upgrade dependencies (batch 2026-07-02)
- Bump wrangler from 4.105.0 to 4.106.0 in packages/worker
- Bump turbo from 2.10.1 to 2.10.2
- Bump recharts from 3.9.0 to 3.9.1 in packages/ui
- Bump radix-ui from 1.6.0 to 1.6.1 in packages/ui
- Bump @radix-ui/react-avatar from 1.2.0 to 1.2.1 in packages/ui
- Bump @cloudflare/workers-types from 4.20260629.1 to 4.20260630.1 in packages/worker
- Upgrade dependencies (batch 2026-06-30)
- Bump postcss from 8.5.15 to 8.5.16
- Bump lucide-react from 1.21.0 to 1.22.0 in packages/ui
- Bump @cloudflare/workers-types from 4.20260626.1 to 4.20260628.1 in packages/worker
- Bump @cloudflare/workers-types from 4.20260625.1 to 4.20260626.1 in packages/worker

### Fixed

- Keep release bump off fixture versions
- Stabilize Playwright runtime and report (STU-2695)
- Pin @playwright/test to exact 1.62.0 (STU-2246)
- Drop manual better-sqlite3 rebuild — v13 ships prebuilds

## v2.1.0

### Changed

- Lift top_processes_json off metrics_raw onto hosts
- Bump wrangler from 4.104.0 to 4.105.0 in packages/worker
- Bump @cloudflare/workers-types from 4.20260624.1 to 4.20260625.1 in packages/worker
- Bump turbo from 2.9.17 to 2.10.0
- Bump @types/node from 26.0.0 to 26.0.1 in packages/cli
- Bump @cloudflare/workers-types from 4.20260623.1 to 4.20260624.1 in packages/worker
- Bump wrangler from 4.103.0 to 4.104.0 in packages/worker
- Bump recharts from 3.8.1 to 3.9.0 in packages/ui
- Bump hono from 4.12.26 to 4.12.27 in packages/worker
- Bump @playwright/test from 1.61.0 to 1.61.1 in packages/ui
- Bump @cloudflare/workers-types from 4.20260621.1 to 4.20260623.1 in packages/worker
- Bump @biomejs/biome from 2.5.0 to 2.5.1
- Bump swr from 2.4.1 to 2.4.2 in packages/ui
- Bump quinn-proto from 0.11.14 to 0.11.15
- Bump @cloudflare/workers-types from 4.20260620.1 to 4.20260621.1
- Bump lint-staged from 17.0.7 to 17.0.8
- Bump @cloudflare/workers-types from 4.20260619.1 to 4.20260620.1
- Bump wrangler from 4.101.0 to 4.103.0
- Bump @types/node from 25.9.2 to 26.0.0
- Bump @cloudflare/workers-types from 4.20260617.1 to 4.20260619.1
- Bump react-router from 8.0.0 to 8.0.1
- Bump lucide-react from 1.20.0 to 1.21.0
- Bump hono from 4.12.25 to 4.12.26
- Bump undici to clear OSV gate
- Pin base-ci reusable workflow to v2026.5 SHA
- Bump react-router from 7.18.0 to 8.0.0
- Bump @cloudflare/workers-types from 4.20260616.1 to 4.20260617.1
- Bump happy-dom from 20.10.5 to 20.10.6
- Bump wrangler from 4.100.0 to 4.101.0
- Bump react-router from 7.17.0 to 7.18.0
- Bump lucide-react from 1.18.0 to 1.20.0
- Bump happy-dom from 20.10.4 to 20.10.5
- Bump @cloudflare/workers-types from 4.20260615.1 to 4.20260616.1
- Bump @cloudflare/workers-types 4.20260613.1 → 4.20260615.1
- Bump @bat/ui deps
- Bump better-sqlite3 12.10.1 → 12.11.1
- Bump vitest + @vitest/coverage-v8 4.1.8 → 4.1.9
- Bump @cloudflare/workers-types 4.20260612.1 → 4.20260613.1
- Bump better-sqlite3 12.10.0 → 12.10.1
- Upgrade base-ci to v2026.4
- Bump esbuild 0.25.12 → 0.28.1 (security)
- Bump tailwindcss 4.3.0 → 4.3.1
- Bump lucide-react 1.17.0 → 1.18.0
- Bump happy-dom 20.10.2 → 20.10.3
- Bump @tailwindcss/vite 4.3.0 → 4.3.1
- Bump @cloudflare/workers-types 4.20260611.1 → 4.20260612.1
- Bump @biomejs/biome 2.4.16 → 2.5.0
- Bump wrangler 4.99.0 → 4.100.0
- Bump @cloudflare/workers-types 4.20260610.1 → 4.20260611.1
- Untrack uptime-kuma/config.json, add .gitignore

### Fixed

- Bump ws override 8.20.1 → 8.21.0 (GHSA-96hv-2xvq-fx4p)

### Removed

- Remove uptime-kuma skill from bat

## v2.0.7

### Changed

- Bump wrangler 4.98.0 → 4.99.0
- Bump swr 2.3.3 → 2.4.1
- Bump hono 4.12.23 → 4.12.25
- Bump @types/react-dom 19.1.3 → 19.2.3
- Bump @cloudflare/workers-types 4.20260607.1 → 4.20260610.1
- Bump turbo 2.9.16 → 2.9.17

### Fixed

- Make L2 baseline-snapshot maintenance fixture wall-clock independent
- Add `environment: production` to probe-release job

## v2.0.6

### Changed

- Bump recharts 2.15 → 3.8.1
- Bump lucide-react 0.511 → 1.17.0
- Bump @types/node 22 → 25 in packages/cli
- Patch sweep across all workspaces
- Bump typescript 5.9 → 6.0.3
- Bump lint-staged 16.4 → 17.0.7

### Fixed

- Use bunx wrangler from packages/worker for R2 probe upload

## v2.0.5

### Changed

- Redact VPS fleet details, point to nmem instead

### Fixed

- Use Duration::from_mins for clippy::duration_suboptimal_units
- Add setup-bun to probe-release job

## v2.0.4

### Changed

- Bump @biomejs/biome 1.9 → 2.4 and adapt config + sources
- Bump vite 6 → 8, @vitejs/plugin-react 4 → 6
- Bump toml 0.8 → 1.1
- Bump nix 0.30 → 0.31
- Bump safe patch/minor across all workspaces

## v2.0.3

### Added

- Host last_seen 5min flush in ingest (T6)
- Host active/maintenance projection KV cache (T5)
- Dashboard short-TTL KV cache (T4)
- Ingest alert healthy sentinel (T3)
- Heartbeat 5min D1 write throttle, conservative (T2)
- CLI token KV cache + revoke sentinel (T1)

### Changed

- Wire BAT_KV production binding (id 57d8209e)

### Fixed

- Unify tier2 payload to prevent snapshot overwrite
- Concurrent pipe drain + bounded kill in run_command
- Prevent iowait storm from disk-scan cycle stacking
- Satisfy biome useBlockStatements + useDefaultSwitchClause

## v2.0.2

### Added

- Inline-editable description on host detail page
- PATCH /api/hosts/:id/description endpoint
- Add description column to hosts table
- Add sort selector to hosts list page
- Phase 2E — service run/status/install/uninstall commands
- Phase 2D — asset + binding CRUD commands
- Phase 2C — agent list/create/update/delete/heartbeat commands
- Phase 2B — GET /api/auth/cli bridge + login/status commands
- Phase 2A scaffold — packages/cli with config, HTTP client, output helpers
- Phase 1F — POST /api/agents/heartbeat + mark-missing
- Phase 1E — Binding CRUD + map/overview read models
- Phase 1D — Asset CRUD routes + service + tests
- Phase 1C — Agent CRUD routes + service + tests
- Phase 1B — CLI token management + Bearer scope enforcement
- Phase 1A — D1 schema + shared types and validators
- Add Data Retention settings page
- Unify data retention with dynamic settings
- Add settings table, GET/PUT /api/settings routes
- Add retention settings types, parser, and constants
- Add CI green continuous deployment
- Add static coverage gates (gate:routes + gate:pages)

### Changed

- Sync bun.lock trustedDependencies with package.json
- Redact duration_seconds in baseline normalizer
- C11 — migrate aggregation/cron to AggregationRepository
- C10 — migrate metrics + hosts write paths to repos
- C9 — migrate hosts read paths to D1HostsRepository
- C8 — migrate events to D1EventsRepository
- C7 move alerts persistence to D1 repo and pure rules to domain
- C6 move agents and CLI token DB access to D1 repos
- C5 move assets and bindings DB access to D1 repos
- C4 move tier2 and tags DB access to D1 repos
- C3 move allowed ports and maintenance DB access to D1 repos
- C2 move settings and webhooks DB access to D1 repos
- C1 wire Repositories type, D1 factory, and repos middleware
- C0 baseline normalized API snapshot for D1 repo refactor
- D1 repo refactor v6 — zero SQL outside adapters, full DB callsite inventory, fixed snapshot endpoints
- D1 repo refactor v5 — services classification, 11 atomic commits, c.var.repos wiring, normalized snapshot
- Rewrite as Phase 1 — D1-only repo abstraction (no KV)
- D1→KV design v3 — KV API wording, latest TTL, race orphans, real-engine route integration tests
- D1→KV design v2 — bucket keys, domain repos, comparator policy
- Design — D1 → CF KV storage migration
- Upgrade turbo 2.9.6 → 2.9.16 to fix CVEs
- Add e2e coverage for PATCH /api/hosts/:id/description
- Add --ignore-scripts to custom workflows (Shai-Hulud defense)
- Extract upsertAgent service + dedicated unit tests
- Add DB count assertions for body validation rejections
- Bump version to 2.0.1
- Raise branch coverage threshold to 95%
- Fix HTML title language to match UI (bat - VPS Monitoring Dashboard)
- Unify HTML title to "bat - VPS 监控面板"
- Unify G2 security gate into single entry point
- Automate Probe binary release on tag push
- Strengthen deploy-main health check to verify version
- Fix D1 isolation documentation drift
- Add coverage gates as explicit CI job
- Standardize E2E port convention (L2: 17025, L3: 27025)
- Formalize L2 isolation chain — add env guard + docs
- Supplement L2 coverage for me/setup/maintenance/fleet/monitoring/tier2-read
- Split L2 E2E into per-route files + globalSetup

### Fixed

- Exclude @bat/cli from `bun dev` to avoid one-shot exit failing turbo
- Bump ws to 8.20.1 (GHSA-58qx-3vcg-4xpx)
- Upgrade hono to 4.12.16+ (GHSA-69xw, GHSA-9vqf)
- Use argv-based runner for launchctl bootout, no shell interp
- Phase 2E blocking fixes — XML escape, signal safety, bootout
- Validate metadata with shared validateMetadata, reject non-objects
- Reject --tag-ids and --clear together, test MAX_TAGS cap
- Address Phase 2C review blocking issues
- Bridge returns machine endpoint URL, entry-control allows CLI routes
- Add CLI to release version targets, extend AuthError to cover 401+403
- Dynamic ON CONFLICT SET for correct null/absent semantics
- Preserve absent runtime fields, use ON CONFLICT for creates
- Restrict status to running/stopped, fix E2E cleanup scope
- Use hashHostId for map hid, fix E2E idempotency
- Replace find→create→catch with atomic ON CONFLICT upsert
- Atomic upsert race handling, binding cascade test, tag dedup order
- Address 1C review — nullable clearing, shared constants, tag assignment
- Validate parsed body is plain object before minting
- Use raw text for body detection, remove residual full-scope comment
- Address Phase 1B review — scope, write detection, JSON, await
- Address Phase 1A review — metadata, overview, generateId
- Prevent long disk labels from expanding Overview column
- Install nightly for rust coverage gate
- Install rust coverage tool before quality gate
- Restore Cargo.lock, only bump bat-probe version
- Make Playwright data-retention tests parallel-safe
- Review feedback — save interaction tests, E2E restore, radio semantics
- Fail coverage gate when cargo-llvm-cov is missing
- Update E2E assertion for new HTML title
- Isolate _test_marker from production migration stream

### Removed

- C9 follow-up — drop alerts/ports/tags inline SQL from C9 routes
- Remove unused cloud test resources — E2E is fully local

## v2.0.0

### Added

- Show open public-port count badge on host card
- Embed per-host alerts card on detail page
- Add Websites and Software panels (tier2 slow-scan)
- Restore maintenance window panel on host detail
- Add per-host tag panel with typeahead + create-on-the-fly
- Show currently listening ports above allowlist
- Proxy local UI to prod worker via Access service token
- Restore allowed-ports panel after Next.js→Vite migration

### Fixed

- Truncate long disk mount paths so size column stays single-line
- Keep host-card height stable when sparkline series are empty

## v1.1.2

### Added

- Migrate ui package from bun test to vitest
- Migrate worker package from bun test to vitest
- Migrate shared package from bun test to vitest

### Changed

- Cut D1 writes per ingest by ~80% via diff + batch
- Bring hooks under unit coverage and clarify UT scope
- Cover handleDurationRule state machine
- Cover JWT happy path and apiKeyAuth chain
- Include rust probe in repo-level test entrypoint
- Fix better-sqlite3 rebuild and lockfile resolution
- Rebuild better-sqlite3 for vitest node.js runtime
- Fix biome format and lint errors
- Update coverage scripts and thresholds for vitest

### Fixed

- Exclude IP literals from stale-version scan
- Port worker E2E suite from Bun APIs to node stdlib
- Switch worker integration/e2e scripts to vitest
- Pin wrangler 4.73.0, override postcss 8.5.10 for CVE fix
- Regenerate lockfile with postcss 8.5.10
- Upgrade postcss to 8.5.10 (CVE GHSA-qx2v-qp2m-jg93)
- Release workflow input tag should override GITHUB_REF_NAME

## v1.1.1

### Changed

- Apply biome useBlockStatements fixes for base-ci v2026.1

### Fixed

- Anchor collapsed sidebar logo to prevent jitter
- Replace bg-muted with B05 background tokens in table components
- Use rounded-card utility instead of arbitrary value
- Add hover border to L3 input controls

## v1.1.0

### Changed

- Sync ui + probe versions to 1.0.4 (catch-up before v1.1.0)
- Log run 50 — parsePortParam wire-semantics fix
- Switch local dev to full-stack; lift worker coverage to 96%
- MVVM simplification — reduce complexity_score 18.7% (49 experiments)

### Fixed

- Cover ui package.json + probe Cargo.{toml,lock}
- Root bun dev now launches ui + worker in parallel
- Restore pre-refactor wire semantics for DELETE :port

## v1.0.4

### Added

- Expand Playwright tests from 36 to 69 with seeded data
- Add D1 seed data for Playwright tests
- Add D1 isolation check to pre-push gate
- Expand L3 Playwright tests from 9 to 36
- Add L3 Playwright E2E tests and update hooks
- Add /api/me to public routes for local dev
- Add user info display in sidebar footer
- Proxy to production API for local dev with HMR
- Add Vite proxy for HMR development
- Migrate charts to host detail page
- Add /api/setup route with secure key handling
- Migrate dashboard components to standalone SPA package
- Add static assets config for SPA hosting
- Add dual-endpoint auth with Access JWT support
- Upgrade /api/live to surety standard (#10)
- Add automated release script

### Changed

- Add edge deployment design and rewrite testing doc
- Rewrite architecture for edge SPA, clean Next.js references
- Update L3 section to reflect Playwright implementation
- Update rustls-webpki to fix vulnerability
- Adapt E2E tests for SPA and localhost bypass
- Optimize CI with parallel jobs and Rust probe tests
- Update local dev workflow to use production API
- Update root dev script to use @bat/ui instead of @bat/dashboard
- Update sync-version.sh and mark Phase 5 progress
- Update turbo config and docs for edge dashboard migration
- Boost tier2-read coverage to 100%
- Boost api-key middleware coverage to 100%
- Boost maintenance route coverage to 100%
- Boost tier2-alerts service coverage to 99%
- Boost status service coverage to 100%
- Boost hosts route coverage to 100%
- Boost ingest route coverage to 100%
- Update README to replace pnpm with bun
- Update CLAUDE.md for bun migration and CI setup
- Add GitHub Actions workflow with base-ci reusable workflow
- Add test:unit:coverage scripts for CI compatibility
- Migrate package manager from pnpm to bun
- 6DQ L1+G1 compliance (#3)

### Fixed

- Use non-colliding probe version in seed data
- Remove stale dashboard/package.json reference
- Replace border-input/bg-input with basalt tokens
- Add test:unit:coverage script for base-ci compatibility
- Address Clippy lint warnings for CI compatibility
- Correct Rust action and exclude static from lint
- Correct Rust action name to dtolnay/rust-toolchain
- Add logo files and fix favicon path
- Skip API key auth for localhost/dev.hexly.ai
- Explicitly set Host header in Vite proxy
- Treat *.dev.hexly.ai as localhost for local dev
- Allow bat.dev.hexly.ai host in Vite dev server
- Use correct dev port 7025 for Caddy integration
- Use vite build --watch for dev mode
- Fail closed when Access not configured
- Strengthen hosts allowlist assertion to check derived status
- Keep tier2-alerts private helpers unexported
- Upgrade hono to 4.12.14
- Resolve biome lint warnings in scripts/release.ts
- Biome auto-fix release.ts
- Migrate remaining inputs from border-input to border-border
- Button outline + inline input remove border-input
- Use check-coverage.sh as CI coverage gate with threshold enforcement
- Resolve CVEs in next and rand, clean up osv-scanner ignores

### Removed

- Remove Next.js dashboard, migrate to edge UI

## v1.0.3 (2026-04-11)

### Performance

- **D1 rows_read optimization** — Replace window function query in `/api/hosts` with batched per-host LIMIT 1 queries, reducing rows_read from 322,900 to 4 (for 4 hosts)
- **Revert ineffective batch optimization** — Removed `db.batch()` refactor that didn't reduce D1 billing (D1 bills by rows read/written, not roundtrips)

### Security

- Update hono 4.7.0 → 4.12.12 to fix security vulnerabilities
- Update Next.js 16.2.2 → 16.2.3 (GHSA-q4gf-8mx6-v5v3)

## v1.0.1 (2026-04-04)

### Dashboard

- **Events pagination** — Add offset-based pagination to Events page with 30 items per page, Previous/Next controls, and total count display

### API

- **Events list pagination** — `GET /api/events` now returns `EventsListResponse` with `items`, `total`, `limit`, `offset` fields

## v1.0.0 (2026-04-04)

🎉 **First stable release!**

### Dashboard

- **TimeRangePicker redesign** — Align with Basalt B-4 PeriodSelector spec: segmented control with `bg-secondary` container and `bg-card shadow-sm` selected state

### Chores

- Update Next.js 16.2.1 → 16.2.2
- Add osv-scanner ignore config for upstream vulnerabilities (Next.js GHSA-5f7q-jpqc-wp7h, undici via workerd)
- Remove blog.nocoo.cloud from VPS fleet (server decommissioned)

## v0.10.8 (2026-04-03)

### Performance

- **Dockerfile optimization** — Switch from pnpm to bun for dependency installation, reducing Railway build time from ~53s to ~33s (-37%)

### Fixes

- **Railway build reliability** — Root cause analysis: builds failed when BuildKit parallelism dropped due to resource constraints. Optimized Dockerfile now completes faster, reducing timeout failures
- **API key sync issue** — Fixed 403 errors caused by Railway env var desync after failed deployments

### Chores

- Add `workspaces` field to package.json for bun compatibility
- Add bun.lock to version control (required for Docker builds)
- Migrate dashboard port 7041 → 7025

## v0.10.7 (2026-03-30)

### Dashboard

- **Login page redesign** — Card aspect ratio, header strip with barcode decoration, GitHub link, footer
- **Sidebar collapsible** — Replace native button with Radix Collapsible, refine group header and nav item padding
- **Version badge** — Replace Badge component with lightweight raw span (text-[10px] pill)
- **Content page polish** — tabular-nums on all numeric cells (processes table, info rows, disk bars), fade-up entry animation with stagger on host card grid
- **Docker build** — Add .dockerignore excluding logo.png and *.md

### Refactoring

- Rename worker `bat-worker` → `bat` per D1 isolation spec
- Remove 15 stale `#[allow(dead_code)]` and 2 dead functions in probe
- Remove dead ESLint comments (project uses Biome)
- Narrow blanket biome-ignore to specific `lint/style/noNonNullAssertion`
- Add 5 TS strict extras to shared/worker tsconfig

### Tests

- Add comprehensive Playwright E2E specs for dashboard (L3)
- Split Playwright specs into 4 focused files
- Wire test Worker read key into Playwright E2E config

### Chores

- Sync version to 0.10.6 across all packages (was inconsistent between root and dashboard)
- Remove retired docker.nocoo.cloud from VPS fleet docs

## v0.10.2 (2026-03-23)

### Features

- **Six-dimension quality system** (docs/18) — Upgrade from four-layer testing to six-dimension quality system (L1/L2/L3 + G1/G2 + D1), Tier C → S roadmap with 12 atomic commits
- **G2 security gate** — Add osv-scanner (dependency CVE scanning for pnpm-lock.yaml + Cargo.lock) and gitleaks (secrets leak detection) as pre-push gate, running in parallel with L2 E2E tests
- **D1 test isolation** — Wire `bat-db-test` as `[env.test]` D1 binding in wrangler.toml, add `verify-test-bindings.ts` isolation guard and `_test_marker` migration
- **Unicode tag names** — Allow unicode characters in tag names, enforce length-only constraint

### Refactoring

- **Biome strict mode** — Upgrade from `recommended: true` to `all: true` with explicit opt-outs, achieving zero errors and zero warnings across 47+ files
- **lint-staged** — Replace full-repo `biome check .` with incremental staged-file-only lint via lint-staged
- **Coverage gate hardened** — Fix `check-coverage.sh`: fail on missing data (was silently passing), check line coverage instead of function coverage, add dashboard lib-only mode (UI thin shells exempt)

### Fixes

- **11 dependency CVEs** — Upgrade next 16.1.6 → 16.2.1, add pnpm override for undici ≥7.24.0
- **Dashboard coverage** — Add 82 lib/hooks tests (975 lines) achieving 100% lib coverage for dashboard

### Tests

- Comprehensive dashboard lib + hooks coverage tests (82 tests, 219 assertions) covering all 18 target files
- Rust coverage maintained at 99.1% (≥95% threshold)

## v0.10.1 (2026-03-21)

### Features

- **Maintenance windows** (docs/17) — Dashboard UI for per-host maintenance windows with time picker, chart overlays (yellow shading), and alert suppression during maintenance periods
- **Worker maintenance routes** — `GET/PUT/DELETE /api/hosts/:id/maintenance` with maintenance-aware alert evaluation and query-time filtering

### Refactoring

- **Dashboard D1 direct → Worker proxy** — All tag and port allowlist operations now go through Worker routes instead of direct D1 REST API access. Dashboard routes reduced to thin auth+proxy wrappers
  - 13 new Worker route handlers: 9 tag routes (`routes/tags.ts`) + 4 port allowlist routes (`routes/allowed-ports.ts`)
  - 8 Dashboard route files converted from `d1Query()` to `proxyToWorker()`/`proxyToWorkerWithBody()`
  - Deleted `lib/d1.ts` (Cloudflare D1 REST API client), `d1.test.ts`, `tags/route.test.ts`
  - Removed Dashboard dependency on `CF_ACCOUNT_ID`, `CF_D1_DATABASE_ID`, `CF_API_TOKEN` env vars

### Fixes

- **Tag rename uniqueness** — `PUT /api/tags/:id` now returns 409 on UNIQUE constraint conflict instead of 500
- **Port allowlist host validation** — `GET/POST /api/hosts/:id/allowed-ports` now verify host exists (404) instead of returning empty arrays or FK-dependent errors
- **Alerts cache invalidation** — Maintenance mutations now properly invalidate cached alert state

### Tests

- 69 Worker E2E tests (was 39): tags CRUD, port allowlist CRUD, auth 403 checks, rename-duplicate 409, unknown-host 404
- Probe Rust coverage raised to 95% threshold with 16 new `orchestrate.rs` tests

## v0.10.0 (2026-03-21)

### Features

- **Monitoring API** (docs/16) — 4 new read-only Worker endpoints under `/api/monitoring/*` for Uptime Kuma integration:
  - `GET /api/monitoring/hosts` — fleet overview with health tiers, alert summaries, tier/tag filters
  - `GET /api/monitoring/hosts/:id` — single host keyword endpoint (`"tier":"healthy"`) for Uptime Kuma monitors
  - `GET /api/monitoring/groups` — tag-based group aggregation with worst-tier derivation and `(untagged)` fallback
  - `GET /api/monitoring/alerts` — active alerts enriched with hostname, tags, duration, severity/tag filters
- **Fleet status split** — Extract `GET /api/fleet/status` from `/api/live`, separating liveness probe from fleet health

### Architecture

- **Worker reads tags (read-only)** — Worker now has read-only SELECT access to `tags` and `host_tags` for monitoring aggregation. Tag CRUD remains Dashboard-only
- **Separate-query-then-assemble** — Monitoring endpoints use parallel D1 queries assembled in-memory, avoiding cartesian JOIN blowup on alerts × tags
- **`deriveHostStatus()` reuse** — All tier derivation goes through the shared function including `port_allowlist` suppression

### Tests

- 36 new monitoring route tests with 100% line and function coverage
- Added `0010_tags.sql` migration to mock-d1 test helper

## v0.9.0 (2026-03-20)

### Features

- **Website discovery** (docs/15) — When Nginx or Apache is detected, parse vhost configs to extract served domains. New WebsitesPanel on host detail page with SSL indicators and web server badges
- **Enhanced software registry** — 9 new software entries: frps, frpc, Xray, V2Ray, Clash, Uptime Kuma, Umami, n8n, Portainer. New `proxy` category for tunneling software
- **Docker image → software mapping** — 6th detection layer cross-references running container images against a known-image registry (Uptime Kuma, n8n, Portainer, Watchtower, Umami), with version extraction from image tags
- **Port detection restored** — Add `AmbientCapabilities=CAP_DAC_READ_SEARCH` to systemd unit, restoring socket→PID→process mapping for the `bat` user

### Fixes

- **Docker image dedup** — `match_by_docker_images()` now deduplicates within its own results, preventing duplicate software entries when multiple containers share the same image
- **Apache inline comments** — Apache vhost parser now strips inline comments (e.g. `ServerName example.com # primary`), matching Nginx parser behavior

### Database

- Migration `0016_websites.sql` — Add `websites_json` column to tier2_snapshots table

### Tests

- Websites JSON round-trip assertions for worker ingest and read paths
- 33 new probe tests: Nginx/Apache vhost parsing, domain validation, dedup, Docker image matching
- Rust coverage: 87.29% (≥85% threshold)

## v0.8.0 (2026-03-20)

### Features

- **Top processes** (docs/14) — Two-phase procfs collection capturing top 50 CPU/memory consumers per sample. New TopProcessesTable on host detail page with sortable columns
- **Tier 2 interval reduction** — Tier 2 collection interval reduced from 6 hours to 30 minutes for faster software/security discovery
- **Remove updates collector** — Drop package update monitoring and related alert rules (too noisy, low signal)

### Fixes

- **Top processes tracking** — Track `prev_states` for ALL PIDs (not just top N), fixing invisible CPU-spiking processes that only appear after crossing the threshold
- **Hourly empty state** — Distinguish hourly-no-data from missing process data in dashboard, showing contextual empty state instead of misleading message
- **Stale status data** — Add `cache: no-store` to proxy fetch preventing CDN-cached stale host status
- **Webhook cascade** — Prevent webhook deletion from cascading to events; fix rate-limit and idempotency bugs

### Dashboard

- Upgrade host card badges to basalt soft/tinted style with hash-based coloring

### Database

- Migration `0015_top_processes.sql` — Add `top_processes_json` column to metrics_raw table

## v0.7.0 (2026-03-19)

### Features

- **Host Events** (docs/13) — Webhook-based event ingestion for servers to report deployments, backups, cron jobs, and other event logs. D1 storage, dashboard Events page with expandable JSON body, Webhook Settings page for token management
  - `POST /api/events` — webhook token + IP-validated event ingest with rate limiting (10/min default)
  - `GET /api/events` — event listing with host filter and pagination
  - Webhook CRUD (`/api/webhooks`) — create, list, delete, regenerate tokens
  - 30-day automatic event retention via scheduled worker
- **Per-host port allowlist** — Suppress `public_port` alerts for expected open ports, with info badge annotation in alert table
- **Tag management panel** — Inline tag editing on host detail page
- **Sparkline chart upgrade** — Replace bar charts with 3-line CPU/MEM/NET area chart on host cards

### Fixes

- **Strict IP validation** — Remove `X-Forwarded-For` fallback in event ingest, only trust `CF-Connecting-IP`
- **Write key enforcement** — Require `BAT_WRITE_KEY` for webhook CRUD mutations (was incorrectly using read key)
- **Webhook settings error handling** — Add try/catch to regenerate/delete actions with error banner UI
- **React key warning** — Use keyed `<Fragment>` in EventTable
- Revalidate hosts and alerts SWR cache after allowlist change
- Exclude fully-allowed `public_port` alerts from host warning status
- Enforce min 11px font and full-width sparklines in host card
- Prevent flash-to-skeleton on SWR background revalidation

### Database

- Migration `0012_port_allowlist.sql` — Add port_allowlist column to hosts table
- Migration `0013_host_events.sql` — Create webhook_configs and events tables with indexes

### Tests

- E2E coverage for webhook CRUD, event ingest auth chain, payload validation, rate limiting, and event listing

## v0.6.0 (2026-03-18)

### Features

- **Host tags** (docs/11) — D1 direct tags CRUD, management page, filter bar on hosts page
- **Software discovery** (docs/12) — Probe 5-signal collector (~40 items), shared types, worker ingest/read, dashboard UI card

### Fixes

- Tags PUT validate-before-delete
- Tier2 read path inventory fields JOIN
- E2E test migration list updated

## v0.5.2 (2026-03-17)

### Features

- **Probe version tracking** — Store `probe_version` from identity payload in D1, display in dashboard host detail System Info card as "Probe Version: v0.5.2"

### Database

- Migration `0007_probe_version.sql` — Add `probe_version` column to hosts table

### Tests

- 4 new unit tests: probe_version storage, update, null backward compat, detail response

## v0.5.1 (2026-03-17)

### Fixes

- **Virtualization detection** — Add DMI `product_name` fallback for KVM detection; Red Hat vendor + KVM product was misidentified as bare-metal
- **Public IP race condition** — Await initial echo service fetch (15s timeout) before sending first identity, ensuring `public_ip` is included from startup

## v0.5.0 (2026-03-17)

### Features

- **Host inventory** — Comprehensive identity collection: CPU topology (logical/physical), memory/swap totals, virtualization detection (KVM/VMware/AWS/Hetzner/bare-metal), network interfaces (MAC, IPv6, link speed), block devices (size, rotational), boot mode (UEFI/BIOS), timezone, DNS resolvers/search domains
- **Public IP** — Probe fetches public IP from `echo.nocoo.cloud/api/ip` every 1 hour, enabling "find host by IP" use case
- **Host detail endpoint** — New `GET /api/hosts/:id` returning full inventory (JSON arrays for interfaces/disks/DNS), separate from lightweight overview polling
- **Host card subtitle** — Show "Ubuntu 22.04 · x86_64 · 4C/8T · 8 GB" below hostname in list view
- **System Info card** — Enhanced detail page with CPU topology, memory, swap, virtualization, boot mode, public IP, IP addresses, DNS, timezone, disks
- **2-state wire semantics** — Key present = update value, key absent = retain old value; backward compatible with older probes

### Database

- Migration `0005_host_inventory.sql` — 11 new columns on hosts table (cpu_logical, cpu_physical, mem_total_bytes, swap_total_bytes, virtualization, net_interfaces, disks, boot_mode, timezone, dns_resolvers, dns_search)
- Migration `0006_public_ip.sql` — Add public_ip column to hosts table

### Tests

- 4 new E2E tests: identity inventory merge, host detail endpoint, tier2 DNS merge, 404 handling
- Unit tests for all new formatters (shortenOs, formatMemory, formatCpuTopology, buildSubtitle)
- Identity merge tests: public_ip present/retained, inventory partial update
- Host detail tests: full inventory, null fields, public_ip, metrics + alert status

## v0.4.0 (2026-03-17)

### Features

- **Tier 3 signals** — PSI pressure (CPU/memory/IO), disk I/O (per-device IOPS/throughput/utilization), TCP state (established/time_wait/orphan), OOM kill counter, CPU extensions (ctxt switches, forks, procs running/blocked), file descriptor usage
- **T3 alert rules** — 6 new rules: PSI CPU/memory/IO thresholds, disk I/O utilization, OOM kill, TCP time_wait
- **T3 dashboard charts** — PSI pressure, disk I/O, TCP connection state charts
- **Actionable alerts** — Alert table with severity labels, messages, and relative timestamps

### Dashboard

- 6:4 two-column layout for detail page (time-series left, overview right)
- Improved host card density, typography, and hover states
- Date-aware time format for chart axes on 7d+ ranges
- Sidebar nav group structure with GitHub icon
- Collapsible animations for advanced sections

### Fixes

- Metrics auto-refresh stuck on stale time window
- Prevent chart full redraw on auto-refresh
- Proper `disk_io_json` hourly aggregation
- T3 hourly aggregation pipeline
- Tier 2/3 migration application in E2E test setup

### Features

- **Tier 2 monitoring** — Probe collects deep system data every 6 hours: listening ports, package updates, systemd failed services, SSH/firewall security posture, Docker container status, and disk deep scan (large files, du per-directory)
- **Tier 2 worker routes** — `POST /api/tier2` ingest, T2 alert evaluation (rules #7-15), D1 storage for all T2 data categories
- **Tier 2 alert rules** — Evaluate security posture (SSH password auth, root login, firewall), failed systemd services, stale package updates, Docker unhealthy containers, and disk space hogs
- **Host ID hashing** — Hash host_id in dashboard URLs to prevent domain/hostname exposure

### Fixes

- **Decouple T2 from T1 tick loop** — Tier 2 collection now runs as independent `tokio::spawn` task, preventing slow T2 collectors (du, find, docker) from blocking 30s T1 metrics
- **Offload ports scan to blocking thread pool** — `read_listening_ports()` synchronous procfs scan wrapped in `spawn_blocking` to avoid stalling the single-threaded executor
- **Fix SSH Include semantics** — Only inject sshd_config.d files at Include directive locations; stop unconditionally appending config fragments when no Include exists
- **Preserve stdout in CommandError** — `ExitStatus` variant now carries both stdout and stderr, fixing systemd collector losing unit listing when systemctl exits non-zero
- **Fix systemd parser** — Use `split_whitespace` to handle multi-space column alignment, filter to `.service` units only
- **Add iptables fallback** — Firewall detection now checks iptables when ufw is not available
- **Preserve alert_states during migration** — Migration 0003 no longer drops and recreates alert_states table

### Tests

- Add Rust coverage check to pre-commit pipeline (`cargo-llvm-cov --fail-under-lines`)
- Add tier 2 payload serialization and `skip_serializing_if` tests
- Add edge case tests for T2 parsing (docker stats, du, find, systemd)
- Add ports.rs coverage: IPv6 decode, inode map, listening ports
- Add tier 2 conversion function tests in orchestrate.rs
- Boost payload.rs coverage with extreme values, unicode, sparse fields
- Add `coverage(off)` annotations to main.rs glue functions

### Chores

- Align dashboard card style with pew design (borderless bg-secondary)
- Align dashboard charts with pew design style
- Improve responsive layout, eliminate mobile sidebar flash
- Change dashboard port from 7020 to 7041, then to 7025
- Add dev script convenience commands

## v0.2.1 (2026-03-16)

### Features

- **Setup page** — Auth-protected page with pre-filled probe install command
- **Probe install script** — One-click `curl | bash` installer with systemd service
- **Probe binary distribution** — Download API routes and R2-backed binary hosting
- **Dashboard /api/live** — Public liveness endpoint returning version and component name
- **Worker /api/live** — Replace /api/health with unified health + version endpoint
- **Version tracking** — Add `probe_version` to probe payloads, shared version constant

### Fixes

- Fix standalone server cwd path for probe-assets in Docker
- Fix Cargo cache invalidation in cross-compile Dockerfile (`touch` before rebuild)
- Fix Turbopack root config for monorepo Docker builds
- Fix AUTH_SECRET build-time placeholder in Dockerfile
- Fix probe config file ownership and value escaping
- Download probe binary from R2 instead of Dashboard API

### Chores

- Add CLAUDE.md with version management and release checklist
- Add probe cross-compile Dockerfile (`probe/Dockerfile.build`)
- Change dashboard port from 7020 to 7041, then to 7025
- Update Dockerfile for probe binary serving

## v0.2.0 (2026-03-15)

Initial release with full monitoring stack:

- Rust probe with CPU, memory, disk, network collectors
- Cloudflare Worker with D1 storage, alert evaluation, hourly aggregation
- Next.js 16 dashboard with host overview, detail charts, alert table
- Google OAuth authentication with email allowlist
