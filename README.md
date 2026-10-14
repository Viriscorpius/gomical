# GomiCal

React + TypeScript + Vite + Tailwind PWA for Japanese collection calendars. V1 supports **大阪府 → 大東市 → 諸福 → 3丁目** only. No house number is collected. Preferences and the last schedule are saved in IndexedDB.

## Run locally

Requires Node.js 22.12+ (or Node 24 LTS), npm, and Python 3.12+ for the source checker.

```sh
npm ci
npm run dev
```

Open the printed local URL (normally http://localhost:5173). The bundled, reviewed Daito snapshot works without Supabase credentials. Use the address button to save the supported address; the category cards are filter buttons. Date ranges intersect the selected month. CSV exports the current selection, with provenance and verification method.

```sh
npm test
npm run build
npm run preview
python -m pip install -r scripts/requirements.txt
python -m unittest discover -s tests -v
python scripts/check_sources.py
```

The source checker exits 0 on validated content, 2 on a document needing review, and 1 on a fetch/parser/publish error. It writes `data/checks/latest.json` and extracted evidence keyed by SHA-256. Published data is retained after errors.

## Source integrity

Authoritative page: https://www.city.daito.lg.jp/soshiki/17/2163.html

Initial source: https://www.city.daito.lg.jp/uploaded/attachment/41928.pdf (fiscal year April 2026–March 2027). The page's update date is March 2, 2026; the PDF's independent publication date is unknown. The review pins the PDF's actual SHA-256, page 3 (printed page 2), exact 諸福3丁目 row, and the fiscal-year limits. Initial review was performed during implementation, not by a municipal official.

The official source provides collection **rules** and year-end/year-start endpoints. Most individual dates are therefore **source-derived**, calculated from those rules. They are never stored as individually city-confirmed dates. Only the six explicitly printed category boundary dates have `verified` status. The UI discloses this distinction, and the CSV includes verification method. A checkmark means a source-based pickup, not an independent confirmation from the city. Weather-related cancellations can still occur; consult the official page.

Reviewed rules for this exact chome:

| Category           | Source rule                                                 | New Year boundaries                     |
| ------------------ | ----------------------------------------------------------- | --------------------------------------- |
| General            | Tuesday and Friday                                          | Last Dec 29, 2026; resumes Jan 5, 2027  |
| Plastic packaging  | Saturday                                                    | Last Dec 26, 2026; resumes Jan 9, 2027  |
| PET                | Second and fourth Wednesday                                 | Last Dec 23, 2026; resumes Jan 13, 2027 |
| Cans and glass     | Third Thursday                                              | No separate exception in this row       |
| Small non-burnable | Second Thursday in May, July, September, November, February | No separate exception in this row       |

The PDF explicitly says public holidays are included. No generic holiday calendar or third-party calendar is used. Neighbouring chome rules are not reused. Outside reviewed fiscal-year coverage, the UI shows unknown dates rather than claiming there is no collection. Source check time and rule review time are separate.

`data/reviewed-daito-2026.json` is the versioned source-review manifest, including evidence, hash and rule metadata. `public/schedule.json` is the generated actual-date snapshot. No fictional collection data is shipped. Test fixtures use synthetic data only inside tests.

## Supabase setup

1. Create a Supabase project and apply `supabase/schema.sql` using the SQL editor.
2. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the project URL and public anon key. Restart Vite. Never place a service-role key in browser variables.
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the Python job's environment. Python does not automatically read `.env.local`.
4. Run `python scripts/check_sources.py --publish`. The job publishes in one database transaction and writes the offline JSON snapshot only after successful database publication.

The browser calls the read-only `get_published_schedule` RPC and caches the result in IndexedDB. If Supabase is unavailable it retains the last available schedule and displays a warning. RLS protects all tables; only service-role callers can execute `publish_schedule`. Unpublished versions are not browser-readable. Schema includes municipalities, exact collection areas, categories, official sources, versions, rules, actual dates and update history. Each actual date has its source, version, verification method, evidence and page number.

## Daily source check and review

Push this project to a GitHub repository and enable Actions. `.github/workflows/check-sources.yml` runs daily at **05:17 JST**, or manually. Configure the two Supabase secrets to publish there. Without secrets, validated snapshots are still committed to the repository. Deploy those commits to refresh the bundled web app. GitHub scheduling may be delayed and is not an exact-time service.

The adapter discovers every official PDF on the collection page, downloads it, computes its content hash, extracts pages, and checks the reviewed exact-chome row. It compares generated date sets with the published snapshot and records added/removed dates. Modified, newly linked, missing, conflicting, or unrecognized documents cause a failed workflow with a review report; they do not automatically become authoritative. GitHub workflow failure notifications are used; no email integration is configured.

To approve a changed source:

1. Inspect the workflow artifact, official page, and rendered PDF, including fiscal year, exact chome and New Year notices.
2. Update the review manifest's hash, source/version IDs, source URL, fiscal-year coverage, evidence, row anchors, rules and exceptions. Use a new source/version ID for new source bytes. Record the review time and notes accurately.
3. Run the tests, then `python scripts/check_sources.py --publish`.
4. Review the generated differences and commit the manifest and snapshot together.

This deliberately conservative V1 adapter does not autonomously interpret an unfamiliar municipal PDF. Human review is required for changed sources. Add adapters per municipality; do not broaden this chome match to an entire neighbourhood. Pending/failing check history and extracted evidence are retained in workflow artifacts; successful publication history is also stored in Supabase.

## Desktop and Android testing

Desktop: use the production preview, toggle languages and themes, change month, combine category/date filters, switch table/calendar, export a CSV, and reload to check persistence. Verify October 2026 PET dates are the 14th and 28th. Verify the January 2027 New Year exclusions in the table. Keyboard-test controls and dialogs.

Android Chrome: on the same Wi-Fi, open the Network URL printed by Vite (`npm run dev` binds all interfaces). Allow the dev-server port through your own firewall if necessary. Test a narrow portrait screen, horizontal table scrolling, calendar scrolling, filters, Japanese labels and reload persistence. HTTP over a LAN supports the UI but not service workers or installation.

For actual installation/offline testing, deploy `dist/` to an **HTTPS** static host, or use Chrome USB debugging with port forwarding to access the desktop server as `localhost` on Android. Build first; PWA service workers are generated for production, not normal Vite dev mode. In Android Chrome, choose **Install app / Add to Home screen**, launch once online, then use airplane mode to check the cached shell, dates and saved preferences. Clear site storage/unregister the service worker when testing a fresh installation. Android hardware and live Supabase publication require verification in your environment.

## Project map

`src/model.ts`: date/filter/export logic. `src/storage.ts`: IndexedDB and Supabase access. `src/main.tsx`: dashboard. `src/styles.css`: responsive themes using Tailwind's Vite integration and component CSS. `scripts/daito.py`: municipality-specific materialization and validation. `scripts/check_sources.py`: discovery, extraction, audit and gated publication. `supabase/schema.sql`: normalized database and protected RPCs.
