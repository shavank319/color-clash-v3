# Local V400 results
Node v24.24.0. 74 tests passed, 0 failed in 23.09 seconds. Includes V300 regression and three new tests for party authorization, independent signed-in party room start, club roles and event claims. An initial version-header test failed after changing the package version; corrected server header then reran successfully.
- Production Vite build passed (1.12 s, run concurrently with test/load); UI SSR smoke passed; offline HTML generation passed (494 ms).
- Dependency audit reported 0 vulnerabilities. No independent penetration test.
- 80 clients, 40 rooms, 160 local acknowledgements: 28.1 ms median, 227.0 ms p95.
- Dedicated WebSocket benchmark: 32 connections, median 47.2 ms, p95 57.5 ms; 72 match updates in 12 rooms plus 4 password rooms, median 4.3 ms, p95 12.4 ms.
- V300 final baseline in previous report: 80-client median 31.3 ms/p95 311.2 ms; dedicated match updates 7.5 ms/p95 45.7 ms. Different run conditions; these numbers do not demonstrate a guaranteed improvement on production.
- Synthetic backup and restore passed SQLite integrity_check, one fake account.
- Chromium launcher points at absent binary, so no browser screenshots, physical-device or FPS measurements. Actual live site not contacted, deployed or merged.
Raw logs in reports/v400. V300 evidence retained under reports and TEST-REPORT-V300.md.
