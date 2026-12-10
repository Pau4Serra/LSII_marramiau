# Full-stack browser tests

## What this suite tests

Playwright drives Chromium against the **built production React frontend**, served
by the real Spring Boot application and backed by **PostgreSQL 16**. API responses
are not mocked. Flyway creates the schema and the existing catalog loader imports
two deterministic videos and a comment. FFmpeg generates tiny valid MP4/WEBP
fixtures during the Docker build; no downloads from YouTube, Google account,
OCI credentials or developer media directories are needed.

The initial smoke suite covers:

- Catalog titles and successfully decoded thumbnails.
- Search, no-results feedback and clearing a search.
- Selecting and clearing a category.
- Navigation to video details, actual media playback, imported comments and reload.
- Missing video feedback.
- The anonymous upload gate.

This is deliberately not exhaustive E2E coverage. Authenticated upload, likes,
comments, profile editing and deletion are follow-up journeys. Do not automate
Google's login UI or add a production login bypass: use a local OIDC provider/test
identity setup isolated from production, and retain separate security integration
tests. OCI can have a separate opt-in staging smoke suite.

## Run locally

Prerequisites: Node.js 22+, npm, Docker with Compose v2 and a running Docker engine.
No host Java, Maven, FFmpeg or PostgreSQL installation is needed.

From `frontend/`:

```sh
npm ci
npx playwright install chromium
npm run test:e2e
```

On Windows with PowerShell script execution disabled, use `npm.cmd` / `npx.cmd`.
On Linux, use `npx playwright install --with-deps chromium` to install browser OS
dependencies too.

The first run downloads build images and dependencies. Later runs use Docker's
build cache. The runner builds and starts `e2e/compose.yaml`, waits for the
application's startup status, runs the tests and cleans up in `finally`, including
on test failure. Each fresh stack starts with empty PostgreSQL and upload tmpfs
storage. The project is named `protube-e2e`; only run one suite at a time on a host.
Port **18080** must be free. Existing development services on 8080/5432 are untouched.

Useful commands from `frontend/`:

```sh
npm run test:e2e:list
npm run test:e2e -- --headed
npm run test:e2e -- --grep "searches"
npm run test:e2e:report
```

If the process is forcibly killed, clean up **only** the test stack from the
repository root:

```sh
docker compose -p protube-e2e -f e2e/compose.yaml down --volumes --remove-orphans
```

## CI and failure investigation

`.github/workflows/e2e.yml` runs separately from Jest/Maven on PRs and pushes to
`develop`, `release` and `main`, and can be dispatched manually. Configure its job
as a required branch check once the team has reviewed it.

The HTML report is in `frontend/playwright-report/`; failed tests retain
screenshots, videos and traces in `frontend/test-results/`. CI uploads these as
an artifact for seven days. The runner prints container logs before cleanup on a
failure; see the failed step's CI log for startup/build details.

## Adding tests

Put browser specs in `frontend/e2e/*.spec.ts`. Use roles, accessible names and
auto-retrying assertions, not CSS layout selectors or fixed sleeps. Each test
receives a fresh browser context. Tests currently do not mutate shared catalog
metadata; playback view counters may change, so do not assert absolute counters.
When adding write journeys, create per-test data and clean it up rather than
relying on execution order. Keep retries limited (one in CI) and investigate flakes.

Keep Jest/Testing Library for component behavior and Maven tests for service and
security edge cases. E2E tests complement those suites; they do not measure or
replace the repository's >80% coverage requirement.
