# Build & validation status — 2026-10-28

## Checked in this execution environment

- `npm test`: **20 unit tests passed, zero failed**. Domain and adapter tests are deterministic and do not contact Polymarket.
- `npm run check`: JavaScript/MJS syntax checks passed. JSX/CSS are not covered by this syntax checker.
- Structure: monorepo files and runbooks generated; SQL migration and Docker manifests included.

## New Axiom AI branch verification

- Earlier feature-branch GitHub Actions runs successfully completed Node tests, Python tests, JS syntax checks and Next.js production build on GitHub-hosted runners.
- Latest AI analytics planning changes require another CI pass; see the Pull Request checks. A green CI run does not validate real market connectivity or Ollama responses on your machines.
- SQL migrations 002–004, FastAPI service-to-Ollama networking, Caddy internal CA trust and model training still need machine-specific integration smoke tests.
- The LightGBM training pipeline requires verified, time-appropriate labels and at least 90 unique events. No trained weights or verified edge are present.

## Not verified here

- Local-container npm registry connectivity was not verified in the original generation environment. GitHub CI builds succeeded on earlier AI commits; refer to current Pull Request for newest status.
- The live Gamma/CLOB API integration has mock-based unit tests but could not be exercised against live upstreams in this environment.
- PostgreSQL migrations, DB integration tests and Docker startup require an accessible running Postgres server and downloaded npm packages.
- Vercel deployment itself has not been performed.

**Do not assume end-to-end correctness without running the build and smoke-test checklist in `runbooks/07-test-plan.md` on your machine.** This is real implementation source, not a guarantee of a production-ready deploy.
