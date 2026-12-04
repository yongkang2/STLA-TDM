# 1.0.1 patch

This patch retains the 1.0.0 workspace/protected-core scope and adds replacement regression checks.

- Direct sign-in without a saved destination opens Overview. Explicit return-to-project destinations still take precedence.
- The registration drawer context and ledger accessible region use Test records instead of the retired global Test Ledger name, in both languages.
- Replacement specifications and tasks declare superseded requirements and the disposition of UI, old links, APIs, historical data and pending work.
- The existing CI now also runs a pinned Chromium check against an isolated local service/profile/share, retaining desktop/narrow screenshots and failure traces. Rendered navigation checks cover both roles and locales.

Version 1.0.0 → 1.0.1 is a backward-compatible patch: no public API, receipt, local/shared data, identity or publishing contract changes. No migration is required. Company two-computer/SMB acceptance remains separate.
