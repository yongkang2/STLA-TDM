# STLA-TDM material study

Open **review.html** for the visual review or **index.html** for the offline workspace in desktop Edge. Keep the directory intact. No server or installation is needed. This disposable experiment does not change production code. The developer selected C. Use the [current material specification](../../docs/UI.md#overlay-levels) for later refinements.

## What to compare

- A uses the current production styles from local main at 5e34e8c.
- B uses CSS for the glass surfaces and a continuous scroll tint.
- C uses Glisse 1.0.2 for the toolbar, file selection bar, project segments and notification switch. The workspace starts with toolbar refraction off. The toolbar study starts with it on. Turn it on or off in the inspector. Edge and Chromium can sample the live DOM. Unsupported browsers may show frost without optical displacement. Large surfaces remain CSS. The refraction controls apply to optical layers only.
- Use the scene picker, left and right arrow keys or the A/B/C buttons. Switching finish preserves the current page. Replaying or changing a scene resets the sample workspace. Bookmark each selection and export the list before leaving. Only the scene, finish and toolbar preference are encoded in the URL.

The running workspace reuses the application's React components with in-memory navigation, disposable account and project fixtures, simulated notifications and an offline request handler. December 2026 is fixed in the overview. Use fictitious input. File transfer, data mutation, account security, backend behavior and synchronization are out of scope. Empty attachment and history examples are intentional. The desktop and mobile baseline images were captured separately against the isolated .NET service in Edge.

## Build and evidence

The included preview is ready to run. To rebuild the private study with the project's installed web dependencies, extract the MIT Glisse 1.0.2 package to artifacts/material-study/glisse at the repository root. Its tarball SHA-512 must match the lock entry at 078a673. Run `node prototype/material-lab/build.mjs` from the repository root. The Vite transforms run only in memory. Only preview/ is rebuilt. Changes to the source app can alter the resulting baseline.

The evidence directory includes original screenshots, comparison views, and single-run frame interval statistics. The lab uses 1440 × 900 and 390 × 844 content areas plus a separate control bar. Scroll timings are comparative headless Edge observations. Physical hardware, production integration, and human acceptance remain open.
