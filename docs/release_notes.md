# SQL Copilot release notes

## 20 December 2026

Application revision: `952c393e666ee696f8da42eb6965bf17a27ebec5`.

The dashboard now offers a Quick SQL launcher, recent-activity text/status filters, confidence distribution, direct/alternative counts and response-latency extrema. A reusable SVG Copilot icon replaces earlier robot icons across the workspace. The launcher pre-fills a prompt without submitting or executing SQL. Backend application source is unchanged since the previous release, but the Oracle image is refreshed to identify the same application revision.

Documentation now covers the current confidence calculation and UI buckets, user-owned dashboard metrics, local Spider entity listings, agent communication, authentication/authorization/CSRF, mobile behavior, current provider, source-only Oracle builds, backups, readiness, rollback, and SSH-key recovery. Interview preparation includes 230 numbered questions. Historical benchmark reports and carousel screenshots keep their original provenance.

Completed release checks:

- Python regression suite: 146 passed; one dependency deprecation warning.
- Frontend ESLint, Next.js type checks and OpenNext production build: passed.
- Oracle isolated image smoke checks: 22 passed.
- SQLite online backup: 3 databases backed up on the persistent runtime volume; backend readiness passed.
- Cloudflare deployed version `e6e9f11d-13eb-4d81-8eba-95e8db4cb59f`; 18/18 public build/access checks passed.
- Frontend build ID: `27wZECaWzatV9CDTU67Ls`.
- Running Oracle image matches the tested image: `sha256:bcf30cbe44d6e6aa18132de3259e8fa78efca54587c1c1fc62872619147eaa26`.

The established build emits Windows compatibility and unsupported Next-version warnings; no dependency upgrade is included in this release. Historical Playwright files contain earlier UI selectors, so no claim of a full current browser-suite pass is made. No remote-model accuracy benchmark or live database execution test was performed.

The Markdown runbook is canonical. Exported deployment-guide copies carry their own generation date; the original LinkedIn carousel remains a historical screenshot walkthrough.

The deployment-guide PDF was regenerated from the current Markdown. The older Word export was not refreshed: the required DOCX rendering check failed because LibreOffice `soffice.exe` is unavailable. Use the current Markdown/PDF rather than the older DOCX.
